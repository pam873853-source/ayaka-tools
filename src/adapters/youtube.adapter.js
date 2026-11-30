'use strict';

const { baseProvider } = require('./downloader.adapter');
const { PLATFORMS } = require('../utils/platform');

class YouTubeAdapter {
  constructor() { this.inner = baseProvider('youtube', 'youtube', PLATFORMS.youtube); this.name = 'youtube'; this.platform = 'youtube'; }
  isConfigured() { return this.inner.isConfigured(); }
  fetchMetadata(url, opts) { return this.inner.fetchMetadata(url, opts); }
  createDownload(url, opts) { return this.inner.createDownload(url, opts); }
}

module.exports = { YouTubeAdapter };
