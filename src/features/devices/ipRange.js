const toInt = (ip) => {
  const parts = String(ip).trim().split('.');
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) < 256)) return null;
  return parts.reduce((sum, part) => sum * 256 + Number(part), 0);
};
export const toIp = (value) => [16777216, 65536, 256, 1].map((unit) => Math.floor(value / unit) % 256).join('.');
export const ipToInt = toInt;

/** "a.b.c.0" of an address, as text, or null when it is not IPv4. */
export const subnetOf = (ip) => {
  const value = toInt(ip);
  return value === null ? null : toIp(value - (value % 256));
};

/** Reads 10.0.0.5, 10.0.0.0/24, 10.0.0.1-50 or 10.0.0.1-10.0.0.50. Hostnames give null. */
export const parseTarget = (target) => {
  const text = String(target || '').trim();
  const [address, bits] = text.split('/');
  if (bits !== undefined) {
    const base = toInt(address);
    const prefix = Number(bits);
    if (base === null || !/^\d+$/.test(bits) || prefix > 32) return null;
    const size = 2 ** (32 - prefix);
    const start = base - (base % size);
    return { start, end: start + size - 1 };
  }
  const [from, to] = text.split('-');
  const start = toInt(from);
  if (start === null) return null;
  if (to === undefined) return { start, end: start };
  const end = /^\d{1,3}$/.test(to) ? start - (start % 256) + Number(to) : toInt(to);
  return end === null || end < start ? null : { start, end };
};
