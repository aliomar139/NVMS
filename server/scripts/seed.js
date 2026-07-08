require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Device = require('../models/Device');
const Scan = require('../models/Scan');
const Vulnerability = require('../models/Vulnerability');
const Policy = require('../models/Policy');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cyberguard';

const seedDatabase = async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Successfully connected to MongoDB');

    // Clear existing platform metrics but conditionally protect Users
    await Device.deleteMany({});
    await Scan.deleteMany({});
    await Vulnerability.deleteMany({});
    await Policy.deleteMany({});
    console.log('Cleared existing platform data (Devices, Scans, Vulns, Policies)');

    const userCount = await User.countDocuments();
    let users = []; // declared in outer scope so the summary log below can't throw
    if (userCount === 0) {
      console.log('No Users detected, seeding initial default accounts...');

      users = [
        { name: 'Admin User', email: 'admin@cyberguard.com', password: 'adminpassword123', role: 'admin' },
        { name: 'Security Analyst', email: 'analyst@cyberguard.com', password: 'analystpassword123', role: 'analyst' },
        { name: 'Standard User', email: 'user@cyberguard.com', password: 'userpassword123', role: 'user' }
      ];

      for (let userData of users) {
        const { name, email, password, role } = userData;
        const password_hash = await bcrypt.hash(password, 10);
        const user = new User({ name, email, password_hash, role });
        await user.save();
        console.log(`Created user: ${email} (Role: ${role})`);
      }
    } else {
      console.log('Existing Users detected. Skipping User reset to protect data.');
    }

    const adminUser = await User.findOne({ role: 'admin' }) || await User.findOne({});

    // Seed Devices
    const devicesData = [
      { ip_address: '192.168.1.105', mac_address: '00:1A:2B:3C:4D:5E', hostname: 'DB-Cluster-Primary', operating_system: 'Ubuntu 22.04 LTS', status: 'Online', last_seen: new Date() },
      { ip_address: '172.16.0.1', mac_address: 'F4:8E:38:AE:52:1B', hostname: 'Edge-Gateway-V4', operating_system: 'Cisco IOS XE', status: 'Offline', last_seen: new Date() },
      { ip_address: '10.0.4.22', mac_address: 'B8:27:EB:AA:BB:CC', hostname: 'Web-Server-01', operating_system: 'CentOS 8', status: 'Online', last_seen: new Date() },
      { ip_address: '10.0.4.55', mac_address: 'A1:B2:C3:D4:E5:F6', hostname: 'Exchange-Node-02', operating_system: 'Windows Server 2019', status: 'Online', last_seen: new Date() },
      { ip_address: '192.168.1.200', mac_address: '11:22:33:44:55:66', hostname: 'HR-Workstation-05', operating_system: 'Windows 11', status: 'Offline', last_seen: new Date() },
      { ip_address: '10.1.1.5', mac_address: 'AA:BB:CC:DD:EE:FF', hostname: 'Analytics-Engine-ML', operating_system: 'Debian 12', status: 'Online', last_seen: new Date() },
      { ip_address: '172.16.0.2', mac_address: 'F4:8E:38:AE:52:1C', hostname: 'Firewall-Internal', operating_system: 'pfSense', status: 'Online', last_seen: new Date() },
      { ip_address: '192.168.5.10', mac_address: '01:02:03:04:05:06', hostname: 'Jenkins-Build-Master', operating_system: 'Ubuntu 20.04 LTS', status: 'Online', last_seen: new Date() },
      { ip_address: '10.0.4.101', mac_address: 'E1:E2:E3:E4:E5:E6', hostname: 'K8s-Node-01', operating_system: 'Alpine Linux', status: 'Online', last_seen: new Date() },
      { ip_address: '10.0.4.102', mac_address: 'E1:E2:E3:E4:E5:E7', hostname: 'K8s-Node-02', operating_system: 'Alpine Linux', status: 'Offline', last_seen: new Date() }
    ];
    const insertedDevices = await Device.insertMany(devicesData);
    console.log('Created devices');

    // Seed Scans
    const scansData = [
      { scan_type: 'Full Scan', target: '192.168.1.0/24', scan_profile: 'Aggressive', triggered_by: adminUser._id, started_at: new Date(Date.now() - 3600000), ended_at: new Date(), duration_seconds: 3600, status: 'Completed', devices: insertedDevices.map(d => d._id) },
      { scan_type: 'Quick Scan', target: '172.16.0.1', scan_profile: 'Standard', triggered_by: adminUser._id, started_at: new Date(), status: 'Running', devices: [insertedDevices[1]._id] }
    ];
    const insertedScans = await Scan.insertMany(scansData);
    console.log('Created scans');

    // Seed Vulnerabilities
    const vulnsData = [
      { scan_id: insertedScans[0]._id, device_id: insertedDevices[0]._id, cve_id: 'CVE-2023-1234', severity_level: 'High', cvss_score: 8.5, title: 'OpenSSL Vulnerability', description: 'A testing mock vulnerability.', status: 'Open' },
      { scan_id: insertedScans[0]._id, device_id: insertedDevices[1]._id, cve_id: 'CVE-2024-5678', severity_level: 'Critical', cvss_score: 9.9, title: 'Log4j Injection', description: 'CRITICAL mock vulnerability.', status: 'Open' },
      { scan_id: insertedScans[1]._id, device_id: insertedDevices[2]._id, cve_id: 'CVE-2021-9999', severity_level: 'Low', cvss_score: 3.1, title: 'Outdated SSH', description: 'Low severity mock.', status: 'Closed' }
    ];
    await Vulnerability.insertMany(vulnsData);
    console.log('Created vulnerabilities');

    // Seed Policies
    const HOUR = 60 * 60 * 1000;
    const policiesData = [
      { policy_id: '#POL-001', port: 443, protocol: 'HTTPS / TLS', status: 'Allowed', last_action: 'Modified', last_modified_at: new Date(Date.now() - 2 * HOUR) },
      { policy_id: '#POL-002', port: 80, protocol: 'HTTP', status: 'Closed', last_action: 'Added', last_modified_at: new Date(Date.now() - 5 * HOUR) },
      { policy_id: '#POL-003', port: 22, protocol: 'SSH', status: 'Allowed (VPN Only)', last_action: 'Modified', last_modified_at: new Date(Date.now() - 24 * HOUR) },
      { policy_id: '#POL-004', port: 3389, protocol: 'RDP', status: 'Closed', last_action: 'Added', last_modified_at: new Date(Date.now() - 72 * HOUR) }
    ];
    await Policy.insertMany(policiesData);
    console.log('Created policies');

    console.log('\nSeed process completed successfully!');
    console.log('------------------------------------------------');
    if (users.length) {
      console.log('You can now log in with the following credentials:');
      users.forEach(u => {
        console.log(`Email: ${u.email} | Password: ${u.password} | Role: ${u.role}`);
      });
    } else {
      console.log('Existing users preserved — use your existing credentials to log in.');
    }
    console.log('------------------------------------------------\n');

  } catch (error) {
    console.error('Error seeding database:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
    process.exit(0);
  }
};

seedDatabase();
