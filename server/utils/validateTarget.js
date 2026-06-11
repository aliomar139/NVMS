/**
 * validateTarget.js
 * -----------------
 * Permissive validation for scan targets typed by the user.
 *
 * Command execution itself is already safe — every tool is launched with
 * spawn()/execFile() using array arguments and no shell, so metacharacters
 * can't be injected. This validator is about robustness: reject obviously
 * malformed input before spawning a process, and accept every format we
 * actually scan. When in doubt, it errs toward accepting.
 *
 * Accepted formats:
 *   - IPv4 address               192.168.1.10
 *   - IPv4 CIDR                   192.168.1.0/24
 *   - IPv4 range (last octet)     192.168.1.1-50
 *   - IPv4 range (full)           192.168.1.1-192.168.1.50
 *   - Hostname / FQDN             scanme.nmap.org, localhost
 *   - URL                         http://localhost:8580/path
 */

const IPV4 = '(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)){3}';

const PATTERNS = [
  // IPv4, optionally with /CIDR
  new RegExp(`^${IPV4}(?:\\/(?:3[0-2]|[12]?\\d))?$`),
  // IPv4 range: 192.168.1.1-50  or  192.168.1.1-192.168.1.50
  new RegExp(`^${IPV4}-(?:\\d{1,3}|${IPV4})$`),
  // Hostname / FQDN (labels of letters/digits/hyphen, dot-separated)
  /^(?=.{1,253}$)(?!-)[a-zA-Z0-9-]{1,63}(?<!-)(?:\.(?!-)[a-zA-Z0-9-]{1,63}(?<!-))*$/,
  // URL with http/https scheme
  /^https?:\/\/[^\s/$.?#].[^\s]*$/i,
];

/**
 * @param {string} target
 * @returns {boolean} true if the target looks like something we can scan.
 */
function isValidTarget(target) {
  if (typeof target !== 'string') return false;
  const t = target.trim();
  if (t.length === 0 || t.length > 2048) return false;
  // Reject whitespace and shell metacharacters outright (defense in depth).
  if (/[\s;&|`$<>(){}\\'"]/.test(t)) return false;
  return PATTERNS.some((re) => re.test(t));
}

module.exports = { isValidTarget };
