// Nmap scans that look at the ports and system of known devices.
const xml2js = require('xml2js');
const { spawn } = require('child_process');
const Device = require('../models/Device');
const Scan = require('../models/Scan');
const User = require('../models/User');
const { NMAP_CMD } = require('./toolPaths');
const { getScanOwnerId, deviceIdentityQuery, scopedDeviceQuery } = require('../services/access');
const notifyScanUser = require('../services/notifyScanUser');
const { refreshDevicePolicyFindings } = require('../services/policyFindings');
const {
  ScanCancelled,
  isCancelled,
  stopIfCancelled,
  trackProcess,
  untrackProcess,
  updateScan,
} = require('../services/scanControl');

/**
 * SHARED HELPER: probePortsAndOS
 * 
 * Probes a single IP for all ports with service/version detection and OS detection.
 * Used by both Device Details port scan and Full Scan (Ports & OS).
 * 
 * Returns: { device, violationCount, error }
 *   - device: upserted Device document
 *   - violationCount: number of policy violations created
 *   - error: error message if any
 */
async function probePortsAndOS(scanId, target, deviceId, label = 'PORT SCAN') {
  return new Promise(async (resolve) => {
    try {
      const scanOwner = await getScanOwnerId(scanId);
      console.log(`\n[${label}] Probing: ${target}`);
      
      // Run: nmap -p- (all ports) -sV (service version) -O (OS detection) --open (filter to open only)
      const nmapProcess = spawn(NMAP_CMD,['-p-', '-sV', '-O', '--open', '-oX', '-', target]);
      trackProcess(scanId, nmapProcess);

      let xmlOutput = '';
      let errorOutput = '';

      nmapProcess.stdout.on('data', (data) => { xmlOutput += data.toString(); });
      nmapProcess.stderr.on('data', (data) => {
        const line = data.toString().trim();
        if (line) console.log(`[${label} progress]:`, line);
        errorOutput += data.toString();
      });

      nmapProcess.on('error', async (err) => {
        untrackProcess(scanId, nmapProcess);
        console.error(`[${label}] Failed to start nmap:`, err.message);
        resolve({ device: null, violationCount: 0, error: `Failed to start nmap: ${err.message}` });
      });

      nmapProcess.on('close', async (code) => {
        untrackProcess(scanId, nmapProcess);
        console.log(`[${label}] Nmap exited with code:`, code);
        if (isCancelled(scanId)) return resolve({ device: null, violationCount: 0, error: 'Cancelled' });

        if (code !== 0) {
          return resolve({ device: null, violationCount: 0, error: `Nmap exited with code ${code}: ${errorOutput}` });
        }

        if (xmlOutput.length < 10) {
          return resolve({ device: null, violationCount: 0, error: 'No nmap output' });
        }

        const parser = new xml2js.Parser();
        parser.parseString(xmlOutput, async (err, result) => {
          if (err) {
            return resolve({ device: null, violationCount: 0, error: `XML parse error: ${err.message}` });
          }

          try {
            const hostNode = result.nmaprun && result.nmaprun.host && result.nmaprun.host[0];
            if (!hostNode) {
              return resolve({ device: null, violationCount: 0, error: 'No host found in scan output' });
            }

            // ── Extract Hostname ────────────────────────────────────────────────
            let detectedHostname = null;
            if (hostNode.hostnames && hostNode.hostnames[0] && hostNode.hostnames[0].hostname) {
              const hnNode = hostNode.hostnames[0].hostname[0];
              detectedHostname = hnNode.$ ? hnNode.$.name : null;
            }

            // ── Extract MAC & Vendor ────────────────────────────────────────────
            let detectedMac = null;
            let detectedVendor = null;
            const addressNodes = hostNode.address || [];
            const macNode = addressNodes.find(a => a.$.addrtype === 'mac');
            if (macNode) {
              detectedMac = macNode.$.addr;
              detectedVendor = macNode.$.vendor || null;
            }

            // ── Extract OS Guess ────────────────────────────────────────────────
            let detectedOS = null;
            if (hostNode.os && hostNode.os[0] && hostNode.os[0].osmatch) {
              // Take the highest-accuracy OS match
              const best = hostNode.os[0].osmatch.sort((a, b) =>
                parseInt(b.$.accuracy, 10) - parseInt(a.$.accuracy, 10)
              )[0];
              if (best) detectedOS = best.$.name;
            }

            // ── Extract Open Ports ──────────────────────────────────────────────
            const rawPorts = (hostNode.ports && hostNode.ports[0] && hostNode.ports[0].port) || [];
            const openPorts = rawPorts
              .filter(p => p.state && p.state[0] && p.state[0].$.state === 'open')
              .map(p => ({
                port:     parseInt(p.$.portid, 10),
                protocol: p.$.protocol || 'tcp',
                state:    'Open',
                service:  p.service && p.service[0] ? (p.service[0].$.name || 'Unknown') : 'Unknown',
                version:  p.service && p.service[0]
                          ? [p.service[0].$.product, p.service[0].$.version].filter(Boolean).join(' ') || '—'
                          : '—',
              }));

            console.log(`[${label}] ${target}: Hostname=${detectedHostname}, MAC=${detectedMac}, OS=${detectedOS}, Ports=${openPorts.length}`);

            // ── Fetch existing device data to preserve historical info ──
            let existingDevice = null;
            if (deviceId) {
              existingDevice = await Device.findById(deviceId);
            } else {
              existingDevice = await Device.findOne(deviceIdentityQuery(target, scanOwner));
            }

            // ── Build update payload — only update fields that nmap actually found ──
            // Preserve existing values for fields we didn't detect to avoid losing info
            const deviceUpdate = {
              open_ports: openPorts,  // Always update ports to current scan results
              last_seen: new Date()
            };
            // Scanning someone else's device must not take it away from them.
            if (scanOwner && !existingDevice?.owner) deviceUpdate.owner = scanOwner;
            
            // Only update hostname if we detected a new one, otherwise keep existing
            if (detectedHostname) {
              deviceUpdate.hostname = detectedHostname;
            } else if (existingDevice?.hostname && existingDevice.hostname !== 'Unknown') {
              deviceUpdate.hostname = existingDevice.hostname;  // Preserve existing
            }
            
            // Only update MAC if we detected it
            if (detectedMac) {
              deviceUpdate.mac_address = detectedMac;
            } else if (existingDevice?.mac_address && existingDevice.mac_address !== 'Unknown') {
              deviceUpdate.mac_address = existingDevice.mac_address;  // Preserve existing
            }
            
            // Only update OS if we detected it (prefer actual OS over vendor)
            if (detectedOS) {
              deviceUpdate.operating_system = detectedOS;
            } else if (detectedVendor && detectedVendor !== 'Unknown') {
              deviceUpdate.operating_system = detectedVendor;
            } else if (existingDevice?.operating_system && existingDevice.operating_system !== 'Unknown OS') {
              deviceUpdate.operating_system = existingDevice.operating_system;  // Preserve existing
            }

            // Save enriched data to Device with merge-friendly logic
            let targetDevice;
            if (deviceId) {
              targetDevice = await Device.findByIdAndUpdate(deviceId, deviceUpdate, { returnDocument: 'after' });
            } else {
              targetDevice = await Device.findOneAndUpdate(deviceIdentityQuery(target, scanOwner), deviceUpdate, { returnDocument: 'after', upsert: true });
            }

            // ── Policy Violation Logic ──
            let violationCount = 0;
            try {
              violationCount = await refreshDevicePolicyFindings(targetDevice, openPorts, { scanId, source: label });
            } catch (policyErr) {
              console.error(`[${label}] Failed to execute policy checks:`, policyErr.message);
            }

            resolve({ device: targetDevice, violationCount, error: null });

          } catch (dbErr) {
            console.error(`[${label}] DB error:`, dbErr.message);
            resolve({ device: null, violationCount: 0, error: `DB error: ${dbErr.message}` });
          }
        });
      });

    } catch (error) {
      console.error(`[${label}] Fatal error:`, error.message);
      resolve({ device: null, violationCount: 0, error: `Fatal error: ${error.message}` });
    }
  });
}

