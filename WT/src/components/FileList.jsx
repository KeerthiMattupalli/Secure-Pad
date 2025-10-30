import React from 'react';
import { FileText, Lock, Clock, Users } from 'lucide-react';
import { formatDate, getRoleColor, getRoleDisplayName } from '../lib/utils';

export default function FileList({ files, selectedFile, onSelectFile, userRole }) {
  console.log('📋 FileList received:', files?.length || 0, 'files');
  
  if (!files || files.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
        <FileText className="w-16 h-16 mb-4" />
        <p className="text-lg font-medium">No files yet</p>
        <p className="text-sm">Create your first encrypted note</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-gray-200">
        <h2 className="text-lg font-semibold text-gray-900">Your Notes</h2>
        <p className="text-sm text-gray-500">{files.length} encrypted files</p>
      </div>
      
      <div className="flex-1 overflow-y-auto">
        {files.map((file) => (
          <button
            key={file.file_id}
            onClick={() => onSelectFile(file)}
            className={`w-full text-left p-4 border-b border-gray-200 hover:bg-gray-50 transition-colors ${
              selectedFile?.file_id === file.file_id ? 'bg-primary-50 border-l-4 border-l-primary-600' : ''
            }`}
          >
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center space-x-2 flex-1 min-w-0">
                {file.is_locked ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-yellow-600 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                    <path d="M7 11V7a5 5 0 0110 0v4"/>
                  </svg>
                ) : (
                  <Lock className="w-4 h-4 text-gray-400 flex-shrink-0" />
                )}
                <h3 className="font-medium text-gray-900 truncate">
                  {file.title || 'Untitled'}
                </h3>
              </div>
              {file.role && (
                <span className={`badge ${getRoleColor(file.role)} ml-2 flex-shrink-0`}>
                  {getRoleDisplayName(file.role)}
                </span>
              )}
            </div>
            
            <div className="flex items-center space-x-4 text-xs text-gray-500">
              <div className="flex items-center space-x-1">
                <Clock className="w-3 h-3" />
                <span>{formatDate(file.updated_at || file.created_at)}</span>
              </div>
              {file.password_count > 1 && (
                <div className="flex items-center space-x-1">
                  <Users className="w-3 h-3" />
                  <span>{file.password_count} passwords</span>
                </div>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
