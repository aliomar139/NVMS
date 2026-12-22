// /api/data/policies, and how well devices follow them.
const express = require('express');
const Device = require('../models/Device');
const Vulnerability = require('../models/Vulnerability');
const Policy = require('../models/Policy');
const { isBlockingPolicy, policyMatchesPort } = require('../../src/shared/policyRules');
const { requireAdmin } = require('../middleware/auth');
const { scopedDeviceQuery } = require('../services/access');
const { applyPolicyToExistingDevices, removePolicyFindings } = require('../services/policyReconcile');

const router = express.Router();

router.get('/policies', async (req, res) => {
  try {
    const policies = await Policy.find();
    res.json(policies);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/policies', requireAdmin, async (req, res) => {
  try {
    const { port, protocol } = req.body;
    const existingPolicy = await Policy.findOne({ port, protocol });
    if (existingPolicy) {
      return res.status(400).json({ error: 'A policy with this exact port and protocol already exists.' });
    }
    
    // Assign the policy ID server-side so it's authoritative and collision-free,
    // rather than trusting a client-generated random value.
    const existingIds = await Policy.find({}, 'policy_id').lean();
    let maxSeq = 0;
    for (const p of existingIds) {
      const m = /(\d+)\s*$/.exec(p.policy_id || '');
      if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
    }
    const generatedId = `#POL-${String(maxSeq + 1).padStart(3, '0')}`;

    const newPolicy = new Policy({
      ...req.body,
      policy_id: generatedId,
      last_action: 'Added',
      last_modified_at: new Date(),
      last_modified: undefined // discard any client-supplied legacy string
    });
    await newPolicy.save();
    await applyPolicyToExistingDevices(newPolicy);
    res.status(201).json(newPolicy);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.put('/policies/:id', requireAdmin, async (req, res) => {
  try {
    const oldPolicy = await Policy.findById(req.params.id);
    if (!oldPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }

    const { port, protocol } = req.body;
    const existingPolicy = await Policy.findOne({ 
      port, 
      protocol, 
      _id: { $ne: req.params.id } 
    });
    if (existingPolicy) {
      return res.status(400).json({ error: 'A policy with this exact port and protocol already exists.' });
    }

    const updatedPolicy = await Policy.findByIdAndUpdate(
      req.params.id,
      { ...req.body, last_action: 'Modified', last_modified_at: new Date() },
      { returnDocument: 'after' }
    );
    if (!updatedPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }

    await removePolicyFindings(oldPolicy);
    await applyPolicyToExistingDevices(updatedPolicy);

    res.json(updatedPolicy);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.delete('/policies/:id', requireAdmin, async (req, res) => {
  try {
    const deletedPolicy = await Policy.findByIdAndDelete(req.params.id);
    if (!deletedPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }

    // Since the policy is deleted, remove any policy violations associated with it.
    await removePolicyFindings(deletedPolicy);

    res.json({ message: 'Policy deleted successfully.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Bulk delete all policies (also removes all policy-violation vulnerabilities)
router.delete('/policies', requireAdmin, async (req, res) => {
  try {
    await Policy.deleteMany({});
    await Vulnerability.deleteMany({ cve_id: { $regex: /^POLICY-/ } });
    res.json({ message: 'All policies deleted successfully.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.get('/dashboard/compliance', async (req, res) => {
  try {
    const devices = await Device.find(await scopedDeviceQuery(req.user));
    const policies = await Policy.find();
    
    let compliantDevices = 0;
    let nonCompliantDevices = 0;
    const violations = []; // one entry per non-compliant device, with reasons

    devices.forEach(device => {
      const reasons = [];

      // Collect every policy this device breaks (so the UI can explain "why").
      for (const policy of policies) {
        if (isBlockingPolicy(policy)) {
          // Policy says the port MUST be closed — an open match is a violation.
          const match = (device.open_ports || []).find(portInfo => policyMatchesPort(policy, portInfo));
          if (match) {
            reasons.push({
              policyId: policy.policy_id,
              port: match.port,
              protocol: match.protocol || policy.protocol,
              detail: `Port ${match.port} is open but policy requires it ${policy.status}`
            });
          }
        } else if (/^Open$/i.test(policy.status || '')) {
          // Policy says the port MUST be open — only penalise devices we actually scanned.
          const hasOpenPort = (device.open_ports || []).some(portInfo => policyMatchesPort(policy, portInfo));
          if (!hasOpenPort && (device.open_ports || []).length > 0) {
            reasons.push({
              policyId: policy.policy_id,
              port: policy.port,
              protocol: policy.protocol,
              detail: `Port ${policy.port} should be open per policy but was not detected`
            });
          }
        }
      }

      if (reasons.length === 0) {
        compliantDevices++;
      } else {
        nonCompliantDevices++;
        violations.push({
          deviceId: device._id,
          ip: device.ip_address,
          hostname: device.hostname || null,
          reasons
        });
      }
    });

    const totalDevices = devices.length;
    let complianceScore = 100;
    if (totalDevices > 0) {
       complianceScore = Math.round((compliantDevices / totalDevices) * 100);
    }

    res.json({
      score: complianceScore,
      totalDevices,
      compliantDevices,
      nonCompliantDevices,
      activePolicies: policies.length,
      violations
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

module.exports = router;
