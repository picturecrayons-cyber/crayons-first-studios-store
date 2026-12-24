# Crayons First Studios

Storefront and admin workspace for equipment rentals, studio bookings, marketplace listings and the official e-store.

## Stack

- Static storefront: HTML, CSS and browser JavaScript.
- API: Node.js 20+ and Express.
- Database: PostgreSQL (Neon Free is the intended isolated MVP database).
- Admin authentication: bcrypt password hash and short-lived JWT.
- Payment status: order requests are recorded as `payment_pending`. No payment is collected until a payment provider is separately configured and verified.

## Local development

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set the environment values.
4. Create a PostgreSQL database and apply `db/schema.sql` using the database SQL editor, or run `npm run migrate`.
5. Run `npm run dev`.
6. Open the storefront and `/admin/index.html` from a static host configured to serve this repository. Set `window.STUDIO_API_URL` before loading the frontend if the API is hosted on a different origin.

## Environment variables

- `DATABASE_URL`: PostgreSQL connection string. Keep it only in the hosting provider's encrypted environment settings.
- `JWT_SECRET`: random secret with at least 32 characters.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`: first admin account bootstrap values. The admin is created only if the email does not already exist; changing these variables does not reset an existing password.
- `CORS_ORIGIN`: comma-separated exact storefront/admin origins.
- `PORT`, `NODE_ENV`: runtime settings.

Never commit `.env`, credentials, database URLs or JWT secrets.

## API

- `GET /healthz`: process health.
- `GET /readyz`: database readiness.
- `GET /api/products?category=rentals|studio|marketplace|store`: public active catalogue.
- `POST /api/bookings`: create a booking request (not an availability confirmation).
- `POST /api/orders`: create an order enquiry in payment-pending state (no payment is taken).
- `POST /api/admin/login`: admin sign-in.
- `GET|POST /api/admin/products`, `PATCH|DELETE /api/admin/products/:id`: admin catalogue management.
- `GET /api/admin/bookings`, `PATCH /api/admin/bookings/:id/status`: booking management.
- `GET /api/admin/orders`: order list.

All admin API routes require a Bearer token. The server uses parameterised SQL, request validation, Helmet security headers, request-size limits and rate limiting.

## Checks

- `npm run check`: JavaScript syntax checks.
- `npm test`: lightweight repository smoke tests.
- GitHub Actions runs dependency install, syntax checks and smoke tests on pushes and pull requests.

## Current MVP limitations

- Booking requests are not real-time availability reservations; staff must confirm them.
- Customer OTP/email verification is not yet configured.
- Razorpay/payment capture, refunds, inventory/stock, booking conflict prevention, customer accounts, notifications, audit trail and production backups are not yet implemented.
- Apply the schema and run database-backed integration tests before accepting real customer requests.
- Production deployment remains on hold until complete end-to-end verification and explicit release approval.
