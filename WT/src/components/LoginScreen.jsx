import React, { useState } from 'react';
import { Lock, Eye, EyeOff, Shield, Key } from 'lucide-react';
import { validatePassword, getStrengthColor } from '../lib/utils';

export default function LoginScreen({ onUnlock, isFirstTime }) {
  const [password, setPassword] = useState('');
  const [masterPassword, setMasterPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showMasterPassword, setShowMasterPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const passwordValidation = validatePassword(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    
    if (!password) {
      setError('Please enter a password');
      return;
    }
    
    setLoading(true);
    
    try {
      if (onUnlock.current) {
        await onUnlock.current(password, masterPassword);
      } else {
        await onUnlock(password, masterPassword);
      }
    } catch (err) {
      setError('Wrong password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-purple-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8 animate-slide-in">
          <div className="inline-flex items-center justify-center w-24 h-24 bg-gradient-to-br from-primary-500 to-purple-600 rounded-3xl shadow-2xl mb-6 transform hover:scale-105 transition-transform">
            <Shield className="w-12 h-12 text-white" />
          </div>
          <h1 className="text-5xl font-bold bg-gradient-to-r from-primary-600 to-purple-600 bg-clip-text text-transparent mb-3">
            Secure Pad
          </h1>
          <p className="text-gray-600 text-lg">
            {isFirstTime ? '✨ Create your password to get started' : '🔐 Welcome back! Enter your password'}
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 p-8 animate-slide-in backdrop-blur-sm" style={{ animationDelay: '0.1s' }}>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* User Password Input */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                User Password (Required)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Key className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input pl-10 pr-10"
                  placeholder={isFirstTime ? 'Create a user password' : 'Enter user password'}
                  autoFocus
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center"
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5 text-gray-400 hover:text-gray-600" />
                  ) : (
                    <Eye className="h-5 w-5 text-gray-400 hover:text-gray-600" />
                  )}
                </button>
              </div>
              {/* Password Strength Indicator for User Password */}
              {isFirstTime && password && (
                <div className="mt-2">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-gray-600">User password strength</span>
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
            
            {/* Master Password Input */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center justify-between">
                <span>Owner/Master Password</span>
                <span className="text-xs text-gray-500">(Required for managing locked notes)</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Shield className="h-5 w-5 text-primary-400" />
                </div>
                <input
                  type={showMasterPassword ? 'text' : 'password'}
                  value={masterPassword}
                  onChange={(e) => setMasterPassword(e.target.value)}
                  className="input pl-10 pr-10"
                  placeholder={isFirstTime ? 'Create master password (optional)' : 'Enter master password (optional)'}
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowMasterPassword(!showMasterPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center"
                  tabIndex={-1}
                >
                  {showMasterPassword ? (
                    <EyeOff className="h-5 w-5 text-gray-400 hover:text-gray-600" />
                  ) : (
                    <Eye className="h-5 w-5 text-gray-400 hover:text-gray-600" />
                  )}
                </button>
              </div>
              
              {/* Password Strength Indicator */}
              {isFirstTime && password && (
                <div className="mt-2">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-gray-600">Password strength</span>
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

            {/* Error Message */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full flex items-center justify-center space-x-2"
            >
              {loading ? (
                <>
                  <div className="spinner w-5 h-5 border-2" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <Lock className="w-5 h-5" />
                  <span>{isFirstTime ? 'Create & Unlock' : 'Unlock'}</span>
                </>
              )}
            </button>
          </form>

          {/* Info */}
          {isFirstTime && (
            <div className="mt-6 p-4 bg-gradient-to-r from-yellow-50 to-orange-50 border border-yellow-200 rounded-xl">
              <p className="text-sm text-yellow-900">
                <strong>⚠️ Important:</strong> Remember your password - it cannot be recovered!
              </p>
            </div>
          )}
        </div>

        {/* Features */}
        <div className="mt-8 grid grid-cols-3 gap-4 text-center animate-slide-in" style={{ animationDelay: '0.2s' }}>
          <div className="p-4 bg-white/50 rounded-xl backdrop-blur-sm">
            <div className="text-3xl mb-2">🔐</div>
            <p className="text-xs font-medium text-gray-700">End-to-End Encrypted</p>
          </div>
          <div className="p-4 bg-white/50 rounded-xl backdrop-blur-sm">
            <div className="text-3xl mb-2">⚡</div>
            <p className="text-xs font-medium text-gray-700">Lightning Fast</p>
          </div>
          <div className="p-4 bg-white/50 rounded-xl backdrop-blur-sm">
            <div className="text-3xl mb-2">🛡️</div>
            <p className="text-xs font-medium text-gray-700">Zero-Knowledge</p>
          </div>
        </div>
      </div>
    </div>
  );
}
