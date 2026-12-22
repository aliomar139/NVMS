// Shared by exportDb.js and importDb.js.
const path = require('path');

module.exports = {
  BACKUP: path.join(__dirname, '..', '..', 'backup.json'),
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cyberguard',
  COLLECTIONS: {
    users: require('../models/User'),
    devices: require('../models/Device'),
    scans: require('../models/Scan'),
    vulnerabilities: require('../models/Vulnerability'),
    policies: require('../models/Policy'),
    reports: require('../models/ShiftReport'),
  },
};
