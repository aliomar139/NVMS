// /api/data/vulnerabilities (called findings in the app).
const express = require('express');
const Vulnerability = require('../models/Vulnerability');
const { canViewAllData } = require('../../src/shared/rbac');
const { scopedVulnerabilityQuery, canAccessVulnerability } = require('../services/access');
const forbidden = require('../utils/forbidden');

const router = express.Router();

router.get('/vulnerabilities', async (req, res) => {
  try {
    const vulns = await Vulnerability.find(await scopedVulnerabilityQuery(req.user))
      .populate('device_id')
      .populate('scan_id')
      .populate('policy_id');
    res.json(vulns);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.delete('/vulnerabilities', async (req, res) => {
  try {
    const result = await Vulnerability.deleteMany(await scopedVulnerabilityQuery(req.user));
    res.json({
      message: canViewAllData(req.user)
        ? 'All findings deleted successfully.'
        : 'Your findings deleted successfully.',
      deletedCount: result.deletedCount || 0
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.patch('/vulnerabilities/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    if (!['Open', 'Solved'].includes(status)) {
      return res.status(400).json({ error: 'Status must be Open or Solved.' });
    }

    const existing = await Vulnerability.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Vulnerability not found.' });
    if (!await canAccessVulnerability(req.user, existing)) {
      return forbidden(res, 'You can only update findings in your permitted scope.');
    }

    const vuln = await Vulnerability.findByIdAndUpdate(
      req.params.id,
      { status, last_seen: new Date() },
      { returnDocument: 'after' }
    ).populate('device_id').populate('scan_id').populate('policy_id');

    if (!vuln) return res.status(404).json({ error: 'Vulnerability not found.' });
    res.json(vuln);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

module.exports = router;