// Async port scanner for Device Details — uses shared probePortsAndOS helper
async function runPortScan(scanId, target, deviceId) {
  try {
    console.log('\n[PORT SCAN] Starting comprehensive port scan (nmap -p- -sV -O) on:', target);
    const runStart = await Scan.updateOne(
      { _id: scanId, status: { $ne: 'Cancelled' } },
      { status: 'Running', progress: 10 }
    );
    if (runStart.modifiedCount === 0) return;

    // Use shared helper to probe ports and OS
    const { device, violationCount, error } = await probePortsAndOS(scanId, target, deviceId, 'PORT SCAN');
    stopIfCancelled(scanId);

    if (error) {
      await updateScan(scanId, {
        status: 'Failed',
        error_message: error,
        ended_at: new Date()
      });
      notifyScanUser(scanId);
      return;
    }

    const openPortCount = device && device.open_ports ? device.open_ports.length : 0;
    const osInfo = device && device.operating_system ? device.operating_system : 'Unknown';

    await updateScan(scanId, {
      status: 'Completed',
      progress: 100,
      result_summary: `Found ${openPortCount} open port(s)${osInfo !== 'Unknown' ? ` | OS: ${osInfo}` : ''} on ${target}`,
      devices: device ? [device._id] : [],
      ended_at: new Date()
    });
    notifyScanUser(scanId);

    console.log('[PORT SCAN] Complete. Device record enriched.');
  } catch (error) {
    if (error instanceof ScanCancelled) return;
    console.error('[PORT SCAN] Fatal error:', error.message);
    await updateScan(scanId, {
      status: 'Failed',
      error_message: 'Runner error: ' + error.message,
      ended_at: new Date()
    });
    notifyScanUser(scanId);
  }
}

