// Rules shared by the server and the website. These need no database.
const test = require('node:test');
const assert = require('node:assert/strict');
const { breaksPolicy, policyMatchesPort } = require('../src/shared/policyRules');
const { canAccessFeature, isOwner, scopeQueryToUserRole } = require('../src/shared/rbac');
const { isValidTarget } = require('../server/utils/validateTarget');

test('a closed-port policy is broken by an open port, by number and protocol', () => {
  const telnet = { port: 23, protocol: 'tcp', status: 'Closed' };
  assert.equal(breaksPolicy({ open_ports: [{ port: 23, protocol: 'tcp', service: 'telnet' }] }, telnet), true);
  assert.equal(breaksPolicy({ open_ports: [{ port: 22, protocol: 'tcp', service: 'ssh' }] }, telnet), false);
  assert.equal(policyMatchesPort(telnet, { port: 23, protocol: 'udp', service: 'unknown' }), false);
});

test('a must-be-open policy does not judge a device that was never port scanned', () => {
  const web = { port: 443, protocol: 'tcp', status: 'Open' };
  assert.equal(breaksPolicy({ open_ports: [] }, web), false);
  assert.equal(breaksPolicy({ open_ports: [{ port: 22, protocol: 'tcp' }] }, web), true);
});

test('only admins manage people and see data of others', () => {
  assert.equal(canAccessFeature({ role: 'admin' }, 'userManagement'), true);
  assert.equal(canAccessFeature({ role: 'analyst' }, 'userManagement'), false);
  assert.equal(canAccessFeature({ role: 'admin' }, 'no-such-feature'), false);
  assert.deepEqual(scopeQueryToUserRole({}, { id: 'a', role: 'user' }, 'owner'), { owner: 'a' });
  assert.deepEqual(scopeQueryToUserRole({}, { id: 'a', role: 'admin' }, 'owner'), {});
  assert.equal(isOwner({ id: 'a' }, 'b'), false);
});

test('scan targets', () => {
  for (const good of ['192.168.1.10', '192.168.1.0/24', '192.168.1.1-50', 'localhost', 'http://localhost:8580/x']) assert.equal(isValidTarget(good), true, good);
  for (const bad of ['', '-iL', '--script=x', '1.1.1.1; ls', '192.168.1.0/99', 'a b', null]) assert.equal(isValidTarget(bad), false, String(bad));
});
