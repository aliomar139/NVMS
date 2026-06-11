const mongoose = require('mongoose');

const pendingUserSchema = new mongoose.Schema({
  name:          { type: String, required: true },
  email:         { type: String, required: true },
  password_hash: { type: String, required: true },
  role:          { type: String, default: 'user' },
  otp:           { type: String, required: true },
  attempts:      { type: Number, default: 0 },
  // Auto-delete after 10 minutes
  expiresAt:     { type: Date, default: () => new Date(Date.now() + 10 * 60 * 1000), index: { expires: 0 } }
});

module.exports = mongoose.model('PendingUser', pendingUserSchema);
