-- Crayons First Studios MVP schema. Safe to apply more than once.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'manager')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 160),
  category TEXT NOT NULL CHECK (category IN ('rentals', 'studio', 'marketplace', 'store')),
  description TEXT NOT NULL DEFAULT '',
  price_paise BIGINT NOT NULL CHECK (price_paise >= 0),
  unit TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS products_active_category_idx ON products(active, category);

CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'confirmed', 'cancelled', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_at > start_at)
);
CREATE INDEX IF NOT EXISTS bookings_schedule_idx ON bookings(start_at, end_at, status);

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100),
  unit_price_paise BIGINT NOT NULL CHECK (unit_price_paise >= 0),
  total_paise BIGINT NOT NULL CHECK (total_paise >= 0),
  status TEXT NOT NULL DEFAULT 'payment_pending' CHECK (status IN ('payment_pending', 'paid', 'processing', 'fulfilled', 'cancelled', 'payment_failed')),
  payment_provider TEXT,
  payment_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS orders_email_idx ON orders(customer_email, created_at DESC);

-- Initial catalogue. Insert only when the corresponding title is absent.
INSERT INTO products (title, category, description, price_paise, unit)
SELECT v.title, v.category, v.description, v.price_paise, v.unit
FROM (VALUES
  ('Camera Rental Package', 'rentals', 'Professional camera kit for film and photo shoots.', 500000, '/day'),
  ('Lighting Kit Rental', 'rentals', 'Lighting setup for studio or location shoots.', 300000, '/day'),
  ('Studio Space - Half Day', 'studio', 'Studio space booking for a half-day shoot.', 1000000, ''),
  ('Studio Space - Full Day', 'studio', 'Full-day studio access.', 1800000, ''),
  ('List Your Gear / Service', 'marketplace', 'Marketplace listing enquiry.', 99900, ''),
  ('Official T-Shirt', 'store', 'Crayons Pictures branded T-shirt.', 89900, '')
) AS v(title, category, description, price_paise, unit)
WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.title = v.title);
