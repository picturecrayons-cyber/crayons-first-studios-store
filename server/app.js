import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from './db.js';

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin: (process.env.CORS_ORIGIN || '').split(',').map(v => v.trim()).filter(Boolean),
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '100kb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 180, standardHeaders: 'draft-7', legacyHeaders: false }));

const emailSchema = z.string().trim().email().max(254);
const uuidSchema = z.string().uuid();
const productSchema = z.object({
  title: z.string().trim().min(2).max(160),
  category: z.enum(['rentals', 'studio', 'marketplace', 'store']),
  description: z.string().trim().max(2000).default(''),
  priceRupees: z.number().finite().min(0).max(100000000),
  unit: z.string().trim().max(40).default(''),
  active: z.boolean().default(true)
});
const contactSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerEmail: emailSchema,
  customerPhone: z.string().trim().min(7).max(25),
});
const bookingSchema = contactSchema.extend({
  productId: uuidSchema,
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  notes: z.string().trim().max(1000).default('')
});
const orderSchema = contactSchema.extend({
  productId: uuidSchema,
  quantity: z.number().int().min(1).max(100)
});

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}
function parse(schema, value, res) {
  const result = schema.safeParse(value);
  if (!result.success) {
    fail(res, 400, result.error.issues.map(i => i.message).join('; '));
    return null;
  }
  return result.data;
}
function adminOnly(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return fail(res, 401, 'Admin sign-in required.');
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!['admin', 'manager'].includes(payload.role)) return fail(res, 403, 'Not permitted.');
    req.admin = payload;
    next();
  } catch {
    return fail(res, 401, 'Session expired. Sign in again.');
  }
}

app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));
app.get('/readyz', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ready', database: 'connected' }); }
  catch { fail(res, 503, 'Database unavailable.'); }
});

app.get('/api/products', async (req, res, next) => {
  try {
    const category = req.query.category;
    if (category && !['rentals', 'studio', 'marketplace', 'store'].includes(category)) return fail(res, 400, 'Invalid category.');
    const values = category ? [category] : [];
    const result = await pool.query(
      `SELECT id, title, category, description, price_paise, unit
       FROM products WHERE active = TRUE ${category ? 'AND category = $1' : ''}
       ORDER BY category, title`, values
    );
    res.json({ products: result.rows.map(p => ({ ...p, priceRupees: Number(p.price_paise) / 100 })) });
  } catch (err) { next(err); }
});

app.post('/api/admin/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false }), async (req, res, next) => {
  try {
    const input = parse(z.object({ email: emailSchema, password: z.string().min(1).max(200) }), req.body, res);
    if (!input) return;
    const result = await pool.query('SELECT id, email, password_hash, role, active FROM admins WHERE email = $1', [input.email.toLowerCase()]);
    const admin = result.rows[0];
    if (!admin || !admin.active || !(await bcrypt.compare(input.password, admin.password_hash))) return fail(res, 401, 'Invalid email or password.');
    const token = jwt.sign({ sub: admin.id, email: admin.email, role: admin.role }, process.env.JWT_SECRET, { expiresIn: '8h', issuer: 'crayons-first-studios' });
    res.json({ token, expiresIn: 28800, admin: { email: admin.email, role: admin.role } });
  } catch (err) { next(err); }
});

