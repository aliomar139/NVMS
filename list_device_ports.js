const mongoose = require('mongoose');
const Device = require('./server/models/Device');

mongoose.connect('mongodb://127.0.0.1:27017/cyberguard').then(async () => {
    const devices = await Device.find();
    devices.forEach(d => {
        console.log(`IP: ${d.ip_address} | Hostname: ${d.hostname} | Ports: ${JSON.stringify(d.open_ports)}`);
    });
    process.exit(0);
});
