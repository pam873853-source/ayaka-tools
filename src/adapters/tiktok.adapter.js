'use strict';

const { baseProvider } = require('./downloader.adapter');
const { PLATFORMS } = require('../utils/platform');

class TikTokAdapter {
  constructor() { this.inner = baseProvider('tiktok', 'tiktok', PLATFORMS.tiktok); this.name = 'tiktok'; this.platform = 'tiktok'; }
  isConfigured() { return this.inner.isConfigured(); }
  fetchMetadata(url, opts) { return this.inner.fetchMetadata(url, opts); }
  createDownload(url, opts) { return this.inner.createDownload(url, opts); }
}

module.exports = { TikTokAdapter };
