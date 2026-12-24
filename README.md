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
6. Deploy this repository as a separate Vercel project (the project is not yet linked). The included `api/[...route].js` exposes the Express API as a Vercel serverless function while the root HTML/CSS/JS files remain static. Same-origin API calls work without `STUDIO_API_URL`.

## Environment variables

- `DATABASE_URL`: PostgreSQL connection string. Keep it only in the hosting provider's encrypted environment settings.
- `JWT_SECRET`: random secret with at least 32 characters.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`: first admin account bootstrap values. The admin is created only if the email does not already exist; changing these variables does not reset an existing password.
- `CORS_ORIGIN`: comma-separated exact storefront/admin origins when the frontend and API use different origins; leave unset for same-origin hosting.
- `PORT`, `NODE_ENV`: runtime settings.

Never commit `.env`, credentials, database URLs or JWT secrets.

## API

- `GET /healthz`: process health.
- `GET /readyz`: database readiness.
- `GET /api/products?category=rentals|studio|marketplace|store`: public active catalogue.
- `POST /api/bookings`: create a booking request. Same-product overlapping requested/confirmed time slots are rejected, including concurrent requests. Staff must still confirm availability and booking acceptance.
- `POST /api/orders`: atomically reserve available store/marketplace stock for 30 minutes and create a payment-pending order; expired unpaid reservations are released on the next order request. No payment is taken.
- `POST /api/admin/login`: admin sign-in.
- `GET|POST /api/admin/products`, `PATCH|DELETE /api/admin/products/:id`: admin catalogue management.
- `GET /api/admin/bookings`, `PATCH /api/admin/bookings/:id/status`: booking management.
- `GET /api/admin/orders`: order list.
- `POST /api/seller-applications`: public seller listing application; submissions are private pending review.
- `GET /api/admin/seller-applications`, `PATCH /api/admin/seller-applications/:id/review`: admin review; approval publishes the submitted listing with the submitted stock quantity.

All admin API routes require a Bearer token. The server uses parameterised SQL, request validation, Helmet security headers, request-size limits and rate limiting.

## Checks

- `npm run check`: JavaScript syntax checks.
- `npm test`: lightweight repository smoke tests.
- GitHub Actions runs dependency install, syntax checks and smoke tests on pushes and pull requests.

## Current MVP limitations and release gates

- Customer OTP/email verification and notifications are not configured.
- Razorpay payment creation, signature verification, refunds and webhook reconciliation are not implemented. Orders remain payment-pending; no payment is collected.
- Seller application intake and admin approval/rejection are implemented. Seller accounts, seller dashboards, seller-specific access, KYC and payout workflows are not implemented.
- Store/marketplace stock is tracked; order requests reserve stock for 30 minutes. Expired unpaid reservations are released when the next order request is processed. A scheduled expiry worker and stock adjustment audit log are not implemented.
- Booking requests are conflict-checked but are not confirmed bookings. Staff must review and confirm them.
- Customer accounts, audit trail, monitoring and production backup/restore verification are not implemented.
- No catalogue is seeded with placeholder products or prices. Admin must add verified products and prices after the database is connected.
- Database schema migration and database-backed integration/E2E tests must pass before accepting real customer requests. The current CI tests are source-level smoke tests only.
- No Neon database or Vercel project is currently connected to this repository. The database migration has therefore not been executed against a live database.
- Production deployment remains on hold until the remaining integrations, security review and complete end-to-end verification pass, followed by explicit release approval.
