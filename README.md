# CashTrack — Cash Management System

CashTrack is a mobile-first internal physical cash management web application for an Ayurveda treatment centre, managing a single shared cash counter across one Admin/Owner account and two Staff accounts (INR only).

## Current Development Scope

- **Frontend only**: All workflows, role switching, ledger entries, notifications, and reports run against fictional mock data.
- **Backend integration is NOT implemented**: Supabase, PostgreSQL, server-side authentication, Row Level Security (RLS), real push notifications, and server-side financial APIs are intentionally excluded from the frontend phases and will be integrated later per [docs/BACKEND_HANDOVER.md](docs/BACKEND_HANDOVER.md).

## Current Development Phase

Phase 12.3 closing and correction QA has run. [Results and limits](docs/qa/phase-12/codex/12.3/RESULTS.md). Phase 12.4 awaits approval.

Run `npm test` for unit, service and integration coverage, or `npm run test:unit`, `npm run test:services` and `npm run test:integration` separately. Run `npm run build` then `npm run test:browser` for isolated Chrome on loopback port 34789. Use Node 26 and the demo variables below. Override CHROME_BIN if Chrome is outside its macOS default path.

Invalid sign-ins share a generic message. Browser sessions share one reference across tabs and have no timed expiry. Identity changes invalidate versions, and live grants are checked on writes. Local storage is untrusted. Restore access to secure storage if sign-in fails. Never reset financial data as a credential recovery step.

## Phase 11 functionality

- **Phase 11 — Staff, Category & Access Management** (Admin-only Staff & Access Management at `/admin/staff` for creating Staff accounts, editing full name/username/department/category permissions, resetting Staff passwords with prior session invalidation, and activating/deactivating accounts while preserving historical attribution; Admin-only Category Management at `/admin/settings` for creating, editing, activating/deactivating department categories across Cash In and Expense usages with Staff coverage impact checks; persistent dynamic catalog state inside `cashtrack:demo:ledger:v1` coordinated with isolated Web Crypto PBKDF2-SHA256 salted verifiers in `cashtrack:demo:credentials:v1` with cross-store rollback protection; transaction-time Staff/Department/Category snapshot preservation so renames never alter history; administrative `AuditEvent` logging with zero credentials; and real-time session/category revocation enforcement across active forms and tabs — frontend QA continues separately from future backend planning).

## Technology Stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript (strict mode)
- **Styling & UI**: Tailwind CSS v4, shadcn/ui (Radix primitives), Lucide React, Geist font, Modern Neumorphism Soft UI
- **Forms & Validation**: React Hook Form, Zod, `@hookform/resolvers`
- **State**: Zustand (mock session & toast state)
- **Reporting & Utilities**: Recharts, `@react-pdf/renderer`, `date-fns`, `clsx`, `tailwind-merge`
- **Tooling**: ESLint, npm

## Installation & Development Commands

```bash
npm install
npm run dev
```

| Command | Description |
|---|---|
| `npm run dev` | Start the Next.js development server (`http://localhost:3000`) |
| `npm run build` | Build the production bundle |
| `npm run start` | Run the production server after building |
| `npm run lint` | Run ESLint across the project |
| `npm run typecheck` | Run `next typegen && tsc --noEmit` |

## Demo Login Instructions (Local Development Only)

Open `http://localhost:3000/login` (unauthenticated visits to `/`, `/admin/*`, or `/staff/*` redirect here automatically) and sign in with one of the following fictional local development-only test accounts:

The Password variable column names local environment variables in the ignored owner-only `.env.qa.local` file. Keep the file private and supply the same variables privately on a fresh checkout.

| Account | Username | Password variable | Destination |
|---|---|---|---|
| Owner / Admin | `admin` | `CT_ADMIN_PASSWORD` | `/admin` |
| Staff 01 — Wellness & Treatment | `staff01` | `CT_STAFF01_PASSWORD` | `/staff` |
| Staff 02 — Pharmacy | `staff02` | `CT_STAFF02_PASSWORD` | `/staff` |

- Direct account switching is disabled; switching accounts requires signing out and signing in with the other account's credentials.
- No public registration or self-service password recovery exists. Owner/Admin can provision Staff accounts, edit Staff details/permissions, reset Staff passwords, and manage department categories via `/admin/staff` and `/admin/settings` (backed locally by salted Web Crypto PBKDF2 verifiers in `cashtrack:demo:credentials:v1` and dynamic catalog state in `cashtrack:demo:ledger:v1`; real authentication and RBAC move server-side during Supabase backend integration).

> **Security Note**: Frontend mock credentials, browser-local PBKDF2 verifiers (requiring a Web Crypto secure context such as `localhost` or HTTPS), and client-side route guards simulate role boundaries for frontend testing only; they do not provide production security.
>
> **Resetting Local Demo Data (Dev Only)**: To restore the seeded baseline (`₹15,000.00` opening, `₹22,000.00` shared cash balance, zero stored notifications/receipts, initial 3 demo accounts, and 8 default categories), clear the ledger, credential, session keys, and IndexedDB receipt store in browser DevTools and reload:
> `localStorage.removeItem("cashtrack:demo:ledger:v1"); localStorage.removeItem("cashtrack:demo:credentials:v1"); localStorage.removeItem("cashtrack:demo:session:v1"); indexedDB.deleteDatabase("cashtrack-demo-receipts");`

## Design System Preview (Development Only)

Open `http://localhost:3000/dev/design-system` while running `npm run dev` to inspect all Neumorphic colour tokens, directional shadows, buttons, form controls, cards, dialogs, and feedback states. This route returns `404` outside `development` mode.

## Project Structure

