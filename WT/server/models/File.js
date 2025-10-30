import mongoose from 'mongoose';

const fileSchema = new mongoose.Schema({
  file_id: {
    type: String,
    required: true,
    unique: true
  },
  title: {
    type: String,
    default: 'Untitled'
  },
  ciphertext: {
    type: String,
    required: true
  },
  nonce: {
    type: String,
    required: true
  },
  file_key_wrappers: [{
    role: {
      type: String,
      required: true,
      enum: ['master', 'editor', 'readonly']
    },
    enc_file_key: {
      type: String,
      required: true
    },
    wrap_nonce: {
      type: String,
      required: true
    },
    salt: {
      type: String,
      required: true
    },
    verifier: {
      type: String,
      required: true
    },
    kdf: {
      type: String,
      required: true
    },
    kdf_params: {
      type: Object,
      required: true
    }
  }],
  public_edit: {
    type: Boolean,
    default: false
  },
  is_locked: {
    type: Boolean,
    default: false
  },
  audit: [{
    action: {
      type: String,
      required: true
    },
    timestamp: {
      type: Date,
      required: true
    },
    role: String
  }],
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
});

// Update the updated_at timestamp before saving
fileSchema.pre('save', function(next) {
  this.updated_at = new Date();
  next();
});

const File = mongoose.model('File', fileSchema);

export default File;