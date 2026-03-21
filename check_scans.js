const mongoose = require('mongoose');
const Scan = require('./server/models/Scan');

mongoose.connect('mongodb://127.0.0.1:27017/cyberguard').then(async () => {
    const scans = await Scan.find().sort({ created_at: -1 }).limit(5);
    console.log(JSON.stringify(scans, null, 2));
    process.exit(0);
});
