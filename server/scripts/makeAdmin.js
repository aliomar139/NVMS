// npm run make-admin -- you@example.com: gives an account you signed up with the admin role.
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const User = require('../models/User');

const email = (process.argv[2] || '').trim().toLowerCase();

const run = async () => {
  if (!email) throw new Error('Add the email address: npm run make-admin -- you@example.com');
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cyberguard', { serverSelectionTimeoutMS: 5000 });
  const user = await User.findOneAndUpdate({ email }, { role: 'admin' });
  if (!user) throw new Error(`No account uses ${email}. Sign up in the app first.`);
  console.log(`${email} is an admin now. Sign out and in again to see the difference.`);
};

run()
  .catch((error) => { console.error(error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
