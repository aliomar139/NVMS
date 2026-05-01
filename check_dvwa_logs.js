const mongoose = require('mongoose');
const Scan = require('./server/models/Scan');

mongoose.connect('mongodb://127.0.0.1:27017/cyberguard').then(async () => {
    const scan = await Scan.findOne({ scan_type: 'DVWA Vulnerability Scan' }).sort({ created_at: -1 });
    if (scan) {
        console.log(`Scan ID: ${scan._id}`);
        console.log(`Status: ${scan.status}`);
        console.log(`Error: ${scan.error_message}`);
        console.log(`Logs:\n${scan.live_logs.join('\n')}`);
    } else {
        console.log('No DVWA scan found.');
    }
    process.exit(0);
});
