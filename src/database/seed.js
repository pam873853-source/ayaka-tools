'use strict';

const { query, withTransaction, close } = require('../config/database');

const CATEGORIES = [
  { slug: 'tiktok', name: 'TikTok', description: 'TikTok video, audio, slideshow and metadata tools.', icon: 'music', kind: 'platform', sort_order: 10 },
  { slug: 'instagram', name: 'Instagram', description: 'Instagram image, video, Reels, carousel and metadata.', icon: 'camera', kind: 'platform', sort_order: 20 },
  { slug: 'youtube', name: 'YouTube', description: 'YouTube video, thumbnail, metadata and audio (if permitted).', icon: 'play', kind: 'platform', sort_order: 30 },
  { slug: 'facebook', name: 'Facebook', description: 'Facebook video, preview and metadata.', icon: 'globe', kind: 'platform', sort_order: 40 },
  { slug: 'twitter', name: 'Twitter / X', description: 'Twitter / X video, preview and media.', icon: 'at', kind: 'platform', sort_order: 50 },
  { slug: 'pinterest', name: 'Pinterest', description: 'Pinterest image, video, preview and download.', icon: 'pin', kind: 'platform', sort_order: 60 },
  { slug: 'spotify', name: 'Spotify', description: 'Spotify music metadata, artist, album and cover.', icon: 'disc', kind: 'platform', sort_order: 70 },
  { slug: 'alight-motion', name: 'Alight Motion', description: 'Official Alight Motion Premium activation.', icon: 'sparkles', kind: 'platform', sort_order: 80 },
  { slug: 'anime', name: 'Anime & Donghua', description: 'Anime & Donghua tools via licensed provider.', icon: 'tv', kind: 'platform', sort_order: 90 },
  { slug: 'media-tools', name: 'Media Tools', description: 'Media converter, file metadata and preview.', icon: 'wrench', kind: 'tool', sort_order: 100 },
  { slug: 'other', name: 'Other', description: 'Service registry, statistics and system endpoints.', icon: 'layers', kind: 'other', sort_order: 110 },
];

// Each service maps to a REAL backend endpoint. No invented endpoints.
function svc(o) {
  return {
    provider: 'internal', is_active: true, requires_auth: false, rate_limit: null,
    parameters: [], request_example: {}, response_example: {}, error_response: { code: 'error', message: 'string' },
    ...o,
  };
}

const DOWNLOAD_PARAMS = [
  { name: 'url', in: 'body', type: 'string', required: true, description: 'Public source URL on an allowed platform host.' },
  { name: 'platform', in: 'body', type: 'string', required: false, description: 'Platform hint; auto-detected if omitted.' },
  { name: 'type', in: 'body', type: 'string', required: false, description: 'video | audio | image | slideshow | metadata.' },
  { name: 'quality', in: 'body', type: 'string', required: false, description: 'Requested quality; adjusted to provider results.' },
];

const DOWNLOAD_RESPONSE = { id: 'uuid', status: 'completed', platform: 'tiktok', result: { media: [], metadata: {} } };
const DOWNLOAD_ERROR = { code: 'provider_not_configured', message: 'Downloader provider is not configured.', status: 'failed' };

function dl(category, slug, name, description, type, extra = {}) {
  return svc({
    slug, name, description, category, method: 'POST', endpoint: '/api/v1/download',
    parameters: DOWNLOAD_PARAMS, request_example: { url: 'https://example.com/...', type },
    response_example: DOWNLOAD_RESPONSE, error_response: DOWNLOAD_ERROR, provider: 'downloader',
    ...extra,
  });
}

