import test from 'node:test';
import assert from 'node:assert/strict';

test('API source exposes health and readiness routes', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../server/app.js', import.meta.url), 'utf8');
  assert.match(source, /app\.get\('\/healthz'/);
  assert.match(source, /app\.get\('\/readyz'/);
  assert.match(source, /app\.post\('\/api\/bookings'/);
  assert.match(source, /app\.post\('\/api\/orders'/);
});

test('database schema contains core commerce entities', async () => {
  const { readFile } = await import('node:fs/promises');
  const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  for (const table of ['admins', 'products', 'bookings', 'orders']) {
    assert.match(schema, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`));
  }
});
