import React, { useState, useEffect } from 'react';
import { Save, Download, Share2, Trash2, Eye, Edit3, History } from 'lucide-react';
import { downloadFile, formatTimestamp } from '../lib/utils';

export default function Editor({ file, content, onSave, onDelete, onShare, onToggleLock, role, onClose }) {
  const [editedContent, setEditedContent] = useState(content);
  const [title, setTitle] = useState(file?.title || 'Untitled');
  const [hasChanges, setHasChanges] = useState(false);
  const [showAudit, setShowAudit] = useState(false);
  const [saving, setSaving] = useState(false);

  const isReadOnly = role === 'readonly';
  const canManage = role === 'master';
  // If file is locked, only master can edit
  const isLocked = file?.is_locked === true;
  // If file allows public edits, override readonly behavior, but respect lock
  const isPublicEditable = file?.public_edit === true && !isLocked;
  // If file is locked, only master can edit
  // If file is not locked:
  //   - If public edit is enabled, anyone can edit
  //   - Otherwise, respect the original readonly status
  const effectiveIsReadOnly = isLocked ? (role !== 'master') : (isPublicEditable ? false : isReadOnly);

  useEffect(() => {
    setEditedContent(content);
    setTitle(file?.title || 'Untitled');
    setHasChanges(false);
  }, [file, content]);

  useEffect(() => {
    setHasChanges(editedContent !== content || title !== (file?.title || 'Untitled'));
  }, [editedContent, title, content, file]);

  const handleSave = async () => {
  if (!hasChanges || effectiveIsReadOnly) return;
    
    setSaving(true);
    try {
      await onSave(editedContent, title);
      setHasChanges(false);
    } catch (error) {
      console.error('Save failed:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = () => {
    const filename = `${title.replace(/[^a-z0-9]/gi, '_')}.txt`;
    downloadFile(editedContent, filename);
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      handleSave();
    }
  };

  if (!file) {
    return (
      <div className="flex items-center justify-center h-full text-gray-400">
        <div className="text-center">
          <Edit3 className="w-16 h-16 mx-auto mb-4" />
          <p className="text-lg font-medium">Select a file to view</p>
          <p className="text-sm">or create a new one</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b border-gray-200 p-4 bg-white">
        <div className="flex items-center justify-between mb-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isReadOnly}
            className="text-2xl font-bold text-gray-900 bg-transparent border-none focus:outline-none focus:ring-0 flex-1"
            placeholder="Untitled"
          />
          {hasChanges && !isReadOnly && (
            <span className="text-sm text-yellow-600 font-medium">• Unsaved</span>
          )}
        </div>
        
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {effectiveIsReadOnly ? (
              <span className="badge bg-gray-100 text-gray-800 border-gray-200">
                <Eye className="w-3 h-3 mr-1" />
                Read Only
              </span>
            ) : (
              <span className="badge bg-blue-100 text-blue-800 border-blue-200">
                <Edit3 className="w-3 h-3 mr-1" />
                Editing
              </span>
            )}
            <span className="text-xs text-gray-500">
              {file.password_count} password{file.password_count !== 1 ? 's' : ''}
            </span>
          </div>
          
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setShowAudit(!showAudit)}
              className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              title="View audit log"
            >
              <History className="w-5 h-5" />
            </button>
            
            <button
              onClick={handleDownload}
              className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              title="Download"
            >
              <Download className="w-5 h-5" />
            </button>
            
            {canManage && (
              <>
                <button
                  onClick={onShare}
                  className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                  title="Share & manage passwords"
                >
                  <Share2 className="w-5 h-5" />
                </button>
                
                <button
                  onClick={() => onToggleLock && onToggleLock(!isLocked)}
                  className={`p-2 ${
                    isLocked 
                      ? 'text-yellow-600 hover:bg-yellow-50' 
                      : role !== 'master'
                        ? 'text-gray-400 cursor-not-allowed'
                        : 'text-gray-600 hover:bg-gray-100'
                  } rounded-lg transition-colors`}
                  title={
                    role !== 'master'
                      ? 'Only master users can lock/unlock notes'
                      : isLocked
                        ? 'Unlock note (only master can edit)'
                        : 'Lock note (only master can edit)'
                  }
                  disabled={role !== 'master'}
                >
                  {isLocked ? (
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                      <path d="M7 11V7a5 5 0 0110 0v4"/>
                    </svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                      <path d="M7 11V7a5 5 0 0110 0v4"/>
                      <line x1="12" y1="14" x2="12" y2="18"/>
                    </svg>
                  )}
                </button>
                
                <button
                  onClick={onDelete}
                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  title="Delete file"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </>
            )}
            
            {!isReadOnly && (
              <button
                onClick={handleSave}
                disabled={!hasChanges || saving}
                className="btn-primary flex items-center space-x-2"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Audit Log */}
      {showAudit && file.audit && (
        <div className="border-b border-gray-200 bg-gray-50 p-4">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Audit Log</h3>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {file.audit.slice().reverse().map((entry, idx) => (
              <div key={idx} className="text-xs text-gray-600">
                <span className="font-medium">{entry.action}</span>
                {entry.role && <span className="text-gray-400"> ({entry.role})</span>}
                <span className="text-gray-400"> - {formatTimestamp(entry.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Editor */}
      <div className="flex-1 overflow-hidden">
        <div className="relative w-full h-full">
          {isLocked && role !== 'master' && (
            <div className="absolute top-0 left-0 right-0 bg-yellow-50 border-b border-yellow-200 p-3 flex items-center justify-between">
              <div className="flex items-center space-x-2 text-yellow-800">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                  <path d="M7 11V7a5 5 0 0110 0v4"/>
                </svg>
                <span>This note is locked and can only be edited by the master user</span>
              </div>
            </div>
          )}
          <textarea
            value={editedContent}
            onChange={(e) => setEditedContent(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={effectiveIsReadOnly}
            className={`w-full h-full p-6 text-gray-900 bg-white resize-none focus:outline-none font-mono text-sm leading-relaxed ${
              isLocked && role !== 'master' ? 'pt-20' : ''
            }`}
            placeholder={effectiveIsReadOnly ? 
              (isLocked ? 'This note is locked and can only be edited by the master user' : 'This note is read-only') 
              : 'Start typing your encrypted note...'}
            spellCheck={false}
          />
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-gray-200 px-6 py-3 bg-gray-50 text-xs text-gray-500">
        <div className="flex items-center justify-between">
          <span>
            {editedContent.length} characters • {editedContent.split(/\s+/).filter(Boolean).length} words
          </span>
          <span>
            {isReadOnly ? '🔒 Read-only mode' : '💾 Ctrl+S to save'}
          </span>
        </div>
      </div>
    </div>
  );
}