const SERVICES = [
  // ---- TikTok (5) ----
  dl('tiktok', 'tiktok-video', 'TikTok Video', 'Download a public TikTok video.', 'video'),
  dl('tiktok', 'tiktok-video-no-watermark', 'TikTok Video (No Watermark)', 'TikTok video without watermark if available legally via the configured provider.', 'video', { request_example: { url: 'https://www.tiktok.com/@user/video/123', type: 'video', quality: 'no_watermark' } }),
  dl('tiktok', 'tiktok-audio-mp3', 'TikTok Audio / MP3', 'TikTok audio / MP3 if provided by the source.', 'audio'),
  dl('tiktok', 'tiktok-slideshow', 'TikTok Slideshow', 'TikTok slideshow / photo posts if supported.', 'slideshow'),
  svc({ slug: 'tiktok-metadata-thumbnail', name: 'TikTok Metadata & Thumbnail', description: 'TikTok metadata and thumbnail.', category: 'tiktok', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, request_example: { url: 'https://www.tiktok.com/@user/video/123' }, response_example: { metadata: { title: '', author: '' }, thumbnail: '' }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),

  // ---- Instagram (8) ----
  dl('instagram', 'instagram-image', 'Instagram Image', 'Download a public Instagram image.', 'image'),
  dl('instagram', 'instagram-video', 'Instagram Video', 'Download a public Instagram video.', 'video'),
  dl('instagram', 'instagram-reels', 'Instagram Reels', 'Download an Instagram Reel.', 'video'),
  dl('instagram', 'instagram-carousel', 'Instagram Carousel', 'Instagram carousel if supported.', 'slideshow'),
  svc({ slug: 'instagram-thumbnail', name: 'Instagram Thumbnail', description: 'Instagram thumbnail.', category: 'instagram', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { thumbnail: '' }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),
  svc({ slug: 'instagram-metadata', name: 'Instagram Metadata', description: 'Public Instagram metadata.', category: 'instagram', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { metadata: {} }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),
  dl('instagram', 'instagram-reels-audio', 'Instagram Reels Audio', 'Audio from a public Reel if permitted by the provider.', 'audio'),
  svc({ slug: 'instagram-download', name: 'Instagram Download', description: 'Download Instagram media.', category: 'instagram', method: 'POST', endpoint: '/api/v1/download', parameters: DOWNLOAD_PARAMS, response_example: DOWNLOAD_RESPONSE, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),

  // ---- YouTube (6) ----
  dl('youtube', 'youtube-video', 'YouTube Video', 'Download a YouTube video (MP4) if permitted.', 'video'),
  svc({ slug: 'youtube-thumbnail', name: 'YouTube Thumbnail', description: 'YouTube thumbnail.', category: 'youtube', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { thumbnail: '' }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),
  svc({ slug: 'youtube-metadata', name: 'YouTube Metadata', description: 'YouTube metadata.', category: 'youtube', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { metadata: {} }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),
  dl('youtube', 'youtube-audio-mp3', 'YouTube Audio MP3', 'Audio conversion if the source and provider allow.', 'audio'),
  svc({ slug: 'youtube-qualities', name: 'YouTube Qualities', description: 'Available qualities (360p/480p/720p/1080p/MP4/MP3) based on actual provider results.', category: 'youtube', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { qualities: [] }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),
  svc({ slug: 'youtube-status', name: 'YouTube Download Status', description: 'Get status of a YouTube download request.', category: 'youtube', method: 'GET', endpoint: '/api/v1/download/:id', parameters: [{ name: 'id', in: 'path', type: 'string', required: true, description: 'Download request UUID.' }], response_example: { id: 'uuid', status: 'completed' }, error_response: { code: 'not_found', message: 'Download not found.' } }),

  // ---- Facebook (4) ----
  dl('facebook', 'facebook-video', 'Facebook Video', 'Download a Facebook video if available.', 'video'),
  svc({ slug: 'facebook-preview', name: 'Facebook Media Preview', description: 'Facebook media preview.', category: 'facebook', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { thumbnail: '', metadata: {} }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),
  svc({ slug: 'facebook-metadata', name: 'Facebook Metadata', description: 'Facebook metadata.', category: 'facebook', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { metadata: {} }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),
  dl('facebook', 'facebook-download', 'Facebook Download', 'Download Facebook media if available.', 'video'),

  // ---- Twitter / X (4) ----
  dl('twitter', 'twitter-video', 'Twitter / X Video', 'Download a Twitter / X video.', 'video'),
  svc({ slug: 'twitter-preview', name: 'Twitter / X Media Preview', description: 'Twitter / X media preview.', category: 'twitter', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { thumbnail: '', metadata: {} }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),
  dl('twitter', 'twitter-image', 'Twitter / X Image', 'Download a Twitter / X image.', 'image'),
  svc({ slug: 'twitter-download', name: 'Twitter / X Download', description: 'Download Twitter / X media.', category: 'twitter', method: 'POST', endpoint: '/api/v1/download', parameters: DOWNLOAD_PARAMS, response_example: DOWNLOAD_RESPONSE, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),

  // ---- Pinterest (3) ----
  dl('pinterest', 'pinterest-image', 'Pinterest Image', 'Download a Pinterest image.', 'image'),
  dl('pinterest', 'pinterest-video', 'Pinterest Video', 'Download a Pinterest video.', 'video'),
  svc({ slug: 'pinterest-preview', name: 'Pinterest Preview', description: 'Pinterest preview.', category: 'pinterest', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { thumbnail: '', metadata: {} }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),

  // ---- Spotify (3) ----
  svc({ slug: 'spotify-metadata', name: 'Spotify Metadata', description: 'Spotify track metadata: name, artist, album, cover, duration.', category: 'spotify', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { name: '', artist: '', album: '', cover: '', duration_ms: 0 }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),
  svc({ slug: 'spotify-cover', name: 'Spotify Cover Art', description: 'Spotify album cover art.', category: 'spotify', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { cover: '' }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),
  svc({ slug: 'spotify-link', name: 'Spotify Link Resolve', description: 'Resolve a Spotify link to metadata.', category: 'spotify', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { metadata: {} }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),

  // ---- Alight Motion (7) ----
  svc({ slug: 'alight-motion-magic-link', name: 'Alight Motion Magic Link', description: 'Send an official magic link.', category: 'alight-motion', method: 'POST', endpoint: '/api/v1/activation/magic-link', parameters: [{ name: 'email', in: 'body', type: 'string', required: true, description: 'Account email.' }], request_example: { email: 'user@example.com' }, response_example: { status: 'waiting' }, error_response: { code: 'not_configured', message: 'Official activation provider is not configured.' }, provider: 'alight-motion', requires_auth: false, rate_limit: '10/15min' }),
  svc({ slug: 'alight-motion-verify', name: 'Alight Motion Verify', description: 'Verify a magic link / token via official provider.', category: 'alight-motion', method: 'POST', endpoint: '/api/v1/activation/verify', parameters: [{ name: 'email', in: 'body', type: 'string', required: true }, { name: 'token', in: 'body', type: 'string', required: true }, { name: 'requestId', in: 'body', type: 'string', required: false }], request_example: { email: 'user@example.com', token: '...' }, response_example: { status: 'processing' }, error_response: { code: 'invalid_token', message: 'Token invalid or expired.' }, provider: 'alight-motion', rate_limit: '10/15min' }),
  svc({ slug: 'alight-motion-activate', name: 'Alight Motion Premium Activation', description: 'Activate Premium via official provider only.', category: 'alight-motion', method: 'POST', endpoint: '/api/v1/activation/activate', parameters: [{ name: 'email', in: 'body', type: 'string', required: true }, { name: 'authorization', in: 'body', type: 'string', required: true, description: 'Official authorization token / flow result.' }], request_example: { email: 'user@example.com', authorization: '...' }, response_example: { status: 'success' }, error_response: { code: 'not_configured', message: 'Official activation provider is not configured.' }, provider: 'alight-motion', rate_limit: '10/15min' }),
  svc({ slug: 'alight-motion-status', name: 'Alight Motion Activation Status', description: 'Get activation status.', category: 'alight-motion', method: 'GET', endpoint: '/api/v1/activation/status/:id', parameters: [{ name: 'id', in: 'path', type: 'string', required: true }], response_example: { status: 'processing' }, error_response: { code: 'not_found', message: 'Activation request not found.' }, provider: 'alight-motion' }),
  svc({ slug: 'alight-motion-provider', name: 'Alight Motion Provider Status', description: 'Whether official activation provider is configured.', category: 'alight-motion', method: 'GET', endpoint: '/api/v1/activation/provider', response_example: { configured: false, message: 'Official activation provider is not configured.' }, provider: 'alight-motion' }),
  svc({ slug: 'alight-motion-list', name: 'Alight Motion Activation List', description: 'List your activation requests.', category: 'alight-motion', method: 'GET', endpoint: '/api/v1/activation', response_example: { items: [] }, error_response: { code: 'unauthorized', message: 'Authentication required.' }, provider: 'alight-motion', requires_auth: true }),
  svc({ slug: 'alight-motion-expired', name: 'Alight Motion Activation Expired', description: 'Expired activation handling.', category: 'alight-motion', method: 'GET', endpoint: '/api/v1/activation/status/:id', parameters: [{ name: 'id', in: 'path', type: 'string', required: true }], response_example: { status: 'expired' }, error_response: { code: 'not_found', message: 'Activation request not found.' }, provider: 'alight-motion' }),

  // ---- Anime & Donghua (4) ----
  dl('anime', 'anime-metadata', 'Anime & Donghua Metadata', 'Anime/Donghua metadata via licensed provider.', 'metadata'),
  dl('anime', 'anime-episode', 'Anime & Donghua Episode', 'Anime/Donghua episode media if legally available.', 'video'),
  dl('anime', 'anime-thumbnail', 'Anime & Donghua Thumbnail', 'Anime/Donghua thumbnail.', 'image'),
  svc({ slug: 'anime-fetch', 'name': 'Anime & Donghua Fetch', description: 'Fetch anime/donghua metadata.', category: 'anime', method: 'POST', endpoint: '/api/v1/fetch', parameters: DOWNLOAD_PARAMS, response_example: { metadata: {} }, error_response: DOWNLOAD_ERROR, provider: 'downloader' }),

  // ---- Media Tools (5) ----
  svc({ slug: 'media-mp4-to-mp3', name: 'MP4 to MP3', description: 'Convert an uploaded MP4 video to MP3 audio (backend ffmpeg).', category: 'media-tools', method: 'POST', endpoint: '/api/v1/convert', parameters: [{ name: 'file', in: 'formData', type: 'file', required: true }, { name: 'format', in: 'formData', type: 'string', required: true, description: 'mp3' }], request_example: { format: 'mp3' }, response_example: { id: 'uuid', status: 'completed', download: '/api/v1/convert/uuid/download' }, error_response: { code: 'conversion_failed', message: 'Conversion failed.' } }),
  svc({ slug: 'media-image-convert', name: 'Image Format Converter', description: 'Convert image formats (png/jpg/webp/...).', category: 'media-tools', method: 'POST', endpoint: '/api/v1/convert', parameters: [{ name: 'file', in: 'formData', type: 'file', required: true }, { name: 'format', in: 'formData', type: 'string', required: true }], response_example: { id: 'uuid', status: 'completed' }, error_response: { code: 'conversion_failed', message: 'Conversion failed.' } }),
  svc({ slug: 'media-audio-convert', name: 'Audio Format Converter', description: 'Convert audio formats.', category: 'media-tools', method: 'POST', endpoint: '/api/v1/convert', parameters: [{ name: 'file', in: 'formData', type: 'file', required: true }, { name: 'format', in: 'formData', type: 'string', required: true }], response_example: { id: 'uuid', status: 'completed' }, error_response: { code: 'conversion_failed', message: 'Conversion failed.' } }),
  svc({ slug: 'media-file-metadata', name: 'File Metadata', description: 'Inspect uploaded media metadata.', category: 'media-tools', method: 'POST', endpoint: '/api/v1/metadata', parameters: [{ name: 'file', in: 'formData', type: 'file', required: true }], response_example: { format: {}, streams: [] }, error_response: { code: 'probe_failed', message: 'Could not read metadata.' } }),
  svc({ slug: 'media-convert-status', name: 'Conversion Status', description: 'Get conversion status / download.', category: 'media-tools', method: 'GET', endpoint: '/api/v1/convert/:id', parameters: [{ name: 'id', in: 'path', type: 'string', required: true }], response_example: { id: 'uuid', status: 'completed' }, error_response: { code: 'not_found', message: 'Conversion not found.' } }),

  // ---- Other (5) ----
  svc({ slug: 'get-services', name: 'List Services', description: 'List service registry.', category: 'other', method: 'GET', endpoint: '/api/v1/services', parameters: [{ name: 'category', in: 'query', type: 'string', required: false }, { name: 'search', in: 'query', type: 'string', required: false }, { name: 'page', in: 'query', type: 'number', required: false }, { name: 'limit', in: 'query', type: 'number', required: false }], response_example: { items: [], total: 0 }, error_response: { code: 'error', message: 'string' } }),
  svc({ slug: 'get-service', name: 'Get Service', description: 'Get a service by slug.', category: 'other', method: 'GET', endpoint: '/api/v1/services/:slug', parameters: [{ name: 'slug', in: 'path', type: 'string', required: true }], response_example: { slug: '', name: '' }, error_response: { code: 'not_found', message: 'Service not found.' } }),
  svc({ slug: 'get-categories', name: 'List Categories', description: 'List categories with service counts.', category: 'other', method: 'GET', endpoint: '/api/v1/categories', response_example: { items: [] }, error_response: { code: 'error', message: 'string' } }),
  svc({ slug: 'get-statistics', name: 'Statistics', description: 'Real statistics.', category: 'other', method: 'GET', endpoint: '/api/v1/statistics', parameters: [{ name: 'range', in: 'query', type: 'string', required: false, description: 'today | 7d | 30d | all' }], response_example: { totals: {}, series: [] }, error_response: { code: 'error', message: 'string' } }),
  svc({ slug: 'get-health', name: 'Health', description: 'Server & database health.', category: 'other', method: 'GET', endpoint: '/api/v1/health', response_example: { status: 'ok', database: 'connected' }, error_response: { code: 'error', message: 'string' } }),
];

const SETTINGS = [
  { key: 'site_name', value: 'AYAKA SYNC', description: 'Site name' },
  { key: 'tagline', value: 'One Sync. All Media.', description: 'Site tagline' },
  { key: 'support_email', value: 'support@ayakasync.local', description: 'Support email' },
  { key: 'download_ttl_ms', value: 3600000, description: 'Download artifact TTL (ms)' },
  { key: 'cdn_base_url', value: '', description: 'CDN base URL (empty = local temp storage)' },
  { key: 'official_activation_provider', value: 'not_configured', description: 'Alight Motion activation provider status' },
  { key: 'maintenance_mode', value: false, description: 'Maintenance mode' },
];

async function seed() {
  await withTransaction(async (client) => {
    for (const c of CATEGORIES) {
      await client.query(
        `INSERT INTO categories (slug, name, description, icon, kind, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description, icon=EXCLUDED.icon, kind=EXCLUDED.kind, sort_order=EXCLUDED.sort_order`,
        [c.slug, c.name, c.description, c.icon, c.kind, c.sort_order],
      );
    }

    for (const s of SERVICES) {
      const cat = await client.query('SELECT id FROM categories WHERE slug=$1', [s.category]);
      if (!cat.rows[0]) throw new Error(`Category not found: ${s.category}`);
      await client.query(
        `INSERT INTO services (slug, name, description, category_id, method, endpoint, parameters, request_example, response_example, error_response, provider, is_active, requires_auth, rate_limit)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description, category_id=EXCLUDED.category_id, method=EXCLUDED.method, endpoint=EXCLUDED.endpoint, parameters=EXCLUDED.parameters, request_example=EXCLUDED.request_example, response_example=EXCLUDED.response_example, error_response=EXCLUDED.error_response, provider=EXCLUDED.provider, is_active=EXCLUDED.is_active, requires_auth=EXCLUDED.requires_auth, rate_limit=EXCLUDED.rate_limit`,
        [s.slug, s.name, s.description, cat.rows[0].id, s.method, s.endpoint,
          JSON.stringify(s.parameters), JSON.stringify(s.request_example), JSON.stringify(s.response_example), JSON.stringify(s.error_response),
          s.provider, s.is_active, s.requires_auth, s.rate_limit],
      );
    }

    for (const s of SETTINGS) {
      await client.query(
        `INSERT INTO system_settings (key, value, description) VALUES ($1,$2,$3)
         ON CONFLICT (key) DO NOTHING`,
        [s.key, JSON.stringify(s.value), s.description],
      );
    }
  });
  // eslint-disable-next-line no-console
  console.log(`[seed] ${CATEGORIES.length} categories, ${SERVICES.length} services, ${SETTINGS.length} settings`);
}

if (require.main === module) {
  seed().then(() => close()).catch((e) => { console.error('[seed] failed:', e.message); process.exitCode = 1; });
}

module.exports = { seed, CATEGORIES, SERVICES };
