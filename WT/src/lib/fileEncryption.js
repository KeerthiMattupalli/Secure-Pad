/**
 * File Encryption Engine
 * 
 * Handles encryption/decryption of files with multi-password support
 * Each file has a unique encryption key that can be wrapped by multiple passwords
 */

import { v4 as uuidv4 } from 'uuid';
import {
  generateKey,
  generateNonce,
  generateSalt,
  deriveKey,
  createVerifier,
  encryptText,
  decryptText,
  wrapKey,
  unwrapKey,
  utils,
} from './crypto.js';

const ENCRYPTION_ALGO = 'xchacha20-poly1305';
const KDF_ALGO = 'argon2id';
const KDF_PARAMS = {
  memory: 16384,
  time: 2,
  parallelism: 1,
};

/**
 * Create a new encrypted file
 * 
 * @param {string} content - Plaintext content
 * @param {string} password - Password to protect the file
 * @param {string} role - Access role ('master', 'editor', 'readonly')
 * @param {string} title - File title (optional)
 * @returns {Object} - Encrypted file structure
 */
export function createEncryptedFile(content, password, role = 'master', title = 'Untitled') {
  // Generate unique file key
  const fileKey = generateKey();
  
  // Generate nonce for content encryption
  const contentNonce = generateNonce();
  
  // Encrypt the content with the file key
  const ciphertext = encryptText(content, fileKey, contentNonce);
  
  // Generate salt for password derivation
  const passwordSalt = generateSalt();
  
  // Derive key from password
  const passwordKey = deriveKey(password, passwordSalt);
  
  // Wrap the file key with the password-derived key
  const { encryptedKey, nonce: wrapNonce } = wrapKey(fileKey, passwordKey);
  
  // Create verifier for password authentication
  const verifier = createVerifier(passwordKey);
  
  // Build file structure
  const fileId = uuidv4();
  const timestamp = new Date().toISOString();
  
  return {
    file_id: fileId,
    title,
    public_edit: false,
    enc_algo: ENCRYPTION_ALGO,
    file_key_wrappers: [
      {
        role,
        enc_file_key: encryptedKey,
        wrap_nonce: wrapNonce,
        salt: utils.bytesToBase64(passwordSalt),
        verifier,
        kdf: KDF_ALGO,
        kdf_params: KDF_PARAMS,
      },
    ],
    nonce: utils.bytesToBase64(contentNonce),
    ciphertext,
    created_at: timestamp,
    updated_at: timestamp,
    audit: [
      {
        action: 'created',
        timestamp,
        role,
      },
    ],
  };
}

/**
 * Decrypt a file using a password
 * 
 * @param {Object} encryptedFile - Encrypted file structure
 * @param {string} password - Password to decrypt
 * @returns {Object} - { success: boolean, content: string, role: string, fileKey: Uint8Array }
 */
export function decryptFile(encryptedFile, password) {
  if (!encryptedFile || !password) {
    return {
      success: false,
      error: 'Missing file or password',
    };
  }

  if (!encryptedFile.file_key_wrappers || encryptedFile.file_key_wrappers.length === 0) {
    return {
      success: false,
      error: 'No key wrappers found',
    };
  }

  try {
    // Try each key wrapper to find one that matches the password
    for (const wrapper of encryptedFile.file_key_wrappers) {
      try {
        const salt = utils.base64ToBytes(wrapper.salt);
        const passwordKey = deriveKey(password, salt);
        const computedVerifier = createVerifier(passwordKey);
        
        // Check if password matches this wrapper
        if (computedVerifier !== wrapper.verifier) {
          continue;
        }
        
        // Unwrap the file key
        const fileKey = unwrapKey(
          wrapper.enc_file_key,
          passwordKey,
          wrapper.wrap_nonce
        );
        
        // Decrypt the content
        const contentNonce = utils.base64ToBytes(encryptedFile.nonce);
        const content = decryptText(encryptedFile.ciphertext, fileKey, contentNonce);
        
        return {
          success: true,
          content,
          role: wrapper.role,
          fileKey,
          title: encryptedFile.title || 'Untitled',
        };
      } catch (err) {
        // This wrapper didn't work, try next one
        continue;
      }
    }
    
    return {
      success: false,
      error: 'Invalid password or corrupted file',
    };
  } catch (error) {
    return {
      success: false,
      error: error.message || 'Decryption failed',
    };
  }
}

/**
 * Update encrypted file content
 * 
 * @param {Object} encryptedFile - Existing encrypted file
 * @param {string} newContent - New plaintext content
 * @param {Uint8Array} fileKey - File encryption key
 * @param {string} role - User's role
 * @returns {Object} - Updated encrypted file
 */
