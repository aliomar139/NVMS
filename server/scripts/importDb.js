// npm run db:import: puts backup.json back. It replaces what is in the database.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const mongoose = require('mongoose');
const { BACKUP, COLLECTIONS, MONGO_URI } = require('./backup');

const run = async () => {
  if (!fs.existsSync(BACKUP)) throw new Error(`There is no ${BACKUP}. Create it with "npm run db:export", or load sample data with "npm run demo".`);
  const data = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
  if (!Array.isArray(data.users) || !data.users.length) throw new Error('The backup holds no accounts, so nothing was changed.');

  // Check every record first, so a damaged file cannot leave the database half empty.
  const records = Object.entries(COLLECTIONS).map(([name, Model]) => [name, Model, (data[name] || []).map((item) => new Model(item))]);
  for (const [, , items] of records) for (const item of items) await item.validate();

  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  for (const [, Model, items] of records) {
    await Model.deleteMany({});
    await Model.insertMany(items, { timestamps: false });
  }
  console.log(`Restored ${records.map(([name, , items]) => `${items.length} ${name}`).join(', ')}.`);
};

run()
  .catch((error) => { console.error('The import failed:', error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
