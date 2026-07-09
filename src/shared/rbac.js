const ROLES = {
  ADMIN: 'admin',
  ANALYST: 'analyst',
  USER: 'user'
};

const ALL_ROLES = [ROLES.ADMIN, ROLES.ANALYST, ROLES.USER];
const ADMIN_ANALYST = [ROLES.ADMIN, ROLES.ANALYST];
const ADMIN_ONLY = [ROLES.ADMIN];

const FEATURE_PERMISSIONS = {
  dashboard: { roles: ALL_ROLES, classification: 'All roles' },
  deviceDiscovery: { roles: ALL_ROLES, classification: 'All roles' },
  deviceDetails: { roles: ALL_ROLES, classification: 'Owner-only' },
  scanConfiguration: { roles: ALL_ROLES, classification: 'All roles' },
  scansHistory: { roles: ALL_ROLES, classification: 'Owner-only' },
  findingsCenter: { roles: ALL_ROLES, classification: 'Owner-only' },
  shiftReports: { roles: ALL_ROLES, classification: 'Owner-only' },
  shiftReportsHistory: { roles: ALL_ROLES, classification: 'Owner-only' },
  account: { roles: ALL_ROLES, classification: 'Owner-only' },
  settingsProfile: { roles: ALL_ROLES, classification: 'Owner-only' },
  settingsNotifications: { roles: ALL_ROLES, classification: 'Owner-only' },

  activityCenter: { roles: ALL_ROLES, classification: 'Owner-only' },
  auditLogs: { roles: ALL_ROLES, classification: 'Owner-only' },

  policyView: { roles: ALL_ROLES, classification: 'Read-only for Analyst/User' },
  policyManage: { roles: ADMIN_ONLY, classification: 'Admin-only' },
  userManagement: { roles: ADMIN_ONLY, classification: 'Admin-only' },
  systemSettings: { roles: ADMIN_ONLY, classification: 'Admin-only' },
  systemDataManagement: { roles: ADMIN_ONLY, classification: 'Admin-only' },
  toolchain: { roles: ADMIN_ONLY, classification: 'Admin-only' },
  toolchainSelfSetup: { roles: ALL_ROLES, classification: 'Owner-only' },

  deviceMutation: { roles: ADMIN_ONLY, classification: 'Admin-only' },
  scanDeleteAll: { roles: ADMIN_ONLY, classification: 'Admin-only' },
  vulnerabilityDeleteAll: { roles: ADMIN_ONLY, classification: 'Admin-only' }
};

function getRole(user) {
  return String(user && user.role ? user.role : ROLES.USER).toLowerCase();
}

function getUserId(user) {
  return getEntityId(user);
}

function canViewAllData(user) {
  return getRole(user) === ROLES.ADMIN;
}

function canManagePolicies(user) {
  return canAccessFeature(user, 'policyManage');
}

function canAccessFeature(user, feature) {
  const entry = FEATURE_PERMISSIONS[feature];
  if (!entry) return false;
  return entry.roles.includes(getRole(user));
}

function isOwner(user, ownerId) {
  const userId = getUserId(user);
  const normalizedOwnerId = getEntityId(ownerId);
  return !!userId && !!normalizedOwnerId && normalizedOwnerId === userId;
}

function getEntityId(value) {
  if (!value) return null;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') return value.toHexString();
    if (value._id && value._id !== value) return getEntityId(value._id);
    if (typeof value.id === 'string') return value.id;
    if (value.id && typeof value.id.toHexString === 'function') return value.id.toHexString();
    if (typeof value.toString === 'function' && value.toString !== Object.prototype.toString) {
      const stringValue = value.toString();
      return stringValue && stringValue !== '[object Object]' ? stringValue : null;
    }
    return null;
  }
  return String(value);
}

function scopeQueryToUserRole(query = {}, user, ownerField = 'user_id') {
  if (canViewAllData(user)) return { ...query };
  const userId = getUserId(user);
  return { ...query, [ownerField]: userId };
}

module.exports = {
  ROLES,
  FEATURE_PERMISSIONS,
  canAccessFeature,
  canManagePolicies,
  canViewAllData,
  getRole,
  getUserId,
  isOwner,
  scopeQueryToUserRole
};