export function updateFileContent(encryptedFile, newContent, fileKey, role) {
  // Generate new nonce for security
  const contentNonce = generateNonce();
  
  // Encrypt new content
  const ciphertext = encryptText(newContent, fileKey, contentNonce);
  
  const timestamp = new Date().toISOString();
  
  return {
    ...encryptedFile,
    // preserve public_edit flag if present
    public_edit: encryptedFile.public_edit || false,
    nonce: utils.bytesToBase64(contentNonce),
    ciphertext,
    updated_at: timestamp,
    audit: [
      ...encryptedFile.audit,
      {
        action: 'updated',
        timestamp,
        role,
      },
    ],
  };
}

/**
 * Add a new password to access an existing file
 * 
 * @param {Object} encryptedFile - Existing encrypted file
 * @param {Uint8Array} fileKey - File encryption key (from master password)
 * @param {string} newPassword - New password to add
 * @param {string} role - Role for the new password
 * @returns {Object} - Updated encrypted file
 */
export function addPasswordAccess(encryptedFile, fileKey, newPassword, role) {
  // Generate salt for new password
  const passwordSalt = generateSalt();
  
  // Derive key from new password
  const passwordKey = deriveKey(newPassword, passwordSalt);
  
  // Wrap the file key with the new password
  const { encryptedKey, nonce: wrapNonce } = wrapKey(fileKey, passwordKey);
  
  // Create verifier
  const verifier = createVerifier(passwordKey);
  
  // Add new wrapper
  const timestamp = new Date().toISOString();
  
  return {
    ...encryptedFile,
    // preserve public_edit flag
    public_edit: encryptedFile.public_edit || false,
    file_key_wrappers: [
      ...encryptedFile.file_key_wrappers,
      {
        role,
        enc_file_key: encryptedKey,
        wrap_nonce: wrapNonce,
        salt: utils.bytesToBase64(passwordSalt),
        verifier,
        kdf: KDF_ALGO,
        kdf_params: KDF_PARAMS,
      },
    ],
    updated_at: timestamp,
    audit: [
      ...encryptedFile.audit,
      {
        action: 'password_added',
        timestamp,
        role,
      },
    ],
  };
}

/**
 * Remove a password from file access
 * 
 * @param {Object} encryptedFile - Existing encrypted file
 * @param {string} verifierToRemove - Verifier of password to remove
 * @returns {Object} - Updated encrypted file
 */
export function removePasswordAccess(encryptedFile, verifierToRemove) {
  const timestamp = new Date().toISOString();
  
  return {
    ...encryptedFile,
    // preserve public_edit flag
    public_edit: encryptedFile.public_edit || false,
    file_key_wrappers: encryptedFile.file_key_wrappers.filter(
      (wrapper) => wrapper.verifier !== verifierToRemove
    ),
    updated_at: timestamp,
    audit: [
      ...encryptedFile.audit,
      {
        action: 'password_removed',
        timestamp,
      },
    ],
  };
}

/**
 * Change file title
 * 
 * @param {Object} encryptedFile - Existing encrypted file
 * @param {string} newTitle - New title
 * @param {string} role - User's role
 * @returns {Object} - Updated encrypted file
 */
export function updateFileTitle(encryptedFile, newTitle, role) {
  const timestamp = new Date().toISOString();
  
  return {
    ...encryptedFile,
    // preserve public_edit flag
    public_edit: encryptedFile.public_edit || false,
    title: newTitle,
    updated_at: timestamp,
    audit: [
      ...encryptedFile.audit,
      {
        action: 'title_updated',
        timestamp,
        role,
      },
    ],
  };
}

/**
 * Get file metadata without decrypting content
 * 
 * @param {Object} encryptedFile - Encrypted file
 * @returns {Object} - Metadata
 */
export function getFileMetadata(encryptedFile) {
  return {
    file_id: encryptedFile.file_id,
    title: encryptedFile.title,
    created_at: encryptedFile.created_at,
    updated_at: encryptedFile.updated_at,
    password_count: encryptedFile.file_key_wrappers.length,
    roles: encryptedFile.file_key_wrappers.map((w) => w.role),
  };
}

/**
 * Validate file structure
 * 
 * @param {Object} file - File to validate
 * @returns {boolean} - True if valid
 */
export function validateFileStructure(file) {
  return (
    file &&
    file.file_id &&
    file.enc_algo === ENCRYPTION_ALGO &&
    Array.isArray(file.file_key_wrappers) &&
    file.file_key_wrappers.length > 0 &&
    file.nonce &&
    file.ciphertext
  );
}
