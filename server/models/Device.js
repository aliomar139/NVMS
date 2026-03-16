const mongoose = require('mongoose');

const deviceSchema = new mongoose.Schema({
  ip_address: { type: String, required: true },
  mac_address: { type: String },
  hostname: { type: String },
  operating_system: { type: String },
  status: { type: String, required: true },
  last_seen: { type: Date },
  created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Device', deviceSchema);
