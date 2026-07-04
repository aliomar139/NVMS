require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

const User = require('../models/User');
const Device = require('../models/Device');
const Scan = require('../models/Scan');
const Vulnerability = require('../models/Vulnerability');
const Policy = require('../models/Policy');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cyberguard';

const importDatabase = async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB. Preparing to import data...');

    const filePath = path.join(__dirname, 'seed-data.json');
    if (!fs.existsSync(filePath)) {
      console.error(`Error: Data file not found at ${filePath}. Make sure it was pushed to Git.`);
      process.exit(1);
    }

    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    // Clear existing local data to cleanly overwrite
    await User.deleteMany({});
    await Device.deleteMany({});
    await Scan.deleteMany({});
    await Vulnerability.deleteMany({});
    await Policy.deleteMany({});
    console.log('Cleared existing local databases for clean import.');

    // Re-insert exact data mappings exported from the source machine
    if (data.users && data.users.length > 0) await User.insertMany(data.users);
    if (data.devices && data.devices.length > 0) await Device.insertMany(data.devices);
    if (data.scans && data.scans.length > 0) await Scan.insertMany(data.scans);
    if (data.vulnerabilities && data.vulnerabilities.length > 0) await Vulnerability.insertMany(data.vulnerabilities);
    if (data.policies && data.policies.length > 0) await Policy.insertMany(data.policies);

    console.log('✅ Import Successful!');
    console.log(`Imported ${data.users.length} Users, ${data.devices.length} Devices, and all associated analytics.`);
    
  } catch (error) {
    console.error('Error importing database:', error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
};

importDatabase();
