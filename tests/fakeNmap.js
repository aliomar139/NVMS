// Loaded into the server under test (node -r). Replaces Nmap with a program that
// takes 1.5 seconds and reports one device with Telnet open, so no test ever
// touches a real network.
const childProcess = require('child_process');

const REPORT = '<nmaprun><host><status state="up"/><address addr="10.9.9.9" addrtype="ipv4"/><ports><port protocol="tcp" portid="23"><state state="open"/><service name="telnet"/></port></ports></host></nmaprun>';
const realSpawn = childProcess.spawn;

childProcess.spawn = (command, args, options) => {
  if (command !== 'fake-nmap') return realSpawn(command, args, options);
  console.log('FAKE_NMAP', args.join(' '));
  return realSpawn(process.execPath, ['-e', `setTimeout(() => console.log('${REPORT}'), 1500)`]);
};
