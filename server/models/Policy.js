const mongoose = require('mongoose');

const policySchema = new mongoose.Schema({
  policy_id: { type: String, required: true },
  port: { type: Number, required: true },
  protocol: { type: String, required: true },
  status: { type: String, required: true },
  violation_risk_level: { type: String, default: 'High', enum: ['Critical', 'High', 'Medium', 'Low'] },
  last_modified: { type: String, required: true },
  created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Policy', policySchema);
