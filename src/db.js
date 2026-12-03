const { Pool, types } = require('pg'); // pg (node-postgres) is the PostgreSQL driver for Node.js

// PostgreSQL returns NUMERIC columns as strings to avoid precision loss.
// Prices here have 2 decimals, so converting them to JavaScript numbers is safe and makes the JSON cleaner.
const NUMERIC_TYPE_ID = 1700;
types.setTypeParser(NUMERIC_TYPE_ID, (value) => parseFloat(value));

// DATE columns (e.g. hired_at) are kept as 'YYYY-MM-DD' strings. Converting them to JavaScript Date
// objects would shift them by the server's time zone (2024-02-01 became 2024-01-31T19:00Z in Almaty).
const DATE_TYPE_ID = 1082;
types.setTypeParser(DATE_TYPE_ID, (value) => value);

// A pool opens a few database connections once and reuses them for every request,
// instead of opening a new connection each time.
// The settings come from environment variables (.env), so the password is not in the source code.
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'ecommerce_db',
});

// An idle connection can fail (for example, when the database restarts).
// Without this handler the unhandled 'error' event would crash the whole server.
pool.on('error', (err) => console.error('Unexpected PostgreSQL pool error:', err.message));

module.exports = pool;
