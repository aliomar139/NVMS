// Keeps track of running scans so they can really be stopped.
//
// A scan is often several programs in a row (five Nmap passes, one probe per
// device, a ZAP crawl). Stopping it means killing the program that runs now AND
// not starting the next one, so every runner calls stopIfCancelled() between steps
// and writes to the scan only through updateScan().
const Scan = require('../models/Scan');
const SystemSettings = require('../models/SystemSettings');

const ACTIVE = ['Pending', 'Running'];
const processes = new Map(); // scan id -> Set of child processes
const cancelled = new Set(); // scan ids

class ScanCancelled extends Error {}

const isCancelled = (scanId) => cancelled.has(String(scanId));
const stopIfCancelled = (scanId) => { if (isCancelled(scanId)) throw new ScanCancelled(); };
const kill = (proc) => { try { proc.kill(); } catch { /* it already ended */ } };

const trackProcess = (scanId, proc) => {
  if (isCancelled(scanId)) { kill(proc); return; }
  const id = String(scanId);
  if (!processes.has(id)) processes.set(id, new Set());
  processes.get(id).add(proc);
};

const untrackProcess = (scanId, proc) => {
  const id = String(scanId);
  processes.get(id)?.delete(proc);
  if (!processes.get(id)?.size) processes.delete(id);
};

/** Saves progress or a result. A cancelled scan stays as it is. */
const updateScan = async (scanId, update) => (isCancelled(scanId) ? null : Scan.findByIdAndUpdate(scanId, update));

const cancelScan = async (scanId) => {
  const id = String(scanId);
  cancelled.add(id);
  processes.get(id)?.forEach(kill);
  processes.delete(id);
  await Scan.findByIdAndUpdate(id, { status: 'Cancelled', result_summary: 'Scan was manually cancelled by user.', ended_at: new Date() });
};

/** Scans live inside the server process, so none can survive a restart. */
const failInterruptedScans = async (startedBefore) => {
  const { modifiedCount } = await Scan.updateMany(
    { status: { $in: ACTIVE }, started_at: { $lt: startedBefore } },
    { status: 'Failed', error_message: 'The server stopped while this scan was running. Start it again.', ended_at: new Date() }
  );
  return modifiedCount;
};

/** Null when another scan may start, otherwise the number that already run. */
const scanLimitReached = async () => {
  const settings = await SystemSettings.findOne().lean();
  const limit = settings?.scanPreferences?.maxConcurrentScans || 5;
  const running = await Scan.countDocuments({ status: { $in: ACTIVE } });
  return running >= limit ? running : null;
};

module.exports = { ScanCancelled, isCancelled, stopIfCancelled, trackProcess, untrackProcess, updateScan, cancelScan, failInterruptedScans, scanLimitReached };
