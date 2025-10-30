import React, { useState } from 'react';
import { X, Plus, Trash2, Key, Shield, Eye, Edit3, Copy, Check } from 'lucide-react';
import { getRoleColor, getRoleDisplayName, validatePassword, getStrengthColor, copyToClipboard } from '../lib/utils';

export default function ShareModal({ file, onClose, onAddPassword, onRemovePassword, onTogglePublicEdit, currentUserRole }) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('editor');
  const [loading, setLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);

  const passwordValidation = validatePassword(newPassword);

  const handleAddPassword = async () => {
    if (!passwordValidation.valid) return;
    
    setLoading(true);
    try {
      await onAddPassword(newPassword, newRole);
      setNewPassword('');
      setShowAddForm(false);
    } catch (error) {
      console.error('Failed to add password:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPassword = async (index) => {
    const success = await copyToClipboard(`Password ${index + 1} for ${file.title}`);
    if (success) {
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    }
  };

  const getRoleIcon = (role) => {
    switch (role) {
      case 'master':
        return <Shield className="w-4 h-4" />;
      case 'editor':
        return <Edit3 className="w-4 h-4" />;
      case 'readonly':
        return <Eye className="w-4 h-4" />;
      default:
        return <Key className="w-4 h-4" />;
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Manage Access</h2>
            <p className="text-sm text-gray-600 mt-1">{file.title}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-180px)]">
          {/* Current Passwords */}
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">
              Active Passwords ({file.file_key_wrappers.length})
            </h3>
            <div className="space-y-3">
              {file.file_key_wrappers.map((wrapper, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200"
                >
                  <div className="flex items-center space-x-3">
                    <div className={`p-2 rounded-lg ${getRoleColor(wrapper.role)}`}>
                      {getRoleIcon(wrapper.role)}
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-medium text-gray-900">
                          Password {index + 1}
                        </span>
                        <span className={`badge ${getRoleColor(wrapper.role)}`}>
                          {getRoleDisplayName(wrapper.role)}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        {wrapper.role === 'master' && 'Full access + permission management'}
                        {wrapper.role === 'editor' && 'Can read and edit content'}
                        {wrapper.role === 'readonly' && 'Can only view content'}
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    {wrapper.role !== 'master' && (
                      <button
                        onClick={() => onRemovePassword(wrapper.verifier)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Remove password"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Public edit toggle - only visible to master role */}
          {currentUserRole === 'master' && (
            <div className="mt-4 mb-4 p-4 border border-gray-200 rounded-lg bg-white">
              <label className="flex items-center space-x-3">
                <input
                  type="checkbox"
                  checked={!!file.public_edit}
                  onChange={(e) => onTogglePublicEdit && onTogglePublicEdit(e.target.checked)}
                />
                <div>
                  <div className="font-medium">Allow editing for everyone</div>
                  <div className="text-xs text-gray-500">When enabled, any user who can decrypt this file may edit it, regardless of their wrapper role.</div>
                </div>
              </label>
            </div>
          )}

          {/* Add Password Form */}
          {!showAddForm ? (
            <button
              onClick={() => setShowAddForm(true)}
              className="btn-primary w-full flex items-center justify-center space-x-2"
            >
              <Plus className="w-5 h-5" />
              <span>Add New Password</span>
            </button>
          ) : (
            <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
              <h4 className="font-semibold text-gray-900 mb-4">Add New Password</h4>
              
              <div className="space-y-4">
                {/* Password Input */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Password
                  </label>
                  <input
                    type="text"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="input"
                    placeholder="Enter a strong password"
                    autoFocus
                  />
                  
                  {/* Password Strength */}
                  {newPassword && (
                    <div className="mt-2">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-gray-600">Strength</span>
                        <span className="font-medium capitalize">{passwordValidation.strength}</span>
                      </div>
                      <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${getStrengthColor(
                            passwordValidation.strength
                          )}`}
                          style={{
                            width:
                              passwordValidation.strength === 'weak'
                                ? '33%'
                                : passwordValidation.strength === 'medium'
                                ? '66%'
                                : '100%',
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Role Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Access Level
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setNewRole('editor')}
                      className={`p-3 border-2 rounded-lg text-left transition-all ${
                        newRole === 'editor'
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center space-x-2 mb-1">
                        <Edit3 className="w-4 h-4 text-blue-600" />
                        <span className="font-medium">Editor</span>
                      </div>
                      <p className="text-xs text-gray-600">Read & write access</p>
                    </button>
                    
                    <button
                      onClick={() => setNewRole('readonly')}
                      className={`p-3 border-2 rounded-lg text-left transition-all ${
                        newRole === 'readonly'
                          ? 'border-gray-500 bg-gray-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center space-x-2 mb-1">
                        <Eye className="w-4 h-4 text-gray-600" />
                        <span className="font-medium">Read Only</span>
                      </div>
                      <p className="text-xs text-gray-600">View only access</p>
                    </button>
                  </div>
                </div>

                {/* Buttons */}
                <div className="flex items-center space-x-3">
                  <button
                    onClick={handleAddPassword}
                    disabled={!passwordValidation.valid || loading}
                    className="btn-primary flex-1"
                  >
                    {loading ? 'Adding...' : 'Add Password'}
                  </button>
                  <button
                    onClick={() => {
                      setShowAddForm(false);
                      setNewPassword('');
                    }}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Info */}
          <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm text-blue-800">
              <strong>💡 Tip:</strong> Each password provides independent access to this file. Share different passwords with different people to control their access level.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
