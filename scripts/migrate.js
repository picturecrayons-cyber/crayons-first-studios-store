import { readFile } from 'node:fs/promises';
import pg from 'pg';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : undefined,
  max: 1,
  connectionTimeoutMillis: 10000
});
try {
  const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  await pool.query('BEGIN');
  await pool.query(schema);
  await pool.query('COMMIT');
  console.log('Studio database schema applied successfully.');
} catch (error) {
  await pool.query('ROLLBACK').catch(() => {});
  console.error('Database migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
