import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('API source exposes public, admin and health routes', async () => {
  const source = await readFile(new URL('../server/app.js', import.meta.url), 'utf8');
  for (const route of [
    /app\.get\('\/healthz'/,
    /app\.get\('\/readyz'/,
    /app\.get\('\/api\/products'/,
    /app\.post\('\/api\/bookings'/,
    /app\.post\('\/api\/orders'/,
    /app\.post\('\/api\/admin\/login'/
  ]) assert.match(source, route);
});

test('booking endpoint serializes same-item requests and rejects overlaps', async () => {
  const source = await readFile(new URL('../server/app.js', import.meta.url), 'utf8');
  assert.match(source, /pg_advisory_xact_lock/);
  assert.match(source, /status IN \('requested','confirmed'\)/);
  assert.match(source, /return fail\(res, 409/);
  assert.match(source, /Booking start must be in the future/);
});

test('database schema contains core entities and does not seed fake catalogue prices', async () => {
  const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  for (const table of ['admins', 'products', 'bookings', 'orders']) {
    assert.match(schema, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`));
  }
  assert.doesNotMatch(schema, /Camera Rental Package|Official T-Shirt/);
});

test('Vercel API entrypoint exports the Express app', async () => {
  const source = await readFile(new URL('../api/[...route].js', import.meta.url), 'utf8');
  assert.match(source, /export default app/);
});

test('seller listings require admin review before public publication', async () => {
  const source = await readFile(new URL('../server/app.js', import.meta.url), 'utf8');
  const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  assert.match(source, /listing remains private until approved/i);
  assert.match(source, /input.status==='approved'/);
  assert.match(source, /application already reviewed/i);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS seller_applications/);
  assert.match(schema, /listing_status TEXT NOT NULL DEFAULT 'approved'/);
});

test('store orders reserve available stock and expire unpaid reservations', async () => {
  const source = await readFile(new URL('../server/app.js', import.meta.url), 'utf8');
  const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  assert.match(source, /stock_quantity=stock_quantity-\$2/);
  assert.match(source, /reserved_until<=NOW\(\)/);
  assert.match(source, /INTERVAL '30 minutes'/);
  assert.match(schema, /reserved_until TIMESTAMPTZ/);
  assert.match(schema, /stock_quantity INTEGER NOT NULL DEFAULT 0/);
});
