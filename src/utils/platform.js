'use strict';

// Platform detection from a URL host. No network access; pure parsing.
const PLATFORMS = {
  tiktok: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com', 'm.tiktok.com'],
  instagram: ['instagram.com', 'www.instagram.com', 'instagr.am'],
  youtube: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com'],
  facebook: ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.watch', 'fb.com'],
  twitter: ['twitter.com', 'www.twitter.com', 'x.com', 'www.x.com', 't.co', 'mobile.twitter.com'],
  pinterest: ['pinterest.com', 'www.pinterest.com', 'pin.it', 'pinterest.ca', 'pinterest.co.uk'],
  spotify: ['open.spotify.com', 'spotify.com', 'www.spotify.com'],
  'alight-motion': ['alightcreative.com', 'www.alightcreative.com', 'alight-motion.com'],
};

const ALLOWED_PLATFORM_HOSTS = {};
for (const [platform, hosts] of Object.entries(PLATFORMS)) {
  for (const h of hosts) {
    if (!ALLOWED_PLATFORM_HOSTS[h]) ALLOWED_PLATFORM_HOSTS[h] = platform;
  }
}

function detectPlatform(rawUrl) {
  let host = '';
  try { host = new URL(String(rawUrl).trim()).hostname.toLowerCase(); } catch { return 'other'; }
  if (!host) return 'other';
  if (ALLOWED_PLATFORM_HOSTS[host]) return ALLOWED_PLATFORM_HOSTS[host];
  for (const [h, platform] of Object.entries(ALLOWED_PLATFORM_HOSTS)) {
    if (host === h || host.endsWith(`.${h}`)) return platform;
  }
  return 'other';
}

// Hosts allowed for a given platform (used as allowlist for SSRF checks).
function allowedHostsForPlatform(platform) {
  return PLATFORMS[platform] || [];
}

function allAllowedHosts() {
  return [...new Set(Object.values(PLATFORMS).flat())];
}

module.exports = { detectPlatform, allowedHostsForPlatform, allAllowedHosts, PLATFORMS };
