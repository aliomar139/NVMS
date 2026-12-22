// Turns "this open port breaks a policy" into findings. Every scan that sees
// ports, and every policy change, goes through here.
const Policy = require('../models/Policy');
const Vulnerability = require('../models/Vulnerability');
const { isBlockingPolicy, policyMatchesPort } = require('../../src/shared/policyRules');

const policyFindingCode = (policy) => `POLICY-${(policy.policy_id || String(policy._id)).replace(/^#/, '')}-${policy.port}`;

const buildFinding = (policy, port, device, { scanId = null, evidence }) => ({
  scan_id: scanId,
  device_id: device._id,
  policy_id: policy._id,
  owner: device.owner,
  title: `[${policy.policy_id}] Policy Violation: Port ${port.port} Open`,
  cve_id: policyFindingCode(policy),
  severity_level: policy.violation_risk_level || 'High',
  cvss_score: null, // no scanner gives policy violations a score
  port: port.port,
  protocol: port.protocol || policy.protocol,
  service_name: port.service || 'Unknown',
  description: `Port ${port.port} (${port.protocol || policy.protocol}) is open but policy requires it to be ${policy.status}.`,
  evidence: `${evidence} Policy ID: ${policy.policy_id}.`,
  remediation: `Close or filter port ${port.port} on ${device.ip_address} to comply with the security policy.`,
});

/** Replaces a device's policy findings with what its ports break now. Returns how many. */
const refreshDevicePolicyFindings = async (device, openPorts, { scanId, source }) => {
  await Vulnerability.deleteMany({ device_id: device._id, cve_id: { $regex: /^POLICY-/ } });
  const policies = (await Policy.find()).filter(isBlockingPolicy);
  const findings = openPorts.flatMap((port) => {
    const policy = policies.find((item) => policyMatchesPort(item, port));
    return policy ? [buildFinding(policy, port, device, { scanId, evidence: `Detected via ${source}.` })] : [];
  });
  if (findings.length) await Vulnerability.insertMany(findings);
  return findings.length;
};

module.exports = { policyFindingCode, buildFinding, refreshDevicePolicyFindings };
