# FAB FOODS Backend

Node/Express API for FAB FOODS. This repository contains the backend only; the frontend is maintained separately.

- Frontend repository: `https://github.com/Klab-Rwanda/fabfoods`
- Backend repository: `https://github.com/Klab-Rwanda/fabfoods-bn`

## Overview

The API provides:

- Public menu, settings, contact, catering, reservation, and order endpoints
- Authenticated customer account endpoints
- Admin/staff endpoints for menu, orders, reservations, settings, staff/invitations, and email outbox processing
- Cookie-based access/refresh auth with CSRF protection for unsafe requests
- MongoDB persistence via Mongoose
- Optional Brevo email delivery, Flutterwave payments, and Cloudinary image uploads (all disabled/unconfigured by default)

## Prerequisites

- Node.js `>=22.12.0` (this repo includes `.nvmrc` with Node `24`)
- npm `>=10.0.0`
- MongoDB (local MongoDB or a MongoDB URI you control)

## Install

```bash
npm install
```

## Environment configuration

Create a local environment file from the example:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

`src/config/env.js` loads environment files in this order:

1. `src/.env`
2. repository root `.env`
3. monorepo root `../.env` (only relevant when this backend is used inside the original monorepo layout)

Existing process environment values and values loaded from an earlier file are not overridden.

### Required values

Set these before starting the API:

- `NODE_ENV` (`development`, `test`, or `production`)
- `MONGODB_URI` (must start with `mongodb://` or `mongodb+srv://`)
- `CLIENT_ORIGIN` (comma-separated trusted frontend origin(s), e.g. `http://localhost:5173`)
- `ACCESS_TOKEN_SECRET` (at least 32 characters)
- `REFRESH_TOKEN_PEPPER` (at least 32 characters)

Safe local defaults are documented in `.env.example`. Do not use development placeholder secrets in production.

### Local MongoDB

For local development, a typical value is:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/fab_foods
```

Start MongoDB using your local MongoDB service/daemon before running the API.

### Optional integrations

- Email delivery is disabled by default (`EMAIL_DELIVERY_ENABLED=false`). When enabled, `BREVO_API_KEY`, a sender email (`BREVO_SENDER_EMAIL` or `EMAIL_FROM_EMAIL`), and `ORDER_NOTIFICATION_EMAIL` are required.
- Payments are disabled by default (`PAYMENT_PROVIDER=disabled`). Flutterwave requires `FLUTTERWAVE_SECRET_KEY` and `FLUTTERWAVE_WEBHOOK_HASH`.
- Cloudinary uploads are optional. If used, set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` together.

## Run locally

```bash
npm run dev
```

The API listens on `PORT` (default `5000`) and serves routes under `/api/v1`.

Health checks:

- `GET /api/v1/health` (liveness)
- `GET /api/v1/health/live` (liveness)
- `GET /api/v1/health/ready` (readiness; returns 503 when the database is not ready)

## Scripts

Verified from `package.json`:

- `npm run dev` - start API with Node watch mode
- `npm run start` - start API
- `npm run serve` - start API (alias)
- `npm run lint` - run ESLint
- `npm run test` - run Vitest tests
- `npm run test:watch` - run Vitest in watch mode
- `npm run create-admin` - create an admin user (script)
- `npm run seed:menu` - seed menu data (requires `--allow-unverified`)
- `npm run images:menu` - prepare/download menu images from the local manifest

## Lint and tests

```bash
npm run lint
npm run test
```

Tests use Vitest and Supertest. The test setup uses an in-memory MongoDB server where configured by the test helpers; do not point tests at production services.

## Admin bootstrap

Create the first/admin user with environment variables expected by `scripts/createAdmin.js`:

```bash
ADMIN_NAME="Admin Name" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="StrongPassword123!" npm run create-admin
```

Windows PowerShell example:

```powershell
$env:ADMIN_NAME='Admin Name'
$env:ADMIN_EMAIL='admin@example.com'
$env:ADMIN_PASSWORD='StrongPassword123!'
npm run create-admin
```

Notes:

- The script refuses to run in production unless `ALLOW_ADMIN_BOOTSTRAP=true`.
- The created admin is marked active but must change password.

## Menu seed

The menu seed only inserts missing records and refuses to run without explicit acknowledgement:

```bash
npm run seed:menu -- --allow-unverified
```

The seed uses the PDF/menu manifest data in `src/scripts/data/` and keeps seeded records unverified/unavailable for staff review as implemented by the seed service.

## Frontend integration

For local frontend development, the frontend Vite dev server normally proxies `/api` to `http://localhost:5000`.

For production, deploy the frontend and backend behind the same origin and route API requests through a same-origin `/api/v1` reverse proxy. Do not configure the production frontend to call a different-origin API for cookie-authenticated browser requests; that would break cookie-based authentication and CSRF protection.

## Production deployment notes

- Set strong `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_PEPPER` values.
- Set `NODE_ENV=production`.
- Use a production MongoDB URI.
- Set `CLIENT_ORIGIN` to the trusted frontend origin(s).
- Keep `COOKIE_SECURE=true` in production.
- Set `TRUST_PROXY=true` only when behind a trusted reverse proxy/load balancer.
- Configure Brevo/Flutterwave/Cloudinary secrets only in the hosting platform environment, never in the repository.
- Enable email/payment integrations only after credentials and webhook/delivery settings are verified.
- Expose the API over HTTPS and keep the frontend on the same origin with `/api/v1` proxied to this service.
