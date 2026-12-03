// Small helpers for checking request input.
// Each helper either returns a clean value or throws an HttpError with status 400.

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parseId(value, name = 'id') {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, `${name} must be a positive integer`);
  }
  return id;
}

function requireText(body, field, { optional = false, maxLength = 255 } = {}) {
  const value = body[field];
  if (value === undefined || value === null || value === '') {
    if (optional) return null;
    throw new HttpError(400, `${field} is required`);
  }
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${field} must be a non-empty string`);
  }
  if (value.length > maxLength) {
    throw new HttpError(400, `${field} must be at most ${maxLength} characters`);
  }
  return value.trim();
}

function requireEmail(body, field = 'email') {
  const email = requireText(body, field, { maxLength: 150 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, `${field} must be a valid email address`);
  }
  return email.toLowerCase();
}

function requireNumber(body, field, { min = 0, integer = false, optional = false } = {}) {
  const value = body[field];
  if (value === undefined || value === null || value === '') {
    if (optional) return null;
    throw new HttpError(400, `${field} is required`);
  }
  const number = Number(value);
  if (!Number.isFinite(number) || (integer && !Number.isInteger(number))) {
    throw new HttpError(400, `${field} must be ${integer ? 'an integer' : 'a number'}`);
  }
  if (number < min) {
    throw new HttpError(400, `${field} must be at least ${min}`);
  }
  return number;
}

function requireOneOf(body, field, allowed) {
  const value = body[field];
  if (!allowed.includes(value)) {
    throw new HttpError(400, `${field} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

module.exports = { HttpError, parseId, requireText, requireEmail, requireNumber, requireOneOf };
