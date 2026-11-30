'use strict';

const { baseProvider } = require('./downloader.adapter');
const { PLATFORMS } = require('../utils/platform');

class InstagramAdapter {
  constructor() { this.inner = baseProvider('instagram', 'instagram', PLATFORMS.instagram); this.name = 'instagram'; this.platform = 'instagram'; }
  isConfigured() { return this.inner.isConfigured(); }
  fetchMetadata(url, opts) { return this.inner.fetchMetadata(url, opts); }
  createDownload(url, opts) { return this.inner.createDownload(url, opts); }
}

module.exports = { InstagramAdapter };
