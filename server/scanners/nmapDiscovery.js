// Nmap scans that look for devices: Quick, Full discovery and Deep.
const xml2js = require('xml2js');
const { spawn } = require('child_process');
const Device = require('../models/Device');
const Scan = require('../models/Scan');
const { NMAP_CMD } = require('./toolPaths');
const { getScanOwnerId, deviceIdentityQuery } = require('../services/access');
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
const { wait } = require('../utils/process');

// ─── QUICK SCAN (single pass, plain ping sweep) ────────────────────────────────
async function runQuickScan(scanId, target) {
  try {
    const scanOwner = await getScanOwnerId(scanId);
    console.log('\n==============================================');
    console.log('[QUICK SCAN] Starting single-pass ping sweep');
    console.log('[QUICK SCAN] Target:', target, '| Scan ID:', scanId.toString());

    const runStart = await Scan.updateOne(
      { _id: scanId, status: { $ne: 'Cancelled' } },
      { status: 'Running', progress: 10 }
    );
    if (runStart.modifiedCount === 0) return;

    const args = ['-sn', '-oX', '-', target];
    console.log('[QUICK SCAN] Executing: nmap', args.join(' '));
    const nmapProcess = spawn(NMAP_CMD,args);
    trackProcess(scanId, nmapProcess);

    let xmlOutput = '';
    let errorOutput = '';

    nmapProcess.stdout.on('data', (data) => { xmlOutput += data.toString(); });
    nmapProcess.stderr.on('data', (data) => {
      const line = data.toString().trim();
      if (line) console.log('[QUICK SCAN progress]:', line);
      errorOutput += data.toString();
    });

    nmapProcess.on('error', async (err) => {
      untrackProcess(scanId, nmapProcess);
      console.error('[QUICK SCAN] Failed to start nmap:', err.message);

      await updateScan(scanId, {
        status: 'Failed',
        error_message: 'Failed to start Nmap. Is it installed and in your PATH? ' + err.message,
        ended_at: new Date()
      });
    });

    nmapProcess.on('close', async (code) => {
      untrackProcess(scanId, nmapProcess);
      console.log('[QUICK SCAN] Process exited with code:', code);
      if (isCancelled(scanId)) return;

      if (code !== 0) {
        await updateScan(scanId, {
          status: 'Failed',
          error_message: 'Nmap exited with code ' + code + '. Error: ' + errorOutput,
          ended_at: new Date()
        });
        return;
      }

      await updateScan(scanId, { progress: 50 });

      if (xmlOutput.length < 10) {
        await updateScan(scanId, {
          status: 'Failed',
          error_message: 'Nmap produced no output. Is it installed? Run "nmap --version" to check.',
          ended_at: new Date()
        });
        return;
      }

      const parser = new xml2js.Parser();
      parser.parseString(xmlOutput, async (err, result) => {
        if (err) {
          await updateScan(scanId, {
            status: 'Failed',
            error_message: 'XML parsing failed: ' + err.message,
            ended_at: new Date()
          });
          notifyScanUser(scanId);
          return;
        }

        try {
          const hosts = (result && result.nmaprun && result.nmaprun.host) ? result.nmaprun.host : [];
          console.log('[QUICK SCAN] Host entries in XML:', hosts.length);

          let discoveredCount = 0;
          const discoveredDeviceIds = [];

          for (const host of hosts) {
            const statusNode = host.status && host.status[0];
            if (!statusNode || statusNode.$.state !== 'up') continue;

            const addressNodes = host.address || [];
            const ipv4Node = addressNodes.find(a => a.$.addrtype === 'ipv4');
            if (!ipv4Node) continue;

            const ipAddress  = ipv4Node.$.addr;
            const macNode    = addressNodes.find(a => a.$.addrtype === 'mac');
            const macAddress = macNode ? macNode.$.addr : 'Unknown';
            const vendor     = (macNode && macNode.$.vendor) ? macNode.$.vendor : 'Unknown';

            let hostname = 'Unknown';
            if (host.hostnames && host.hostnames[0] && host.hostnames[0].hostname) {
              hostname = host.hostnames[0].hostname[0].$.name || 'Unknown';
            }

            console.log('[QUICK SCAN] Device:', ipAddress, '| MAC:', macAddress, '| Vendor:', vendor);
            discoveredCount++;

            const device = await Device.findOneAndUpdate(
              deviceIdentityQuery(ipAddress, scanOwner),
              { mac_address: macAddress, hostname, status: 'Online',
                operating_system: vendor !== 'Unknown' ? vendor : 'Unknown OS',
                device_type: 'Unknown', owner: scanOwner, last_seen: new Date() },
              { returnDocument: 'after', upsert: true }
            );
            discoveredDeviceIds.push(device._id);
          }

          console.log('[QUICK SCAN] Done. Devices saved:', discoveredCount);
          await updateScan(scanId, {
            status: 'Completed', progress: 100,
            result_summary: `Discovered ${discoveredCount} active device(s).`,
            devices: discoveredDeviceIds, ended_at: new Date()
          });
          notifyScanUser(scanId);
        } catch (dbError) {
          console.error('[QUICK SCAN] DB error:', dbError.message);
          await updateScan(scanId, {
            status: 'Failed', error_message: 'Database Error: ' + dbError.message, ended_at: new Date()
          });
          notifyScanUser(scanId);
        }
      });
    });
  } catch (error) {
    if (error instanceof ScanCancelled) return;
    console.error('[QUICK SCAN] Fatal error:', error.message);
    await updateScan(scanId, {
      status: 'Failed', error_message: 'Runner Error: ' + error.message, ended_at: new Date()
    });
    notifyScanUser(scanId);
  }
}

