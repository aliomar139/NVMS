/**
 * auth.js (middleware)
 * --------------------
 * Server-side authentication & authorization for the data API.
 *
 * Until now the /api/data routes were completely open — the JWT was issued at
 * login but never verified again, so anyone could call the API directly. These
 * middlewares close that gap:
 *
 *   verifyToken   — requires a valid `Authorization: Bearer <jwt>` header and
 *                   sets req.user to { id, role }. The role is read from the
 *                   database every time, so a changed role or a deleted account
 *                   counts at once and not when the token expires. Rejects with 401.
 *   requireAdmin  — must run AFTER verifyToken; rejects non-admins with 403.
 */

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const {
  canAccessFeature,
  canManagePolicies
} = require('../../src/shared/rbac');

// Required environment variable — server/index.js refuses to boot without it.
const JWT_SECRET = process.env.JWT_SECRET;

async function verifyToken(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const invalid = () => res.status(401).json({ error: 'Your session has expired or is invalid. Please sign in again.' });
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return invalid();
  }

  try {
    const user = await User.findById(payload.id).select('role').lean();
    if (!user) return invalid();
    req.user = { id: String(user._id), role: user.role };
  } catch (err) {
    console.error('[auth] The account could not be checked:', err.message);
    return res.status(503).json({ error: 'The database did not answer. Try again in a moment.' });
  }
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  if (!canManagePolicies(req.user)) {
    return res.status(403).json({ error: 'Administrator privileges are required for this action.' });
  }
  return next();
}

function requireFeature(feature) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    if (!canAccessFeature(req.user, feature)) {
      return res.status(403).json({ error: 'You do not have permission to access this feature.' });
    }
    return next();
  };
}

module.exports = { verifyToken, requireAdmin, requireFeature };
