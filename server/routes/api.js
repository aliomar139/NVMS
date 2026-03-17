const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const Device = require('../models/Device');
const Scan = require('../models/Scan');
const Vulnerability = require('../models/Vulnerability');
const User = require('../models/User');
const Policy = require('../models/Policy');
const { spawn } = require('child_process');
const xml2js = require('xml2js');

router.get('/devices', async (req, res) => {
  try {
    const devices = await Device.find();
    res.json(devices);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/devices/:id', async (req, res) => {
  try {
    const deleted = await Device.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Device not found.' });
    res.json({ message: 'Device deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/scans', async (req, res) => {
  try {
    const scans = await Scan.find().populate('devices').populate('triggered_by', 'name email');
    res.json(scans);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/vulnerabilities', async (req, res) => {
  try {
    const vulns = await Vulnerability.find().populate('device_id').populate('scan_id');
    res.json(vulns);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-password_hash');
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/users', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'All fields are required.' });
    }
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists.' });
    }
    const password_hash = await bcrypt.hash(password, 10);
    const newUser = new User({ name, email, password_hash, role });
    await newUser.save();
    
    const userToReturn = newUser.toObject();
    delete userToReturn.password_hash;
    res.status(201).json(userToReturn);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/users/:id/role', async (req, res) => {
  try {
    const { role } = req.body;
    if (!['admin', 'analyst', 'user'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    ).select('-password_hash');
    
    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json(updatedUser);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const deletedUser = await User.findByIdAndDelete(req.params.id);
    if (!deletedUser) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ message: 'User deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Policies
router.get('/policies', async (req, res) => {
  try {
    const policies = await Policy.find();
    res.json(policies);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/policies', async (req, res) => {
  try {
    const { port, protocol } = req.body;
    const existingPolicy = await Policy.findOne({ port, protocol });
    if (existingPolicy) {
      return res.status(400).json({ error: 'A policy with this exact port and protocol already exists.' });
    }
    
    const newPolicy = new Policy(req.body);
    await newPolicy.save();
    res.status(201).json(newPolicy);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/policies/:id', async (req, res) => {
  try {
    const oldPolicy = await Policy.findById(req.params.id);
    if (!oldPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }

    const { port, protocol } = req.body;
    const existingPolicy = await Policy.findOne({ 
      port, 
      protocol, 
      _id: { $ne: req.params.id } 
    });
    if (existingPolicy) {
      return res.status(400).json({ error: 'A policy with this exact port and protocol already exists.' });
    }

    const updatedPolicy = await Policy.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    if (!updatedPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }

    // Clean up vulnerabilities associated with the old policy values
    await Vulnerability.deleteMany({
      cve_id: `POLICY-${oldPolicy.port}-${oldPolicy.protocol.toUpperCase()}`
    });

    // If the new policy is NOT Denied, ensure those are removed as well
    if (!/^(Denied|Closed|Block|Blocked)$/i.test(updatedPolicy.status)) {
      await Vulnerability.deleteMany({
        cve_id: `POLICY-${updatedPolicy.port}-${updatedPolicy.protocol.toUpperCase()}`
      });
    } else {
      // If it IS Denied, retroactively apply this to existing devices that have this port open
      const affectedDevices = await Device.find({
        'open_ports': {
          $elemMatch: {
            port: updatedPolicy.port,
            protocol: { $regex: new RegExp(`^${updatedPolicy.protocol}$`, 'i') }
          }
        }
      });

      const newVulns = [];
      for (const device of affectedDevices) {
        const existingVuln = await Vulnerability.findOne({
          device_id: device._id,
          cve_id: `POLICY-${updatedPolicy.port}-${updatedPolicy.protocol.toUpperCase()}`
        });

        if (!existingVuln) {
          const portInfo = device.open_ports.find(p => p.port === updatedPolicy.port && p.protocol.toLowerCase() === updatedPolicy.protocol.toLowerCase());
          newVulns.push({
            scan_id: null,
            device_id: device._id,
            title: `Policy Violation: Port ${updatedPolicy.port} Open`,
            cve_id: `POLICY-${updatedPolicy.port}-${updatedPolicy.protocol.toUpperCase()}`,
            severity_level: 'High',
            cvss_score: 7.5,
            port: updatedPolicy.port,
            protocol: updatedPolicy.protocol,
            service_name: portInfo ? portInfo.service : 'Unknown',
            description: `The port ${updatedPolicy.port} (${updatedPolicy.protocol}) is open but your security policy dictates it should be ${updatedPolicy.status}.`,
            evidence: `Detected from latest device port scan. Matches policy ID ${updatedPolicy.policy_id}.`,
            remediation: `Close or filter port ${updatedPolicy.port} on the device (${device.ip_address}) to comply with your organization's security policies.`
          });
        }
      }

      if (newVulns.length > 0) {
        await Vulnerability.insertMany(newVulns);
      }
    }

    res.json(updatedPolicy);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/policies/:id', async (req, res) => {
  try {
    const deletedPolicy = await Policy.findByIdAndDelete(req.params.id);
    if (!deletedPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }

    // Since the policy is deleted, remove any policy violations associated with it
    await Vulnerability.deleteMany({
      cve_id: `POLICY-${deletedPolicy.port}-${deletedPolicy.protocol.toUpperCase()}`
    });

    res.json({ message: 'Policy deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Bulk delete all policies (also removes all policy-violation vulnerabilities)
router.delete('/policies', async (req, res) => {
  try {
    await Policy.deleteMany({});
    await Vulnerability.deleteMany({ cve_id: { $regex: /^POLICY-/ } });
    res.json({ message: 'All policies deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Bulk delete all devices (also removes all vulnerabilities and scans)
router.delete('/devices', async (req, res) => {
  try {
    await Device.deleteMany({});
    await Vulnerability.deleteMany({});
    await Scan.deleteMany({});
    res.json({ message: 'All devices deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ========== NMAP SCAN ROUTES ========== //

// 1. Start a scan asynchronously
router.post('/scans/start', async (req, res) => {
  try {
    const { target, scanType } = req.body;
    if (!target) {
      return res.status(400).json({ error: 'Target is required.' });
    }

    const newScan = new Scan({
      scan_type: 'Quick Scan',
      target: target,
      scan_profile: 'Ping Sweep',
      status: 'Pending',
      progress: 0,
      started_at: new Date()
    });
    
    await newScan.save();

    // Start background operation without blocking response
    runNmapScan(newScan._id, target);

    res.status(201).json({ 
      message: 'Scan started successfully', 
      scanId: newScan._id 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2. Poll the status of the scan
router.get('/scans/:id/status', async (req, res) => {
  try {
    const scan = await Scan.findById(req.params.id);
    if (!scan) {
      return res.status(404).json({ error: 'Scan not found.' });
    }
    res.json(scan);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 3. The actual asynchronous scanning function
async function runNmapScan(scanId, target) {
  try {
    console.log('\n==============================================');
    console.log('[NMAP] STARTING NMAP SCAN');
    console.log('[NMAP] Target:', target);
    console.log('[NMAP] Scan ID:', scanId.toString());
    
    // Set status to running
    await Scan.findByIdAndUpdate(scanId, { status: 'Running', progress: 10 });

    console.log('[NMAP] Executing: nmap -sn -oX - ' + target);
    // spawn nmap using ping sweep (-sn) and XML formatted output (-oX - stdout)
    const nmapProcess = spawn('nmap', ['-sn', '-oX', '-', target]);
    let xmlOutput = '';
    let errorOutput = '';

    nmapProcess.stdout.on('data', (data) => {
      xmlOutput += data.toString();
    });

    nmapProcess.stderr.on('data', (data) => {
      const line = data.toString().trim();
      if (line) console.log('[NMAP progress]:', line);
      errorOutput += data.toString();
    });

    nmapProcess.on('error', async (err) => {
      console.error('[NMAP] FAILED to start nmap process:', err.message);
      console.error('[NMAP] Is nmap installed and in your PATH?');
      await Scan.findByIdAndUpdate(scanId, {
        status: 'Failed',
        error_message: 'Failed to start Nmap. Is it installed and in your system PATH? Error: ' + err.message,
        ended_at: new Date()
      });
    });

    nmapProcess.on('close', async (code) => {
      console.log('[NMAP] Process finished with exit code:', code);

      if (code !== 0) {
        console.error('[NMAP] Non-zero exit. stderr was:', errorOutput);
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: 'Nmap exited with code ' + code + '. Error: ' + errorOutput,
          ended_at: new Date()
        });
        return;
      }

      console.log('[NMAP] XML output length:', xmlOutput.length, 'chars');
      await Scan.findByIdAndUpdate(scanId, { progress: 50 });

      if (xmlOutput.length < 10) {
        console.error('[NMAP] XML output is empty or too short — nmap may not be installed.');
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: 'Nmap produced no output. Is it installed? Try running "nmap --version" in your terminal.',
          ended_at: new Date()
        });
        return;
      }

      console.log('[NMAP] Parsing XML...');
      const parser = new xml2js.Parser();
      parser.parseString(xmlOutput, async (err, result) => {
        if (err) {
          console.error('[NMAP] XML parse error:', err.message);
          await Scan.findByIdAndUpdate(scanId, {
            status: 'Failed',
            error_message: 'XML parsing failed: ' + err.message,
            ended_at: new Date()
          });
          return;
        }

        try {
          const hosts = (result.nmaprun && result.nmaprun.host) ? result.nmaprun.host : [];
          console.log('[NMAP] Total hosts found in XML:', hosts.length);

          let discoveredCount = 0;
          const discoveredDeviceIds = [];

          for (const host of hosts) {
            const statusNode = host.status && host.status[0];
            if (!statusNode || statusNode.$.state !== 'up') continue;

            const addressNodes = host.address || [];
            const ipv4Node = addressNodes.find(addr => addr.$.addrtype === 'ipv4');
            if (!ipv4Node) continue;
            
            const ipAddress = ipv4Node.$.addr;
            const macNode = addressNodes.find(addr => addr.$.addrtype === 'mac');
            const macAddress = macNode ? macNode.$.addr : 'Unknown';
            const vendor = (macNode && macNode.$.vendor) ? macNode.$.vendor : 'Unknown';

            let hostname = 'Unknown';
            if (host.hostnames && host.hostnames[0] && host.hostnames[0].hostname) {
              hostname = host.hostnames[0].hostname[0].$.name;
            }

            console.log('[NMAP] Found device:', ipAddress, '| MAC:', macAddress, '| Vendor:', vendor, '| Hostname:', hostname);
            discoveredCount++;

            // Upsert device into MongoDB
            // device_type defaults to 'Phone' — ping sweep can't determine type,
            // and most unknown home network devices are phones/mobiles.
            const device = await Device.findOneAndUpdate(
              { ip_address: ipAddress },
              {
                mac_address: macAddress,
                hostname: hostname,
                status: 'Online',
                operating_system: vendor !== 'Unknown' ? vendor : 'Unknown OS',
                device_type: 'Phone',
                last_seen: new Date()
              },
              { new: true, upsert: true }
            );
            discoveredDeviceIds.push(device._id);
          }

          console.log('[NMAP] Scan complete. Discovered', discoveredCount, 'active devices.');

          await Scan.findByIdAndUpdate(scanId, {
            status: 'Completed',
            progress: 100,
            result_summary: 'Discovered ' + discoveredCount + ' active devices.',
            devices: discoveredDeviceIds,
            ended_at: new Date()
          });

        } catch (dbError) {
          console.error('[NMAP] Database error while saving devices:', dbError.message);
          await Scan.findByIdAndUpdate(scanId, {
            status: 'Failed',
            error_message: 'Database Error: ' + dbError.message,
            ended_at: new Date()
          });
        }
      });
    });

  } catch (error) {
    console.error('[NMAP] Fatal runner error:', error.message);
    await Scan.findByIdAndUpdate(scanId, {
      status: 'Failed',
      error_message: 'Runner Error: ' + error.message,
      ended_at: new Date()
    });
  }
}

// ─── PORT SCAN ROUTES ──────────────────────────────────────────────────────────

// 1. Start a port scan on a single device IP
router.post('/scans/portscan', async (req, res) => {
  try {
    const { target, deviceId } = req.body;
    if (!target) return res.status(400).json({ error: 'Target IP is required.' });

    const newScan = new Scan({
      scan_type: 'Port Scan',
      target: target,
      scan_profile: 'Service Version',
      status: 'Pending',
      progress: 0,
      started_at: new Date()
    });
    await newScan.save();

    // Fire and forget — don't await
    runPortScan(newScan._id, target, deviceId);

    res.status(201).json({ message: 'Port scan started', scanId: newScan._id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2. Async aggressive scanner — runs nmap -A on a single IP and enriches the Device document
async function runPortScan(scanId, target, deviceId) {
  try {
    console.log('\n[PORT SCAN] Starting aggressive scan (nmap -A) on:', target);
    await Scan.findByIdAndUpdate(scanId, { status: 'Running', progress: 10 });

    // -A = OS detection + version detection + script scanning + traceroute
    // --open = only show open ports to keep output clean
    const nmapProcess = spawn('nmap', ['-A', '--open', '-oX', '-', target]);
    let xmlOutput = '';
    let errorOutput = '';

    nmapProcess.stdout.on('data', (data) => { xmlOutput += data.toString(); });
    nmapProcess.stderr.on('data', (data) => {
      console.log('[PORT SCAN progress]:', data.toString().trim());
      errorOutput += data.toString();
    });

    nmapProcess.on('error', async (err) => {
      console.error('[PORT SCAN] Failed to start nmap:', err.message);
      await Scan.findByIdAndUpdate(scanId, {
        status: 'Failed',
        error_message: 'Failed to start Nmap: ' + err.message,
        ended_at: new Date()
      });
    });

    nmapProcess.on('close', async (code) => {
      console.log('[PORT SCAN] Nmap exited with code:', code);

      if (code !== 0) {
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: 'Nmap exited with code ' + code + ': ' + errorOutput,
          ended_at: new Date()
        });
        return;
      }

      await Scan.findByIdAndUpdate(scanId, { progress: 60 });

      const parser = new xml2js.Parser();
      parser.parseString(xmlOutput, async (err, result) => {
        if (err) {
          await Scan.findByIdAndUpdate(scanId, {
            status: 'Failed',
            error_message: 'XML parse error: ' + err.message,
            ended_at: new Date()
          });
          return;
        }

        try {
          const hostNode = result.nmaprun && result.nmaprun.host && result.nmaprun.host[0];
          if (!hostNode) {
            await Scan.findByIdAndUpdate(scanId, {
              status: 'Failed',
              error_message: 'No host found in scan output. Device may be offline.',
              ended_at: new Date()
            });
            return;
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

          console.log('[PORT SCAN] Hostname:', detectedHostname, '| MAC:', detectedMac, '| OS:', detectedOS);
          console.log('[PORT SCAN] Found', openPorts.length, 'open ports:', openPorts.map(p => p.port).join(', '));

          // ── Build update payload — only overwrite fields that nmap actually found ──
          const deviceUpdate = {
            open_ports: openPorts,
            last_seen: new Date()
          };
          if (detectedHostname) deviceUpdate.hostname = detectedHostname;
          if (detectedMac)      deviceUpdate.mac_address = detectedMac;
          if (detectedVendor)   deviceUpdate.operating_system = detectedVendor; // vendor as fallback OS label
          if (detectedOS)       deviceUpdate.operating_system = detectedOS;     // actual OS overrides vendor

          // Save enriched data to Device
          let targetDevice;
          if (deviceId) {
            targetDevice = await Device.findByIdAndUpdate(deviceId, deviceUpdate, { new: true });
          } else {
            targetDevice = await Device.findOneAndUpdate({ ip_address: target }, deviceUpdate, { new: true, upsert: true });
          }

          // ── Policy Violation Logic ──
          try {
            // Clean up previous policy violations for this device to reflect updated policies correctly
            await Vulnerability.deleteMany({
              device_id: targetDevice._id,
              cve_id: { $regex: /^POLICY-/ }
            });

            // Find all policies that indicate a port should be blocked
            const policies = await Policy.find({
              status: { $regex: /^(Denied|Closed|Block|Blocked)$/i }
            });

            const newVulns = [];
            for (const portInfo of openPorts) {
              const matchedPolicy = policies.find(p => p.port === portInfo.port && p.protocol.toLowerCase() === portInfo.protocol.toLowerCase());
              if (matchedPolicy) {
                newVulns.push({
                  scan_id: scanId,
                  device_id: targetDevice._id,
                  title: `Policy Violation: Port ${portInfo.port} Open`,
                  cve_id: `POLICY-${portInfo.port}-${portInfo.protocol.toUpperCase()}`,
                  severity_level: 'High',
                  cvss_score: 7.5,
                  port: portInfo.port,
                  protocol: portInfo.protocol,
                  service_name: portInfo.service,
                  description: `The port ${portInfo.port} (${portInfo.protocol}) is open but your security policy dictates it should be ${matchedPolicy.status}.`,
                  evidence: `Detected open via Nmap Port Scan. Matches policy ID ${matchedPolicy.policy_id}.`,
                  remediation: `Close or filter port ${portInfo.port} on the device (${targetDevice.ip_address || target}) to comply with your organization's security policies.`
                });
              }
            }

            if (newVulns.length > 0) {
              await Vulnerability.insertMany(newVulns);
              console.log(`[PORT SCAN] Created ${newVulns.length} vulnerabilities from policy violations for device ${targetDevice._id}`);
            }
          } catch (policyErr) {
            console.error('[PORT SCAN] Failed to execute policy checks:', policyErr.message);
          }

          await Scan.findByIdAndUpdate(scanId, {
            status: 'Completed',
            progress: 100,
            result_summary: `Found ${openPorts.length} open port(s)${detectedOS ? ` | OS: ${detectedOS}` : ''} on ${target}`,
            ended_at: new Date()
          });

          console.log('[PORT SCAN] Complete. Device record enriched.');
        } catch (dbErr) {
          console.error('[PORT SCAN] DB error:', dbErr.message);
          await Scan.findByIdAndUpdate(scanId, {
            status: 'Failed',
            error_message: 'DB error: ' + dbErr.message,
            ended_at: new Date()
          });
        }
      });
    });

  } catch (error) {
    console.error('[PORT SCAN] Fatal error:', error.message);
    await Scan.findByIdAndUpdate(scanId, {
      status: 'Failed',
      error_message: 'Runner error: ' + error.message,
      ended_at: new Date()
    });
  }
}

module.exports = router;
