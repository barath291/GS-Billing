# Freight Desk — G.S. Transport (Next.js + PostgreSQL + Vercel)

Full-stack single-owner freight billing, consignment register, customer directory, and monthly reporting application for **G.S. Transport (Sivakasi)**.

## Architecture & Project Structure

```text
.
├── package.json
├── tsconfig.json                 # Strict TypeScript configuration
├── next.config.ts                # Security headers (CSP, X-Frame-Options, Referrer-Policy, X-Content-Type-Options)
├── .env.example                  # Required environment variables template
├── prisma/
│   ├── schema.prisma             # PostgreSQL schema (Owner, Settings, Customer, Bill, BillItem)
│   └── seed.ts                   # Idempotent seed for single owner (bcrypt cost 12) + sample data
├── public/                       # Frontend static CSS, JS, and hero assets
│   ├── assets/hero.jpg
│   ├── css/{style.css,invoice.css}
│   └── js/{data.js,ui.js,billing.js,app.js}
├── src/
│   ├── middleware.ts             # Route protection, sliding 7-day JWT refresh, 30-min inactivity timeout
│   ├── lib/
│   │   ├── auth.ts               # Edge-safe jose JWT signing/verification + cookie helpers
│   │   ├── password.ts           # bcryptjs cost-12 password hashing & verification
│   │   ├── calc.ts               # Shared freight, weight, GST, and period calculation functions
│   │   ├── numberToWords.ts      # Indian numbering system (Crore, Lakh, Thousand, Hundred)
│   │   ├── rateLimit.ts          # Login IP rate limiter (5 attempts / 15 min -> 15 min lock)
│   │   ├── validators.ts         # Zod schemas for auth, bills, customers, and settings
│   │   ├── db.ts                 # PrismaClient singleton
│   │   ├── workspace.ts          # Prisma mappers & customer auto-create helpers
│   │   └── routeHelpers.ts       # Session verification & request parsing helpers
│   └── app/
│       ├── layout.tsx            # Root HTML shell & stylesheets
│       ├── page.tsx              # Authenticated Freight Desk workspace
│       ├── login/page.tsx        # Single-owner sign-in page
│       └── api/
│           ├── health/route.ts
│           ├── auth/{login,logout,password}/route.ts
│           ├── workspace/{route.ts,clear-samples/route.ts}
│           ├── bills/{route.ts,[id]/route.ts,[id]/status/route.ts}
│           ├── customers/{route.ts,[id]/route.ts}
│           ├── settings/route.ts
│           └── reports/{monthly/route.ts,export.csv/route.ts}
└── tests/
    └── calc.test.ts              # Vitest unit tests for calculations, Indian words, rate limiter, Zod
```

## Local Setup

1. Copy `.env.example` to `.env` and fill in your PostgreSQL `DATABASE_URL` (Neon, Supabase, or local Postgres), `AUTH_SECRET`, `OWNER_USERNAME`, and `OWNER_PASSWORD`:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies and push the Prisma schema:
   ```bash
   npm install
   npx prisma db push
   ```
3. Seed the single owner account, default company settings, and sample workspace:
   ```bash
   npm run db:seed
   ```
4. Run the development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Run `prisma generate` and build production Next.js bundle
- `npm start` — Start production Next.js server
- `npm test` — Run Vitest unit tests (`tests/calc.test.ts`)
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run lint` — Run ESLint

## Deploying to Vercel + Neon Postgres

1. Create a PostgreSQL database in **Neon** (or Vercel Postgres / Supabase) and copy the pooled connection string as `DATABASE_URL`.
2. Push this repository to GitHub/GitLab/Bitbucket and import it into **Vercel**.
3. Configure Environment Variables in Vercel Project Settings:
   - `DATABASE_URL`
   - `AUTH_SECRET` (random 32+ character string)
   - `OWNER_USERNAME`
   - `OWNER_PASSWORD` (used only when running `npm run db:seed`)
   - `INACTIVITY_MINUTES` (optional, default `30`)
4. Run schema push and initial seed once against your Neon database:
   ```bash
   npx prisma db push
   npm run db:seed
   ```
5. Deploy on Vercel (`npm run build` runs `prisma generate && next build`).

## Database Backup Strategy

- **Neon Point-in-Time Restore (PITR)**: Keep Neon history/branching enabled so the database can be restored to any prior timestamp before accidental changes.
- **Weekly CSV Export**: Use the **Reports → Export CSV** view in Freight Desk (or `/api/reports/export.csv?year=YYYY`) to archive monthly billing summaries offline.

## Manual Verification Checklist

- [ ] Visiting `/` without a session redirects to `/login`.
- [ ] Entering an incorrect username or password returns a generic error and locks after 5 consecutive failures for 15 minutes.
- [ ] Signing in with seeded owner credentials loads the Dashboard, KPIs, charts, and recent bills.
- [ ] Creating a bill with `weight = 30014` and `rate = 3800` calculates `₹1,14,053.00` and `Rupees One Lakh Fourteen Thousand Fifty Three Only`.
- [ ] Rapidly saving two bills assigns sequential unique bill numbers (`nextBillNo` advances atomically).
- [ ] Editing a customer works; creating a bill with a new customer auto-creates the customer record.
- [ ] Printing (`Print / Save PDF`) renders a clean A4 sheet with up to 8 rows on page 1 and `CANCELLED` watermark on cancelled bills.
- [ ] Changing password in Settings updates the owner's bcrypt hash and works on the next sign-in.
