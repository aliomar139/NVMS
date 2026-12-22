const mongoose = require('mongoose');

const deviceSchema = new mongoose.Schema({
  ip_address:   { type: String, required: true },
  mac_address:  { type: String },
  hostname:     { type: String },
  operating_system: { type: String },
  status:       { type: String, required: true },
  device_type:  { type: String, default: 'Unknown' },
  open_ports:   { type: Array, default: [] }, // Populated by port scan: [{ port, protocol, service, state }]
  owner:        { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  last_seen:    { type: Date },
  created_at:   { type: Date, default: Date.now }
});

deviceSchema.index({ owner: 1, ip_address: 1 });

module.exports = mongoose.model('Device', deviceSchema);

