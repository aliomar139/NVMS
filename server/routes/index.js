// Everything under /api/data. Each file holds the full paths of its own routes.
const express = require('express');

const router = express.Router();

for (const part of ['devices', 'scans', 'findings', 'policies', 'reports', 'users', 'system', 'toolchain']) {
  router.use(require(`./${part}`));
}

module.exports = router;
