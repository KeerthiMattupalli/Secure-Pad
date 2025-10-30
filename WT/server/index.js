/**
 * Secure Pad Backend Server
 * 
 * This server stores ONLY encrypted data.
 * It never sees plaintext content or user passwords.
 * All encryption/decryption happens client-side.
 */

import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import dotenv from "dotenv";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import File from "./models/File.js";
import User from "./models/User.js";
import path from "path";

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/secure-pad";

// Middleware
app.use(cors());
app.use(express.json({ limit: "10mb" }));

// Connect to MongoDB
mongoose
  .connect(MONGODB_URI)
  .then(() => console.log("✅ Connected to MongoDB"))
  .catch((err) => console.error("❌ MongoDB connection error:", err));

// ========== API ROUTES ==========

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Master password verification
app.post("/api/verify-master", async (req, res) => {
  try {
    const { master_password_hash } = req.body;
    if (!master_password_hash)
      return res.status(400).json({ error: "Master password hash is required" });

    const user = await User.findOne({});
    if (!user) {
      const newUser = new User({ master_password_hash });
      await newUser.save();
      return res.json({ verified: true, isFirstTime: true });
    }

    const verified = user.master_password_hash === master_password_hash;
    res.json({ verified, isFirstTime: false });
  } catch (error) {
    console.error("Error verifying master password:", error);
    res.status(500).json({ error: "Failed to verify master password" });
  }
});

// Get system info
app.get("/api/info", async (req, res) => {
  try {
    const fileCount = await File.countDocuments();
    const lockedCount = await File.countDocuments({ is_locked: true });
    const user = await User.findOne({});
    res.json({
      file_count: fileCount,
      locked_count: lockedCount,
      has_master: !!user,
      encryption: "XChaCha20-Poly1305",
      kdf: "Argon2id",
    });
  } catch (error) {
    console.error("Error getting system info:", error);
    res.status(500).json({ error: "Failed to get system info" });
  }
});

// Files API
app.get("/api/files", async (req, res) => {
  try {
    const includeWrappers = req.query.include_wrappers === "true";
    const files = await File.find({}, includeWrappers
      ? {
          file_id: 1,
          title: 1,
          created_at: 1,
          updated_at: 1,
          is_locked: 1,
          "file_key_wrappers.role": 1,
          "file_key_wrappers.salt": 1,
          "file_key_wrappers.verifier": 1,
        }
      : {
          file_id: 1,
          title: 1,
          created_at: 1,
          updated_at: 1,
          is_locked: 1,
        });

    const fileList = files.map((file) => ({
      file_id: file.file_id,
      title: file.title,
      created_at: file.created_at,
      updated_at: file.updated_at,
      is_locked: file.is_locked,
      password_count: file.file_key_wrappers?.length || 0,
      ...(includeWrappers && file.file_key_wrappers
        ? {
            file_key_wrappers: file.file_key_wrappers.map((w) => ({
              role: w.role,
              salt: w.salt,
              verifier: w.verifier,
            })),
          }
        : {}),
    }));

    res.json({ files: fileList });
  } catch (error) {
    console.error("Error fetching files:", error);
    res.status(500).json({ error: "Failed to fetch files" });
  }
});

// Get file by ID
app.get("/api/files/:id", async (req, res) => {
  try {
    const file = await File.findOne({ file_id: req.params.id });
    if (!file) return res.status(404).json({ error: "File not found" });
    res.json(file);
  } catch (error) {
    console.error("Error fetching file:", error);
    res.status(500).json({ error: "Failed to fetch file" });
  }
});

// Create new file
app.post("/api/files", async (req, res) => {
  try {
    const fileData = req.body;
    if (!fileData.file_id || !fileData.ciphertext || !fileData.file_key_wrappers)
      return res.status(400).json({ error: "Invalid file structure" });

    const exists = await File.findOne({ file_id: fileData.file_id });
    if (exists) return res.status(409).json({ error: "File already exists" });

    const file = new File(fileData);
    await file.save();

    console.log(`✅ Created file: ${file.file_id}`);
    res.status(201).json({ success: true, file_id: file.file_id });
  } catch (error) {
    console.error("Error creating file:", error);
    res.status(500).json({ error: "Failed to create file" });
  }
});

// Update file
app.put("/api/files/:id", async (req, res) => {
  try {
    const fileId = req.params.id;
    const updatedFile = req.body;

    const existingFile = await File.findOne({ file_id: fileId });
    if (!existingFile) return res.status(404).json({ error: "File not found" });

    const file = await File.findOneAndUpdate({ file_id: fileId }, updatedFile, { new: true });
    res.json({ success: true });
  } catch (error) {
    console.error("Error updating file:", error);
    res.status(500).json({ error: "Failed to update file" });
  }
});

// Delete file
app.delete("/api/files/:id", async (req, res) => {
  try {
    const file = await File.findOneAndDelete({ file_id: req.params.id });
    if (!file) return res.status(404).json({ error: "File not found" });
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting file:", error);
    res.status(500).json({ error: "Failed to delete file" });
  }
});

// ✅ Serve Frontend Build (React)
const distPath = path.join(__dirname, "../dist");
app.use(express.static(distPath));

// Serve React app for all non-API routes
app.get("*", (req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Server error:", err);
  res.status(500).json({ error: "Internal server error" });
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