```text
.
├── docs/               # Master requirements, business rules, design system, plans, progress
├── public/             # Static assets
├── src/
│   ├── app/            # App Router pages (/login, /admin/*, /staff/*, /dev/design-system)
│   ├── components/     # UI primitives (ui/), shared components (shared/), role shells (layouts/)
│   ├── features/       # Feature modules (design-system showcase, upcoming workflows)
│   ├── hooks/          # Custom React hooks
│   ├── lib/            # Pure utilities (INR money, IST dates, permissions, cn)
│   ├── mocks/          # Fictional seed data (demo users, departments, categories)
│   ├── repositories/   # Async repository contracts and mock implementations
│   ├── schemas/        # Zod validation schemas (upcoming phases)
│   ├── services/       # Async workflow/auth/catalog services
│   ├── stores/         # Zustand stores and isolated demo localStorage adapter
│   └── types/          # Strict TypeScript domain contracts
├── components.json     # shadcn/ui configuration
├── eslint.config.mjs   # ESLint configuration
├── next.config.ts      # Next.js configuration
├── package.json        # Dependencies and npm scripts
└── tsconfig.json       # Strict TypeScript configuration
```

## Master Documentation

- [Project Requirements](docs/PROJECT_REQUIREMENTS.md)
- [Business Rules](docs/BUSINESS_RULES.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Frontend Development Plan](docs/FRONTEND_PLAN.md)
- [Backend Handover](docs/BACKEND_HANDOVER.md)
- [Development Progress](docs/DEVELOPMENT_PROGRESS.md)

## Recording financial activity

Use Admin → Cash In or Expense. Select an active department and category. An earlier open day requires a reason and a second review of all affected openings. Staff use assigned categories today only. Multiple Staff can share a department and one cash counter.

Use localhost or HTTPS with Web Locks and working browser storage. A fresh login also requires an audit write. If storage fails, preserve the original profile and check history before retrying. Never clear the ledger to repair a failed save. Run `npm test` and, after `npm run build`, `npm run test:browser` with locally configured fictional QA credentials. See the [financial test matrix](docs/qa/phase-12/codex/12.2/RESULTS.md).

## Daily closing and corrections

Submit the physical count with an explanation for any difference. Submission freezes the day. A recount creates a new revision and keeps that freeze. Admin verifies chronologically and records a reasoned signed adjustment if required. A verified lock sets the next opening.

Staff can request a correction to an eligible personal entry today. Admin reviews the impact before committing a linked reversal and optional replacement. A changed ledger requires fresh review. Locked history stays protected. On storage errors preserve the browser profile, check history and avoid repeating an uncertain write with a different operation key. Run the [local regression suite](docs/qa/phase-12/codex/12.3/RESULTS.md) only with fictional data.

### Reports and PDF regression checks (Phase 12.4)

Sign in as Admin and open Reports. Complete defaults to today in IST. Cash Collection, Expense, Balance on Hand, Handover, Department, Category, Staff, Daily Closing and Custom use the same ledger projection. Choose sections, generate a preview and check the shared counter separately from filtered activity. Regenerate after changing filters or ledger data. Staff breakdowns exclude Admin entries. Complete retains the actual actors.

PDFs use local Geist and the existing A4 renderer. The provisional ceiling is 500 selected detail rows. Reduce the range, filter or use Summary Only. Unsupported script can become question marks. Check original names in the preview. Receipt references do not guarantee available images. Downloads can include fictional customer names, notes and historical attribution. Keep them private.

Run `npm test` and `npm run build` before `npm run test:browser`. The Chrome suite uses the existing ignored local demo credentials. Set `CT_EVIDENCE_DIR` to a fresh run's screens folder to retain captures and sibling PDFs. See [Phase 12.4 results](docs/qa/phase-12/codex/12.4/RESULTS.md) and [artifact matrix](docs/qa/phase-12/codex/12.4/PDF-MATRIX.md) for verification and device limitations.

## Phase 12.5 · 16 December 2026

[QA results and reproduction](docs/qa/phase-12/codex/12.5/RESULTS.md) cover 18 routes, accessibility, performance through 1,000 entries and the Cash In pagination fix. All 135 Node tests and the production Chrome smoke passed. Admin settings simulate a local preference only. Browser storage can fail or be cleared. Offline reload failed. Real push, installable PWA support and cross-device sync remain unavailable. Safari and physical iPhone acceptance are outstanding. Phase 12.6 awaits approval.

## Phase 12.6 · 16 December 2026

Review the fictional [Owner walkthrough](docs/qa/phase-12/codex/12.6/CLIENT-DEMO-GUIDE.md) and [acceptance evidence](docs/qa/phase-12/codex/12.6/RESULTS.md). The standard build needs Google Fonts access and dynamic loopback worker ports. For environments restricting worker sockets, npm run build -- --webpack uses the same Tailwind loader and passed local production Chrome QA. Never use this browser-local demonstration as a live ledger.

## Phase 13 • Final backend handover · 16 December 2026

The Owner accepted the Phase 12.6 mock frontend at 1fb5d41. [Developer handover](docs/BACKEND_HANDOVER.md) • [Complete Markdown](FINAL_HANDOVER/CashTrack_Backend_Handover.md) • [A4 PDF](FINAL_HANDOVER/CashTrack_Backend_Handover.pdf) • [Shareable ZIP](FINAL_HANDOVER/CashTrack_Backend_Handover_Package.zip).

The documentation pass verified 136 Node tests, Chrome QA and 23/23 static pages using npm run build -- --webpack. Default Turbopack remains unverified. The 29 pending decisions, device qualification, storage recovery and live authentication, delivery and synchronization requirements remain open. Backend implementation has not begun. No production approval.
