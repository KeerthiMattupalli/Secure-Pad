# 🔐 Secure Pad

An advanced encrypted note editor with multi-password access, role-based permissions, and client-side encryption.

## 🌟 Features

- **Multi-Password Access**: Different passwords unlock different files with specific permissions
- **Client-Side Encryption**: All encryption/decryption happens in the browser - server never sees plaintext
- **Role-Based Permissions**: Master, Editor, and Read-Only access levels
- **XChaCha20-Poly1305 Encryption**: Industry-standard authenticated encryption
- **Argon2id Key Derivation**: Memory-hard password hashing resistant to GPU attacks
- **Encrypted Sharing**: Share files with others using separate passwords
- **Audit Logging**: Track all file access and modifications
- **Zero-Knowledge Architecture**: Server stores only encrypted data

## 🚀 Quick Start

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

This starts both the backend server (port 3001) and frontend dev server (port 5173).

### Production Build

```bash
npm run build
npm run preview
```

## 🏗️ Architecture

### Client-Side Encryption Flow

1. **Password Entry** → Argon2id KDF → Derived Key (256-bit)
2. **File Creation** → Random File Key (256-bit) → Encrypt with XChaCha20-Poly1305
3. **Key Wrapping** → File Key encrypted with Password-Derived Key
4. **Storage** → Only encrypted data sent to server

### Multi-Password System

- Each file has a unique random encryption key
- File keys are "wrapped" (encrypted) by password-derived keys
- One password can unlock multiple files
- One file can be unlocked by multiple passwords (with different roles)

### Permission Levels

- **Master**: Full access + permission management + create/delete files
- **Editor**: Read and write access to assigned files
- **Read-Only**: View-only access to assigned files

## 🔒 Security Features

- **No Password Storage**: Only key verifiers stored (derived key hashes)
- **Salt Per Password**: Unique salt for each password prevents rainbow tables
- **Memory-Hard KDF**: Argon2id with 64MB memory requirement
- **Authenticated Encryption**: XChaCha20-Poly1305 prevents tampering
- **Client-Side Only**: Server is blind to plaintext and passwords

## 📁 Project Structure

```
secure-pad/
├── src/
│   ├── components/     # React components
│   ├── lib/           # Crypto utilities
│   ├── hooks/         # Custom React hooks
│   └── App.jsx        # Main application
├── server/
│   ├── index.js       # Express server
│   └── storage.js     # Encrypted file storage
└── public/            # Static assets
```

## 🛡️ Threat Model

**Protected Against:**
- Server compromise (encrypted data only)
- Network interception (HTTPS + encrypted payloads)
- Rainbow table attacks (salted Argon2id)
- Brute force (memory-hard KDF)
- Data tampering (authenticated encryption)

**Not Protected Against:**
- Client-side malware/keyloggers
- Weak passwords
- Physical access to unlocked session
- Browser vulnerabilities

## 📝 Usage

1. **First Time**: Enter a master password to initialize
2. **Create Note**: Click "New Note" and start typing
3. **Add Password**: Share access by creating additional passwords with specific permissions
4. **Open with Password**: Use any authorized password to access your notes

## 🔧 Technologies

- **Frontend**: React, Vite, TailwindCSS, Lucide Icons
- **Backend**: Node.js, Express
- **Crypto**: @noble/ciphers, @noble/hashes (audited libraries)
- **Storage**: JSON file-based (easily adaptable to database)

## ⚠️ Important Notes

- **Passwords are NOT recoverable** - if you forget all passwords, data is permanently lost
- **Backup your data** - export encrypted files regularly
- **Use strong passwords** - minimum 12 characters recommended
- **HTTPS required** - never use over unencrypted connections in production

## 📄 License

MIT License - Use at your own risk. No warranty provided.
