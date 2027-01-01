# CashTrack — Cash Management System

A mobile-first web app for one shared physical cash counter at an Ayurveda treatment centre: one owner and a few staff, INR only.

Stack: Next.js 16, React 19, TypeScript, Tailwind CSS 4, Drizzle ORM on Postgres 17 (Supabase in production).

## Run it on this machine

Needs Node 24 and Docker.

```bash
npm install
```

```bash
npm run db:up
```

Copy `.env.example` to `.env.local` and fill in `PASSWORD_PEPPER_V1`, `CRON_SECRET`, `SEED_ADMIN_PASSWORD` and `SEED_STAFF_PASSWORD`.

```bash
npm run db:migrate
```

The app's database role has no password until you give it one (match `DATABASE_URL`):

```bash
docker compose exec postgres psql -U postgres -d cashtrack -c "alter role cashtrack_app login password 'CHANGE_ME'"
```

```bash
npm run db:seed
```

```bash
npm run dev
```

Open `http://localhost:3000` and sign in as `owner`, `staff01` or `staff02`.

## Go live

1. Create the Supabase project in Mumbai. Download the database's SSL certificate for `DATABASE_CA_CERT`.
2. Set the settings from `.env.example` on the host. `DATABASE_URL` uses the `cashtrack_app` role; `MIGRATION_DATABASE_URL` uses the owner and stays off the host.
3. `npm run db:migrate`, then give `cashtrack_app` a long random password.
4. `npm run create-owner`
5. Sign in as the owner and enter the opening cash on the first screen (or `npm run set-opening-cash -- --date 2027-01-01 --amount 15000`). It can never be changed, so count the cash first.
6. Set up a nightly database backup and test restoring it. Supabase's free plan has none.
7. Deploy. `vercel.json` runs the functions in Mumbai, next to the database, and the daily job (overdue closing alerts and clean-up).
8. Record an expense, and run the daily job once from the host's dashboard.

Everyone can change their own password from the account menu. Lost or leaked owner password: `npm run reset-owner-password`. It signs the owner out everywhere.

## Commands

| Command | What it does |
|---|---|
| `npm run typecheck` | Type check |
| `npm run lint` | ESLint |
| `npm test` | Import cycles, unit tests and backend tests (needs `npm run db:up`) |
| `npm run build` | Production build |
| `npm run db:generate` | New migration from the schema |

## Layout

| Folder | Holds |
|---|---|
| `src/` | Screens, and one-line API route files in `src/app/api` |
| `shared/src/` | Types, request contracts and pure helpers used by both sides |
| `backend/src/` | `routes` → `services` → `queries` → `db`, with rules in `domain` |
| `scripts/` | Migration, go-live and local seed scripts |
| `tests/` | `unit` and `backend` |

Imports go one way: `src` → `shared` ← `backend`.

## Documents

- [Backend design](docs/superpowers/specs/2026-12-29-cashtrack-backend-design.md)
- [Old tests: ported or dropped](docs/superpowers/plans/2026-12-29-ported-tests.md)
- [Project requirements](docs/PROJECT_REQUIREMENTS.md), [business rules](docs/BUSINESS_RULES.md), [design system](docs/DESIGN_SYSTEM.md)
