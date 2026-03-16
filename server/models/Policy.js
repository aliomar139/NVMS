const mongoose = require('mongoose');

const policySchema = new mongoose.Schema({
  policy_id: { type: String, required: true },
  port: { type: Number, required: true },
  protocol: { type: String, required: true },
  status: { type: String, required: true },
  last_modified: { type: String, required: true },
  created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Policy', policySchema);
