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

const exportDatabase = async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB. Exporting data...');

    const data = {
      users: await User.find({}),
      devices: await Device.find({}),
      scans: await Scan.find({}),
      vulnerabilities: await Vulnerability.find({}),
      policies: await Policy.find({})
    };

    const filePath = path.join(__dirname, 'seed-data.json');
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));

    console.log(`✅ Database successfully exported to: ${filePath}`);
    console.log('You can now commit this file to Git so others have the exact same data!');
  } catch (error) {
    console.error('Error exporting database:', error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
};

exportDatabase();
