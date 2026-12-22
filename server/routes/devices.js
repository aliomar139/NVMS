// /api/data/devices
const express = require('express');
const Device = require('../models/Device');
const Scan = require('../models/Scan');
const Vulnerability = require('../models/Vulnerability');
const { canViewAllData, getUserId } = require('../../src/shared/rbac');
const { requireFeature } = require('../middleware/auth');
const { scopedDeviceQuery, canAccessDevice } = require('../services/access');
const forbidden = require('../utils/forbidden');

const router = express.Router();

router.get('/devices', async (req, res) => {
  try {
    const devices = await Device.find(await scopedDeviceQuery(req.user));
    res.json(devices);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.delete('/devices/:id', requireFeature('deviceMutation'), async (req, res) => {
  try {
    const deleted = await Device.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Device not found.' });
    await Vulnerability.deleteMany({ device_id: deleted._id });
    res.json({ message: 'Device deleted successfully.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.patch('/devices/:id', async (req, res) => {
  try {
    const { open_ports } = req.body;
    if (!Array.isArray(open_ports)) {
      return res.status(400).json({ error: 'open_ports must be an array.' });
    }
    const allowed = await canAccessDevice(req.user, req.params.id);
    if (!allowed) {
      return forbidden(res, 'You can only update ports for devices in your permitted scope.');
    }
    const updated = await Device.findByIdAndUpdate(
      req.params.id,
      { open_ports },
      { returnDocument: 'after' }
    );
    if (!updated) return res.status(404).json({ error: 'Device not found.' });
    res.json(updated);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Bulk delete devices. Admin wipes global inventory; other roles clear their account scope.
router.delete('/devices', async (req, res) => {
  try {
    if (canViewAllData(req.user)) {
      await Device.deleteMany({});
      await Vulnerability.deleteMany({});
      await Scan.deleteMany({});
      return res.json({ message: 'All devices deleted successfully.' });
    }

    const userId = getUserId(req.user);
    const scanIds = await Scan.distinct('_id', { triggered_by: userId });
    const [deviceResult, vulnResult, scanResult] = await Promise.all([
      Device.deleteMany({ owner: userId }),
      Vulnerability.deleteMany({
        $or: [
          { owner: userId },
          { scan_id: { $in: scanIds } }
        ]
      }),
      Scan.deleteMany({ triggered_by: userId })
    ]);

    res.json({
      message: 'Your devices, scans, and related findings deleted successfully.',
      deletedDevices: deviceResult.deletedCount || 0,
      deletedScans: scanResult.deletedCount || 0,
      deletedFindings: vulnResult.deletedCount || 0
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

module.exports = router;
