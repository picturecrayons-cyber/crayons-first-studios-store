import bcrypt from 'bcryptjs';
import { pool } from './db.js';
import app from './app.js';

const port = Number(process.env.PORT || 3000);

async function start() {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured before starting the API.');
  }
  if (process.env.ADMIN_PASSWORD.length < 14) {
    throw new Error('ADMIN_PASSWORD must contain at least 14 characters.');
  }
  {
    const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
    await pool.query(
      `INSERT INTO admins(email, password_hash, role)
       VALUES($1, $2, 'admin')
       ON CONFLICT (email) DO NOTHING`,
      [email, passwordHash]
    );
  }
  const server = app.listen(port, () => console.log(`Crayons First Studios API listening on ${port}`));
  const shutdown = async () => {
    server.close(async () => { await pool.end(); process.exit(0); });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch(err => {
  console.error('API startup failed:', err.message);
  process.exit(1);
});
