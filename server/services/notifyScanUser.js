// Emails the person who started a scan, if their preferences allow it.
const Scan = require('../models/Scan');
const Vulnerability = require('../models/Vulnerability');
const User = require('../models/User');
const { sendScanNotification } = require('./email');
const { isCancelled } = require('./scanControl');

/**
 * Helper to fetch the triggering user and send an email notification.
 * Respects the user's notificationPreferences — including the master kill-switch.
 */
async function notifyScanUser(scanId, { cancelledNow = false } = {}) {
  if (isCancelled(scanId) && !cancelledNow) return; // the cancel request already told them
  try {
    const scan = await Scan.findById(scanId).populate('triggered_by');
    const recipientEmail = scan.triggered_by_email || (scan.triggered_by && scan.triggered_by.email);
    if (!recipientEmail) {
      console.warn(`[notifyScanUser] Skipping notification for scan ${scanId}: No recipient email found.`);
      return;
    }

    let criticalCount = 0;
    if (scan.status === 'Completed') {
      criticalCount = await Vulnerability.countDocuments({
        scan_id: scan._id,
        severity_level: /^critical$/i
      });
    }

    // Fetch latest user prefs from DB
    const user = await User.findOne({ email: recipientEmail });
    if (user) {
      const prefs = user.notificationPreferences || {};

      // Master kill-switch — if disabled, skip all notifications
      if (prefs.emailNotificationsEnabled === false) {
        console.log(`[notifyScanUser] Email notifications disabled for ${recipientEmail}. Skipping.`);
        return;
      }

      // Per-event checks
      const status = scan.status;
      if (status === 'Completed') {
        const successAllowed = prefs.emailOnSuccess !== false;
        const criticalAllowed = criticalCount > 0 && prefs.emailOnCriticalVuln !== false;
        if (!successAllowed && !criticalAllowed) {
          console.log(`[notifyScanUser] Completed scan notifications disabled for ${recipientEmail}. Skipping.`);
          return;
        }
      }
      if ((status === 'Failed' || status === 'Cancelled') && prefs.emailOnFailure === false) {
        console.log(`[notifyScanUser] emailOnFailure disabled for ${recipientEmail}. Skipping.`);
        return;
      }
      if (status !== 'Completed' && status !== 'Failed' && status !== 'Cancelled') {
        console.log(`[notifyScanUser] No email event configured for scan status ${status}. Skipping.`);
        return;
      }
    }

    const criticalSummary = criticalCount > 0 ? `Critical vulnerabilities found: ${criticalCount}.` : '';
    const resultSummary = [scan.result_summary, criticalSummary].filter(Boolean).join(' ');
    const details = {
      scanType: scan.scan_type,
      status: scan.status,
      target: scan.target_ip || scan.target,
      resultSummary,
      errorMessage: scan.error_message,
      scanId: scan._id
    };
    await sendScanNotification(recipientEmail, details);
  } catch (err) {
    console.error('[notifyScanUser] Error:', err.message);
  }
}

module.exports = notifyScanUser;
