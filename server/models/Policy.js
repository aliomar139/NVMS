const mongoose = require('mongoose');

const policySchema = new mongoose.Schema({
  policy_id: { type: String, required: true },
  port: { type: Number, required: true },
  protocol: { type: String, required: true },
  status: { type: String, required: true },
  violation_risk_level: { type: String, default: 'High', enum: ['Critical', 'High', 'Medium', 'Low'] },
  last_action: { type: String, enum: ['Added', 'Modified'], default: 'Added' },
  last_modified_at: { type: Date, default: Date.now },
  last_modified: { type: String }, // legacy free-text; retained for older records
  created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Policy', policySchema);
