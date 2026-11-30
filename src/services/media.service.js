'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const ffmpegPath = require('ffmpeg-static');
const { env } = require('../config/env');

const execFileP = promisify(execFile);

const AUDIO_FORMATS = new Set(['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'opus']);
const IMAGE_FORMATS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'avif']);
const VIDEO_FORMATS = new Set(['mp4', 'webm', 'mkv', 'mov', 'avi']);

const ALLOWED_INPUT_MIME = new Set([
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/flac', 'audio/mp4', 'audio/aac', 'audio/webm', 'audio/x-m4a',
  'video/mp4', 'video/mpeg', 'video/quicktime', 'video/webm', 'video/x-msvideo', 'video/x-matroska', 'video/ogg', 'application/mp4', 'application/x-matroska', 'application/ogg',
  'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp', 'image/tiff', 'image/avif',
]);

const jobs = new Map(); // id -> job

function ffmpegAvailable() { return Boolean(ffmpegPath && fs.existsSync(ffmpegPath)); }

function safeExt(name) {
  const ext = path.extname(name || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
  return ext.slice(0, 8);
}

function normalizeFormat(format) {
  let f = String(format || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (f === 'jpeg') f = 'jpg';
  return f;
}

function kindForFormat(f) {
  if (AUDIO_FORMATS.has(f)) return 'audio';
  if (IMAGE_FORMATS.has(f)) return 'image';
  if (VIDEO_FORMATS.has(f)) return 'video';
  return null;
}

function conversionsDir() { return path.join(env.STORAGE_DIR, 'conversions'); }
function uploadsDir() { return path.join(env.STORAGE_DIR, 'uploads'); }

async function ensureDirs() {
  await fsp.mkdir(conversionsDir(), { recursive: true });
  await fsp.mkdir(uploadsDir(), { recursive: true });
}

function isAllowedMime(mime) { return ALLOWED_INPUT_MIME.has(String(mime || '').toLowerCase()); }

async function probeMedia(filePath) {
  if (!ffmpegAvailable()) throw new Error('converter_unavailable');
  // `-i` + null muxer; ffmpeg prints info to stderr. We capture both.
  try {
    const { stderr } = await execFileP(ffmpegPath, ['-hide_banner', '-nostdin', '-i', filePath, '-f', 'null', '-'], { timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
    return parseProbe(stderr);
  } catch (err) {
    // ffmpeg exits non-zero sometimes; still parse stderr.
    const stderr = err.stderr || '';
    if (stderr.includes('Invalid data') || stderr.includes('could not find codec')) throw new Error('probe_failed');
    return parseProbe(stderr);
  }
}

function parseProbe(stderr) {
  const text = String(stderr || '');
  const info = { format: {}, streams: [], durationSeconds: null, bitrateKbps: null };
  const fmtMatch = text.match(/Input #0, ([^,]+),/);
  if (fmtMatch) info.format.format_name = fmtMatch[1];
  const durMatch = text.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
  if (durMatch) info.durationSeconds = Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
  const brMatch = text.match(/bitrate: (\d+) kb\/s/);
  if (brMatch) info.bitrateKbps = Number(brMatch[1]);
  const inputSection = text.split(/\nOutput #/)[0]; // only parse input streams
  const streamLines = inputSection.split('\n').filter((l) => /Stream #\d+:\d+/.test(l));
  info.streams = streamLines.map((l) => {
    const s = {};
    const codecMatch = l.match(/Stream #\d+:\d+(?:\[.*?\])?(?:\(.*?\))?: (\w+): (\w+)/);
    if (codecMatch) { s.type = codecMatch[1]; s.codec = codecMatch[2]; }
    const resMatch = l.match(/(\d{2,5})x(\d{2,5})/);
    if (resMatch) { s.width = Number(resMatch[1]); s.height = Number(resMatch[2]); }
    const srMatch = l.match(/(\d+) Hz/);
    if (srMatch) s.sample_rate = Number(srMatch[1]);
    return s;
  });
  return info;
}

async function convert({ inputPath, format, kind }) {
  if (!ffmpegAvailable()) throw new Error('converter_unavailable');
  const target = normalizeFormat(format);
  const targetKind = kindForFormat(target);
  if (!targetKind) throw new Error('unsupported_format');
  if (kind === 'image' && targetKind !== 'image') throw new Error('unsupported_format');

  const id = crypto.randomUUID();
  const outPath = path.join(conversionsDir(), `${id}.${target}`);
  await ensureDirs();

  const args = ['-hide_banner', '-nostdin', '-y', '-i', inputPath];
  if (targetKind === 'audio') {
    args.push('-vn'); // drop video
    if (target === 'mp3') args.push('-codec:a', 'libmp3lame', '-q:a', '2');
    else if (target === 'm4a' || target === 'aac') args.push('-codec:a', 'aac');
    else if (target === 'wav') args.push('-codec:a', 'pcm_s16le');
    else if (target === 'flac') args.push('-codec:a', 'flac');
    else if (target === 'ogg' || target === 'opus') args.push('-codec:a', 'libvorbis');
  } else if (targetKind === 'image') {
    args.push('-frames:v', '1');
  } else { // video
    args.push('-codec:v', 'libx264', '-preset', 'veryfast', '-movflags', '+faststart');
    args.push('-codec:a', 'aac');
  }
  args.push(outPath);

  await execFileP(ffmpegPath, args, { timeout: 120000, maxBuffer: 4 * 1024 * 1024 });

  const stat = await fsp.stat(outPath);
  if (stat.size > env.CONVERSION_MAX_OUTPUT_BYTES) { await fsp.unlink(outPath).catch(() => {}); throw new Error('output_too_large'); }

  const job = {
    id, status: 'completed', format: target, kind: targetKind, outputPath: outPath,
    bytes: stat.size, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + env.CONVERSION_TTL_MS).toISOString(),
    download: `/api/v1/convert/${id}/download`, metadata: `/api/v1/convert/${id}/metadata`,
  };
  jobs.set(id, job);
  return job;
}

async function probeUpload(inputPath) { return probeMedia(inputPath); }

function getJob(id) {
  const job = jobs.get(id);
  if (!job) return null;
  if (Date.now() > Date.parse(job.expires_at)) return null;
  return job;
}

async function getJobMetadata(id) {
  const job = getJob(id);
  if (!job) return null;
  try { return await probeMedia(job.outputPath); } catch { return { format: { format_name: job.format }, streams: [] }; }
}

// periodic cleanup of expired artifacts
async function cleanupExpired() {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    if (now > Date.parse(job.expires_at)) {
      jobs.delete(id);
      await fsp.unlink(job.outputPath).catch(() => {});
    }
  }
}

module.exports = {
  ffmpegAvailable, isAllowedMime, safeExt, normalizeFormat, kindForFormat,
  ensureDirs, probeMedia, probeUpload, convert, getJob, getJobMetadata, cleanupExpired,
  conversionsDir, uploadsDir, AUDIO_FORMATS, IMAGE_FORMATS, VIDEO_FORMATS, ALLOWED_INPUT_MIME,
};
