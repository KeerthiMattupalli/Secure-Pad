import React, { useState, useEffect } from 'react';
import { Plus, LogOut, Shield, Info } from 'lucide-react';
import LoginScreen from './components/LoginScreen';
import FileList from './components/FileList';
import Editor from './components/Editor';
import ShareModal from './components/ShareModal';
import {
  createEncryptedFile,
  decryptFile,
  updateFileContent,
  addPasswordAccess,
  removePasswordAccess,
  updateFileTitle,
} from './lib/fileEncryption';
import { getAllFiles, getFile, createFile, updateFile, deleteFile, getSystemInfo } from './lib/api';
import { verifyPassword } from './lib/crypto';

export default function App() {
  const onUnlock = React.useRef(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isFirstTime, setIsFirstTime] = useState(false);
  const [currentPassword, setCurrentPassword] = useState(null);
  const [currentPasswordKey, setCurrentPasswordKey] = useState(null);
  const [isMasterUser, setIsMasterUser] = useState(false);
  
  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedFileContent, setSelectedFileContent] = useState('');
  const [selectedFileRole, setSelectedFileRole] = useState('');
  const [selectedFileKey, setSelectedFileKey] = useState(null);
  
  const [showShareModal, setShowShareModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [systemInfo, setSystemInfo] = useState(null);
  const [showLockedFiles, setShowLockedFiles] = useState(false);

  // Load files on mount
  useEffect(() => {
    loadSystemInfo();
    checkFirstTime();
  }, []);

  // Load files after unlock
  useEffect(() => {
    if (isUnlocked && currentPassword) {
      loadFiles();
    }
  }, [isUnlocked, currentPassword]);

  // Subscribe to server-sent events for real-time updates
  useEffect(() => {
    if (!isUnlocked) return;

    let es;
    try {
      es = new EventSource('/api/stream');

      es.addEventListener('file-created', (e) => {
        const data = JSON.parse(e.data || '{}');
        console.log('SSE file-created', data);
        loadFiles();
      });

      es.addEventListener('file-updated', (e) => {
        const data = JSON.parse(e.data || '{}');
        console.log('SSE file-updated', data);
        // if the currently selected file was updated, refetch it
        if (selectedFile && data.file_id === selectedFile.file_id) {
          getFile(data.file_id).then((full) => {
            try {
              const result = decryptFile(full, currentPassword);
              if (result.success) {
                setSelectedFile(full);
                setSelectedFileContent(result.content);
                setSelectedFileRole(result.role);
                setSelectedFileKey(result.fileKey);
              } else {
                // lost access
                setSelectedFile(null);
                setSelectedFileContent('');
                setSelectedFileRole('');
                setSelectedFileKey(null);
              }
            } catch (err) {
              console.error('Failed to handle updated file SSE:', err);
            }
          }).catch(() => loadFiles());
        } else {
          loadFiles();
        }
      });

      es.addEventListener('file-deleted', (e) => {
        const data = JSON.parse(e.data || '{}');
        console.log('SSE file-deleted', data);
        if (selectedFile && data.file_id === selectedFile.file_id) {
          setSelectedFile(null);
          setSelectedFileContent('');
          setSelectedFileRole('');
          setSelectedFileKey(null);
        }
        loadFiles();
      });

      es.onerror = (err) => {
        console.error('SSE error', err);
        es.close();
      };
    } catch (err) {
      console.warn('EventSource not available in this environment', err);
    }

    return () => {
      if (es) es.close();
    };
  }, [isUnlocked, currentPassword, selectedFile]);

  const loadSystemInfo = async () => {
    try {
      const info = await getSystemInfo();
      setSystemInfo(info);
    } catch (error) {
      console.error('Failed to load system info:', error);
    }
  };

  const checkFirstTime = async () => {
    try {
      const { files } = await getAllFiles();
      setIsFirstTime(files.length === 0);
    } catch (error) {
      console.error('Failed to check first time:', error);
      setIsFirstTime(true);
    } finally {
      setLoading(false);
    }
  };

  const loadFiles = async () => {
    try {
  // Request wrapper metadata so we can check which files this password unlocks without fetching ciphertext
  const { files: metas } = await getAllFiles({ includeWrappers: true });
      console.log('📂 Loaded metadata for', metas.length, 'files');

      const visible = [];

      for (const meta of metas) {
        try {
          const wrappers = meta.file_key_wrappers || [];
          let matched = false;
          let matchedRole = null;
          
          // Check if current user can decrypt the file
          for (const wrapper of wrappers) {
            try {
              const { valid } = verifyPassword(currentPassword, wrapper.salt, wrapper.verifier);
              if (valid) {
                matched = true;
                matchedRole = wrapper.role;
                break;
              }
            } catch (e) {
              continue;
            }
          }

          // Decide whether to show the file based on locked status and filters
          const isLocked = meta.is_locked === true;
          
          if (showLockedFiles) {
            // When showing locked files, only show locked files that user can access
            if (isLocked && matched) {
              visible.push({
                ...meta,
                role: matchedRole,
                canDecrypt: true,
              });
            }
          } else {
            // When showing all files, show any file user can access
            if (matched) {
              visible.push({
                ...meta,
                role: matchedRole,
                canDecrypt: true,
              });
            }
          }
        } catch (err) {
          console.error('Error checking wrappers for file', meta.file_id, err);
        }
      }

      console.log('📋 Showing', visible.length, 'files after filtering by password');
      setFiles(visible);
    } catch (error) {
      console.error('Failed to load files:', error);
    }
  };

  const handleUnlock = async (userPassword, masterPassword) => {
    try {
      // Always require user password
      if (!userPassword) {
        alert('User password is required');
        return;
      }

      if (masterPassword) {
        // If master password is provided, verify it
        const masterHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(masterPassword))
          .then(hash => Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join(''));
        
        const { verified, isFirstTime: isFirstMaster } = await verifyMasterPassword(masterHash);
        
        if (verified) {
          // Set both passwords - master password for locked files, user password for regular access
          setCurrentPassword(userPassword);
          setIsMasterUser(true); // Add this state variable for tracking master status
          setIsUnlocked(true);
          return;
        } else {
          alert('Invalid master password');
          return;
        }
      }
      
      // If only user password provided, proceed with regular access
      setCurrentPassword(userPassword);
      setIsMasterUser(false);
      setIsUnlocked(true);
    } catch (error) {
      console.error('Failed to verify passwords:', error);
      alert('Failed to verify passwords. Please try again.');
    }
  };

  const handleCreateFile = async () => {
    try {
      console.log('➕ Creating new file...');
      // Set role based on user type - master for master users, editor for regular users
      const role = isMasterUser ? 'master' : 'editor';
      const newFile = createEncryptedFile(
        '',
        currentPassword,
        role,
        'Untitled Note'
      );
      
      console.log(`💾 Saving to server with role: ${role}...`);
      await createFile(newFile);
      console.log('✅ File created, reloading list...');
      await loadFiles();
      
      // Select the new file
      const result = decryptFile(newFile, currentPassword);
      if (result.success) {
        console.log('📝 Opening new file in editor');
        setSelectedFile(newFile);
        setSelectedFileContent(result.content);
        setSelectedFileRole(role); // Use the determined role
        setSelectedFileKey(result.fileKey);
      }
    } catch (error) {
      console.error('❌ Failed to create file:', error);
      alert('Failed to create file: ' + error.message);
    }
  };

  const handleSelectFile = async (file) => {
    try {
      console.log('📂 Opening file:', file.title);
      // Ensure we have the full encrypted payload (metadata list only returns small fields)
      let toOpen = file;
      if (!file.ciphertext || !file.file_key_wrappers) {
        const full = await getFile(file.file_id).catch(() => null);
        if (!full) {
          alert('Failed to fetch file data from server.');
          return;
        }
        toOpen = full;
      }

      const result = decryptFile(toOpen, currentPassword);

      if (!result.success) {
        alert('Cannot decrypt this file. Wrong password.');
        return;
      }

      console.log('✅ File opened successfully');
      
      // Determine the effective role and permissions
      const effectiveRole = isMasterUser ? 'master' : result.role;
      
      // If file is locked and user is not master, force read-only
      const isLockedAndNotMaster = toOpen.is_locked && !isMasterUser;
      const finalRole = isLockedAndNotMaster ? 'readonly' : effectiveRole;
      
      console.log(`📝 Access level: ${finalRole} (Locked: ${toOpen.is_locked}, Master: ${isMasterUser})`);
      
      // store full encrypted file as selectedFile
      setSelectedFile(toOpen);
      setSelectedFileContent(result.content);
      setSelectedFileRole(finalRole);
      setSelectedFileKey(result.fileKey);
    } catch (error) {
      console.error('❌ Failed to select file:', error);
      alert('Failed to open file: ' + error.message);
    }
  };

  const handleSaveFile = async (newContent, newTitle) => {
    if (!selectedFile || !selectedFileKey) {
      console.error('Missing file or key');
      return;
    }

    // Check if file is locked and user is not master
    if (selectedFile.is_locked && !isMasterUser) {
      alert('This file is locked and can only be modified by the master user.');
      // Reload the file to ensure we have the latest version
      await handleSelectFile(selectedFile);
      return;
    }
    
    try {
      let updatedFile = {
        ...selectedFile,
        updated_at: new Date().toISOString()
      };

      // Apply content changes
      updatedFile = updateFileContent(
        updatedFile,
        newContent,
        selectedFileKey,
        isMasterUser ? 'master' : selectedFileRole // Ensure we use correct role
      );
      
      // Apply title changes
      if (newTitle !== selectedFile.title) {
        updatedFile = updateFileTitle(
          updatedFile, 
          newTitle, 
          isMasterUser ? 'master' : selectedFileRole
        );
      }

      // Add audit entry
      updatedFile.audit = [
        ...updatedFile.audit,
        { 
          action: 'content_updated',
          timestamp: new Date().toISOString(),
          role: isMasterUser ? 'master' : selectedFileRole
        }
      ];
      
      console.log('Saving file:', updatedFile.file_id);
      try {
        await updateFile(selectedFile.file_id, updatedFile);
        console.log('File saved successfully');
        
        setSelectedFile(updatedFile);
        setSelectedFileContent(newContent);
        await loadFiles();
      } catch (error) {
        if (error.response?.data?.code === 'LOCKED_FILE') {
          alert('This file is locked and can only be modified by the master user.');
        } else if (error.response?.data?.code === 'MASTER_REQUIRED') {
          alert('Only master users can change the lock status of files.');
        } else {
          alert('Failed to save file: ' + error.message);
        }
        // Reload the file to get the latest version
        await handleSelectFile(selectedFile);
      }
    } catch (error) {
      console.error('Failed to save file:', error);
      alert('Failed to save file: ' + error.message);
      await handleSelectFile(selectedFile);
    }
  };

  const handleDeleteFile = async () => {
    if (!selectedFile) return;
    
    if (!confirm(`Delete "${selectedFile.title}"? This cannot be undone.`)) {
      return;
    }
    
    try {
      await deleteFile(selectedFile.file_id);
      setSelectedFile(null);
      setSelectedFileContent('');
      setSelectedFileRole('');
      setSelectedFileKey(null);
      await loadFiles();
    } catch (error) {
      console.error('Failed to delete file:', error);
      alert('Failed to delete file');
    }
  };

  const handleAddPassword = async (newPassword, role) => {
    if (!selectedFile || !selectedFileKey) return;
    
    try {
      const updatedFile = addPasswordAccess(
        selectedFile,
        selectedFileKey,
        newPassword,
        role
      );
      
      await updateFile(selectedFile.file_id, updatedFile);
      setSelectedFile(updatedFile);
      await loadFiles();
    } catch (error) {
      console.error('Failed to add password:', error);
      alert('Failed to add password');
    }
  };

  const handleRemovePassword = async (verifier) => {
    if (!selectedFile) return;
    
    if (!confirm('Remove this password? Users with this password will lose access.')) {
      return;
    }
    
    try {
      const updatedFile = removePasswordAccess(selectedFile, verifier);
      await updateFile(selectedFile.file_id, updatedFile);
      setSelectedFile(updatedFile);
      await loadFiles();
    } catch (error) {
      console.error('Failed to remove password:', error);
      alert('Failed to remove password');
    }
  };

  const handleTogglePublicEdit = async (enabled) => {
    if (!selectedFile) return;

    try {
      const updated = {
        ...selectedFile,
        public_edit: !!enabled,
        updated_at: new Date().toISOString(),
        audit: [
          ...selectedFile.audit,
          { action: enabled ? 'public_edit_enabled' : 'public_edit_disabled', timestamp: new Date().toISOString(), role: selectedFileRole },
        ],
      };

      await updateFile(selectedFile.file_id, updated);
      setSelectedFile(updated);
      await loadFiles();
    } catch (error) {
      console.error('Failed to toggle public edit:', error);
      alert('Failed to update file settings');
    }
  };

  const handleToggleLock = async (enabled) => {
    if (!selectedFile) return;

    // If not a master user and trying to lock/unlock, show master password prompt
    if (selectedFileRole !== 'master') {
      setIsUnlocked(false); // Show login screen
      // Store current state to restore after verification
      const currentState = {
        file: selectedFile,
        content: selectedFileContent,
        role: selectedFileRole,
        key: selectedFileKey
      };
      
      // Add handler for when master password is verified
      const originalPassword = currentPassword;
      const handleVerification = async (userPassword, masterPassword) => {
        if (!masterPassword) {
          alert('Master password is required to lock/unlock files');
          setIsUnlocked(true);
          return;
        }

        // Verify master password
        try {
          const masterHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(masterPassword))
            .then(hash => Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join(''));
          
          const { verified } = await verifyMasterPassword(masterHash);
          
          if (verified) {
            // Temporarily set as master user to perform the operation
            setIsMasterUser(true);
            setCurrentPassword(masterPassword);
            setIsUnlocked(true);
            
            // Perform the lock/unlock operation
            try {
              const updated = {
                ...selectedFile,
                is_locked: !!enabled,
                updated_at: new Date().toISOString(),
                audit: [
                  ...selectedFile.audit,
                  { 
                    action: enabled ? 'note_locked' : 'note_unlocked', 
                    timestamp: new Date().toISOString(), 
                    role: 'master'
                  },
                ],
              };

              await updateFile(selectedFile.file_id, updated);
              setSelectedFile(updated);
              await loadFiles();
              
              // Restore original state
              setIsMasterUser(false);
              setCurrentPassword(originalPassword);
              setSelectedFileContent(currentState.content);
              setSelectedFileRole(currentState.role);
              setSelectedFileKey(currentState.key);
            } catch (error) {
              alert('Failed to update file lock status: ' + error.message);
            }
          } else {
            alert('Invalid master password');
            setIsUnlocked(true);
          }
        } catch (error) {
          console.error('Failed to verify master password:', error);
          alert('Failed to verify master password');
          setIsUnlocked(true);
        }
      };

      onUnlock.current = handleVerification;
      return;
    }

    try {
      const updated = {
        ...selectedFile,
        is_locked: !!enabled,
        updated_at: new Date().toISOString(),
        audit: [
          ...selectedFile.audit,
          { 
            action: enabled ? 'note_locked' : 'note_unlocked', 
            timestamp: new Date().toISOString(), 
            role: 'master'  // Explicitly set role as master for server verification
          },
        ],
      };

      try {
        await updateFile(selectedFile.file_id, updated);
        setSelectedFile(updated);
        await loadFiles();
      } catch (error) {
        if (error.response?.data?.code === 'MASTER_REQUIRED') {
          alert('Only master users can lock or unlock files. Please login with master password.');
        } else {
          alert('Failed to update file lock status: ' + error.message);
        }
        // Refresh the file to ensure we have the latest state
        await handleSelectFile(selectedFile);
      }
    } catch (error) {
      console.error('Failed to toggle lock:', error);
      alert('Failed to update file lock status');
    }
  };

  const handleLogout = () => {
    if (confirm('Lock Secure Pad? You will need to enter your password again.')) {
      setIsUnlocked(false);
      setCurrentPassword(null);
      setCurrentPasswordKey(null);
      setIsMasterUser(false);
      setFiles([]);
      setSelectedFile(null);
      setSelectedFileContent('');
      setSelectedFileRole('');
      setSelectedFileKey(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="spinner" />
      </div>
    );
  }

    if (!isUnlocked) {
    return <LoginScreen onUnlock={onUnlock.current || handleUnlock} isFirstTime={isFirstTime} />;
  }  return (
    <div className="h-screen flex flex-col bg-gray-50">
      {/* Header */}
      <header className="bg-gradient-to-r from-white to-primary-50 border-b border-gray-200 px-6 py-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 bg-gradient-to-br from-primary-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
              <Shield className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-primary-600 to-purple-600 bg-clip-text text-transparent">Secure Pad</h1>
              <p className="text-xs text-gray-600">🔐 Your encrypted workspace</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-3">
            {systemInfo && (
              <div className="text-xs text-gray-500 hidden md:block">
                <span className="font-medium">{systemInfo.file_count}</span> files •{' '}
                <span className="font-medium">{systemInfo.encryption}</span>
              </div>
            )}
            
            <button
              onClick={handleCreateFile}
              className="btn-primary flex items-center space-x-2"
            >
              <Plus className="w-5 h-5" />
              <span className="hidden sm:inline">New Note</span>
            </button>
            <button
              onClick={() => {
                setShowLockedFiles((s) => !s);
                loadFiles();
              }}
              className={`btn-secondary flex items-center space-x-2 ${showLockedFiles ? 'bg-gray-100' : ''}`}
              title="Toggle show locked files"
            >
              <span className="hidden sm:inline">{showLockedFiles ? 'Show All Files' : 'Show Locked Files'}</span>
            </button>
            
            <button
              onClick={handleLogout}
              className="btn-secondary flex items-center space-x-2"
            >
              <LogOut className="w-5 h-5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-80 bg-white border-r border-gray-200 overflow-hidden">
          <FileList
            files={files}
            selectedFile={selectedFile}
            onSelectFile={handleSelectFile}
            userRole={selectedFileRole}
          />
        </aside>

        {/* Editor */}
        <main className="flex-1 overflow-hidden">
          <Editor
            file={selectedFile}
            content={selectedFileContent}
            onSave={handleSaveFile}
            onDelete={handleDeleteFile}
            onShare={() => setShowShareModal(true)}
            onToggleLock={handleToggleLock}
            role={selectedFileRole}
          />
        </main>
      </div>

      {/* Share Modal */}
      {showShareModal && selectedFile && (
        <ShareModal
          file={selectedFile}
          onClose={() => setShowShareModal(false)}
          onAddPassword={handleAddPassword}
          onRemovePassword={handleRemovePassword}
          onTogglePublicEdit={handleTogglePublicEdit}
          currentUserRole={selectedFileRole}
        />
      )}
    </div>
  );
}
