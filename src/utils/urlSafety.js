'use strict';

const dns = require('dns').promises;
const net = require('net');

class UrlSafetyError extends Error {
  constructor(message, code = 'unsafe_url') { super(message); this.code = code; this.status = 400; }
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost', 'localhost.localdomain', 'ip6-localhost', 'ip6-loopback',
  'metadata', 'metadata.google.internal', 'metadata.google', 'instance-data',
  'kubernetes.default.svc', 'kubernetes.default',
]);

function isPrivateIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true;                 // 0.0.0.0/8
  if (a === 10) return true;                // 10/8
  if (a === 127) return true;               // loopback
  if (a === 169 && b === 254) return true;  // link-local incl. cloud metadata 169.254.169.254
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12
  if (a === 192 && b === 168) return true;  // 192.168/16
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true;    // benchmarking
  if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && parts[2] === 113) return true;  // TEST-NET-3
  if (a === 100 && b >= 64 && b <= 127) return true;       // CGNAT 100.64/10
  if (a >= 224) return true;                // multicast + reserved + broadcast
  return false;
}

function isPrivateIPv6(ip) {
  const v = ip.toLowerCase().split('%')[0]; // strip zone id
  if (v === '::1' || v === '::' ) return true;
  if (v.startsWith('fe80')) return true;    // link-local
  if (v.startsWith('fc') || v.startsWith('fd')) return true; // unique local fc00::/7
  if (v.startsWith('fec0')) return true;    // site-local (deprecated)
  if (v.startsWith('::ffff:')) {            // IPv4-mapped
    const v4 = v.slice(7);
    if (net.isIPv4(v4)) return isPrivateIPv4(v4);
  }
  if (v.startsWith('2001:db8')) return true; // documentation
  return false;
}

function isPrivateIP(ip) {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip);
  if (net.isIPv6(ip)) return isPrivateIPv6(ip);
  return true; // unknown -> treat as unsafe
}

function hostAllowed(host, allowedHosts) {
  if (!allowedHosts || allowedHosts.length === 0) return true;
  const h = host.toLowerCase();
  return allowedHosts.some((a) => {
    const rule = a.toLowerCase();
    if (rule.startsWith('*.')) return h === rule.slice(2) || h.endsWith(rule.slice(1));
    if (rule.startsWith('.')) return h.endsWith(rule);
    return h === rule || h.endsWith(`.${rule}`);
  });
}

// Validate a URL is a safe public http(s) URL. Optionally require host allowlist.
// Performs DNS resolution to defeat DNS-rebinding / hostnames resolving to private IPs.
async function assertSafePublicUrl(rawUrl, { allowedHosts = [], allowRawIP = false } = {}) {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0 || rawUrl.length > 2048) {
    throw new UrlSafetyError('URL must be a non-empty string under 2048 chars.', 'invalid_url');
  }
  let url;
  try { url = new URL(rawUrl.trim()); } catch { throw new UrlSafetyError('Malformed URL.', 'invalid_url'); }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UrlSafetyError('Only http/https URLs are allowed.', 'unsafe_scheme');
  }
  if (url.username || url.password) throw new UrlSafetyError('URLs with credentials are not allowed.', 'unsafe_url');
  const host = url.hostname.toLowerCase();
  if (!host) throw new UrlSafetyError('URL has no host.', 'invalid_url');

  // Port restrictions
  const port = url.port ? Number(url.port) : (url.protocol === 'https:' ? 443 : 80);
  if (port !== 80 && port !== 443) throw new UrlSafetyError('Only ports 80/443 are allowed.', 'unsafe_port');

  // Block localhost-ish names
  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith('.local') || host.endsWith('.internal') ||
      host.endsWith('.localhost') || host.endsWith('.onion') || host.endsWith('.intranet')) {
    throw new UrlSafetyError('Blocked host.', 'blocked_host');
  }

  const rawIP = net.isIP(host) !== 0;
  if (rawIP) {
    if (!allowRawIP) throw new UrlSafetyError('IP-literal hosts are not allowed.', 'blocked_host');
    if (isPrivateIP(host)) throw new UrlSafetyError('Private/internal IP is not allowed.', 'blocked_ip');
  }

  // Allowlist check (against the URL host)
  if (!hostAllowed(host, allowedHosts)) throw new UrlSafetyError(`Host not in allowlist: ${host}`, 'host_not_allowed');

  // DNS resolution: ensure no resolved address is private/internal. Defends SSRF + rebinding.
  if (!rawIP) {
    let addrs;
    try { addrs = await dns.lookup(host, { all: true }); }
    catch { throw new UrlSafetyError('DNS resolution failed.', 'dns_error'); }
    if (!addrs || addrs.length === 0) throw new UrlSafetyError('No DNS records.', 'dns_error');
    for (const a of addrs) {
      if (isPrivateIP(a.address)) throw new UrlSafetyError('Host resolves to a private/internal IP.', 'blocked_ip');
    }
  }

  return url;
}

module.exports = { assertSafePublicUrl, isPrivateIP, hostAllowed, UrlSafetyError };