// ─── DEEP DISCOVERY (Aggressive) — runs sequentially on all found devices ──────────────────────────
async function runDeepDiscoveryScan(scanId, target) {
  try {
    const label = 'DEEP DISCOVERY';
    const scanOwner = await getScanOwnerId(scanId);
    console.log(`\n==============================================`);
    console.log(`[${label}] Starting discovery-first phase for ${target} | Scan ID: ${scanId.toString()}`);

    await updateScan(scanId, { status: 'Running', progress: 5 });

    // --- PHASE 1: DISCOVERY (5 PASSES) --- //
    const passResults = [];
    for (let pass = 1; pass <= 5; pass++) {
      console.log(`[${label}] ── Discovery Phase Pass ${pass} of 5 ──`);
      const { hosts, fatalError } = await executeNmapScan(target, scanId);
      stopIfCancelled(scanId);

      if (fatalError && pass === 1) {
        console.error(`[${label}] Failed during discovery:`, fatalError);
        await updateScan(scanId, {
          status: 'Failed',
          error_message: 'Failed to discover hosts: ' + fatalError,
          ended_at: new Date()
        });
        return;
      }
      passResults.push(hosts);
      await updateScan(scanId, { progress: 5 + (pass * 3) });
      if (pass < 5) await wait(2000);
      stopIfCancelled(scanId);
    }

    const mergedDevices = mergeHosts(...passResults);
    const upIps = mergedDevices.map(d => d.ipAddress).filter(Boolean);
    const uniqueUps = Array.from(new Set(upIps));

    if (uniqueUps.length === 0) {
      console.log(`[${label}] No active devices found after discovery phase.`);
      await updateScan(scanId, {
        status: 'Completed',
        progress: 100,
        result_summary: `Found 0 active device(s) in discovery phase. Scan aborted.`,
        devices: [],
        ended_at: new Date()
      });
      return;
    }

    console.log(`[${label}] Discovery phase found ${uniqueUps.length} active IP(s). Running sequential aggressive scans.`);

    // --- PHASE 2: SEQUENTIAL SCANS --- //
    let discoveredCount = 0;
    let totalViolations = 0;
    const discoveredDeviceIds = [];

    for (let i = 0; i < uniqueUps.length; i++) {
        const ipAddress = uniqueUps[i];
        console.log(`[${label}] Scanning host ${i+1}/${uniqueUps.length}: ${ipAddress}`);
        
        const currentProgress = Math.floor(20 + ((i / uniqueUps.length) * 75));
        await updateScan(scanId, { progress: currentProgress });

        const command = ['-A', '--open', '-T4', '-oX', '-', ipAddress];
        
        const { code, xmlOutput } = await new Promise((resolve) => {
             const nmapProcess = spawn(NMAP_CMD,command);
             trackProcess(scanId, nmapProcess);

             let xml = '';
             let errStr = '';
             nmapProcess.stdout.on('data', d => { xml += d.toString(); });
             nmapProcess.stderr.on('data', d => { errStr += d.toString(); });
             
             nmapProcess.on('error', (err) => {
                 untrackProcess(scanId, nmapProcess);
                 resolve({ code: -1, xmlOutput: '', errorOutput: err.message });
             });

             nmapProcess.on('close', (c) => {
                 untrackProcess(scanId, nmapProcess);
                 resolve({ code: c, xmlOutput: xml, errorOutput: errStr });
             });
        });

        stopIfCancelled(scanId);

        if (code !== 0) {
             console.warn(`[${label}] Nmap exited with code ${code} for ${ipAddress}. Skipping.`);
             continue;
        }

        if (xmlOutput.length < 10) continue;

        const parser = new xml2js.Parser();
        const result = await new Promise((res, rej) => {
            parser.parseString(xmlOutput, (err, r) => err ? rej(err) : res(r));
        }).catch(() => null);

        if (!result) continue;

        const hosts = (result.nmaprun && result.nmaprun.host) ? result.nmaprun.host : [];
        if (!hosts.length) continue;

        const hostNode = hosts[0];
        const statusNode = hostNode.status && hostNode.status[0];
        if (!statusNode || statusNode.$.state !== 'up') continue;

        const addressNodes = hostNode.address || [];
        const macNode    = addressNodes.find(a => a.$.addrtype === 'mac');
        const macAddress = macNode ? macNode.$.addr    : 'Unknown';
        const vendor     = macNode ? (macNode.$.vendor || 'Unknown') : 'Unknown';

        let hostname = 'Unknown';
        if (hostNode.hostnames && hostNode.hostnames[0] && hostNode.hostnames[0].hostname) {
             hostname = hostNode.hostnames[0].hostname[0].$.name || 'Unknown';
        }

        let detectedOS = null;
        if (hostNode.os && hostNode.os[0] && hostNode.os[0].osmatch) {
             const best = hostNode.os[0].osmatch.sort(
                  (a, b) => parseInt(b.$.accuracy, 10) - parseInt(a.$.accuracy, 10)
             )[0];
             if (best) detectedOS = best.$.name;
        }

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

        discoveredCount++;

        const deviceUpdate = {
             mac_address: macAddress,
             hostname:    hostname !== 'Unknown' ? hostname : undefined,
             status:      'Online',
             open_ports:  openPorts,
             owner:       scanOwner,
             last_seen:   new Date()
        };
        if (detectedOS) deviceUpdate.operating_system = detectedOS;
        else if (vendor !== 'Unknown') deviceUpdate.operating_system = vendor;

        Object.keys(deviceUpdate).forEach(k => deviceUpdate[k] === undefined && delete deviceUpdate[k]);

        const device = await Device.findOneAndUpdate(
             deviceIdentityQuery(ipAddress, scanOwner),
             deviceUpdate,
             { returnDocument: 'after', upsert: true }
        );
        discoveredDeviceIds.push(device._id);

        totalViolations += await refreshDevicePolicyFindings(device, openPorts, { scanId, source: 'Deep Discovery' });
    }

    console.log(`[${label}] Done. Devices: ${discoveredCount} | Policy violations: ${totalViolations}`);

    await updateScan(scanId, {
      status:         'Completed',
      progress:       100,
      result_summary: `Deep Discovery executed on ${discoveredCount} device(s) producing ${totalViolations} policy violation(s).`,
      devices:        discoveredDeviceIds,
      ended_at:       new Date()
    });
    notifyScanUser(scanId);

  } catch (error) {
    if (error instanceof ScanCancelled) return;
    console.error('[DEEP DISCOVERY] Fatal error:', error.message);
    await updateScan(scanId, {
      status: 'Failed', error_message: 'Runner Error: ' + error.message, ended_at: new Date()
    });
    notifyScanUser(scanId);
  }
}

