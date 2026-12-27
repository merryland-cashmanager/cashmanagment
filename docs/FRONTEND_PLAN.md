# Frontend Development Plan — V5.0
Frontend only, directly in Antigravity. Empty folder is project root. No nested project, no Stitch, no Supabase setup, real auth, SQL, production API or real push. Work one approved phase at a time.

## Stack (proposed)
Next.js App Router, strict TypeScript, Tailwind, shadcn/ui, Lucide, React Hook Form, Zod, Zustand for mock state, Recharts only where useful, @react-pdf/renderer for actual demo PDF, Inter or Geist, Git. Use compatible stable versions, lockfile and documented commands. Avoid unnecessary dependencies.

## Structure
```
docs/ (five master documents)
src/app/ (login, admin, staff route groups)
src/components/ (ui, shared, layouts)
src/features/ (cash-in, expenses, handover, closing, reports, notifications, history, staff-management, category-management)
src/types/ (domain contracts)
src/schemas/ (validation)
src/lib/ (money, dates, ledger, report calculations)
src/repositories/ (interfaces, mock implementation)
src/services/ (workflow orchestration)
src/mocks/ (fictional seed data)
src/stores/ (mock persistence adapter)
public/
```
Create only needed folders. UI calls asynchronous typed service/repository contracts, not direct mock imports. Keep domain calculations pure and tested. Mock store single source of truth; persist demo data locally with version/reset option, avoid real patient data. Common username-and-password login with mock credential verification isolated inside the mock auth repository (no exposed demo account cards, no direct account switching, and no passwords persisted in browser storage or session objects). Avoid exposing old records through normal staff UI; local mock data and client route guards are not secure. Future repository adapter replaces mock without rewriting forms. Do not cache sensitive production data in service worker; PWA shell planning only.

## Routes and UX
/login; /staff (dashboard), /staff/cash-in, /staff/expense, /staff/today, /staff/closing, /staff/profile; /admin (dashboard), /admin/cash-in, /admin/expense, /admin/today (current-day counter activity), /admin/handover, /admin/notifications, /admin/closing, /admin/history (historical audit & corrections), /admin/reports (Admin Report Builder, on-screen preview, & A4 PDF export), /admin/staff (Phase 11 Admin Staff & Access Management), /admin/settings (Phase 11 Admin Category Management). Entry forms and handover may be dialogs/bottom sheets or dedicated responsive routes. Mobile-first Modern Neumorphism (Soft 3D UI) on a unified `#E8EBEF` neutral surface with deep green (`#287653`) primary accents, upper-left directional lighting, readable tabular monetary values, accessible WCAG AA contrast and focus rings, keyboard support, clear labels, and loading/empty/error/success/disabled states (see `docs/DESIGN_SYSTEM.md`). No excessive animation. Staff navigation minimal; admin desktop sidebar and mobile navigation. No refund UI or expense approval.

## Phase gates
| Phase | Deliverable and acceptance gate |
|---|---|
| 00 | Five reviewed documents; no code initialization |
| 01 | Initialize in existing root; preserve docs; dependencies, Git, scripts; build/lint/typecheck pass |
| 02 | Design tokens, responsive layouts, mock login, typed contracts and seeded store; role navigation tested |
| 03 | Both staff dashboards, own today-only entries, shared balance and opening; mobile layout verified |
| 04 | Cash In and pharmacy two modes; validation, duplicate warning, ledger update tests |
| 05 | Expense form, optional attachment preview, immediate deduction and mock alert; no approval |
| 06 | Admin dashboard, date filters and notification center; live balance independent of filter |
| 07 | Admin-only handover, full/partial/repeated transfers; insufficient funds validation |
| 08 | Consolidated closing, discrepancy, adjustment, lock, carry-forward; date rollover tests |
| 09 | Admin history, correction requests, linked corrections and audit; staff restrictions |
| 10 | Report builder, presets, custom range/filters/sections, real downloadable mock PDF; totals verified |
| 11 | User/category settings, profile and notification device UI simulation; deactivation preserves history |
| 12 | Responsive QA, regression tests, accessibility, client demo and approval |
| 13 | Update handover to actual source contracts, schema proposal, integration and test instructions |

## Execution protocol
First prompt must create missing project files in existing empty root and preserve/import reviewed docs. No manual file creation required by user. Each phase: read docs, inspect current code, implement only approved scope, run relevant checks, update DEVELOPMENT_PROGRESS.md with evidence and changed files, report blockers and stop for approval. Never mark tests passed without running them. No scope expansion or backend setup.

## QA
Unit tests for money, date boundaries, ledger, report totals and closing; component/workflow tests for forms and roles; end-to-end demo of cash in → expense → notification → handover → closing → PDF. Test narrow mobile and desktop, empty data, invalid input, duplicate clicks, stale balance, reset and reload. Verify PDF opens, pages paginate, filters and totals match. Document simulated versus real features. Production authorization and concurrency cannot be certified by mock tests.

## Phase 12.2 implementation

Admin shell and dashboard link to `/admin/cash-in` and `/admin/expense`. The form selects active categories, previews changes, then calls the same entry services as Staff. The historical path compares the computed impact inside the shared lock. Current-day Staff scope and personal totals remain separate from the shared counter. Session events appear in audit filters. Corrupt storage blocks writes and remains intact. Web Locks are required for writes and new logins. [Regression results](qa/phase-12/codex/12.2/RESULTS.md) include browser widths and remaining scope. Stop before Phase 12.3.

## Phase 12.6 · 16 December 2026

Current gate is Owner review of [Phase 12.6](qa/phase-12/codex/12.6/RESULTS.md). The earlier stop points record completed stages. Frontend acceptance and Phase 13 authorization remain separate decisions.
