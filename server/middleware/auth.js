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
 *                   attaches the decoded payload to req.user. Rejects with 401.
 *   requireAdmin  — must run AFTER verifyToken; rejects non-admins with 403.
 */

const jwt = require('jsonwebtoken');
const {
  canAccessFeature,
  canManagePolicies
} = require('../../src/shared/rbac');

// Required environment variable — server/index.js refuses to boot without it.
const JWT_SECRET = process.env.JWT_SECRET;

function verifyToken(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Your session has expired or is invalid. Please sign in again.' });
  }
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
