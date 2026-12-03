const path = require('path');

// Load DB settings and PORT from .env before anything reads process.env.
try {
  process.loadEnvFile(path.join(__dirname, '..', '.env'));
} catch {
  console.warn('No .env file found, using default settings');
}

const app = require('./app');
const pool = require('./db');

const PORT = Number(process.env.PORT) || 3000;

async function start() {
  // Fail fast with a clear message if the database is not reachable.
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    console.error('Cannot connect to PostgreSQL:', err.message);
    console.error('Check DB_* settings in .env and run "npm run db:init".');
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`E-commerce service running at http://localhost:${PORT}`);
  });
}

start();
