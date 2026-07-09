const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password_hash: { type: String, required: true },
  role: { type: String, required: true, enum: ['admin', 'analyst', 'user'], default: 'user' },
  notificationPreferences: {
    emailNotificationsEnabled: { type: Boolean, default: true },
    emailOnSuccess: { type: Boolean, default: true },
    emailOnFailure: { type: Boolean, default: true },
    emailOnCriticalVuln: { type: Boolean, default: true }
  },
  previous_session_at: { type: Date },
  last_session_at: { type: Date },
  environment_setup_required: { type: Boolean, default: false },
  environment_setup_completed: { type: Boolean, default: false },
  environment_setup_completed_at: { type: Date },
  created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', userSchema);
