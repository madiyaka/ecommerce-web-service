// Creates the database (if it does not exist) and loads db/schema.sql and db/seed.sql.
// Usage: npm run db:init
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

loadEnv();

const config = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
};
const dbName = process.env.DB_NAME || 'ecommerce_db';

async function main() {
  // 1. Connect to the default "postgres" database to create our database.
  const admin = new Client({ ...config, database: 'postgres' });
  await admin.connect();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (exists.rowCount === 0) {
    // Identifiers cannot be passed as $1 parameters, so the name is quoted manually.
    await admin.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`);
    console.log(`Created database ${dbName}`);
  }
  await admin.end();

  // 2. Connect to our database and run the SQL files.
  const client = new Client({ ...config, database: dbName });
  await client.connect();
  for (const file of ['schema.sql', 'seed.sql']) {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'db', file), 'utf8');
    await client.query(sql);
    console.log(`Executed db/${file}`);
  }
  await client.end();
  console.log('Database is ready.');
}

function loadEnv() {
  try {
    process.loadEnvFile(path.join(__dirname, '..', '.env'));
  } catch {
    // No .env file: use the defaults / existing environment variables.
  }
}

main().catch((err) => {
  console.error('Database initialisation failed:', err.message);
  process.exit(1);
});