// ─── FULL DISCOVERY SCAN helpers ──────────────────────────────────────────────

/**
 * executeNmapScan(target, flags) — runs ONE nmap discovery pass.
 *
 * Uses a Windows-safe flag set that works WITHOUT Administrator.
 *   -sn           → host discovery only, no port scan
 *   -PE           → ICMP echo request (standard ping)
 *   -PP           → ICMP timestamp request (catches hosts that block echo)
 *   -T4           → aggressive timing template
 *   --max-retries 3  → retry each probe 3× before giving up
 *   --host-timeout 8s → cap per-host wait so slow hosts don't stall the scan
 *
 * NOTE: -PR (ARP), -PS, -PA (TCP SYN/ACK probes) all require root/Administrator
 * on Windows and are intentionally omitted to avoid silent failures.
 */
function executeNmapScan(target, scanId) {
  return new Promise((resolve) => {
    const args = [
      '-sn',
      '-oX', '-',
      target
    ];

    console.log('[FULL SCAN] Executing: nmap', args.join(' '));
    const nmapProcess = spawn(NMAP_CMD,args);
    if (scanId) trackProcess(scanId, nmapProcess);

    let xmlOutput = '';
    let errorOutput = '';

    nmapProcess.stdout.on('data', (data) => { xmlOutput += data.toString(); });
    nmapProcess.stderr.on('data', (data) => {
      const line = data.toString().trim();
      if (line) console.log('[FULL SCAN progress]:', line);
      errorOutput += data.toString();
    });

    // If nmap isn't found at all, reject so the caller can fail fast
    nmapProcess.on('error', (err) => {
      if (scanId) untrackProcess(scanId, nmapProcess);
      resolve({ hosts: [], fatalError: 'Failed to start Nmap: ' + err.message });
    });

    nmapProcess.on('close', (code) => {
      if (scanId) untrackProcess(scanId, nmapProcess);
      console.log('[FULL SCAN] Pass exited with code:', code, '| XML length:', xmlOutput.length);

      if (code !== 0) {
        console.warn('[FULL SCAN] Non-zero exit (code ' + code + '). stderr:', errorOutput.trim().substring(0, 300));
        // Try to parse whatever XML we may have collected before the error
      }

      if (xmlOutput.length < 10) {
        console.warn('[FULL SCAN] No usable XML output from this pass — skipping.');
        return resolve({ hosts: [], fatalError: null });
      }

      const parser = new xml2js.Parser();
      parser.parseString(xmlOutput, (err, result) => {
        if (err) {
          console.warn('[FULL SCAN] XML parse error:', err.message);
          return resolve({ hosts: [], fatalError: null });
        }
        const hosts = (result && result.nmaprun && result.nmaprun.host) ? result.nmaprun.host : [];
        console.log('[FULL SCAN] Pass found', hosts.length, 'host(s) in XML.');
        resolve({ hosts, fatalError: null });
      });
    });
  });
}

