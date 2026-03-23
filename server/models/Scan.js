const mongoose = require('mongoose');

const scanSchema = new mongoose.Schema({
  scan_type: { type: String, required: true },
  target: { type: String, required: true },
  scan_profile: { type: String, required: true },
  triggered_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  triggered_by_email: { type: String },
  started_at: { type: Date },
  ended_at: { type: Date },
  duration_seconds: { type: Number },
  status: { type: String, required: true },
  scheduled_at: { type: Date }, // Stores when the scan is supposed to run
  devices: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Device' }], // Replaces scan_devices junction table
  progress: { type: Number, default: 0 },
  result_summary: { type: String },
  error_message: { type: String },
  live_logs: [{ type: String }]
});

module.exports = mongoose.model('Scan', scanSchema);
