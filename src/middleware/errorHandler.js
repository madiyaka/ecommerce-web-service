const { HttpError } = require('../utils/validation');

// PostgreSQL error codes that are caused by the client's data, not by a server bug.
const PG_ERRORS = {
  23505: { status: 409, message: 'A record with this value already exists' },          // unique_violation
  23001: { status: 409, message: 'Record cannot be deleted because other records use it' }, // restrict_violation (ON DELETE RESTRICT)
  23503: { status: 409, message: 'Record is referenced by other data or does not exist' }, // foreign_key_violation
  23514: { status: 400, message: 'Value violates a database rule' },                    // check_violation
  '22P02': { status: 400, message: 'Invalid input value' },                            // invalid_text_representation
};

function notFound(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found` });
}

// Express recognises an error handler by its 4 parameters.
// In Express 5, errors thrown in async route handlers are passed here automatically.
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  const pgError = PG_ERRORS[err.code];
  if (pgError) {
    return res.status(pgError.status).json({ error: pgError.message, detail: err.detail });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}

module.exports = { notFound, errorHandler };