/**
 * mergeHosts(...arrays) — merges any number of raw nmap host arrays and
 * deduplicates by IP address, keeping the richest value for each field.
 */
function mergeHosts(...arrays) {
  const parse = (host) => {
    const statusNode = host.status && host.status[0];
    if (!statusNode || statusNode.$.state !== 'up') return null;

    const addressNodes = host.address || [];
    const ipv4Node = addressNodes.find(a => a.$.addrtype === 'ipv4');
    if (!ipv4Node) return null;

    const ipAddress  = ipv4Node.$.addr;
    const macNode    = addressNodes.find(a => a.$.addrtype === 'mac');
    const macAddress = macNode ? macNode.$.addr : 'Unknown';
    const vendor     = macNode ? (macNode.$.vendor || 'Unknown') : 'Unknown';

    let hostname = 'Unknown';
    if (host.hostnames && host.hostnames[0] && host.hostnames[0].hostname) {
      hostname = host.hostnames[0].hostname[0].$.name || 'Unknown';
    }

    return { ipAddress, macAddress, vendor, hostname };
  };

  const map = new Map();

  for (const hostArray of arrays) {
    for (const host of hostArray) {
      const parsed = parse(host);
      if (!parsed) continue;

      const existing = map.get(parsed.ipAddress);
      if (!existing) {
        map.set(parsed.ipAddress, parsed);
      } else {
        // Prefer the richer value for every field
        map.set(parsed.ipAddress, {
          ipAddress:  parsed.ipAddress,
          macAddress: existing.macAddress !== 'Unknown' ? existing.macAddress : parsed.macAddress,
          vendor:     existing.vendor     !== 'Unknown' ? existing.vendor     : parsed.vendor,
          hostname:   existing.hostname   !== 'Unknown' ? existing.hostname   : parsed.hostname,
        });
      }
    }
  }

  return [...map.values()];
}

