// Where exportDb.js writes and importDb.js reads.
const path = require('path');

module.exports = {
  BACKUP: path.join(__dirname, '..', '..', 'backup.json'),
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cyberguard',
};