app.get('/api/admin/products', adminOnly, async (_req, res, next) => {
  try {
    const result = await pool.query('SELECT * FROM products ORDER BY created_at DESC');
    res.json({ products: result.rows.map(p => ({ ...p, priceRupees: Number(p.price_paise) / 100 })) });
  } catch (err) { next(err); }
});
app.post('/api/admin/products', adminOnly, async (req, res, next) => {
  try {
    const input = parse(productSchema, req.body, res); if (!input) return;
    const result = await pool.query(
      'INSERT INTO products(title, category, description, price_paise, unit, active) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',
      [input.title, input.category, input.description, Math.round(input.priceRupees * 100), input.unit, input.active]
    );
    res.status(201).json({ product: result.rows[0] });
  } catch (err) { next(err); }
});
app.patch('/api/admin/products/:id', adminOnly, async (req, res, next) => {
  try {
    const id = parse(uuidSchema, req.params.id, res); if (!id) return;
    const input = parse(productSchema.partial(), req.body, res); if (!input) return;
    const current = await pool.query('SELECT * FROM products WHERE id = $1', [id]);
    if (!current.rowCount) return fail(res, 404, 'Product not found.');
    const p = { ...current.rows[0], ...input };
    const price = input.priceRupees === undefined ? Number(current.rows[0].price_paise) : Math.round(input.priceRupees * 100);
    const result = await pool.query(
      'UPDATE products SET title=$2, category=$3, description=$4, price_paise=$5, unit=$6, active=$7, updated_at=NOW() WHERE id=$1 RETURNING *',
      [id, p.title, p.category, p.description, price, p.unit, p.active]
    );
    res.json({ product: result.rows[0] });
  } catch (err) { next(err); }
});
app.delete('/api/admin/products/:id', adminOnly, async (req, res, next) => {
  try {
    const id = parse(uuidSchema, req.params.id, res); if (!id) return;
    const result = await pool.query('UPDATE products SET active=FALSE, updated_at=NOW() WHERE id=$1 RETURNING id', [id]);
    if (!result.rowCount) return fail(res, 404, 'Product not found.');
    res.json({ success: true });
  } catch (err) { next(err); }
});
app.get('/api/admin/bookings', adminOnly, async (_req, res, next) => {
  try {
    const result = await pool.query('SELECT b.*, p.title AS product_title FROM bookings b LEFT JOIN products p ON p.id=b.product_id ORDER BY b.start_at DESC LIMIT 300');
    res.json({ bookings: result.rows });
  } catch (err) { next(err); }
});
app.patch('/api/admin/bookings/:id/status', adminOnly, async (req, res, next) => {
  try {
    const id = parse(uuidSchema, req.params.id, res); if (!id) return;
    const input = parse(z.object({ status: z.enum(['confirmed', 'cancelled', 'completed']) }), req.body, res); if (!input) return;
    const result = await pool.query('UPDATE bookings SET status=$2 WHERE id=$1 RETURNING *', [id, input.status]);
    if (!result.rowCount) return fail(res, 404, 'Booking not found.');
    res.json({ booking: result.rows[0] });
  } catch (err) { next(err); }
});
app.get('/api/admin/orders', adminOnly, async (_req, res, next) => {
  try {
    const result = await pool.query('SELECT o.*, p.title AS product_title FROM orders o LEFT JOIN products p ON p.id=o.product_id ORDER BY o.created_at DESC LIMIT 300');
    res.json({ orders: result.rows });
  } catch (err) { next(err); }
});

app.post('/api/bookings', async (req, res, next) => {
  let client;
  try {
    const input = parse(bookingSchema, req.body, res); if (!input) return;
    if (new Date(input.endAt) <= new Date(input.startAt)) return fail(res, 400, 'End time must be after start time.');
    if (new Date(input.startAt) <= new Date()) return fail(res, 400, 'Booking start must be in the future.');
    client = await pool.connect();
    await client.query('BEGIN');
    // Serialize requests for the same item to prevent simultaneous overlapping bookings.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [input.productId]);
    const product = await client.query(
      "SELECT id FROM products WHERE id=$1 AND active=TRUE AND category IN ('rentals', 'studio')",
      [input.productId]
    );
    if (!product.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 404, 'Bookable item not found.');
    }
    const overlap = await client.query(
      "SELECT id FROM bookings WHERE product_id=$1 AND status IN ('requested','confirmed') AND start_at < $3 AND end_at > $2 LIMIT 1",
      [input.productId, input.startAt, input.endAt]
    );
    if (overlap.rowCount) {
      await client.query('ROLLBACK');
      return fail(res, 409, 'This time slot has already been requested. Please choose another time.');
    }
    const result = await client.query(
      'INSERT INTO bookings(product_id, customer_name, customer_email, customer_phone, start_at, end_at, notes) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,status,created_at',
      [input.productId, input.customerName, input.customerEmail.toLowerCase(), input.customerPhone, input.startAt, input.endAt, input.notes]
    );
    await client.query('COMMIT');
    res.status(201).json({ booking: result.rows[0], message: 'Booking request received. Our team will contact you to confirm availability.' });
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client?.release();
  }
});

app.post('/api/orders', async (req, res, next) => {
  try {
    const input = parse(orderSchema, req.body, res); if (!input) return;
    const product = await pool.query('SELECT id, price_paise FROM products WHERE id=$1 AND active=TRUE AND category IN (\'store\', \'marketplace\')', [input.productId]);
    if (!product.rowCount) return fail(res, 404, 'Order item not found.');
    const unitPrice = Number(product.rows[0].price_paise);
    const result = await pool.query(
      'INSERT INTO orders(product_id, customer_name, customer_email, customer_phone, quantity, unit_price_paise, total_paise) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,status,total_paise,created_at',
      [input.productId, input.customerName, input.customerEmail.toLowerCase(), input.customerPhone, input.quantity, unitPrice, unitPrice * input.quantity]
    );
    res.status(201).json({ order: result.rows[0], message: 'Order created. Payment integration is not enabled yet; no payment has been collected.' });
  } catch (err) { next(err); }
});

app.use((err, _req, res, _next) => {
  // Do not expose SQL, credentials, or stack traces to clients.
  console.error('API request failed:', err.message);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

export default app;
