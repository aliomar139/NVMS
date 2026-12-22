// /api/data/reports (shift reports).
const express = require('express');
const ShiftReport = require('../models/ShiftReport');
const { canViewAllData, getRole, getUserId } = require('../../src/shared/rbac');
const { getRequestUser, canAccessScan } = require('../services/access');
const forbidden = require('../utils/forbidden');

const router = express.Router();

router.get('/reports', async (req, res) => {
  try {
    const userId = getUserId(req.user);
    const role = getRole(req.user);
    const reportQuery = canViewAllData(req.user)
      ? {}
      : role === 'analyst'
        ? { $or: [{ officerId: userId }, { review: true }] }
        : { officerId: userId };

    const reports = await ShiftReport.find(reportQuery)
      .populate('officerId', 'name email role')
      .populate('linkedScans', 'scan_type scan_profile target status started_at')
      .sort({ createdAt: -1 });
    res.json(reports);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/reports', async (req, res) => {
  try {
    const { shiftDateTime, activityLog, review, linkedScans, linkedAlerts, attachments } = req.body;
    const currentUser = await getRequestUser(req);

    if (!currentUser || !shiftDateTime || !activityLog) {
      return res.status(400).json({ error: 'Name, Date, and Activity Log are required.' });
    }

    const safeLinkedScans = Array.isArray(linkedScans) ? linkedScans : [];
    if (!canViewAllData(req.user)) {
      const allowed = await Promise.all(safeLinkedScans.map(scanId => canAccessScan(req.user, scanId)));
      if (allowed.some(value => !value)) {
        return forbidden(res, 'Reports can only link scans in your permitted scope.');
      }
    }

    // Guard attachment size — files are stored inline as base64, so cap them to
    // keep documents reasonable and stay under the JSON body limit.
    const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file
    let safeAttachments = [];
    if (Array.isArray(attachments)) {
      for (const a of attachments) {
        if (!a || !a.filename || !a.dataBase64) continue;
        if (typeof a.size === 'number' && a.size > MAX_FILE_BYTES) {
          return res.status(400).json({ error: `Attachment "${a.filename}" exceeds the 5 MB limit.` });
        }
        safeAttachments.push({
          filename: a.filename,
          mimetype: a.mimetype || 'application/octet-stream',
          size: a.size,
          dataBase64: a.dataBase64
        });
      }
    }

    const newReport = new ShiftReport({
      officerId: currentUser._id,
      officerName: currentUser.name,
      shiftDateTime,
      activityLog,
      review,
      linkedScans: safeLinkedScans,
      linkedAlerts,
      attachments: safeAttachments
    });

    await newReport.save();
    res.status(201).json(newReport);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

module.exports = router;
