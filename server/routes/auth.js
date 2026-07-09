const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const PendingUser = require('../models/PendingUser');
const { sendOtpEmail } = require('../services/emailService');
const { verifyToken } = require('../middleware/auth');
const { canViewAllData, isOwner } = require('../../src/shared/rbac');
const rateLimit = require('express-rate-limit');

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET;

// Throttle credential-guessing on the public auth endpoints.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,                  // 10 attempts per IP per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in 15 minutes.' },
});

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    notificationPreferences: user.notificationPreferences,
    previous_session_at: user.previous_session_at,
    last_session_at: user.last_session_at,
    environment_setup_required: user.environment_setup_required === true,
    environment_setup_completed: user.environment_setup_completed,
    environment_setup_completed_at: user.environment_setup_completed_at,
    created_at: user.created_at,
  };
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// Cryptographically-secure 6-digit OTP (crypto.randomInt is unbiased over the range).
const generateOtp = () =>
  crypto.randomInt(100000, 1000000).toString();

// ─── Signup Step 1 – Request OTP ────────────────────────────────────────────
router.post('/signup-request', authLimiter, async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Validation
    if (!name || !name.trim())
      return res.status(400).json({ error: 'Full name is required.' });

    if (!email || !isValidEmail(email))
      return res.status(400).json({ error: 'A valid email address is required.' });

    if (!password || password.length < 8)
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });

    // Check if email already registered
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser)
      return res.status(409).json({ error: 'An account with this email already exists.' });

    // Generate OTP and hash password
    const otp = generateOtp();
    const password_hash = await bcrypt.hash(password, 10);

    // Upsert: replace any previous pending record for this email
    await PendingUser.deleteOne({ email: email.toLowerCase() });
    await new PendingUser({
      name: name.trim(),
      email: email.toLowerCase(),
      password_hash,
      otp,
    }).save();

    // Send OTP – falls back to console log if SMTP fails
    try {
      await sendOtpEmail(email.toLowerCase(), name.trim(), otp);
    } catch (emailErr) {
      // Email failed — still allow the flow, log OTP as fallback
      console.error('[auth/signup-request] Email send failed:', emailErr.message);
      console.log(`[FALLBACK OTP] To: ${email} | Code: ${otp}`);
    }

    res.status(200).json({ message: 'Verification code sent. Please check your email.' });
  } catch (err) {
    console.error('[auth/signup-request]', err);
    res.status(500).json({ error: 'Failed to send verification code. Please try again.' });
  }
});

// ─── Signup Step 2 – Verify OTP & Create Account ────────────────────────────
router.post('/verify-otp', authLimiter, async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp)
      return res.status(400).json({ error: 'Email and verification code are required.' });

    const pending = await PendingUser.findOne({ email: email.toLowerCase() });

    if (!pending)
      return res.status(400).json({ error: 'No pending registration found. The code may have expired.' });

    // Lock out after too many wrong codes so a 6-digit OTP can't be brute-forced.
    const MAX_OTP_ATTEMPTS = 5;
    if (pending.attempts >= MAX_OTP_ATTEMPTS) {
      await PendingUser.deleteOne({ _id: pending._id });
      return res.status(429).json({ error: 'Too many incorrect codes. Please request a new verification code.' });
    }

    if (pending.otp !== otp.toString().trim()) {
      pending.attempts += 1;
      await pending.save();
      const remaining = MAX_OTP_ATTEMPTS - pending.attempts;
      return res.status(400).json({
        error: remaining > 0
          ? `Invalid verification code. ${remaining} attempt(s) remaining.`
          : 'Invalid verification code. Please request a new code.',
      });
    }

    // Create the real user
    const newUser = new User({
      name: pending.name,
      email: pending.email,
      password_hash: pending.password_hash,
      role: pending.role || 'user',
      last_session_at: new Date(),
      environment_setup_required: true,
      environment_setup_completed: false,
    });
    await newUser.save();
    await PendingUser.deleteOne({ _id: pending._id });

    // Return a JWT so the user is immediately logged in
    const token = jwt.sign(
      { id: newUser._id, role: newUser.role },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.status(201).json({
      message: 'Account created successfully.',
      token,
      user: publicUser(newUser),
    });
  } catch (err) {
    console.error('[auth/verify-otp]', err);
    // Handle duplicate key (race condition – user registered concurrently)
    if (err.code === 11000)
      return res.status(409).json({ error: 'An account with this email already exists.' });
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

// ─── Login ───────────────────────────────────────────────────────────────────
router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email?.toLowerCase() });

    // No account => invalid credentials. (Initial accounts are created by the
    // seed script: `npm run db:import` / `node server/seed.js`.) We deliberately
    // no longer auto-provision an admin on first login.
    if (!user) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) return res.status(400).json({ error: 'Invalid credentials' });

    user.previous_session_at = user.last_session_at || null;
    user.last_session_at = new Date();
    await user.save();

    const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '1d' });
    res.json({ token, user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ─── Change Password ─────────────────────────────────────────────────────────
router.post('/change-password', verifyToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }
    // Identify the user from the verified token, never from the request body.
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) return res.status(400).json({ error: 'Incorrect current password' });

    user.password_hash = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ─── Get Notification Preferences ────────────────────────────────────────────
function canAccessUserParam(req) {
  return canViewAllData(req.user) || isOwner(req.user, req.params.id);
}

router.get('/users/:id/preferences', verifyToken, async (req, res) => {
  try {
    if (!canAccessUserParam(req)) {
      return res.status(403).json({ error: 'You can only access your own notification preferences.' });
    }
    const user = await User.findById(req.params.id).select('notificationPreferences');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ notificationPreferences: user.notificationPreferences });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ─── Update Notification Preferences ─────────────────────────────────────────
router.put('/users/:id/preferences', verifyToken, async (req, res) => {
  try {
    if (!canAccessUserParam(req)) {
      return res.status(403).json({ error: 'You can only update your own notification preferences.' });
    }
    const { notificationPreferences } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.notificationPreferences = {
      ...user.notificationPreferences,
      ...notificationPreferences,
    };
    await user.save();
    res.json({ message: 'Preferences updated successfully', notificationPreferences: user.notificationPreferences });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
