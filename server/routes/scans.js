// /api/data/scans: start, follow, cancel and list scans.
const express = require('express');
const Device = require('../models/Device');
const Scan = require('../models/Scan');
const Vulnerability = require('../models/Vulnerability');
const Policy = require('../models/Policy');
const { canViewAllData, getUserId, scopeQueryToUserRole } = require('../../src/shared/rbac');
const { runQuickScan, runFullDiscoveryScan, runDeepDiscoveryScan } = require('../scanners/nmapDiscovery');
const { runFullPortScan, runPortScan } = require('../scanners/nmapPorts');
const { runNucleiTargetedScan } = require('../scanners/nuclei');
const { runWebAssessmentScan } = require('../scanners/webAssessment');
const { WEB_ASSESSMENT_PROFILES } = require('../scanners/webTargets');
const {
  getRequestUser,
  ensureVisibleDeviceSelection,
  canAccessScan,
  scopedVulnerabilityQuery,
  scopedDeviceQuery,
  canAccessDevice,
} = require('../services/access');
const notifyScanUser = require('../services/notifyScanUser');
const { cancelScan, scanLimitReached } = require('../services/scanControl');
const debugLog = require('../utils/debugLog');
const forbidden = require('../utils/forbidden');
const { isValidTarget } = require('../utils/validateTarget');

const router = express.Router();

