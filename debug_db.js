const mongoose = require('mongoose');
const Scan = require('./server/models/Scan');
const User = require('./server/models/User');

async function checkData() {
  try {
    const MONGO_URI = 'mongodb://127.0.0.1:27017/cyberguard';
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB:', MONGO_URI);
    
    const scans = await Scan.find().populate('triggered_by');
    console.log(`\nFound ${scans.length} scans.`);
    scans.slice(-5).forEach(s => {
      console.log(`ScanID: ${s._id}`);
      console.log(`  Type: ${s.scan_type}`);
      console.log(`  Target: ${s.target}`);
      console.log(`  TriggeredBy Raw: ${s.triggered_by ? 'Exists' : 'NULL'}`);
      if (s.triggered_by) {
        console.log(`  TriggeredBy User: ${s.triggered_by.name} (${s.triggered_by.role})`);
      }
    });

    const users = await User.find();
    console.log(`\nFound ${users.length} users.`);
    users.forEach(u => console.log(`UserName: ${u.name}, ID: ${u._id}`));

    await mongoose.disconnect();
  } catch (err) {
    console.error('Error:', err.message);
  }
}

checkData();
