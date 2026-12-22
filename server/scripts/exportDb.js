// npm run db:export: saves this database to backup.json in the project folder.
// The file holds real addresses and password hashes, so git ignores it.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const mongoose = require('mongoose');
const { collectBackup } = require('../services/backup');
const { BACKUP, MONGO_URI } = require('./backupFile');

const run = async () => {
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  const data = await collectBackup();
  fs.writeFileSync(BACKUP, JSON.stringify(data, null, 2), { mode: 0o600 });
  console.log(`Saved to ${BACKUP}. Keep it private: it holds password hashes and your network's addresses.`);
};

run()
  .catch((error) => { console.error('The export failed:', error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
