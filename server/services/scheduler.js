// Background jobs: starts planned scans and removes old scan history.
const Scan = require('../models/Scan');
const SystemSettings = require('../models/SystemSettings');
const { runQuickScan, runFullDiscoveryScan, runDeepDiscoveryScan } = require('../scanners/nmapDiscovery');
const { runFullPortScan } = require('../scanners/nmapPorts');
const { scanLimitReached } = require('./scanControl');

const startScheduler = () => {
  // --- BACKGROUND SCHEDULER ---
  // Data Retention Policy Cleanup
  setInterval(async () => {
    try {
      const settings = await SystemSettings.findOne();
      if (settings && settings.dataRetention && settings.dataRetention.scanHistoryDays > 0) {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - settings.dataRetention.scanHistoryDays);
        
        const result = await Scan.deleteMany({ started_at: { $lt: cutoffDate } });
        if (result.deletedCount > 0) {
          console.log(`[DATA RETENTION] Automatically pruned ${result.deletedCount} historical scans.`);
        }
      }
    } catch (err) {
      console.error('[DATA RETENTION] Error during cleanup:', err.message);
    }
  }, 3600000);

  // Check every hour
  // Periodically checks the database for Scheduled scans that are due, and executes them.
  setInterval(async () => {
    try {
      const now = new Date();
      // Find scans safely scheduled in the past or exactly now, but only fire them once
      const dueScans = await Scan.find({ status: 'Scheduled', scheduled_at: { $lte: now } });

      for (const scan of dueScans) {
        if (await scanLimitReached()) break; // it starts once a running scan finishes
        console.log(`[SCHEDULER] Triggering scheduled scan ${scan._id}`);
        scan.status = 'Pending';
        scan.started_at = new Date();
        await scan.save();

        const SCAN_RUNNERS = {
          'Quick Scan (Ping Sweep)': runQuickScan,
          'Full Discovery Scan': runFullDiscoveryScan,
          'Full Scan (Ports & OS)': runFullPortScan,
          'Deep Discovery (Aggressive)': runDeepDiscoveryScan
        };

        const runner = SCAN_RUNNERS[scan.scan_type] || runQuickScan;
        // Fire and forget
        runner(scan._id, scan.target);
      }
    } catch (err) {
      console.error('[SCHEDULER] Error checking due scans:', err.message);
    }
  }, 10000);
};

module.exports = { startScheduler };
