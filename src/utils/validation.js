// ───────────────────────────────────────────────────────────────
// Validation helpers (same approach as Module 6: small functions that return true/false)
// ───────────────────────────────────────────────────────────────
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isOptionalText = (v) => v === undefined || v === null || typeof v === 'string';
const isEmail = (v) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const isValidPrice = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isValidQuantity = (v) => Number.isInteger(v) && v >= 0;
const isOneOf = (v, allowed) => allowed.includes(v);

// Converts the :id URL parameter into a number, or null if it is not a valid integer id.
// Without this check, a request like /api/products/abc would reach PostgreSQL, which rejects it
// with a type error, and the client would receive a misleading 500 response.
const parseId = (value) => (/^\d+$/.test(value) && Number(value) <= 2147483647 ? Number(value) : null);

// Text values are stored trimmed; empty optional values are stored as NULL.
const cleanText = (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

// Logs the real error on the server and sends a suitable status code to the client.
// PostgreSQL reports which rule was broken with an error code, so a duplicate email or
// deleting a customer that still has orders becomes 409 Conflict instead of 500.
const sendDbError = (res, err) => {
  switch (err.code) {
    case '23505': // unique_violation
      return res.status(409).json({ error: 'A record with this value already exists' });
    case '23001': // restrict_violation (ON DELETE RESTRICT)
    case '23503': // foreign_key_violation
      return res.status(409).json({ error: 'Record is used by other records' });
    case '23514': // check_violation
    case '22001': // value too long for the column
      return res.status(400).json({ error: 'Value is not allowed by the database rules' });
    default:
      console.error(err);
      return res.status(500).json({ error: 'Database error' });
  }
};

module.exports = {
  isText, isOptionalText, isEmail, isValidPrice, isValidQuantity, isOneOf,
  parseId, cleanText, sendDbError,
};
