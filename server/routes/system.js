// /api/data/system: settings, backup and restore.
const express = require('express');
const SystemSettings = require('../models/SystemSettings');
const { requireAdmin, requireFeature } = require('../middleware/auth');
const { BackupError, collectBackup, restoreBackup } = require('../services/backup');

const router = express.Router();

// The mail password can be written but never read back.
const publicSettings = (settings) => {
  const { smtp = {}, ...rest } = settings.toObject();
  const { password, ...mail } = smtp;
  return { ...rest, smtp: { ...mail, passwordSet: Boolean(password) } };
};

router.get('/system/config', requireFeature('systemSettings'), async (req, res) => {
  try {
    let settings = await SystemSettings.findOne();
    if (!settings) {
      settings = new SystemSettings();
      await settings.save();
    }
    res.json(publicSettings(settings));
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.put('/system/config', requireFeature('systemSettings'), async (req, res) => {
  try {
    let settings = await SystemSettings.findOne();
    if (!settings) {
      settings = new SystemSettings();
    }
    
    // Update fields conditionally
    if (req.body.smtp) {
      const { passwordSet, password, ...mail } = req.body.smtp;
      // An empty password means "keep the one already stored".
      settings.smtp = { ...settings.toObject().smtp, ...mail, ...(password ? { password } : {}) };
    }
    if (req.body.dataRetention) {
      settings.dataRetention = { ...settings.dataRetention, ...req.body.dataRetention };
    }
    if (req.body.scanPreferences) {
      settings.scanPreferences = { ...settings.scanPreferences, ...req.body.scanPreferences };
    }
    
    await settings.save();
    res.json(publicSettings(settings));
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.get('/system/export', requireAdmin, async (req, res) => {
  try {
    res.json(await collectBackup());
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/system/import', requireAdmin, async (req, res) => {
  try {
    const restored = await restoreBackup(req.body);
    res.json({ message: 'Database imported successfully.', restored });
  } catch (error) {
    if (error instanceof BackupError) return res.status(400).json({ error: error.message });
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

module.exports = router;