router.get('/scans', async (req, res) => {
  try {
    const scanQuery = scopeQueryToUserRole({}, req.user, 'triggered_by');
    const scans = await Scan.find(scanQuery)
      .populate('devices')
      .populate('triggered_by', 'name email role')
      .lean();

    // Attach a per-scan vulnerability count so the history "Data Summary" column
    // can show the right metric for vulnerability scans without an N+1 query.
    const counts = await Vulnerability.aggregate([
      { $match: { scan_id: { $in: scans.map(s => s._id) } } },
      { $group: { _id: '$scan_id', count: { $sum: 1 } } }
    ]);
    const countMap = new Map(counts.map(c => [String(c._id), c.count]));
    scans.forEach(s => { s.vulnerability_count = countMap.get(String(s._id)) || 0; });

    res.json(scans);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.get('/scans/linkable', async (req, res) => {
  try {
    const scanQuery = scopeQueryToUserRole({}, req.user, 'triggered_by');
    const scans = await Scan.find(scanQuery)
      .select('scan_type scan_profile target status started_at ended_at scheduled_at')
      .sort({ started_at: -1, scheduled_at: -1, ended_at: -1, _id: -1 })
      .limit(200)
      .lean();

    res.json(scans);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Start a scan asynchronously
router.post('/scans/start', async (req, res) => {
  try {
    debugLog(`POST /scans/start target=${req.body?.target} type=${req.body?.scanType}`);
    const { target, scanType, scheduledTime } = req.body;
    const currentUser = await getRequestUser(req);
    if (!target) {
      return res.status(400).json({ error: 'Target is required.' });
    }
    if (!isValidTarget(target)) {
      return res.status(400).json({ error: 'Invalid target. Use an IP, CIDR range (e.g. 192.168.1.0/24), hostname, or URL.' });
    }

    if (scanType !== 'Scheduled Scan') {
      const running = await scanLimitReached();
      if (running) {
        return res.status(409).json({ error: `${running} ${running === 1 ? 'scan is' : 'scans are'} already running, which is the most allowed at once. Wait for one to finish, or raise the limit in Settings.` });
      }
    }

    // Map each UI option to its metadata and runner
    const SCAN_MAP = {
      'Quick Scan (Ping Sweep)':     { type: 'Quick Scan (Ping Sweep)',          profile: 'Ping Sweep (-sn)',          runner: runQuickScan },
      'Full Discovery Scan':         { type: 'Full Discovery Scan',              profile: 'Multi-Pass Enhanced',       runner: runFullDiscoveryScan },
      'Full Scan (Ports & OS)':      { type: 'Full Scan (Ports & OS)',           profile: 'Service Version + OS (-sV -O)', runner: runFullPortScan },
      'Deep Discovery (Aggressive)': { type: 'Deep Discovery (Aggressive)',      profile: 'Aggressive (-A)',           runner: runDeepDiscoveryScan },
    };

    const isScheduled = scanType === 'Scheduled Scan';
    if (isScheduled && Number.isNaN(new Date(scheduledTime || '').getTime())) {
      return res.status(400).json({ error: 'Choose a date and time for the scan.' });
    }
    const effectiveScanType = isScheduled ? 'Full Discovery Scan' : scanType; // Default scheduled scan to Full Discovery
    const config = SCAN_MAP[effectiveScanType] || SCAN_MAP['Quick Scan (Ping Sweep)'];
    
    const initialStatus = isScheduled ? 'Scheduled' : 'Pending';

    const newScan = new Scan({
      scan_type:    effectiveScanType,
      target:       target,
      scan_profile: config.profile,
      triggered_by: req.user.id,
      triggered_by_email: currentUser?.email || null,
      status:       initialStatus,
      progress:     0,
      scheduled_at: isScheduled && scheduledTime ? new Date(scheduledTime) : null,
      started_at:   isScheduled ? null : new Date()
    });

    await newScan.save();

    if (!isScheduled) {
      // Fire and forget — response returns immediately while scan runs in background
      config.runner(newScan._id, target);
    }

    res.status(201).json({
      message: isScheduled ? 'Scan scheduled successfully' : 'Scan started successfully',
      scanId: newScan._id
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Start a Vulnerability Target scan asynchronously
router.post('/scans/nuclei/start', async (req, res) => {
  try {
    debugLog(`POST /scans/nuclei/start target=${req.body?.target} type=${req.body?.scanType}`);
    const { target, scanType, intensity, selectedDeviceIds } = req.body;
    const currentUser = await getRequestUser(req);
    
    if (!selectedDeviceIds || selectedDeviceIds.length === 0) {
      return res.status(400).json({ error: 'Selected devices are required for targeted vulnerability scans.' });
    }
    if (!await ensureVisibleDeviceSelection(req.user, selectedDeviceIds)) {
      return forbidden(res, 'Selected devices are outside your permitted scope.');
    }

    const running = await scanLimitReached();
    if (running) {
      return res.status(409).json({ error: `${running} ${running === 1 ? 'scan is' : 'scans are'} already running, which is the most allowed at once. Wait for one to finish, or raise the limit in Settings.` });
    }

    const NUCLEI_SCAN_MAP = {
      'Smart Quick Scan': 'Targeted Web & Network',
      'Web Validation': 'Web Only',
      'Network Services': 'Network Only',
      'Exposure Review': 'Exposures Only',
      'CVE Detection': 'CVEs Only',
      'DVWA Vulnerability Scan': 'DVWA Lab Context',
      'Juice Shop Vulnerability Scan': 'Juice Shop Lab Context',
      'Deep Validation': 'Full Depth'
    };

    const newScan = new Scan({
      scan_type:    scanType || 'vulnerability',
      target:       target || 'Targeted Context',
      scan_profile: NUCLEI_SCAN_MAP[scanType] || 'Targeted Context',
      triggered_by: req.user.id,
      triggered_by_email: currentUser?.email || null,
      status:       'Pending',
      progress:     0,
      started_at:   new Date(),
      live_logs:    ['[SYS] Initializing templates and resolving targets...']
    });

    await newScan.save();
    
    // Process async natively under process bounds
    runNucleiTargetedScan(newScan._id, req.body);

    res.status(201).json({
      message: 'Nuclei Scan started successfully',
      scanId: newScan._id
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Start a combined ffuf + ZAP web assessment asynchronously
router.post('/scans/web-assessment/start', async (req, res) => {
  try {
    debugLog(`POST /scans/web-assessment/start target=${req.body?.target} type=${req.body?.scanType}`);
    const { target, scanType, intensity, selectedDeviceIds, ffufTarget } = req.body;
    const currentUser = await getRequestUser(req);

    if (!selectedDeviceIds || selectedDeviceIds.length === 0) {
      return res.status(400).json({ error: 'Selected devices are required for a web assessment.' });
    }
    if (!await ensureVisibleDeviceSelection(req.user, selectedDeviceIds)) {
      return forbidden(res, 'Selected devices are outside your permitted scope.');
    }

    const running = await scanLimitReached();
    if (running) {
      return res.status(409).json({ error: `${running} ${running === 1 ? 'scan is' : 'scans are'} already running, which is the most allowed at once. Wait for one to finish, or raise the limit in Settings.` });
    }

    const webProfile = WEB_ASSESSMENT_PROFILES[scanType] || WEB_ASSESSMENT_PROFILES['Full Web Assessment'];

    const newScan = new Scan({
      scan_type:    scanType || 'Full Web Assessment',
      target:       target || 'Selected Web Assets',
      scan_profile: webProfile.profile,
      triggered_by: req.user.id,
      triggered_by_email: currentUser?.email || null,
      status:       'Pending',
      progress:     0,
      started_at:   new Date(),
      live_logs:    [`[SYS] Initializing ${scanType || 'Full Web Assessment'}...`]
    });

    await newScan.save();

    runWebAssessmentScan(newScan._id, {
      selectedDeviceIds,
      scanType,
      intensity,
      target,
      ffufTarget
    });

    res.status(201).json({
      message: `${scanType || 'Full Web Assessment'} started successfully`,
      scanId: newScan._id
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Bulk delete scans. Admin clears all scan history; other roles clear their own.
router.delete('/scans', async (req, res) => {
  try {
    if (canViewAllData(req.user)) {
      await Scan.deleteMany({});
      return res.json({ message: 'All scans deleted successfully.' });
    }

    const userId = getUserId(req.user);
    const scanIds = await Scan.distinct('_id', { triggered_by: userId });
    const [scanResult, vulnResult] = await Promise.all([
      Scan.deleteMany({ triggered_by: userId }),
      Vulnerability.deleteMany({ scan_id: { $in: scanIds } })
    ]);

    res.json({
      message: 'Your scan history deleted successfully.',
      deletedScans: scanResult.deletedCount || 0,
      deletedFindings: vulnResult.deletedCount || 0
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Poll the status of the scan
router.get('/scans/:id/status', async (req, res) => {
  try {
    const scan = await Scan.findById(req.params.id);
    if (!scan) {
      return res.status(404).json({ error: 'Scan not found.' });
    }
    if (!await canAccessScan(req.user, scan)) {
      return forbidden(res, 'You can only view scans in your permitted scope.');
    }
    res.json(scan);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Get full scan details (scan + vulns + devices) for the detail view
router.get('/scans/:id/details', async (req, res) => {
  try {
    const scan = await Scan.findById(req.params.id)
      .populate('devices')
      .populate('triggered_by', 'name email role');
    if (!scan) {
      return res.status(404).json({ error: 'Scan not found.' });
    }
    if (!await canAccessScan(req.user, scan)) {
      return forbidden(res, 'You can only view scans in your permitted scope.');
    }
    const vulnerabilities = await Vulnerability.find(await scopedVulnerabilityQuery(req.user, { scan_id: scan._id }))
      .populate('device_id', 'ip_address hostname');
    const scanPayload = scan.toObject();
    if (scan.scan_type === 'Port Scan' && (!scan.devices || scan.devices.length === 0)) {
      const device = await Device.findOne(await scopedDeviceQuery(req.user, { ip_address: scan.target }));
      if (device) scanPayload.devices = [device.toObject()];
    }
    // Policies let the ports view colour-code known ports and flag violations.
    const policies = await Policy.find().lean();
    res.json({ scan: scanPayload, vulnerabilities, policies });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Cancel an ongoing scan
router.post('/scans/:id/cancel', async (req, res) => {
  try {
    const scanId = req.params.id;
    const scan = await Scan.findById(scanId).select('triggered_by status');
    if (!scan) return res.status(404).json({ error: 'Scan not found.' });
    if (!await canAccessScan(req.user, scan)) {
      return forbidden(res, 'You can only cancel scans in your permitted scope.');
    }
    if (scan.status === 'Cancelled') {
      return res.json({ message: 'Scan already cancelled.', status: scan.status });
    }
    if (scan.status === 'Completed' || scan.status === 'Failed') {
      return res.json({ message: `Scan already ${scan.status.toLowerCase()}.`, status: scan.status });
    }
    await cancelScan(scanId);
    notifyScanUser(scanId, { cancelledNow: true });

    res.json({ message: 'Scan cancelled successfully' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// ─── PORT SCAN ROUTES ──────────────────────────────────────────────────────────


// Start a port scan on a single device IP
router.post('/scans/portscan', async (req, res) => {
  try {
    debugLog(`POST /scans/portscan target=${req.body?.target}`);
    const { target, deviceId } = req.body;
    if (deviceId && !await canAccessDevice(req.user, deviceId)) {
      return forbidden(res, 'Selected device is outside your permitted scope.');
    }
    if (!target) return res.status(400).json({ error: 'Target IP is required.' });
    if (!isValidTarget(target)) {
      return res.status(400).json({ error: 'Invalid target. Use an IP, CIDR range, hostname, or URL.' });
    }

    const activePortScanQuery = {
      scan_type: 'Port Scan',
      triggered_by: req.user.id,
      status: { $in: ['Pending', 'Running'] },
      ...(deviceId
        ? { $or: [{ target }, { devices: deviceId }] }
        : { target })
    };

    const existingScan = await Scan.findOne(activePortScanQuery).select('_id status');
    if (existingScan) {
      return res.status(200).json({
        message: 'Port scan already running',
        scanId: existingScan._id,
        status: existingScan.status,
        reused: true
      });
    }

    const running = await scanLimitReached();
    if (running) {
      return res.status(409).json({ error: `${running} ${running === 1 ? 'scan is' : 'scans are'} already running, which is the most allowed at once. Wait for one to finish, or raise the limit in Settings.` });
    }

    const newScan = new Scan({
      scan_type: 'Port Scan',
      target: target,
      scan_profile: 'Service Version',
      triggered_by: req.user.id,
      devices: deviceId ? [deviceId] : [],
      status: 'Pending',
      progress: 0,
      started_at: new Date()
    });
    await newScan.save();

    // Fire and forget — don't await
    runPortScan(newScan._id, target, deviceId);

    res.status(201).json({ message: 'Port scan started', scanId: newScan._id });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

module.exports = router;
