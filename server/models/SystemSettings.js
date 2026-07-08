const mongoose = require('mongoose');

const systemSettingsSchema = new mongoose.Schema({
  // Since this is a global config, we'll typically only have one document.
  // We can enforce a singleton pattern by ensuring a specific _id or just querying findOne.
  
  smtp: {
    host: { type: String, default: '' },
    port: { type: Number, default: 587 },
    secure: { type: Boolean, default: false },
    user: { type: String, default: '' },
    password: { type: String, default: '' },
    enabled: { type: Boolean, default: false }
  },
  
  general: {
    systemName: { type: String, default: 'CyberGuard Enterprise' },
    organizationName: { type: String, default: 'Academic University' }
  },

  dataRetention: {
    // 0 means never delete. Otherwise, number of days.
    scanHistoryDays: { type: Number, default: 0 }
  },

  scanPreferences: {
    defaultScanType: { type: String, default: 'Quick' },
    targetRange: { type: String, default: '192.168.0.0/24' },
    timeout: { type: Number, default: 30 },
    maxConcurrentScans: { type: Number, default: 5 }
  },
  
  updated_at: { type: Date, default: Date.now }
});

// Middleware to automatically update the 'updated_at' field
systemSettingsSchema.pre('save', function(next) {
  this.updated_at = Date.now();
  next();
});

module.exports = mongoose.model('SystemSettings', systemSettingsSchema);
