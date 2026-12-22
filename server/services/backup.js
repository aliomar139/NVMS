// Backup and restore, shared by the Settings page and npm run db:export / db:import.
const { failInterruptedScans } = require('./scanControl');

const COLLECTIONS = {
  users: require('../models/User'),
  devices: require('../models/Device'),
  scans: require('../models/Scan'),
  vulnerabilities: require('../models/Vulnerability'),
  policies: require('../models/Policy'),
  reports: require('../models/ShiftReport'),
  settings: require('../models/SystemSettings'),
};

class BackupError extends Error {}

const collectBackup = async () => {
  const data = {};
  for (const [name, Model] of Object.entries(COLLECTIONS)) data[name] = await Model.find({}).lean();
  // The mail password is never shown in the app, so it does not leave with a backup either.
  data.settings.forEach((item) => { if (item.smtp) delete item.smtp.password; });
  return data;
};

/**
 * Replaces the stored data with the backup. Everything is checked before anything
 * is deleted. A part the file does not have (older backups lack reports and
 * settings) keeps what is stored now.
 */
const restoreBackup = async (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new BackupError('This is not a backup file.');
  for (const name of Object.keys(COLLECTIONS)) {
    if (data[name] !== undefined && !Array.isArray(data[name])) throw new BackupError(`This backup is damaged: "${name}" is not a list.`);
  }
  if (!data.users?.some((user) => user?.role === 'admin')) throw new BackupError('This backup has no admin account, so nobody could manage the app afterwards. Nothing was changed.');
  const emails = data.users.map((user) => user.email);
  if (new Set(emails).size !== emails.length) throw new BackupError('This backup has two accounts with the same email address. Nothing was changed.');

  const parts = Object.entries(COLLECTIONS).filter(([name]) => data[name]).map(([name, Model]) => ({ name, Model, items: data[name].map((item) => new Model(item)) }));
  for (const { name, items } of parts) {
    for (const item of items) {
      const problem = await item.validate().then(() => null, (error) => error);
      if (problem) throw new BackupError(`This backup is damaged (${name}: ${problem.message}). Nothing was changed.`);
    }
  }

  const settings = parts.find(({ name }) => name === 'settings')?.items[0];
  if (settings && !settings.smtp.password) settings.smtp.password = (await COLLECTIONS.settings.findOne())?.smtp?.password || '';

  for (const { Model, items } of parts) {
    await Model.deleteMany({});
    await Model.insertMany(items, { timestamps: false });
  }
  await failInterruptedScans(new Date()); // a scan saved halfway does not continue here
  return Object.fromEntries(parts.map(({ name, items }) => [name, items.length]));
};

module.exports = { BackupError, collectBackup, restoreBackup };
