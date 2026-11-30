'use strict';

class AppError extends Error {
  constructor(message, { status = 400, code = 'error', details } = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
  static badRequest(message, code = 'bad_request', details) { return new AppError(message, { status: 400, code, details }); }
  static unauthorized(message = 'Authentication required.', code = 'unauthorized') { return new AppError(message, { status: 401, code }); }
  static forbidden(message = 'Forbidden.', code = 'forbidden') { return new AppError(message, { status: 403, code }); }
  static notFound(message = 'Not found.', code = 'not_found') { return new AppError(message, { status: 404, code }); }
  static tooMany(message = 'Too many requests.', code = 'rate_limited') { return new AppError(message, { status: 429, code }); }
  static notConfigured(message, code = 'not_configured') { return new AppError(message, { status: 503, code }); }
}

module.exports = { AppError };
