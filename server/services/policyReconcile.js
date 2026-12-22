// Keeps findings in step when a policy is added, changed or removed.
const Device = require('../models/Device');
const Vulnerability = require('../models/Vulnerability');
const { isBlockingPolicy, policyMatchesPort } = require('../../src/shared/policyRules');
const { policyFindingCode, buildFinding } = require('./policyFindings');

async function removePolicyFindings(policy) {
  const legacyCode = `POLICY-${policy.port}-${(policy.protocol || '').toUpperCase()}`;
  await Vulnerability.deleteMany({
    $or: [
      { policy_id: policy._id },
      { cve_id: policyFindingCode(policy) },
      { cve_id: legacyCode }
    ]
  });
}

async function applyPolicyToExistingDevices(policy) {
  // Reconcile rather than append so changing a policy never leaves stale alerts.
  await removePolicyFindings(policy);
  if (!isBlockingPolicy(policy)) return 0;

  const devices = await Device.find({ 'open_ports.0': { $exists: true } });
  const findings = [];

  for (const device of devices) {
    const matchingPort = (device.open_ports || []).find(portInfo => policyMatchesPort(policy, portInfo));
    if (!matchingPort) continue;

    findings.push(buildFinding(policy, matchingPort, device, { evidence: 'Re-evaluated from the latest stored device port listing.' }));
  }

  if (findings.length > 0) await Vulnerability.insertMany(findings);
  return findings.length;
}

module.exports = { applyPolicyToExistingDevices, removePolicyFindings };
