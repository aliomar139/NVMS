// npm run demo: fills the database with sample data to look around in.
// It stops when the database already holds something, unless --replace is given.
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Device = require('../models/Device');
const Policy = require('../models/Policy');
const Scan = require('../models/Scan');
const ShiftReport = require('../models/ShiftReport');
const User = require('../models/User');
const Vulnerability = require('../models/Vulnerability');
const { USERS, buildDemo } = require('./demoData');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cyberguard';
const CONTENT = [['devices', Device], ['scans', Scan], ['findings', Vulnerability], ['policies', Policy], ['reports', ShiftReport]];

const run = async () => {
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });

  const held = [];
  for (const [name, Model] of CONTENT) {
    const count = await Model.countDocuments();
    if (count) held.push(`${count} ${name}`);
  }
  if (held.length && !process.argv.includes('--replace')) {
    console.log(`Nothing was changed. This database already holds ${held.join(', ')}.`);
    console.log('To delete them and load the sample data, run: npm run demo -- --replace');
    process.exitCode = 1;
    return;
  }

  // Accounts that already exist keep their password.
  const owners = {};
  for (const [key, { password, ...account }] of Object.entries(USERS)) {
    const user = await User.findOne({ email: account.email }) || await User.create({ ...account, password_hash: await bcrypt.hash(password, 10) });
    owners[key] = user._id;
  }

  const data = buildDemo(new Date(), owners);
  for (const [name, Model] of CONTENT) {
    await Model.deleteMany({});
    await Model.insertMany(data[name], { timestamps: false });
  }

  console.log(`Loaded ${CONTENT.map(([name]) => `${data[name].length} ${name}`).join(', ')}.`);
  console.log('\nSign in with one of these. The passwords are public, so use them only on your own computer.');
  for (const { role, email, password } of Object.values(USERS)) console.log(`  ${role.padEnd(8)} ${email.padEnd(24)} ${password}`);
};

run()
  .catch((error) => {
    console.error(error.name === 'MongooseServerSelectionError' ? 'MongoDB did not answer. Start it and try again.' : error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
