// /api/data/toolchain (the Tools page).
const express = require('express');
const User = require('../models/User');
const { canViewAllData, isOwner } = require('../../src/shared/rbac');
const { requireFeature } = require('../middleware/auth');
const {
  getToolchainSnapshot,
  ensureDockerDesktopReady,
  LAB_CONTAINERS,
  ensureLabContainer,
  getContainerStatus,
} = require('../scanners/toolchain');
const { getZapStatus, launchZapDesktop, zapApi } = require('../scanners/zap');
const forbidden = require('../utils/forbidden');
const { firstVersionLine } = require('../utils/process');

const router = express.Router();

router.get('/toolchain/status', async (req, res) => {
  try {
    res.json(await getToolchainSnapshot());
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/toolchain/setup-complete', async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'User ID is required.' });
    if (!canViewAllData(req.user) && !isOwner(req.user, userId)) {
      return forbidden(res, 'You can only complete setup for your own account.');
    }

    const snapshot = await getToolchainSnapshot();
    const blocking = snapshot.health.filter(item => !item.ok);
    if (blocking.length > 0) {
      return res.status(409).json({
        error: 'Environment is not ready yet.',
        blocking,
        readiness: snapshot.readiness
      });
    }

    const updated = await User.findByIdAndUpdate(
      userId,
      {
        environment_setup_required: false,
        environment_setup_completed: true,
        environment_setup_completed_at: new Date()
      },
      { returnDocument: 'after' }
    ).select('-password_hash');

    if (!updated) return res.status(404).json({ error: 'User not found.' });
    res.json({ message: 'Environment setup completed.', user: updated });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Lets a user leave first-use setup without every tool installed. It always
// applies to the caller's own account and does not mark setup as completed.
router.post('/toolchain/setup-skip', async (req, res) => {
  try {
    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { environment_setup_required: false },
      { returnDocument: 'after' }
    ).select('-password_hash');
    if (!updated) return res.status(404).json({ error: 'User not found.' });
    res.json({ message: 'Setup skipped.', user: updated });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/toolchain/labs/start', requireFeature('toolchain'), async (req, res) => {
  try {
    const docker = await ensureDockerDesktopReady();
    const results = [];
    for (const lab of LAB_CONTAINERS) {
      const result = await ensureLabContainer(lab);
      results.push({ lab: lab.key, ok: result.ok, output: firstVersionLine(result.stdout || result.stderr), error: result.error });
    }
    res.json({
      message: docker.launched ? 'Docker Desktop was opened and lab startup was requested.' : 'Lab startup requested.',
      docker,
      results,
      containers: await getContainerStatus()
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/toolchain/zap/start', requireFeature('toolchain'), async (req, res) => {
  try {
    const zapStatus = await getZapStatus();
    if (zapStatus.online) {
      return res.json({ message: 'ZAP API is already online.', zap: zapStatus });
    }

    const zapPath = launchZapDesktop();

    res.json({ message: 'ZAP scanner engine starting (headless). The API usually comes online within 10-20 seconds — the status will update automatically.', zapPath });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/toolchain/zap/stop', requireFeature('toolchain'), async (req, res) => {
  try {
    const zapStatus = await getZapStatus();
    if (!zapStatus.online) {
      return res.json({ message: 'ZAP is not running.', zap: zapStatus });
    }

    // Graceful shutdown via the ZAP API — this releases the home-dir lock
    // cleanly, unlike killing the process. The call may error as ZAP tears down
    // the connection mid-response; that still means the shutdown took effect.
    try {
      await zapApi('/JSON/core/action/shutdown/');
    } catch (err) {
      console.log(`[api] ZAP shutdown request completed (connection closed as it stopped): ${err.message}`);
    }

    res.json({ message: 'ZAP shutdown requested. It will go offline within a few seconds.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/toolchain/demo/start', requireFeature('toolchain'), async (req, res) => {
  try {
    const docker = await ensureDockerDesktopReady();
    const labResults = [];
    for (const lab of LAB_CONTAINERS) {
      const result = await ensureLabContainer(lab);
      labResults.push({ lab: lab.key, ok: result.ok, output: firstVersionLine(result.stdout || result.stderr), error: result.error });
    }

    const zapStatus = await getZapStatus();
    let zapLaunchPath = null;
    if (!zapStatus.online) {
      zapLaunchPath = launchZapDesktop();
    }

    res.json({
      message: 'Demo environment startup requested.',
      docker,
      labResults,
      zap: zapStatus.online ? 'Already online' : 'Launch requested',
      zapLaunchPath,
      containers: await getContainerStatus()
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

module.exports = router;
