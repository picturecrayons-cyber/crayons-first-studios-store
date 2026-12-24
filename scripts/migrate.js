import { readFile } from 'node:fs/promises';
import { pool } from '../server/db.js';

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
