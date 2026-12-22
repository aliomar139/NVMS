// Who may see what. Admins see everything, everybody else what their own scans found.
const Device = require('../models/Device');
const Scan = require('../models/Scan');
const User = require('../models/User');
const { canViewAllData, getUserId, isOwner } = require('../../src/shared/rbac');

async function getRequestUser(req) {
  if (!req.user?.id) return null;
  return User.findById(req.user.id).select('name email role');
}

async function getScanOwnerId(scanId) {
  const scan = await Scan.findById(scanId).select('triggered_by').lean();
  return scan?.triggered_by || null;
}

function deviceIdentityQuery(ipAddress, ownerId) {
  return ownerId
    ? { ip_address: ipAddress, owner: ownerId }
    : { ip_address: ipAddress, owner: null };
}

async function getVisibleDeviceIds(user) {
  if (canViewAllData(user)) return null;
  const userId = getUserId(user);
  const [ownedIds, scanDeviceIds] = await Promise.all([
    Device.distinct('_id', { owner: userId }),
    Scan.distinct('devices', { triggered_by: userId })
  ]);
  return Array.from(new Set([...ownedIds, ...scanDeviceIds].filter(Boolean).map(String)));
}

async function scopedDeviceQuery(user, query = {}) {
  if (canViewAllData(user)) return query;
  const ids = await getVisibleDeviceIds(user);
  return { ...query, _id: { $in: ids } };
}

async function canAccessDevice(user, deviceId) {
  if (canViewAllData(user)) return true;
  const ids = await getVisibleDeviceIds(user);
  return ids.includes(String(deviceId));
}

async function getVisibleScanIds(user) {
  if (canViewAllData(user)) return null;
  return Scan.distinct('_id', { triggered_by: getUserId(user) });
}

async function scopedVulnerabilityQuery(user, query = {}) {
  if (canViewAllData(user)) return query;
  const userId = getUserId(user);
  const [scanIds, deviceIds] = await Promise.all([
    getVisibleScanIds(user),
    getVisibleDeviceIds(user)
  ]);
  return {
    ...query,
    $or: [
      { owner: userId },
      { scan_id: { $in: scanIds } },
      { device_id: { $in: deviceIds } }
    ]
  };
}

async function canAccessScan(user, scanOrId) {
  if (canViewAllData(user)) return true;
  const scan = typeof scanOrId === 'object' && scanOrId?._id
    ? scanOrId
    : await Scan.findById(scanOrId).select('triggered_by');
  if (!scan) return false;
  return isOwner(user, scan.triggered_by);
}

async function canAccessVulnerability(user, vuln) {
  if (canViewAllData(user)) return true;
  if (isOwner(user, vuln.owner)) return true;
  if (vuln.scan_id && await canAccessScan(user, vuln.scan_id)) return true;
  if (vuln.device_id && await canAccessDevice(user, vuln.device_id)) return true;
  return false;
}

async function ensureVisibleDeviceSelection(user, ids = []) {
  if (canViewAllData(user)) return true;
  const visibleIds = await getVisibleDeviceIds(user);
  return ids.every(id => visibleIds.includes(String(id)));
}

module.exports = {
  getScanOwnerId,
  deviceIdentityQuery,
  scopedDeviceQuery,
  canAccessDevice,
  getRequestUser,
  ensureVisibleDeviceSelection,
  canAccessScan,
  scopedVulnerabilityQuery,
  canAccessVulnerability,
};
