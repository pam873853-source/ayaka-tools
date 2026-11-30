'use strict';

// Provider selection. Returns a configured provider or NullDownloaderProvider.
const { NullDownloaderProvider, HttpDownloaderProvider } = require('../adapters/downloader.adapter');
const { TikTokAdapter } = require('../adapters/tiktok.adapter');
const { InstagramAdapter } = require('../adapters/instagram.adapter');
const { YouTubeAdapter } = require('../adapters/youtube.adapter');
const { env } = require('../config/env');
const { allAllowedHosts } = require('../utils/platform');

const nullProvider = new NullDownloaderProvider();

function getProvider(platform) {
  const configured = Boolean(env.DOWNLOADER_PROVIDER_URL && env.DOWNLOADER_PROVIDER_API_KEY);
  if (!configured) return nullProvider;

  switch (platform) {
    case 'tiktok': return new TikTokAdapter();
    case 'instagram': return new InstagramAdapter();
    case 'youtube': return new YouTubeAdapter();
    default:
      return new HttpDownloaderProvider({
        name: platform || 'generic',
        baseUrl: env.DOWNLOADER_PROVIDER_URL,
        apiKey: env.DOWNLOADER_PROVIDER_API_KEY,
        timeoutMs: env.DOWNLOADER_PROVIDER_TIMEOUT_MS,
        platform,
        allowedHosts: env.DOWNLOADER_ALLOWED_HOSTS.length ? env.DOWNLOADER_ALLOWED_HOSTS : allAllowedHosts(),
      });
  }
}

function providerStatus() {
  return { configured: Boolean(env.DOWNLOADER_PROVIDER_URL && env.DOWNLOADER_PROVIDER_API_KEY) };
}

module.exports = { getProvider, providerStatus };