// ─── FULL DISCOVERY SCAN — 3-pass with deduplication ─────────────────────────
async function runFullDiscoveryScan(scanId, target) {
  try {
    const scanOwner = await getScanOwnerId(scanId);
    console.log('\n==============================================');
    console.log('[FULL SCAN] STARTING 5-PASS DISCOVERY SCAN');
    console.log('[FULL SCAN] Target:', target, '| Scan ID:', scanId.toString());

    await updateScan(scanId, { status: 'Running', progress: 5 });

    const passResults = [];

    for (let pass = 1; pass <= 5; pass++) {
      console.log(`\n[FULL SCAN] ── Pass ${pass} of 5 ${'─'.repeat(40)}`);

      const { hosts, fatalError } = await executeNmapScan(target, scanId);
      stopIfCancelled(scanId);

      // If nmap isn't installed at all, fail immediately on pass 1
      if (fatalError && pass === 1) {
        console.error('[FULL SCAN] Fatal error on pass 1:', fatalError);
        await updateScan(scanId, {
          status: 'Failed',
          error_message: fatalError,
          ended_at: new Date()
        });
        notifyScanUser(scanId);
        return;
      }

      passResults.push(hosts);
      console.log(`[FULL SCAN] Pass ${pass} done — ${hosts.length} host(s) found.`);

      // Update progress evenly across passes
      const progressAfterPass = [21, 37, 53, 69, 85][pass - 1];
      await updateScan(scanId, { progress: progressAfterPass });

      // Wait between passes (skip delay after the last pass)
      if (pass < 5) {
        const delay = 2500;
        console.log(`[FULL SCAN] Waiting ${delay}ms before pass ${pass + 1}…`);
        await wait(delay);
        stopIfCancelled(scanId);
      }
    }

    // ── Merge all passes & deduplicate ────────────────────────────────────
    const mergedDevices = mergeHosts(...passResults);
    console.log(
      `\n[FULL SCAN] Merge complete: ${mergedDevices.length} unique device(s)`
    );

    if (mergedDevices.length === 0) {
      const totalRaw = passResults.reduce((s, p) => s + p.length, 0);
      if (totalRaw === 0) {
        await updateScan(scanId, {
          status: 'Failed',
          error_message: 'No devices found across all 5 passes. Check the target range and ensure nmap is installed.',
          ended_at: new Date()
        });
        notifyScanUser(scanId);
        return;
      }
    }

    // ── Write to MongoDB (single batch) ─────────────────────────────────────
    await updateScan(scanId, { progress: 85 });

    let discoveredCount = 0;
    const discoveredDeviceIds = [];

    for (const d of mergedDevices) {
      console.log('[FULL SCAN] Upserting:', d.ipAddress, '| MAC:', d.macAddress, '| Vendor:', d.vendor, '| Host:', d.hostname);
      discoveredCount++;

      const device = await Device.findOneAndUpdate(
        deviceIdentityQuery(d.ipAddress, scanOwner),
        {
          mac_address:      d.macAddress,
          hostname:         d.hostname,
          status:           'Online',
          operating_system: d.vendor !== 'Unknown' ? d.vendor : 'Unknown OS',
          device_type:      'Unknown',
          owner:            scanOwner,
          last_seen:        new Date()
        },
        { returnDocument: 'after', upsert: true }
      );
      discoveredDeviceIds.push(device._id);
    }

    console.log('[FULL SCAN] Complete. Total unique devices saved:', discoveredCount);

    await updateScan(scanId, {
      status:         'Completed',
      progress:       100,
      result_summary: `Full Discovery: found ${discoveredCount} unique device(s) across 5 passes.`,
      devices:        discoveredDeviceIds,
      ended_at:       new Date()
    });
    notifyScanUser(scanId);

  } catch (error) {
    if (error instanceof ScanCancelled) return;
    console.error('[FULL SCAN] Fatal runner error:', error.message);
    await updateScan(scanId, {
      status:        'Failed',
      error_message: 'Runner Error: ' + error.message,
      ended_at:      new Date()
    });
    notifyScanUser(scanId);
  }
}

module.exports = { runQuickScan, runFullDiscoveryScan, runDeepDiscoveryScan };
