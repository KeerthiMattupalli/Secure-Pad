/**
 * Secure Pad Backend Server
 * 
 * This server stores ONLY encrypted data.
 * It never sees plaintext content or user passwords.
 * All encryption/decryption happens client-side.
 */

import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { dirname } from 'path';
import { fileURLToPath } from 'url';
import File from './models/File.js';
import User from './models/User.js';
import crypto from 'crypto';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/secure-pad';

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Connect to MongoDB
mongoose.connect(MONGODB_URI)
  .then(() => console.log('✅ Connected to MongoDB'))
  .catch((err) => console.error('❌ MongoDB connection error:', err));

// Routes

// Server-Sent Events clients
const sseClients = new Set();

function sendSSE(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch (err) {
      // remove closed clients
      sseClients.delete(res);
    }
  }
}

// SSE endpoint for realtime updates
app.get('/api/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders && res.flushHeaders();

  // send a comment to establish the stream
  res.write(': connected\n\n');

  sseClients.add(res);

  req.on('close', () => {
    sseClients.delete(res);
  });
});

/**
 * Health check
 */
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

/**
 * Check master password
 */
app.post('/api/verify-master', async (req, res) => {
  try {
    const { master_password_hash } = req.body;
    
    if (!master_password_hash) {
      return res.status(400).json({ error: 'Master password hash is required' });
    }

    // Look up the stored master password hash
    const user = await User.findOne({});
    
    if (!user) {
      // First time setup - store the master password hash
      const newUser = new User({ master_password_hash });
      await newUser.save();
      return res.json({ verified: true, isFirstTime: true });
    }

    // Compare the provided hash with stored hash
    const verified = user.master_password_hash === master_password_hash;
    res.json({ verified, isFirstTime: false });
  } catch (error) {
    console.error('Error verifying master password:', error);
    res.status(500).json({ error: 'Failed to verify master password' });
  }
});

/**
 * Get system info
 */
app.get('/api/info', async (req, res) => {
  try {
    const fileCount = await File.countDocuments();
    const lockedCount = await File.countDocuments({ is_locked: true });
    const user = await User.findOne({});
    res.json({
      file_count: fileCount,
      locked_count: lockedCount,
      has_master: !!user,
      encryption: 'XChaCha20-Poly1305',
      kdf: 'Argon2id'
    });
  } catch (error) {
    console.error('Error getting system info:', error);
    res.status(500).json({ error: 'Failed to get system info' });
  }
});

/**
 * Get all files (encrypted) - metadata only by default
 * If include_wrappers=true is provided, return minimal wrapper metadata to assist client-side filtering
 */
app.get('/api/files', async (req, res) => {
  try {
    const includeWrappers = req.query.include_wrappers === 'true';
    let files;

    if (includeWrappers) {
      files = await File.find({}, {
        file_id: 1,
        title: 1,
        created_at: 1,
        updated_at: 1,
        is_locked: 1,
        'file_key_wrappers.role': 1,
        'file_key_wrappers.salt': 1,
        'file_key_wrappers.verifier': 1
      });
    } else {
      files = await File.find({}, {
        file_id: 1,
        title: 1,
        created_at: 1,
        updated_at: 1,
        is_locked: 1
      });
    }

    const fileList = files.map(file => {
      const base = {
        file_id: file.file_id,
        title: file.title,
        created_at: file.created_at,
        updated_at: file.updated_at,
        is_locked: file.is_locked,
        password_count: file.file_key_wrappers ? file.file_key_wrappers.length : 0
      };

      if (includeWrappers && file.file_key_wrappers) {
        base.file_key_wrappers = file.file_key_wrappers.map(w => ({
          role: w.role,
          salt: w.salt,
          verifier: w.verifier
        }));
      }

      return base;
    });

    res.json({ files: fileList });
  } catch (error) {
    console.error('Error fetching files:', error);
    res.status(500).json({ error: 'Failed to fetch files' });
  }
});

/**
 * Get specific file by ID
 */
app.get('/api/files/:id', async (req, res) => {
  try {
    const file = await File.findOne({ file_id: req.params.id });
    
    if (!file) {
      return res.status(404).json({ error: 'File not found' });
    }
    
    res.json(file);
  } catch (error) {
    console.error('Error fetching file:', error);
    res.status(500).json({ error: 'Failed to fetch file' });
  }
});

