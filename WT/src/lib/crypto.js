/**
 * Secure Pad - Cryptography Module
 * 
 * This module provides all cryptographic operations for the application:
 * - Password-based key derivation (Argon2id)
 * - File encryption/decryption (XChaCha20-Poly1305)
 * - Key wrapping and unwrapping
 * - Secure random generation
 * 
 * All operations are performed client-side. The server never sees plaintext or passwords.
 */

import { xchacha20poly1305 } from '@noble/ciphers/chacha';
import { randomBytes } from '@noble/ciphers/webcrypto';
import { argon2id } from '@noble/hashes/argon2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes, utf8ToBytes, bytesToUtf8 } from '@noble/hashes/utils';

// Argon2id parameters (balanced for speed and security)
const ARGON2_PARAMS = {
  m: 16384,      // 16 MB memory (faster)
  t: 2,          // 2 iterations (faster)
  p: 1,          // parallelism
};

const KEY_LENGTH = 32;  // 256 bits
const NONCE_LENGTH = 24; // XChaCha20 nonce

/**
 * Generate cryptographically secure random bytes
 */
export function generateRandomBytes(length) {
  return randomBytes(length);
}

/**
 * Generate a random salt for key derivation
 */
export function generateSalt() {
  return generateRandomBytes(32);
}

/**
 * Generate a random encryption key
 */
export function generateKey() {
  return generateRandomBytes(KEY_LENGTH);
}

/**
 * Generate a random nonce for XChaCha20
 */
export function generateNonce() {
  return generateRandomBytes(NONCE_LENGTH);
}

/**
 * Derive a key from a password using Argon2id
 * 
 * @param {string} password - User password
 * @param {Uint8Array} salt - Unique salt
 * @returns {Uint8Array} - Derived key (256 bits)
 */
export function deriveKey(password, salt) {
  const passwordBytes = utf8ToBytes(password);
  
  return argon2id(passwordBytes, salt, {
    m: ARGON2_PARAMS.m,
    t: ARGON2_PARAMS.t,
    p: ARGON2_PARAMS.p,
    dkLen: KEY_LENGTH,
  });
}

/**
 * Create a verifier for password authentication
 * Hash the derived key to create a verifier that can be stored
 * 
 * @param {Uint8Array} derivedKey - Key derived from password
 * @returns {string} - Hex-encoded verifier
 */
export function createVerifier(derivedKey) {
  const verifier = sha256(derivedKey);
  return bytesToHex(verifier);
}

/**
 * Verify a password against a stored verifier
 * 
 * @param {string} password - Password to verify
 * @param {string} saltHex - Hex-encoded salt
 * @param {string} verifierHex - Hex-encoded verifier
 * @returns {Object} - { valid: boolean, derivedKey: Uint8Array|null }
 */
/**
 * Verify a password against a stored verifier
 *
 * @param {string} password - Password to verify
 * @param {string} saltBase64 - Base64-encoded salt
 * @param {string} verifierHex - Hex-encoded verifier
 * @returns {Object} - { valid: boolean, derivedKey: Uint8Array|null }
 */
export function verifyPassword(password, saltBase64, verifierHex) {
  try {
    // Salt is stored as base64 in file structures; decode accordingly
    const salt = base64ToBytes(saltBase64);
    const derivedKey = deriveKey(password, salt);
    const computedVerifier = createVerifier(derivedKey);

    const valid = computedVerifier === verifierHex;

    return {
      valid,
      derivedKey: valid ? derivedKey : null,
    };
  } catch (error) {
    console.error('Password verification error:', error);
    return { valid: false, derivedKey: null };
  }
}

/**
 * Encrypt data using XChaCha20-Poly1305
 * 
 * @param {Uint8Array} plaintext - Data to encrypt
 * @param {Uint8Array} key - Encryption key (256 bits)
 * @param {Uint8Array} nonce - Nonce (192 bits)
 * @param {Uint8Array} associatedData - Optional authenticated data (not encrypted)
 * @returns {Uint8Array} - Ciphertext with authentication tag
 */
