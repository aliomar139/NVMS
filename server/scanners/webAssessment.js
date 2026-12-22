// Web assessment: ffuf looks for pages, then ZAP tests them.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const Device = require('../models/Device');
const Vulnerability = require('../models/Vulnerability');
const { getDefaultFfufWordlist, FFUF_CMD } = require('./toolPaths');
const {
  WEB_ASSESSMENT_PROFILES,
  FFUF_LAB_TARGETS,
  isWebPort,
  buildWebTargetUrl,
  parseTargetPort,
} = require('./webTargets');
const { ensureZapOnline, zapApiOrLog, zapApi } = require('./zap');
const { getScanOwnerId } = require('../services/access');
const notifyScanUser = require('../services/notifyScanUser');
const {
  ScanCancelled,
  isCancelled,
  stopIfCancelled,
  trackProcess,
  untrackProcess,
  updateScan,
} = require('../services/scanControl');
const { wait } = require('../utils/process');

// ─── TARGETED NUCLEI SCAN ───────────────────────────────────────── //
async function runWebAssessmentScan(scanId, payload) {
  const os = require('os');
  const tempDir = os.tmpdir();
  const ffufWordlist = getDefaultFfufWordlist();
  const ffufOutputFile = path.join(tempDir, `ffuf_web_${scanId}.json`);
  const profile = WEB_ASSESSMENT_PROFILES[payload.scanType] || WEB_ASSESSMENT_PROFILES['Full Web Assessment'];
  const scanOwner = await getScanOwnerId(scanId);

  try {
    console.log('\n==============================================');
    console.log('[WEB ASSESSMENT] Starting ffuf + ZAP assessment');
    console.log('[WEB ASSESSMENT] Scan ID:', scanId.toString());

    await updateScan(scanId, { status: 'Running', progress: 5 });

    if (profile.ffuf && !ffufWordlist) {
      throw new Error('FFUF_WORDLIST is not configured and no default SecLists common.txt wordlist was found.');
    }

    const selectedIds = payload.selectedDeviceIds || [];
    const devices = await Device.find({ _id: { $in: selectedIds }, ip_address: { $exists: true, $ne: null } });
    if (devices.length === 0) {
      throw new Error('None of the selected devices have valid IP addresses.');
    }

    await updateScan(scanId, {
      devices: devices.map(d => d._id),
      $push: { live_logs: `[SYS] Loaded ${devices.length} selected device(s).` }
    });

    // Some profiles are pinned to a specific lab environment (by port) so the
    // combined ffuf + ZAP lab demo and the ffuf-only content discovery run
    // against the app they are tuned for instead of every discovered web port.
    let restrictPorts = Array.isArray(profile.restrictPorts) ? profile.restrictPorts : null;
    let restrictLabel = profile.restrictLabel;

    // The ffuf-only Content Discovery profile exposes a UI switch to flip its
    // target between the two lab apps.
    if (payload.scanType === 'Content Discovery' && FFUF_LAB_TARGETS[payload.ffufTarget]) {
      const chosen = FFUF_LAB_TARGETS[payload.ffufTarget];
      restrictPorts = [chosen.port];
      restrictLabel = chosen.label;
    }

    if (restrictPorts) {
      await updateScan(scanId, {
        $push: { live_logs: `[SYS] ${profile.profile} is restricted to ${restrictLabel || restrictPorts.join(', ')}.` }
      });
    }

    const targetContext = new Map();
    for (const device of devices) {
      const openPorts = device.open_ports || [];
      for (const portInfo of openPorts) {
        if (!isWebPort(portInfo.port, portInfo.service)) continue;
        if (restrictPorts && !restrictPorts.includes(parseInt(portInfo.port, 10))) continue;
        const url = buildWebTargetUrl(device.ip_address, portInfo.port, portInfo.service);
        targetContext.set(url, {
          deviceId: device._id,
          port: parseInt(portInfo.port, 10),
          protocol: url.startsWith('https') ? 'https' : (portInfo.protocol || 'tcp'),
          service_name: portInfo.service || 'http'
        });
      }
    }

    if (targetContext.size === 0 && payload.target && /^https?:\/\//i.test(payload.target)) {
      const port = parseTargetPort(payload.target);
      if (!restrictPorts || restrictPorts.includes(port)) targetContext.set(payload.target.replace(/\/$/, ''), {
        deviceId: devices[0]._id,
        port,
        protocol: payload.target.startsWith('https') ? 'https' : 'http',
        service_name: 'http'
      });
    }

    const baseTargets = Array.from(targetContext.keys());
    if (baseTargets.length === 0) {
      if (restrictPorts) {
        throw new Error(`${profile.profile} only runs against ${restrictLabel || `port ${restrictPorts.join('/')}`}. Select a device exposing that port (e.g. the lab container) and try again.`);
      }
      throw new Error('Selected devices have no discovered web ports. Run a discovery scan first or select assets with HTTP/HTTPS ports.');
    }

    await updateScan(scanId, {
      progress: 10,
      $push: { live_logs: `[SYS] Generated ${baseTargets.length} web target(s): ${baseTargets.join(', ')}` }
    });

    const runFfuf = (targetUrl) => {
      return new Promise((resolve) => {
        const safeId = targetUrl.replace(/[^a-z0-9]/gi, '_').slice(0, 80);
        const outputFile = ffufOutputFile.replace('.json', `_${safeId}.json`);
        const args = [
          '-u', `${targetUrl.replace(/\/$/, '')}/FUZZ`,
          '-w', ffufWordlist,
          '-of', 'json',
          '-o', outputFile,
          '-mc', '200,204,301,302,307,308,401,403',
          '-t', payload.intensity === 'aggressive' ? '80' : '40'
        ];

        updateScan(scanId, { $push: { live_logs: `[ffuf] Discovering paths on ${targetUrl}` } }).catch(() => {});
        const proc = spawn(FFUF_CMD, args);
        trackProcess(scanId, proc);

        let stderr = '';
        proc.stderr.on('data', data => {
          stderr += data.toString();
        });

        proc.on('close', code => {
          untrackProcess(scanId, proc);
          const results = [];
          try {
            if (fs.existsSync(outputFile)) {
              const parsed = JSON.parse(fs.readFileSync(outputFile, 'utf8'));
              for (const item of parsed.results || []) {
                if (item.url) results.push(item);
              }
              fs.unlinkSync(outputFile);
            }
          } catch (err) {
            updateScan(scanId, { $push: { live_logs: `[ffuf] Could not parse output for ${targetUrl}: ${err.message}` } }).catch(() => {});
          }

          updateScan(scanId, {
            $push: { live_logs: `[ffuf] ${targetUrl} completed with code ${code}; discovered ${results.length} path(s).` }
          }).catch(() => {});
          resolve({ targetUrl, code, results, stderr });
        });

        proc.on('error', err => {
          untrackProcess(scanId, proc);
          updateScan(scanId, { $push: { live_logs: `[ffuf] Failed to start: ${err.message}` } }).catch(() => {});
          resolve({ targetUrl, code: -1, results: [], stderr: err.message });
        });
      });
    };

    const ffufResults = [];
    if (profile.ffuf) {
      for (const targetUrl of baseTargets) {
        const result = await runFfuf(targetUrl);
        stopIfCancelled(scanId);
        ffufResults.push(result);
      }
    } else {
      await updateScan(scanId, { $push: { live_logs: '[ffuf] Skipped for this web assessment profile.' } });
    }

    await updateScan(scanId, { progress: 35 });

    const discoveredUrls = new Set(baseTargets);
    for (const item of ffufResults.flatMap(r => r.results)) {
      if (item.url) discoveredUrls.add(item.url);
    }

    const configuredLimit = payload.intensity === 'aggressive' ? Math.max(profile.urlLimit, 80) : profile.urlLimit;
    const zapTargets = configuredLimit > 0 ? Array.from(discoveredUrls).slice(0, configuredLimit) : [];

    if (profile.zapAccess || profile.zapSpider || profile.zapActive) {
      await updateScan(scanId, {
        $push: { live_logs: `[ZAP] Sending ${zapTargets.length} URL(s) to OWASP ZAP. Make sure ZAP is running on ${process.env.ZAP_API_URL || `http://${process.env.ZAP_HOST || '127.0.0.1'}:${process.env.ZAP_PORT || '8080'}`}.` }
      });

      await ensureZapOnline(scanId);

      for (const targetUrl of zapTargets) {
        stopIfCancelled(scanId);
        await zapApiOrLog(
          scanId,
          '/JSON/core/action/accessUrl/',
          { url: targetUrl, followRedirects: 'true' },
          `Access URL ${targetUrl}`
        );
      }

      await updateScan(scanId, { progress: 45, $push: { live_logs: '[ZAP] Target URLs loaded into the Sites tree.' } });
    } else {
      await updateScan(scanId, { progress: 80, $push: { live_logs: '[ZAP] Skipped for this web assessment profile.' } });
    }

    if (profile.zapSpider) {
      for (const targetUrl of baseTargets) {
        const spider = await zapApiOrLog(scanId, '/JSON/spider/action/scan/', {
          url: targetUrl,
          maxChildren: payload.intensity === 'aggressive' ? '20' : String(profile.spiderChildren),
          recurse: 'true'
        }, `Spider start ${targetUrl}`);
        if (!spider || !spider.scan) continue;
        const spiderId = spider.scan;
        let status = 0;
        while (status < 100) {
          await wait(2000);
          if (isCancelled(scanId)) await zapApi('/JSON/spider/action/stop/', { scanId: spiderId }).catch(() => {});
          stopIfCancelled(scanId);
          const statusResponse = await zapApiOrLog(
            scanId,
            '/JSON/spider/view/status/',
            { scanId: spiderId },
            `Spider status ${targetUrl}`
          );
          if (!statusResponse) break;
          status = parseInt(statusResponse.status || '100', 10);
          await updateScan(scanId, {
            progress: Math.min(60, 45 + Math.floor(status * 0.15)),
            $push: { live_logs: `[ZAP] Spider ${targetUrl}: ${status}%` }
          }).catch(() => {});
        }
      }
    } else if (profile.zapAccess || profile.zapActive) {
      await updateScan(scanId, { progress: 60, $push: { live_logs: '[ZAP] Spider skipped for this profile.' } });
    }

    if (profile.zapActive) {
      await updateScan(scanId, { progress: 62, $push: { live_logs: '[ZAP] Starting active scan phase.' } });

      for (const targetUrl of baseTargets) {
        const activeScan = await zapApiOrLog(scanId, '/JSON/ascan/action/scan/', {
          url: targetUrl,
          recurse: 'true',
          inScopeOnly: 'false'
        }, `Active scan start ${targetUrl}`);
        if (!activeScan || !activeScan.scan) continue;
        const activeScanId = activeScan.scan;
        let status = 0;
        while (status < 100) {
          await wait(3000);
          if (isCancelled(scanId)) await zapApi('/JSON/ascan/action/stop/', { scanId: activeScanId }).catch(() => {});
          stopIfCancelled(scanId);
          const statusResponse = await zapApiOrLog(
            scanId,
            '/JSON/ascan/view/status/',
            { scanId: activeScanId },
            `Active scan status ${targetUrl}`
          );
          if (!statusResponse) break;
          status = parseInt(statusResponse.status || '100', 10);
          await updateScan(scanId, {
            progress: Math.min(88, 62 + Math.floor(status * 0.26)),
            $push: { live_logs: `[ZAP] Active scan ${targetUrl}: ${status}%` }
          }).catch(() => {});
        }
      }
    } else if (profile.zapAccess || profile.zapSpider) {
      await updateScan(scanId, { progress: 88, $push: { live_logs: '[ZAP] Active scan skipped for this profile.' } });
    }

    await updateScan(scanId, { progress: 90, $push: { live_logs: '[ZAP] Collecting alerts.' } });

    stopIfCancelled(scanId);
    const alertMap = new Map();
    if (profile.zapAccess || profile.zapSpider || profile.zapActive) {
      for (const targetUrl of baseTargets) {
        const response = await zapApiOrLog(scanId, '/JSON/core/view/alerts/', {
          baseurl: targetUrl,
          start: '0',
          count: '9999'
        }, `Collect alerts ${targetUrl}`);
        if (!response) continue;
        for (const alert of response.alerts || []) {
          const key = `${alert.alert}|${alert.risk}|${alert.url}|${alert.param || ''}`;
          if (!alertMap.has(key)) alertMap.set(key, alert);
        }
      }
    }

    const cvssByRisk = {
      High: 7.5,
      Medium: 5.0,
      Low: 2.5,
      Informational: 0,
      Info: 0
    };

    const docs = [];
    const firstContext = Array.from(targetContext.values())[0];

    if (profile.includeFfufFindings) for (const ffufItem of ffufResults.flatMap(r => r.results)) {
      let context = firstContext;
      let parsedUrl;
      try {
        parsedUrl = new URL(ffufItem.url);
        context = targetContext.get(parsedUrl.origin) || firstContext;
      } catch (err) {
        parsedUrl = { pathname: ffufItem.input?.FUZZ || 'unknown', href: ffufItem.url };
      }

      docs.push({
        scan_id: scanId,
        first_seen_scan_id: scanId,
        device_id: context.deviceId,
        owner: scanOwner,
        title: `ffuf: Discovered ${parsedUrl.pathname}`,
        cve_id: 'N/A',
        severity_level: ffufItem.status === 401 || ffufItem.status === 403 ? 'Low' : 'Info',
        cvss_score: ffufItem.status === 401 || ffufItem.status === 403 ? 2.5 : 0,
        port: context.port,
        protocol: context.protocol,
        service_name: context.service_name,
        description: 'ffuf discovered a reachable web path during content discovery.',
        evidence: `URL ${ffufItem.url} returned HTTP ${ffufItem.status} with ${ffufItem.length} bytes.`,
        remediation: 'Review whether this path should be publicly reachable and restrict access when appropriate.',
        detected_at: new Date(),
        last_seen: new Date(),
        status: 'Open'
      });
    }

    for (const alert of alertMap.values()) {
      let origin = null;
      try { origin = new URL(alert.url).origin; } catch (err) {}
      const context = targetContext.get(origin) || firstContext;
      const risk = alert.risk === 'Informational' ? 'Info' : (alert.risk || 'Info');
      docs.push({
        scan_id: scanId,
        first_seen_scan_id: scanId,
        device_id: context.deviceId,
        owner: scanOwner,
        title: `ZAP: ${alert.alert}`,
        cve_id: alert.cweid && alert.cweid !== '-1' ? `CWE-${alert.cweid}` : 'N/A',
        severity_level: risk,
        cvss_score: cvssByRisk[alert.risk] || cvssByRisk[risk] || 0,
        port: context.port,
        protocol: context.protocol,
        service_name: context.service_name,
        description: alert.description || alert.riskdesc || 'OWASP ZAP reported this issue during web application scanning.',
        evidence: [
          `URL: ${alert.url}`,
          alert.param ? `Parameter: ${alert.param}` : null,
          alert.evidence ? `Evidence: ${alert.evidence}` : null,
          alert.attack ? `Attack: ${alert.attack}` : null,
          alert.confidence ? `Confidence: ${alert.confidence}` : null
        ].filter(Boolean).join('\n'),
        remediation: alert.solution || 'Review the ZAP alert and apply the recommended secure coding or configuration fix.',
        detected_at: new Date(),
        last_seen: new Date(),
        status: 'Open'
      });
    }

    let insertedCount = 0;
    let updatedCount = 0;
    for (const doc of docs) {
      const existing = await Vulnerability.findOne({
        device_id: doc.device_id,
        title: doc.title,
        port: doc.port
      });

      if (existing) {
        await Vulnerability.findByIdAndUpdate(existing._id, {
          scan_id: scanId,
          owner: scanOwner,
          last_seen: new Date(),
          status: 'Open',
          evidence: doc.evidence
        });
        updatedCount++;
      } else {
        await new Vulnerability(doc).save();
        insertedCount++;
      }
    }

    await updateScan(scanId, {
      status: 'Completed',
      progress: 100,
      result_summary: `Full web assessment completed. Recorded ${insertedCount} new and updated ${updatedCount} existing findings. ZAP reported ${alertMap.size} alert(s).`,
      ended_at: new Date()
    });
    notifyScanUser(scanId);
  } catch (error) {
    if (error instanceof ScanCancelled) return;
    console.error('[WEB ASSESSMENT] Fatal error:', error.message);
    await updateScan(scanId, {
      status: 'Failed',
      error_message: 'Web assessment failed: ' + error.message,
      result_summary: 'Web assessment failed before completion.',
      ended_at: new Date(),
      $push: { live_logs: `[SYS] Web assessment failed: ${error.message}` }
    });
    notifyScanUser(scanId);
  }
}

module.exports = { runWebAssessmentScan };
