// Creates a local .env from .env.example and generates this machine's own
// secrets. Safe to re-run: values that are already set are never changed.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const envPath = path.join(root, '.env');
const GENERATED_KEYS = ['JWT_SECRET', 'ZAP_API_KEY'];

const isNew = !fs.existsSync(envPath);
let content = fs.readFileSync(isNew ? path.join(root, '.env.example') : envPath, 'utf8');
const generated = [];

for (const key of GENERATED_KEYS) {
  const line = new RegExp(`^${key}=(.*)$`, 'm');
  const match = content.match(line);
  if (match && match[1].trim()) continue;

  const entry = `${key}=${crypto.randomBytes(32).toString('hex')}`;
  content = match ? content.replace(line, entry) : `${content.trimEnd()}\n${entry}\n`;
  generated.push(key);
}

if (isNew || generated.length) fs.writeFileSync(envPath, content, { mode: 0o600 });

console.log(isNew ? 'Created .env from .env.example.' : 'Found an existing .env.');
console.log(generated.length ? `Generated: ${generated.join(', ')}` : 'Nothing to generate.');
