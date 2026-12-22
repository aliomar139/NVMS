// One definition of "breaks a port policy", used by the server and the UI.
const isBlockingPolicy = (policy) => /^(Denied|Closed|Block|Blocked)$/i.test(policy.status || '');
const isRequiredPolicy = (policy) => /^Open$/i.test(policy.status || '');

const policyMatchesPort = (policy, portInfo) => {
  if (parseInt(policy.port, 10) !== parseInt(portInfo.port, 10)) return false;

  const policyProtocol = (policy.protocol || '').toLowerCase();
  const portProtocol = (portInfo.protocol || '').toLowerCase();
  const service = (portInfo.service || '').toLowerCase();

  return policyProtocol === portProtocol
    || policyProtocol === service
    || (service && service !== 'unknown' && policyProtocol.includes(service))
    || (policyProtocol && policyProtocol !== 'unknown' && service.includes(policyProtocol));
};

/** True when the device breaks the policy. Devices never port-scanned are not judged. */
const breaksPolicy = (device, policy) => {
  const ports = device.open_ports || [];
  if (isBlockingPolicy(policy)) return ports.some((port) => policyMatchesPort(policy, port));
  if (isRequiredPolicy(policy)) return ports.length > 0 && !ports.some((port) => policyMatchesPort(policy, port));
  return false;
};

module.exports = { isBlockingPolicy, policyMatchesPort, breaksPolicy };
