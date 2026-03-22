const fs = require('fs');
const path = require('path');

const apiPath = path.join(__dirname, 'server', 'routes', 'api.js');
let apiJs = fs.readFileSync(apiPath, 'utf8');

// 1. Fix DVWA templates
apiJs = apiJs.replace(
  /case 'DVWA Vulnerability Scan':\r?\n\s*selectedWebTemplates = \['cve', 'exposure', 'misconfig', 'default-login'\];\r?\n\s*break;/,
  `case 'DVWA Vulnerability Scan':
        selectedWebTemplates = ['cves', 'exposures', 'misconfiguration', 'default-logins'];
        break;`
);

// 2. Wrap body of runNucleiTargetedScan in a try/catch/finally
apiJs = apiJs.replace(
  /if \(fs\.existsSync\(webTargetFile\)\) fs\.unlinkSync\(webTargetFile\);\r?\n\s*if \(fs\.existsSync\(netTargetFile\)\) fs\.unlinkSync\(netTargetFile\);/,
  ''
);

apiJs = apiJs.replace(
  /catch \(error\) \{\r?\n\s*console\.error\('\[NUCLEI SCAN\] Fatal error:', error\.message\);\r?\n\s*await Scan\.findByIdAndUpdate\(scanId, \{\r?\n\s*status: 'Failed',\r?\n\s*error_message: 'Targeted scanning logic failed: ' \+ error\.message,\r?\n\s*ended_at: new Date\(\)\r?\n\s*\}\);\r?\n\s*\}/,
  `catch (error) {
    console.error('[NUCLEI SCAN] Fatal error:', error.message);
    await Scan.findByIdAndUpdate(scanId, {
      status: 'Failed',
      error_message: 'Targeted scanning logic failed: ' + error.message,
      ended_at: new Date()
    });
  } finally {
    if (fs.existsSync(webTargetFile)) fs.unlinkSync(webTargetFile);
    if (fs.existsSync(netTargetFile)) fs.unlinkSync(netTargetFile);
  }`
);

