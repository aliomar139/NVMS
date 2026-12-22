// npm run db:import: puts backup.json back. It replaces what is in the database.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const mongoose = require('mongoose');
const { restoreBackup } = require('../services/backup');
const { BACKUP, MONGO_URI } = require('./backupFile');

const run = async () => {
  if (!fs.existsSync(BACKUP)) throw new Error(`There is no ${BACKUP}. Create it with "npm run db:export", or load sample data with "npm run demo".`);
  const data = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  const restored = await restoreBackup(data);
  console.log(`Restored ${Object.entries(restored).map(([name, count]) => `${count} ${name}`).join(', ')}.`);
};

run()
  .catch((error) => { console.error('The import failed:', error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
