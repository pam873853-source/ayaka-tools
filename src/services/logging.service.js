'use strict';

const { EventEmitter } = require('events');
const { sanitize } = require('../utils/security');

// Real-time, safe terminal log bus. Display-only; no shell/command execution.
class LogBus extends EventEmitter {
  constructor(maxBuffer = 500) {
    super();
    this.maxBuffer = maxBuffer;
    this.buffer = [];
  }

  emitLog(level, message, meta) {
    const entry = {
      time: new Date().toISOString(),
      level: String(level || 'INFO').toUpperCase().slice(0, 16),
      message: sanitizeMessage(message),
      meta: meta ? sanitize(meta) : undefined,
    };
    this.buffer.push(entry);
    if (this.buffer.length > this.maxBuffer) this.buffer.shift();
    this.emit('log', entry);
    return entry;
  }

  recent(limit = 100, filter) {
    let items = this.buffer.slice(-Math.min(limit, this.maxBuffer));
    if (filter) {
      const f = String(filter).toUpperCase();
      items = items.filter((e) => e.level.includes(f) || e.message.toUpperCase().includes(f));
    }
    return items;
  }
}

function sanitizeMessage(message) {
  let s = String(message == null ? '' : message);
  // redact anything that looks like a secret in free text
  s = s.replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[redacted]');
  s = s.replace(/((?:api[-_]?key|token|secret|password)=)[^\s&]+/gi, '$1[redacted]');
  return s.slice(0, 1000);
}

const logBus = new LogBus();
module.exports = { logBus, LogBus };
