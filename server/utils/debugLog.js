// Writes to server/api_debug.log when DEBUG=true.
const fs = require('fs');
const path = require('path');

// Diagnostic logger. Off by default — set DEBUG=true in .env to enable. Never
// pass request bodies here (they may contain credentials or scan data); log
// only the method, path, and non-sensitive context.
function debugLog(msg) {
  if (process.env.DEBUG !== 'true') return;
  const logMsg = `[${new Date().toISOString()}] ${msg}\n`;
  fs.appendFileSync(path.join(__dirname, '../api_debug.log'), logMsg);
}

module.exports = debugLog;
