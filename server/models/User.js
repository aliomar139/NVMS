const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password_hash: { type: String, required: true },
  role: { type: String, required: true },
  notificationPreferences: {
    emailNotificationsEnabled: { type: Boolean, default: true },
    emailOnSuccess: { type: Boolean, default: true },
    emailOnFailure: { type: Boolean, default: true },
    emailOnCriticalVuln: { type: Boolean, default: true }
  },
  created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', userSchema);