// 3. Improve live logs
apiJs = apiJs.replace(
  /console\.log\(\`\[NUCLEI SCAN\] Generated \$\{webTargets\.length\} Web targets and \$\{networkTargets\.length\} Network targets\.\`\);/,
  `console.log(\`[NUCLEI SCAN] Generated \${webTargets.length} Web targets and \${networkTargets.length} Network targets.\`);
    await Scan.findByIdAndUpdate(scanId, { $push: { live_logs: \`[SYS] Resolved \${webTargets.length} web target(s) and \${networkTargets.length} network target(s).\` } }).catch(() => {});`
);

apiJs = apiJs.replace(
  /const finalNetTargets = selectedNetTemplates\.length > 0 \? networkTargets : \[\];/,
  `const finalNetTargets = selectedNetTemplates.length > 0 ? networkTargets : [];

    if (finalWebTargets.length > 0) {
        await Scan.findByIdAndUpdate(scanId, { $push: { live_logs: \`[SYS] Web templates: \${selectedWebTemplates.join(', ')}\` } }).catch(() => {});
    }
    if (finalNetTargets.length > 0) {
        await Scan.findByIdAndUpdate(scanId, { $push: { live_logs: \`[SYS] Network templates: \${selectedNetTemplates.join(', ')}\` } }).catch(() => {});
    }`
);

apiJs = apiJs.replace(
  /console\.log\(\`\[NUCLEI SCAN\] Executing on \$\{kind\} targets: nuclei \$\{finalArgs\.join\(' '\)\}\`\);\r?\n\s*const proc = spawn\('nuclei', finalArgs\);/,
  `const cmdStr = \`nuclei \${finalArgs.join(' ')}\`;
        console.log(\`[NUCLEI SCAN] Executing on \${kind} targets: \${cmdStr}\`);
        Scan.findByIdAndUpdate(scanId, { $push: { live_logs: \`[SYS] Launched \${kind} command: \${cmdStr}\` } }).catch(() => {});
        const proc = spawn('nuclei', finalArgs);`
);

apiJs = apiJs.replace(
  /return new Promise\(\(resolve, reject\) => \{\r?\n\s*if \(!fs\.existsSync\(targetFile\) \|\| templates\.length === 0\) \{\r?\n\s*return resolve\(0\);/,
  `return new Promise((resolve) => {
        if (!fs.existsSync(targetFile) || templates.length === 0) {
          return resolve({ kind, code: 0 });`
);

apiJs = apiJs.replace(
  /proc\.on\('close', \(code\) => \{\r?\n\s*untrackProcess\(scanId, proc\);\r?\n\s*resolve\(code\);\r?\n\s*\}\);/,
  `proc.on('close', (code) => {
          untrackProcess(scanId, proc);
          Scan.findByIdAndUpdate(scanId, { $push: { live_logs: \`[SYS] Process \${kind} exited with code \${code}\` } }).catch(() => {});
          resolve({ kind, code });
        });`
);

apiJs = apiJs.replace(
  /proc\.on\('error', \(err\) => \{\r?\n\s*untrackProcess\(scanId, proc\);\r?\n\s*console\.error\(\`\[NUCLEI SCAN\] Process execution error on \$\{kind\} targets:\`, err\);\r?\n\s*resolve\(-1\);\r?\n\s*\}\);/,
  `proc.on('error', (err) => {
          untrackProcess(scanId, proc);
          console.error(\`[NUCLEI SCAN] Process execution error on \${kind} targets:\`, err);
          Scan.findByIdAndUpdate(scanId, { $push: { live_logs: \`[SYS] Process \${kind} encountered error: \${err.message}\` } }).catch(() => {});
          resolve({ kind, code: -1, error: err.message });
        });`
);

apiJs = apiJs.replace(
  /await Promise\.all\(\[\r?\n\s*executeNuclei\(webTargetFile, selectedWebTemplates, 'web'\),\r?\n\s*executeNuclei\(netTargetFile, selectedNetTemplates, 'network'\)\r?\n\s*\]\);/,
  `const results = await Promise.all([
      executeNuclei(webTargetFile, selectedWebTemplates, 'web'),
      executeNuclei(netTargetFile, selectedNetTemplates, 'network')
    ]);
    
    const failedProcess = results.find(r => r.code !== 0);
    if (failedProcess) {
      throw new Error(\`\${failedProcess.kind} nuclei process failed with exit code \${failedProcess.code}\${failedProcess.error ? ': ' + failedProcess.error : ''}\`);
    }`
);

// Device context robust matching
apiJs = apiJs.replace(
  /let deviceContext = null;\r?\n\s*const findingRealIp = finding\.ip \|\| '';\r?\n\s*for \(const \[key, ctx\] of metaMap\.entries\(\)\) \{\r?\n\s*const keyIp = key\.replace\(\/\^https\?:\/\/\\/\/, ''\)\.split\(':'\)\[0\];\r?\n\s*if \(matchedTarget\.includes\(key\) \|\| finding\.host === key \|\| findingIp === keyIp \|\| findingRealIp === keyIp\) \{\r?\n\s*deviceContext = ctx;\r?\n\s*break;\r?\n\s*\}\r?\n\s*\}/,
  `let deviceContext = null;
              const findingRealIp = finding.ip || '';
              
              const normalizeUrlHost = (urlStr) => {
                try { return new URL(urlStr.startsWith('http') ? urlStr : \`http://\${urlStr}\`).hostname; }
                catch(e) { return urlStr.split(':')[0].replace(/^https?:\\/\\//, ''); }
              };
              
              const findingHostNormalized = normalizeUrlHost(matchedTarget);
              
              for (const [key, ctx] of metaMap.entries()) {
                const keyIp = key.replace(/^https?:\\/\\//, '').split(':')[0];
                const keyHostNormalized = normalizeUrlHost(key);
                
                if (findingHostNormalized === keyHostNormalized || findingIp === keyIp || (findingRealIp && findingRealIp === keyIp)) {
                  deviceContext = ctx;
                  break;
                }
              }`
);

// Fallback message
apiJs = apiJs.replace(
  /if \(!deviceContext && metaMap\.size === 1\) \{\r?\n\s*deviceContext = Array\.from\(metaMap\.values\(\)\)\[0\];\r?\n\s*\}/,
  `if (!deviceContext && metaMap.size === 1) {
                deviceContext = Array.from(metaMap.values())[0];
                Scan.findByIdAndUpdate(scanId, { $push: { live_logs: \`[SYS] Using single-target fallback for finding \${finding['template-id'] || 'unknown'}\` } }).catch(() => {});
              }`
);

// Deduplication map
apiJs = apiJs.replace(
  /const findingDocs = \[\];/g,
  `const findingDocsMap = new Map();`
);

apiJs = apiJs.replace(
  /findingDocs\.push\(\{\r?\n\s*scan_id: scanId,/,
  `const dedupeKey = \`\${scanId}_\${deviceContext.deviceId}_\${titleStr}_\${matchedTarget}_\${deviceContext.port}\`;
                  if (!findingDocsMap.has(dedupeKey)) {
                    findingDocsMap.set(dedupeKey, {
                      scan_id: scanId,`
);

apiJs = apiJs.replace(
  /remediation: remediationStr\r?\n\s*\}\);\r?\n\s*\}\r?\n\s*\}\r?\n\s*\}\r?\n\s*\} catch \(e\)/,
  `remediation: remediationStr
                    });
                  }
                }
              }
            } catch (e)`
);

apiJs = apiJs.replace(
  /let insertedCount = 0;\r?\n\s*if \(findingDocs\.length > 0\) \{\r?\n\s*await Vulnerability\.insertMany\(findingDocs\);\r?\n\s*insertedCount = findingDocs\.length;\r?\n\s*\}/,
  `const findingDocs = Array.from(findingDocsMap.values());
    let insertedCount = 0;
    if (findingDocs.length > 0) {
      await Vulnerability.insertMany(findingDocs);
      insertedCount = findingDocs.length;
    }`
);

fs.writeFileSync(apiPath, apiJs);
console.log('Update Complete');
