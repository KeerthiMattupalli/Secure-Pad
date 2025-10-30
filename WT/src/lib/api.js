/**
 * API Client
 *
 * Handles all communication with the backend server
 * All data sent to server is encrypted - server never sees plaintext
 */

const API_BASE = '/api';

/**
 * Generic API request handler
 */
async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;

  const config = {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  };

  try {
    const response = await fetch(url, config);

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Request failed' }));
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('API request failed:', error);
    throw error;
  }
}

/**
 * Get all files (encrypted) with optional wrapper metadata
 */
export async function getAllFiles(options = {}) {
  const endpoint = options.includeWrappers ? `/files?include_wrappers=true` : '/files';
  return apiRequest(endpoint);
}

/**
 * Get a specific file by ID
 */
export async function getFile(fileId) {
  return apiRequest(`/files/${fileId}`);
}

/**
 * Create a new encrypted file
 */
export async function createFile(encryptedFile) {
  return apiRequest('/files', {
    method: 'POST',
    body: JSON.stringify(encryptedFile),
  });
}

/**
 * Update an existing file
 */
export async function updateFile(fileId, encryptedFile) {
  return apiRequest(`/files/${fileId}`, {
    method: 'PUT',
    body: JSON.stringify(encryptedFile),
  });
}

/**
 * Delete a file
 */
export async function deleteFile(fileId) {
  return apiRequest(`/files/${fileId}`, {
    method: 'DELETE',
  });
}

/**
 * Get system info
 */
export async function getSystemInfo() {
  return apiRequest('/info');
}

/**
 * Health check
 */
export async function healthCheck() {
  return apiRequest('/health');
}

/**
 * Verify master password
 */
export async function verifyMasterPassword(masterPasswordHash) {
  return apiRequest('/verify-master', {
    method: 'POST',
    body: JSON.stringify({ master_password_hash: masterPasswordHash }),
  });
}
