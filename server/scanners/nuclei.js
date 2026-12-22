// Nuclei scans for known weaknesses.
const fs = require('fs');
const { spawn } = require('child_process');
const Device = require('../models/Device');
const Vulnerability = require('../models/Vulnerability');
const { NUCLEI_CMD } = require('./toolPaths');
const { getScanOwnerId } = require('../services/access');
const notifyScanUser = require('../services/notifyScanUser');
const {
  ScanCancelled,
  stopIfCancelled,
  trackProcess,
  untrackProcess,
  updateScan,
} = require('../services/scanControl');

async function runNucleiTargetedScan(scanId, payload) {
  const os = require('os');
  const tempDir = os.tmpdir();
  const path = require('path');
  const scanOwner = await getScanOwnerId(scanId);
  
  const webTargetFile = path.join(tempDir, `web_targets_${scanId}.txt`);
  const netTargetFile = path.join(tempDir, `net_targets_${scanId}.txt`);

  const SERVICE_TAG_MAP = {
    // Web Tech
    'wordpress': 'wordpress', 'joomla': 'joomla', 'drupal': 'drupal', 'magento': 'magento',
    'php': 'php', 'java': 'java', 'asp.net': 'aspnet', 'python': 'python',
    // Databases
    'mysql': 'mysql', 'postgresql': 'postgres', 'mssql': 'mssql', 'redis': 'redis', 'mongodb': 'mongodb',
    // Network Services
    'ssh': 'ssh', 'ftp': 'ftp', 'rdp': 'rdp', 'vnc': 'vnc', 'smb': 'smb', 'snmp': 'snmp',
    'telnet': 'telnet', 'smtp': 'smtp', 'imap': 'imap', 'pop3': 'pop3', 'dns': 'dns',
    // IoT/Industrial/Other
    'mqtt': 'mqtt', 'modbus': 'modbus', 'docker': 'docker', 'kubernetes': 'k8s'
  };

  try {
    console.log('\\n==============================================');
    console.log(`[NUCLEI SCAN] Starting Targeted Nuclei Scan`);
    console.log(`[NUCLEI SCAN] Mode: ${payload.scanType} | Intensity: ${payload.intensity}`);

    await updateScan(scanId, { status: 'Running', progress: 5 });

    const selectedIds = payload.selectedDeviceIds || [];
    if (selectedIds.length === 0) {
      throw new Error('No devices selected for targeted validation.');
    }

    // 1. Fetch devices STRICTLY for READ
    const devices = await Device.find({ _id: { $in: selectedIds }, ip_address: { $exists: true, $ne: null } });
    if (devices.length === 0) {
      throw new Error('None of the selected devices have valid IP addresses.');
    }

    await updateScan(scanId, { devices: devices.map(d => d._id) });

    // 2. Generate Contextual Targets
    const webPorts = [80, 443, 8080, 8580, 8443, 8000, 8888, 3000, 3001, 5000];
    const webTargetsMap = new Map();
    const networkTargetsMap = new Map();
    const discoveredWebTags = new Set();
    const discoveredNetTags = new Set();

    for (const device of devices) {
      let openPorts = device.open_ports || [];
      const devId = device._id.toString();
      const ip = device.ip_address;
      
      // Specialized logic for local lab profiles. The host/IP still comes from
      // the selected device; only the Docker host-port is assumed.
      if (payload.scanType === 'DVWA Vulnerability Scan') {
         openPorts = [{ port: 8580, service: 'http', protocol: 'tcp' }];
      } else if (payload.scanType === 'Juice Shop Vulnerability Scan') {
         openPorts = [{ port: 3001, service: 'http', protocol: 'tcp' }];
      }

      for (const p of openPorts) {
        let portNum = parseInt(p.port, 10);
        if (isNaN(portNum)) continue;

        // Specialized filtering for lab profiles
        if (payload.scanType === 'DVWA Vulnerability Scan') {
           if (portNum !== 8580) continue;
        } else if (payload.scanType === 'Juice Shop Vulnerability Scan') {
           if (portNum !== 3001) continue;
        }

        if (webPorts.includes(portNum) || p.service === 'http') {
          const proto = 'http'; // Force all URLs to be http per user request
          const webStr = `${proto}://${ip}:${portNum}`;
          webTargetsMap.set(webStr, { deviceId: devId, port: portNum, protocol: proto, service_name: p.service || proto });
          
          // Add service-specific web tags if known
          if (p.service && SERVICE_TAG_MAP[p.service.toLowerCase()]) {
            discoveredWebTags.add(SERVICE_TAG_MAP[p.service.toLowerCase()]);
          }
        } else {
          const netStr = `${ip}:${portNum}`;
          networkTargetsMap.set(netStr, { deviceId: devId, port: portNum, protocol: p.protocol || 'tcp', service_name: p.service || 'unknown' });
          
          // Add service-specific network tags if known
          if (p.service && SERVICE_TAG_MAP[p.service.toLowerCase()]) {
            discoveredNetTags.add(SERVICE_TAG_MAP[p.service.toLowerCase()]);
          }
        }
      }
    }

    const webTargets = Array.from(webTargetsMap.keys());
    const networkTargets = Array.from(networkTargetsMap.keys());
    
    console.log(`[NUCLEI SCAN] Generated ${webTargets.length} Web targets and ${networkTargets.length} Network targets.`);
    await updateScan(scanId, { $push: { live_logs: `[SYS] Resolved ${webTargets.length} web target(s) and ${networkTargets.length} network target(s).` } }).catch(() => {});

    if (webTargets.length === 0 && networkTargets.length === 0) {
      await updateScan(scanId, {
        status: 'Failed',
        error_message: 'Selected devices have no known open ports. Target generation failed.',
        ended_at: new Date()
      });
      notifyScanUser(scanId);
      throw new Error('Selected devices have no known open ports. Target generation failed. Bypassing scan intentionally to protect devices.');
    }

    // 3. Mode -> Templates Mapping
    let selectedWebTemplates = [];
    let selectedNetTemplates = [];

    switch(payload.scanType) {
      case 'Web Validation':
        selectedWebTemplates = ['http', 'exposure', 'misconfig', 'tech', 'vuln', ...discoveredWebTags];
        break;
      case 'Network Services':
        selectedNetTemplates = ['network', 'default-login', ...discoveredNetTags];
        break;
      case 'Exposure Review':
        selectedWebTemplates = ['exposure', 'default-login', ...discoveredWebTags];
        selectedNetTemplates = ['exposure', 'default-login', ...discoveredNetTags];
        break;
      case 'CVE Detection':
        selectedWebTemplates = ['cve', ...discoveredWebTags];
        selectedNetTemplates = ['cve', ...discoveredNetTags];
        break;
      case 'DVWA Vulnerability Scan':
        selectedWebTemplates = ['cve', 'exposure', 'misconfig', 'default-login', 'vuln', 'tech'];
        break;
      case 'Juice Shop Vulnerability Scan':
        selectedWebTemplates = ['tech', 'exposure', 'misconfig'];
        break;
      case 'Deep Validation':
        selectedWebTemplates = ['http', 'exposure', 'misconfig', 'tech', 'vuln', 'cve', 'default-login', ...discoveredWebTags];
        selectedNetTemplates = ['network', 'exposure', 'misconfig', 'tech', 'vuln', 'cve', 'default-login', ...discoveredNetTags];
        break;
      case 'Smart Quick Scan':
      default:
        selectedWebTemplates = ['tech', 'exposure', 'misconfig', 'vuln', ...discoveredWebTags];
        selectedNetTemplates = ['network', 'default-login', ...discoveredNetTags];
        break;
    }

    const finalWebTargets = selectedWebTemplates.length > 0 ? webTargets : [];
    const finalNetTargets = selectedNetTemplates.length > 0 ? networkTargets : [];

    if (finalWebTargets.length > 0) {
      await updateScan(scanId, { $push: { live_logs: `[SYS] Selected web templates: ${selectedWebTemplates.join(', ')}` } }).catch(() => {});
    }
    if (finalNetTargets.length > 0) {
      await updateScan(scanId, { $push: { live_logs: `[SYS] Selected network templates: ${selectedNetTemplates.join(', ')}` } }).catch(() => {});
    }

    // 4. Create local target files
    if (finalWebTargets.length > 0) fs.writeFileSync(webTargetFile, finalWebTargets.join('\n'));
    if (finalNetTargets.length > 0) fs.writeFileSync(netTargetFile, finalNetTargets.join('\n'));

    // 5. Intensity Tuning
    let concurrency = '20';
    let timeout = '5';
    let retries = '1';

    if (payload.scanType === 'Juice Shop Vulnerability Scan') {
      concurrency = '5';
      timeout = '10';
      retries = '0';
    } else if (payload.scanType === 'DVWA Vulnerability Scan') {
      concurrency = '50';
      timeout = '5';
      retries = '1';
    } else if (payload.intensity === 'fast' || payload.intensity === 'light') {
      concurrency = '30';
      timeout = '3';
      retries = '0';
    } else if (payload.intensity === 'aggressive') {
      concurrency = '100';
      timeout = '10';
      retries = '2';
    }

    const findingDocsMap = new Map();
    let infoCount = 0;
    const infoDedupeSet = new Set();
    
    const normalizeUrlHost = (urlStr) => {
      try { return new URL(urlStr.startsWith('http') ? urlStr : `http://${urlStr}`).hostname; }
      catch(e) { return urlStr.split(':')[0].replace(/^https?:\/\//, ''); }
    };

    // Run Nuclei Wrapper
    const executeNuclei = (targetFile, templates, kind) => {
      return new Promise((resolve, reject) => {
        if (!fs.existsSync(targetFile) || templates.length === 0) {
          return resolve({ kind, code: 0 }); // Nothing to do
        }

        let tagsArg = templates.join(',');
        const finalArgs = [
          // Without -no-stdin Nuclei waits forever for input on the pipe Node opens.
          '-no-stdin', '-l', targetFile,
          '-jsonl', '-nc', '-nmhe',
          '-c', concurrency, '-timeout', timeout, '-retries', retries,
          '-tags', tagsArg
        ];

        const cmdStr = `nuclei ${finalArgs.join(' ')}`;
        console.log(`[NUCLEI SCAN] Executing on ${kind} targets: ${cmdStr}`);
        updateScan(scanId, { $push: { live_logs: `[SYS] Launched command: ${cmdStr}` } }).catch(() => {});
        const proc = spawn(NUCLEI_CMD, finalArgs);
        
        // Push this independent process to the universally tracked structure
        trackProcess(scanId, proc);

        let buffer = '';

        // Capture raw Engine Info/Warnings directly to the live streaming logs
        proc.stderr.on('data', (data) => {
          const lines = data.toString().split('\n');
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (!line) continue;
            
            const chunk = line.trim();
            const cleanChunk = chunk.replace(/\x1b\[[0-9;]*m/g, '');
            
            process.stdout.write(line + (i === lines.length - 1 ? '' : '\n'));

            if (cleanChunk.startsWith('[INF]') || cleanChunk.startsWith('[WRN]') || cleanChunk.startsWith('[ERR]')) {
              updateScan(scanId, { $push: { live_logs: cleanChunk } }).catch(() => {});
            }
          }
        });

        proc.stdout.on('data', (data) => {
          if (payload.scanType === 'DVWA Vulnerability Scan') {
             process.stdout.write(data); // Stream raw stdout directly to terminal
          }
          buffer += data.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep the last incomplete part in the buffer

          for (const line of lines) {
            const chunk = line.trim();
            if (!chunk) continue;
            try {
              const finding = JSON.parse(chunk);
              const matchedTarget = finding['matched-at'] || finding['host'] || '';
              const findingIp = matchedTarget.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
              
              const metaMap = kind === 'web' ? webTargetsMap : networkTargetsMap;

              let deviceContext = null;
              const findingRealIp = finding.ip || '';
              
              const findingHostNormalized = normalizeUrlHost(matchedTarget);
              
              for (const [key, ctx] of metaMap.entries()) {
                const keyIp = key.replace(/^https?:\/\//, '').split(':')[0];
                const keyHostNormalized = normalizeUrlHost(key);
                
                if (findingHostNormalized === keyHostNormalized || findingIp === keyIp || (findingRealIp && findingRealIp === keyIp)) {
                  deviceContext = ctx;
                  break;
                }
              }

              // Fallback for single-device isolated lab templates resolving anomalous internal hostnames (e.g. Docker localhost)
              if (!deviceContext && metaMap.size === 1) {
                deviceContext = Array.from(metaMap.values())[0];
                updateScan(scanId, { $push: { live_logs: `[SYS] Using single-target fallback for finding ${finding['template-id'] || 'unknown'}` } }).catch(() => {});
              }

              if (deviceContext) {
                const severityString = (finding.info && finding.info.severity) ? finding.info.severity.toLowerCase() : 'info';
                const templateId = finding['template-id'] || 'unknown';
                const titleStr = finding.info && finding.info.name ? finding.info.name : templateId;
                const findingType = finding.type || 'http';
                const findingHost = finding.host || matchedTarget;
                const matchedStr = finding['extracted-results'] ? ` ["${finding['extracted-results'].join('","')}"]` : '';
                
                // Reconstruct exact CLI output syntax mapping for the frontend rendering engine
                const logLine = `[${templateId}] [${findingType}] [${severityString}] ${findingHost}${matchedStr}`;

                console.log(logLine); // Push the perfectly formatted line to real-time Node terminal
                updateScan(scanId, { $push: { live_logs: logLine } }).catch(() => {});

                if (severityString === 'info') {
                   const infoKey = `${templateId}_${findingHost}`;
                   if (!infoDedupeSet.has(infoKey)) {
                      infoDedupeSet.add(infoKey);
                      infoCount++;
                   }
                }

                const isVuln = ['low', 'medium', 'high', 'critical'].includes(severityString);
                
                if (isVuln || payload.scanType === 'Exposure Review') {
                  
                  let remediationStr = 'None provided.';
                  if (finding.info && finding.info.remediation) {
                    remediationStr = finding.info.remediation;
                  }

                  let cveStr = 'N/A';
                  if (finding.info && finding.info.classification && finding.info.classification['cve-id']) {
                    cveStr = finding.info.classification['cve-id'][0];
                  }

                  const cvssMap = { 'critical': 10.0, 'high': 7.5, 'medium': 5.0, 'low': 2.5 };
                  const cvss = cvssMap[severityString] || 0;

                  const dedupeKey = `${scanId}_${deviceContext.deviceId}_${titleStr}_${matchedTarget}_${deviceContext.port}`;
                  if (!findingDocsMap.has(dedupeKey)) {
                    findingDocsMap.set(dedupeKey, {
                      scan_id: scanId,
                      device_id: deviceContext.deviceId,
                      owner: scanOwner,
                      title: `Nuclei: ${titleStr}`,
                      cve_id: cveStr,
                      severity_level: severityString.charAt(0).toUpperCase() + severityString.slice(1),
                      cvss_score: cvss,
                      port: deviceContext.port,
                      protocol: deviceContext.protocol,
                      service_name: deviceContext.service_name,
                      description: finding.info && finding.info.description ? finding.info.description : `Detected template ${finding['template-id']}`,
                      evidence: `Matched at ${matchedTarget}. Extracted results: ${finding['extracted-results'] ? finding['extracted-results'].join(', ') : 'None'}`,
                      remediation: remediationStr
                    });
                  }
                }
              }
            } catch (e) {
              const cleanChunk = chunk.replace(/\x1b\[[0-9;]*m/g, '');
              // Pipe orphaned stdout metrics bypassing the JSON parser natively backwards to MongoDB
              if (cleanChunk.startsWith('[INF]') || cleanChunk.startsWith('[WRN]') || cleanChunk.startsWith('[ERR]')) {
                updateScan(scanId, { $push: { live_logs: cleanChunk } }).catch(() => {});
              } else if (payload.scanType === 'DVWA Vulnerability Scan' && cleanChunk.startsWith('[')) {
                
                updateScan(scanId, { $push: { live_logs: cleanChunk } }).catch(() => {});
                
                const match = cleanChunk.match(/^\[(.*?)\] \[(.*?)\] \[(.*?)\] (.*?)(?: \[(.*)\])?$/);
                if (match) {
                   const [_, templateId, findingType, severityString, matchedTarget, extracted] = match;

                   if (severityString === 'info') {
                      const infoKey = `${templateId}_${matchedTarget}`;
                      if (!infoDedupeSet.has(infoKey)) {
                         infoDedupeSet.add(infoKey);
                         infoCount++;
                      }
                   }
                   
                   let deviceContext = null;
                   const metaMap = kind === 'web' ? webTargetsMap : networkTargetsMap;
                   if (metaMap.size > 0) deviceContext = Array.from(metaMap.values())[0];

                   if (deviceContext) {
                     const isVuln = ['low', 'medium', 'high', 'critical'].includes(severityString);
                     if (isVuln) {
                       const cvssMap = { 'critical': 10.0, 'high': 7.5, 'medium': 5.0, 'low': 2.5 };
                       const dedupeKey = `${scanId}_${deviceContext.deviceId}_${templateId}_${matchedTarget}_${deviceContext.port}`;
                       if (!findingDocsMap.has(dedupeKey)) {
                         findingDocsMap.set(dedupeKey, {
                           scan_id: scanId,
                           device_id: deviceContext.deviceId,
                           owner: scanOwner,
                           title: `Nuclei: ${templateId}`,
                           cve_id: 'N/A',
                           severity_level: severityString.charAt(0).toUpperCase() + severityString.slice(1),
                           cvss_score: cvssMap[severityString] || 0,
                           port: deviceContext.port,
                           protocol: deviceContext.protocol,
                           service_name: deviceContext.service_name,
                           description: `Detected template ${templateId}`,
                           evidence: `Matched at ${matchedTarget}. Extracted: ${extracted || 'None'}`,
                           remediation: 'None provided.'
                         });
                       }
                     }
                   }
                }
              }
            }
          }
        });

        proc.on('close', (code) => {
          untrackProcess(scanId, proc);
          updateScan(scanId, { $push: { live_logs: `[SYS] Process ${kind} exited with code ${code}` } }).catch(() => {});
          resolve({ kind, code });
        });

        proc.on('error', (err) => {
          untrackProcess(scanId, proc);
          console.error(`[NUCLEI SCAN] Process execution error on ${kind} targets:`, err);
          updateScan(scanId, { $push: { live_logs: `[SYS] Process ${kind} encountered error: ${err.message}` } }).catch(() => {});
          resolve({ kind, code: -1, error: err.message });
        });
      });
    };

    // 6. Execute Processes Wait
    await updateScan(scanId, { progress: 30 });
    
    let completedProcesses = 0;
    const progressPacer = () => {
      completedProcesses++;
      if (completedProcesses === 1) {
         updateScan(scanId, { progress: 60 }).catch(() => {});
      }
    };
    
    const results = await Promise.all([
      executeNuclei(webTargetFile, selectedWebTemplates, 'web').then(r => { progressPacer(); return r; }),
      executeNuclei(netTargetFile, selectedNetTemplates, 'network').then(r => { progressPacer(); return r; })
    ]);
    
    stopIfCancelled(scanId);
    const failedProcess = results.find(r => r.code !== 0);
    if (failedProcess) {
      throw new Error(`${failedProcess.kind} nuclei process failed with exit code ${failedProcess.code}${failedProcess.error ? ': ' + failedProcess.error : ''}`);
    }

    // 7. Reconcile Findings (Lifecycle Management)
    await updateScan(scanId, { progress: 85 });
    
    const currentFindings = Array.from(findingDocsMap.values());
    let insertedCount = 0;
    let upDatedCount = 0;
    let reconciledSolvedCount = 0;

    // We reconcile per device that was actually scanned
    for (const device of devices) {
      const deviceId = device._id;
      
      // 1. Get all currently 'Open' Nuclei vulnerabilities for this device
      // We only target those with "Nuclei: " prefix to avoid touching other scanner types
      const existingOpen = await Vulnerability.find({ 
        device_id: deviceId, 
        status: 'Open', 
        title: { $regex: /^Nuclei: / } 
      });

      const findingsForDevice = currentFindings.filter(f => f.device_id.toString() === deviceId.toString());
      const matchedExistingIds = new Set();

      for (const finding of findingsForDevice) {
        // Try to find a match in the 'Open' list
        // Match criteria: title, port, and device_id
        const match = existingOpen.find(ex => 
          ex.title === finding.title && 
          ex.port === finding.port
        );

        if (match) {
          // Update existing
          await Vulnerability.findByIdAndUpdate(match._id, {
            last_seen: new Date(),
            scan_id: scanId,
            owner: scanOwner,
            evidence: finding.evidence // Update evidence with latest
          });
          matchedExistingIds.add(match._id.toString());
          upDatedCount++;
        } else {
          // Insert new
          await new Vulnerability({
            ...finding,
            first_seen_scan_id: scanId,
            detected_at: new Date(),
            last_seen: new Date(),
            status: 'Open'
          }).save();
          insertedCount++;
        }
      }

      // 2. Mark "Solved"
      // If an existing 'Open' vulnerability for this device was NOT seen in this scan, mark as Solved
      // IMPORTANT: We only do this if the vulnerability's port was actually in the target list for this scan
      const scannedPorts = new Set();
      const webPortsMatched = Array.from(webTargetsMap.values()).filter(v => v.deviceId === deviceId.toString()).map(v => v.port);
      const netPortsMatched = Array.from(networkTargetsMap.values()).filter(v => v.deviceId === deviceId.toString()).map(v => v.port);
      [...webPortsMatched, ...netPortsMatched].forEach(p => scannedPorts.add(p));

      for (const ex of existingOpen) {
        if (!matchedExistingIds.has(ex._id.toString()) && scannedPorts.has(ex.port)) {
          await Vulnerability.findByIdAndUpdate(ex._id, { status: 'Solved' });
          reconciledSolvedCount++;
        }
      }
    }

    await updateScan(scanId, {
      status: 'Completed',
      progress: 100,
      result_summary: `Targeted validation completed against ${devices.length} assets. Discovered ${insertedCount} new, updated ${upDatedCount} existing, and resolved ${reconciledSolvedCount} vulnerabilities. Found ${infoCount} informational findings.`,
      ended_at: new Date()
    });
    notifyScanUser(scanId);
    console.log(`[NUCLEI SCAN] Completed cleanly. Found ${insertedCount} items.`);

  } catch (error) {
    if (error instanceof ScanCancelled) return;
    console.error('[NUCLEI SCAN] Fatal error:', error.message);
    await updateScan(scanId, {
      status: 'Failed',
      error_message: 'Targeted scanning logic failed: ' + error.message,
      ended_at: new Date()
    });
    notifyScanUser(scanId);
  } finally {
    if (fs.existsSync(webTargetFile)) fs.unlinkSync(webTargetFile);
    if (fs.existsSync(netTargetFile)) fs.unlinkSync(netTargetFile);
  }
}

module.exports = { runNucleiTargetedScan };
