// Starts the real server on its own port and database, with a fake Nmap.
const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const ROOT = path.join(__dirname, '..');
const MONGO = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/nvms_test';
const PORT = process.env.TEST_PORT || '5099';
const API = `http://127.0.0.1:${PORT}/api`;
const PASSWORD = 'password123';
const QUICK = 'Quick Scan (Ping Sweep)';

let server;
let log = '';
let admin;
let hash;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const model = (name) => require(`../server/models/${name}`);

const startServer = async () => {
  server = spawn(process.execPath, ['-r', path.join(__dirname, 'fakeNmap.js'), 'server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT, HOST: '127.0.0.1', MONGO_URI: MONGO, JWT_SECRET: 'only-for-tests', NMAP_PATH: 'fake-nmap', SMTP_USER: '', SMTP_PASS: '' },
  });
  const from = log.length;
  server.stdout.on('data', (data) => { log += data; });
  server.stderr.on('data', (data) => { log += data; });
  for (let i = 0; i < 60 && !(log.slice(from).includes('Successfully connected') && log.slice(from).includes('server running')); i += 1) await wait(250);
};
const stopServer = () => new Promise((resolve) => { server.once('exit', resolve); server.kill(); });

const call = async (method, url, { token = admin, body } = {}) => {
  const response = await fetch(API + url, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const login = async (email) => (await call('POST', '/auth/login', { token: null, body: { email, password: PASSWORD } })).body.token;
const account = (email, role) => model('User').create({ name: email, email, role, password_hash: hash });
const startScan = async (scanType) => (await call('POST', '/data/scans/start', { body: { target: '10.9.9.0/24', scanType } })).body.scanId;
const statusOf = async (id) => (await model('Scan').findById(id).lean()).status;
const finished = async (id) => { for (let i = 0; i < 80 && ['Pending', 'Running'].includes(await statusOf(id)); i += 1) await wait(250); return statusOf(id); };
const launches = () => log.split('FAKE_NMAP').length - 1;

before(async () => {
  if (!/test/i.test(new URL(MONGO).pathname)) throw new Error('TEST_MONGO_URI must name a database with "test" in it: it is emptied.');
  await mongoose.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  hash = await bcrypt.hash(PASSWORD, 4);
  await account('admin@x.test', 'admin');
  await startServer();
  admin = await login('admin@x.test');
});
after(async () => {
  if (server) await stopServer();
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('a request without a valid session is refused', async () => {
  assert.equal((await call('GET', '/data/devices', { token: null })).status, 401);
  assert.equal((await call('GET', '/data/devices', { token: 'nonsense' })).status, 401);
});

test('a changed role and a deleted account count at once', async () => {
  const second = await account('second@x.test', 'admin');
  const token = await login('second@x.test');
  assert.equal((await call('GET', '/data/users', { token })).status, 200);
  await call('PUT', `/data/users/${second._id}/role`, { body: { role: 'user' } });
  assert.equal((await call('GET', '/data/users', { token })).status, 403);
  await call('DELETE', `/data/users/${second._id}`);
  assert.equal((await call('GET', '/data/devices', { token })).status, 401);
});

test('an account made with capitals in the email can sign in', async () => {
  assert.equal((await call('POST', '/data/users', { body: { name: 'New', email: 'New.Person@X.test', password: PASSWORD, role: 'user' } })).status, 201);
  assert.ok(await login('new.person@x.test'));
});

for (const scanType of [QUICK, 'Full Discovery Scan', 'Deep Discovery (Aggressive)', 'Full Scan (Ports & OS)']) {
  test(`cancelling stops: ${scanType}`, async () => {
    await model('Device').deleteMany({});
    await model('Device').create([{ ip_address: '10.9.9.9', status: 'Online' }, { ip_address: '10.9.9.8', status: 'Online' }]);
    const from = launches();
    const id = await startScan(scanType);
    await wait(700);
    assert.equal((await call('POST', `/data/scans/${id}/cancel`)).status, 200);
    await wait(4500);
    assert.equal(await statusOf(id), 'Cancelled');
    assert.equal(launches() - from, 1, 'no further Nmap run may start');
  });
}

test('a finished port scan records the open port and the policy it breaks', async () => {
  await model('Policy').create({ policy_id: '#POL-001', port: 23, protocol: 'tcp', status: 'Closed', violation_risk_level: 'Critical' });
  await model('Device').deleteMany({});
  const device = await model('Device').create({ ip_address: '10.9.9.9', status: 'Online' });
  const { body } = await call('POST', '/data/scans/portscan', { body: { target: '10.9.9.9', deviceId: device._id } });
  assert.equal(await finished(body.scanId), 'Completed');
  const findings = await model('Vulnerability').find({ device_id: device._id }).lean();
  assert.equal(findings.length, 1);
  assert.equal(findings[0].cve_id, 'POLICY-POL-001-23');
  assert.equal(findings[0].severity_level, 'Critical');

  await call('DELETE', `/data/devices/${device._id}`);
  assert.equal(await model('Vulnerability').countDocuments({ device_id: device._id }), 0, 'findings go with the device');
});

test('no more scans start at once than Settings allow', async () => {
  await call('PUT', '/data/system/config', { body: { scanPreferences: { maxConcurrentScans: 1 } } });
  const id = await startScan(QUICK);
  const second = await call('POST', '/data/scans/start', { body: { target: '10.9.9.0/24', scanType: QUICK } });
  assert.equal(second.status, 409);
  assert.match(second.body.error, /already running/);
  assert.equal(await finished(id), 'Completed');
  await call('PUT', '/data/system/config', { body: { scanPreferences: { maxConcurrentScans: 5 } } });
});

test('a planned scan needs a date', async () => {
  assert.equal((await call('POST', '/data/scans/start', { body: { target: '10.9.9.0/24', scanType: 'Scheduled Scan' } })).status, 400);
});

test('a backup without an admin or with damaged records changes nothing', async () => {
  const users = await model('User').countDocuments();
  for (const body of [{ devices: [] }, { users: [] }, { users: [{ email: 'x' }] }, { users: [{ name: 'A', email: 'a@x.test', password_hash: 'x', role: 'admin' }], devices: [{ hostname: 'no address' }] }]) {
    assert.equal((await call('POST', '/data/system/import', { body })).status, 400);
  }
  assert.equal(await model('User').countDocuments(), users);
});

test('a backup brings everything back, without the mail password', async () => {
  await call('PUT', '/data/system/config', { body: { smtp: { host: 'mail.x.test', user: 'me', password: 'mail-secret' } } });
  await call('POST', '/data/reports', { body: { shiftDateTime: new Date(), activityLog: 'Quiet night' } });
  const backup = (await call('GET', '/data/system/export')).body;
  assert.ok(!JSON.stringify(backup).includes('mail-secret'));
  await model('ShiftReport').deleteMany({});
  assert.equal((await call('POST', '/data/system/import', { body: backup })).status, 200);
  assert.equal(await model('ShiftReport').countDocuments(), 1);
  assert.equal((await model('SystemSettings').findOne()).smtp.password, 'mail-secret', 'the stored one is kept');
});

test('a restart marks interrupted scans as failed', async () => {
  const id = await startScan('Full Discovery Scan');
  await wait(500);
  await stopServer();
  await startServer();
  for (let i = 0; i < 20 && await statusOf(id) === 'Running'; i += 1) await wait(100);
  assert.equal(await statusOf(id), 'Failed');
});