export function encrypt(plaintext, key, nonce, associatedData = new Uint8Array(0)) {
  const cipher = xchacha20poly1305(key, nonce, associatedData);
  return cipher.encrypt(plaintext);
}

/**
 * Decrypt data using XChaCha20-Poly1305
 * 
 * @param {Uint8Array} ciphertext - Encrypted data with auth tag
 * @param {Uint8Array} key - Decryption key (256 bits)
 * @param {Uint8Array} nonce - Nonce (192 bits)
 * @param {Uint8Array} associatedData - Optional authenticated data
 * @returns {Uint8Array} - Decrypted plaintext
 * @throws {Error} - If authentication fails or decryption fails
 */
export function decrypt(ciphertext, key, nonce, associatedData = new Uint8Array(0)) {
  const cipher = xchacha20poly1305(key, nonce, associatedData);
  return cipher.decrypt(ciphertext);
}

/**
 * Encrypt text content
 * 
 * @param {string} text - Plaintext string
 * @param {Uint8Array} key - Encryption key
 * @param {Uint8Array} nonce - Nonce
 * @returns {string} - Base64-encoded ciphertext
 */
export function encryptText(text, key, nonce) {
  const plaintext = utf8ToBytes(text);
  const ciphertext = encrypt(plaintext, key, nonce);
  return bytesToBase64(ciphertext);
}

/**
 * Decrypt text content
 * 
 * @param {string} ciphertextBase64 - Base64-encoded ciphertext
 * @param {Uint8Array} key - Decryption key
 * @param {Uint8Array} nonce - Nonce
 * @returns {string} - Decrypted text
 */
export function decryptText(ciphertextBase64, key, nonce) {
  const ciphertext = base64ToBytes(ciphertextBase64);
  const plaintext = decrypt(ciphertext, key, nonce);
  return bytesToUtf8(plaintext);
}

/**
 * Wrap (encrypt) a file key with a password-derived key
 * This allows multiple passwords to unlock the same file
 * 
 * @param {Uint8Array} fileKey - The file's encryption key
 * @param {Uint8Array} passwordKey - Key derived from password
 * @returns {Object} - { encryptedKey: string, nonce: string }
 */
export function wrapKey(fileKey, passwordKey) {
  const nonce = generateNonce();
  const encryptedKey = encrypt(fileKey, passwordKey, nonce);
  
  return {
    encryptedKey: bytesToBase64(encryptedKey),
    nonce: bytesToBase64(nonce),
  };
}

/**
 * Unwrap (decrypt) a file key using a password-derived key
 * 
 * @param {string} encryptedKeyBase64 - Base64-encoded wrapped key
 * @param {Uint8Array} passwordKey - Key derived from password
 * @param {string} nonceBase64 - Base64-encoded nonce
 * @returns {Uint8Array} - Decrypted file key
 */
export function unwrapKey(encryptedKeyBase64, passwordKey, nonceBase64) {
  const encryptedKey = base64ToBytes(encryptedKeyBase64);
  const nonce = base64ToBytes(nonceBase64);
  return decrypt(encryptedKey, passwordKey, nonce);
}

// Base64 encoding/decoding utilities
export function bytesToBase64(bytes) {
  const binString = Array.from(bytes, (byte) => String.fromCodePoint(byte)).join('');
  return btoa(binString);
}

export function base64ToBytes(base64) {
  const binString = atob(base64);
  return Uint8Array.from(binString, (char) => char.codePointAt(0));
}

/**
 * Securely compare two byte arrays in constant time
 * Prevents timing attacks
 */
export function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a[i] ^ b[i];
  }
  return result === 0;
}

/**
 * Export utilities for external use
 */
export const utils = {
  bytesToHex,
  hexToBytes,
  bytesToBase64,
  base64ToBytes,
  utf8ToBytes,
  bytesToUtf8,
};