/**
 * Create new file
 */
app.post('/api/files', async (req, res) => {
  try {
    const fileData = req.body;
    
    // Validate file structure
    if (!fileData.file_id || !fileData.ciphertext || !fileData.file_key_wrappers) {
      return res.status(400).json({ error: 'Invalid file structure' });
    }
    
    // Check if file already exists
    const exists = await File.findOne({ file_id: fileData.file_id });
    if (exists) {
      return res.status(409).json({ error: 'File already exists' });
    }
    
    // Create new file
    const file = new File(fileData);
    await file.save();
    
    console.log(`✅ Created file: ${file.file_id}`);
    // notify SSE subscribers
    try { sendSSE('file-created', { file_id: file.file_id }); } catch (e) {}
    
    res.status(201).json({ success: true, file_id: file.file_id });
  } catch (error) {
    console.error('Error creating file:', error);
    res.status(500).json({ error: 'Failed to create file' });
  }
});

/**
 * Update existing file
 */
app.put('/api/files/:id', async (req, res) => {
  try {
    const fileId = req.params.id;
    const updatedFile = req.body;
    
    // Get the existing file first
    const existingFile = await File.findOne({ file_id: fileId });
    if (!existingFile) {
      return res.status(404).json({ error: 'File not found' });
    }

    // If file is locked, only allow updates from master role
    if (existingFile.is_locked) {
      // Check if the update is coming from a master user by looking at the audit trail
      const lastAction = updatedFile.audit[updatedFile.audit.length - 1];
      if (!lastAction || lastAction.role !== 'master') {
        console.log(`❌ Rejected update to locked file: ${fileId} (non-master update attempt)`);
        return res.status(403).json({ 
          error: 'Cannot modify locked file without master access',
          code: 'LOCKED_FILE'
        });
      }
    }

    // Handle lock status changes
    if (typeof updatedFile.is_locked === 'boolean' && updatedFile.is_locked !== existingFile.is_locked) {
      // Verify the user making the change has master role
      const lastAction = updatedFile.audit[updatedFile.audit.length - 1];
      if (!lastAction || lastAction.role !== 'master') {
        console.log(`❌ Rejected lock status change: ${fileId} (non-master update attempt)`);
        return res.status(403).json({ 
          error: 'Only master users can change file lock status',
          code: 'MASTER_REQUIRED'
        });
      }
    }
    
    console.log(`📝 Updating file: ${fileId}${updatedFile.is_locked !== undefined ? ` (${updatedFile.is_locked ? 'locking' : 'unlocking'})` : ''}`);
    
    const file = await File.findOneAndUpdate(
      { file_id: fileId },
      updatedFile,
      { new: true }
    );
    
    if (!file) {
      console.log(`❌ File not found: ${fileId}`);
      return res.status(404).json({ error: 'File not found' });
    }
    
    console.log(`✅ Updated file: ${fileId}`);
    // notify SSE subscribers
    try { sendSSE('file-updated', { file_id: fileId }); } catch (e) {}
    
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Error updating file:', error);
    res.status(500).json({ error: 'Failed to update file' });
  }
});

/**
 * Delete file
 */
app.delete('/api/files/:id', async (req, res) => {
  try {
    const fileId = req.params.id;
    const file = await File.findOneAndDelete({ file_id: fileId });
    
    if (!file) {
      return res.status(404).json({ error: 'File not found' });
    }
    
    console.log(`✅ Deleted file: ${fileId}`);
    // notify SSE subscribers
    try { sendSSE('file-deleted', { file_id: fileId }); } catch (e) {}
    
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting file:', error);
    res.status(500).json({ error: 'Failed to delete file' });
  }
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
  console.log(`
🔐 Secure Pad Server
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ Server running on port ${PORT}
✅ MongoDB URI: ${MONGODB_URI}
✅ Encryption: XChaCha20-Poly1305
✅ KDF: Argon2id
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
⚠️  Server stores ONLY encrypted data
⚠️  All decryption happens client-side
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  `);
});