/**
 * Full Scan (Ports & OS)
 * Uses the devices already present in inventory and probes each one directly.
 */
async function runFullPortScan(scanId, target) {
  try {
    const scan = await Scan.findById(scanId).select('triggered_by').lean();
    const scanOwnerUser = scan?.triggered_by
      ? await User.findById(scan.triggered_by).select('role').lean()
      : null;
    if (scanOwnerUser && !scanOwnerUser.id) scanOwnerUser.id = scan.triggered_by;
    console.log('\n==============================================');
    console.log('[FULL SCAN] Starting Full Scan (Ports & OS) for current inventory. Requested target:', target);
    console.log('[FULL SCAN] Scan ID:', scanId.toString());

    await updateScan(scanId, { status: 'Running', progress: 5 });

    console.log('[FULL SCAN] Loading current inventory devices.');
    const inventoryDevices = await Device.find(await scopedDeviceQuery(scanOwnerUser, {
      ip_address: { $exists: true, $nin: [null, ''] }
    })).sort({ ip_address: 1 });

    if (inventoryDevices.length === 0) {
      console.log('[FULL SCAN] No inventory devices found. Completing scan.');
      await updateScan(scanId, {
        status: 'Completed',
        progress: 100,
        result_summary: 'No current inventory devices to scan.',
        devices: [],
        ended_at: new Date()
      });
      notifyScanUser(scanId);
      return;
    }

    console.log(`[FULL SCAN] Found ${inventoryDevices.length} inventory device(s). Starting direct port/OS probes.`);
    await updateScan(scanId, { progress: 10 });

    let scannedCount = 0;
    let failedCount = 0;
    let totalViolations = 0;
    const discoveredDeviceIds = [];

    for (let i = 0; i < inventoryDevices.length; i++) {
      const inventoryDevice = inventoryDevices[i];
      const ip = inventoryDevice.ip_address;
      console.log(`[FULL SCAN] Probing inventory device ${i + 1}/${inventoryDevices.length}: ${ip}`);

      const { device, violationCount, error } = await probePortsAndOS(scanId, ip, inventoryDevice._id, `FULL SCAN [${i + 1}/${inventoryDevices.length}]`);
      stopIfCancelled(scanId);

      if (!error && device) {
        scannedCount++;
        totalViolations += violationCount;
        discoveredDeviceIds.push(device._id);
        console.log(`[FULL SCAN] Host ${ip}: ${device.open_ports ? device.open_ports.length : 0} ports, ${violationCount} violations`);
      } else {
        failedCount++;
        console.warn(`[FULL SCAN] Failed to probe ${ip}: ${error || 'unknown error'}`);
      }

      const progressPercent = 10 + Math.floor((i + 1) / inventoryDevices.length * 85);
      await updateScan(scanId, { progress: progressPercent });
    }

    console.log(`[FULL SCAN] Done. Devices scanned: ${scannedCount}/${inventoryDevices.length} | Failed: ${failedCount} | Policy violations: ${totalViolations}`);

    await updateScan(scanId, {
      status: 'Completed',
      progress: 100,
      result_summary: `Scanned ${scannedCount}/${inventoryDevices.length} current device(s) for ports and OS with ${totalViolations} policy violation(s).${failedCount ? ` ${failedCount} device(s) failed to scan.` : ''}`,
      devices: discoveredDeviceIds,
      ended_at: new Date()
    });
    notifyScanUser(scanId);

  } catch (error) {
    if (error instanceof ScanCancelled) return;
    console.error('[FULL SCAN] Fatal error:', error.message);
    await updateScan(scanId, {
      status: 'Failed',
      error_message: 'Runner error: ' + error.message,
      ended_at: new Date()
    });
    notifyScanUser(scanId);
  }
}

module.exports = { runFullPortScan, runPortScan };
