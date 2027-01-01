# CashTrack Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the browser-only demo storage with a real, race-safe backend, keeping the screens almost unchanged.

**Architecture:** Next.js route files are one-liners pointing at `backend/src/routes`. Routes check permission and input, then call one service. Every cash write goes through one function that locks a single counter row. Screens keep calling `src/services/*`, which become thin HTTP calls.

**Tech Stack:** Next.js 16.5.1, TypeScript, Drizzle ORM (`drizzle-orm` ^0.45.4, `drizzle-kit` ^0.31.11), `pg` 8.23.1, zod 4, Postgres 17 (Supabase), Node's built-in test runner.

**Spec:** [design](../specs/2026-12-29-cashtrack-backend-design.md) and [schema draft](../specs/2026-12-29-cashtrack-schema-draft.sql). Read both before starting.

**Not in this plan:** hosting, nightly backup and the restore test (design step 9), and phone alerts (step 10). They depend on the hosting choice and get their own plans.

## Global Constraints

- **IDs:** every table has `id bigint` (primary key) and `public_id uuid`. Only `backend/src/queries` and `backend/src/db` may see `id`. Everything else uses the UUID, named `id` in API types.
- **Imports:** `src → shared ← backend`. Inside the backend: `routes → services → queries → db`. `core`, `domain` and `types` never import `services` or `routes`. No `index.ts` re-export files in `backend/` or `shared/`, except `db/schema/index.ts`.
- **Files:** one concern each, about 500 lines at most (a guide, not a hard rule).
- **Money:** integer paise. Input stays a string until `parseRupeesToPaise` on the server. One amount is at most 99,999,999,999 paise.
- **Time:** the business date comes from the server clock in Asia/Kolkata, read after the counter lock. SQL uses `clock_timestamp()`, never `now()`.
- **Lock order:** `cash_counter`, then `users`, then everything else.
- **Transactions:** writes use READ COMMITTED. A read that needs several queries uses REPEATABLE READ, READ ONLY.
- **Response shape:** `{ ok: true, data }` or `{ ok: false, error: { code, message } }`, always with `Cache-Control: no-store`.
- **Never log** passwords, tokens, customer names, purposes or amounts. Customer names never go in a URL.
- **Limits:** customer 120, batch reference 64, sales count 1–100,000, purpose 160, recipient 120, remarks and reasons 300, username 3–32, password 8–128, names 80, receipt 4 MB, report 500 detail rows.
- **Erasable TypeScript only:** tests run `.ts` files directly in Node, so no `enum` and no `constructor(public x)`.
- **New packages, and no others:** `drizzle-orm`, `pg`, `server-only`; dev: `drizzle-kit`, `@types/pg`.
- **Next.js:** read the matching guide in `node_modules/next/dist/docs/` before writing Next.js code. `cacheComponents` is on, so `export const dynamic` is not allowed.
- **Git:** work on branch `feat/backend`. Stage files by name, never `git add -A`: `src/stores/credential-storage.ts` holds someone's uncommitted change. Never push unless asked.
- **Baseline (2026-12-29):** typecheck and lint clean; 7 unit, 11 service and 119 integration tests pass.

## Review Focus

Likely problems that the design implies but doesn't spell out. Each has a test in the task shown.

1. **Two people on one browser.** A form left open by staff A must not save as staff B after B signs in on another tab. → Tasks 3 and 5
2. **The save worked but the reply was lost.** The person sees "not confirmed", retries, and gets one entry. → Tasks 5 and 8
3. **iPhone photos.** A HEIC or 12-megapixel photo is shrunk or refused with a clear message, never silently dropped. → Task 10
4. **Several days left unlocked.** After a long weekend the owner can lock them oldest first, and every opening is right. → Task 15
5. **Indian number typing.** `1,50,000.50` works; `10.005`, `1e5` and `-5` are refused by the server too, not just by the form. → Task 8

## File map

```
shared/src/types/      auth, catalog, money, transaction, balance, closing, correction, notification,
                       audit, history, report, staff-screens, admin-screens, service-result
shared/src/contracts/  auth, staff, category, cash-in, expense, handover, closing, correction, history, report
shared/src/utils/      money.ts, dates.ts, limits.ts, access-rules.ts, report-options.ts
backend/src/core/      env, ids, errors, database-errors, http-responses, define-route, request-meta,
                       password, session, session-cookie, audit, clock
backend/src/db/        client.ts, transaction.ts, schema/<area>.ts, schema/index.ts, migrations/
backend/src/queries/   session, sign-in-attempt, user, category, counter, transaction, closing, receipt,
                       correction, notification, audit, idempotency, history, report
backend/src/domain/    balance, entry-impact, operational-status, transaction-view, summaries,
                       correction-rules, report/<section>
backend/src/services/  <area>/<action>.ts, ledger/run-ledger-write.ts, ledger/check-balance.ts
backend/src/routes/    one file per area
tests/backend/         <area>.test.mjs, helpers/
```

**Where old code goes:** until Task 21 the demo code lives in `src/mock/`, as a reference only. A screen whose service isn't connected yet gets a "Not connected yet" error. It must never fall back to demo data.

---

### Task 1: Shared folder and import rules

**Files:**
- Create: `shared/src/types/*.ts`, `shared/src/utils/{money,dates,limits,access-rules}.ts`, `scripts/check-circular-imports.mjs`
- Modify: `tsconfig.json`, `eslint.config.mjs`, `package.json`, `tests/helpers/resolve.mjs`, every file importing `@/types`, `@/lib/money` or `@/lib/dates` (about 106)
- Delete: `src/types/`, `src/lib/money.ts`, `src/lib/dates.ts`

**Interfaces:**
- Produces: aliases `@shared/*` → `shared/src/*` and `@backend/*` → `backend/src/*`. Type names are unchanged; only their file changes. `limits.ts` exports the existing `CASH_IN_LIMITS`, `EXPENSE_LIMITS`, `HANDOVER_LIMITS`, `CLOSING_LIMITS` and `CORRECTION_LIMITS`. `access-rules.ts` exports the constants, validators, `normalize*`, `usageToAllowedTypes`, `allowedTypesToUsage`, `buildAvatarInitials`, `buildStaffDisplayLabel` and `AccessManagementError` from `src/lib/access-management.ts`.

- [ ] **Step 1:** Create branch `feat/backend`.
- [ ] **Step 2:** Write `scripts/check-circular-imports.mjs`. It parses `src`, `shared/src` and `backend/src` with the installed `typescript` package, counts type-only imports too, prints each circle and exits 1 if any exist. Add `"check:imports": "node scripts/check-circular-imports.mjs"` and put it first in `npm test`.
- [ ] **Step 3:** Prove it works: add a temporary pair of files that import each other, run `npm run check:imports`, expect exit 1 naming both. Remove them, expect exit 0.
- [ ] **Step 4:** Add the aliases to `tsconfig.json` and `resolve.mjs`. Set `"erasableSyntaxOnly": true`.
- [ ] **Step 5:** Split `src/types/domain.ts` (1,674 lines) into the files in the map, and move the utils. Update imports with a script, pointing each import at its own file. No behaviour changes.
- [ ] **Step 6:** In ESLint add `no-restricted-imports`: `src/**` (except `src/app/api/**`) may not import `@backend/*`; `shared/**` may not import `@/*` or `@backend/*`; `backend/**` may not import `@/*`; `backend/src/{core,domain,types}/**` may not import `@backend/services/*` or `@backend/routes/*`; `backend/src/routes/**` may not import `@backend/db/*` or `@backend/queries/*`.
- [ ] **Step 7:** Run `npm run typecheck && npm run lint && npm test`. Expect the same 137 tests to pass.
- [ ] **Step 8:** Commit: `refactor: move shared types, money and dates into shared/`

### Task 2: Database schema, migrations and rule tests

**Files:**
- Create: `docker-compose.yml`, `drizzle.config.ts`, `backend/src/db/{client,transaction}.ts`, `backend/src/db/schema/{people,cash,closing,corrections,records,index}.ts`, `backend/src/db/migrations/*`, `tests/backend/helpers/{database,seed}.mjs`, `tests/backend/database-rules.test.mjs`, `tests/backend/database-races.test.mjs`
- Modify: `package.json`

**Interfaces:**
- Produces:
```ts
// client.ts
export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export function createDatabase(url: string): { db: Database; close(): Promise<void> }; // pool of 5
export function getDatabase(): Database;                                              // one per process
// transaction.ts
export function writeTransaction<T>(db: Database, fn: (tx: Transaction) => Promise<T>): Promise<T>; // READ COMMITTED
export function readSnapshot<T>(db: Database, fn: (tx: Transaction) => Promise<T>): Promise<T>;     // REPEATABLE READ, READ ONLY
```
```js
// tests/backend/helpers
export async function createTestDatabase(t)      // fresh migrated copy; { db, ownerQuery(sql, params) }; dropped after the test
export async function seedClinic(testDb, { openingPaise = 1000000, openingDate } = {})
// → { admin, wellness, pharmacy, categories: { yoga, food, ip, op, supplies }, departments } holding UUIDs
```

- [ ] **Step 1:** Install the five packages. Add Postgres 17 to `docker-compose.yml` on port **54330** (KTC uses 54329). Add scripts `db:up`, `db:generate`, `db:migrate`, and `test:backend` = `node --conditions=react-server --import ./tests/helpers/resolve.mjs --test --test-concurrency=1 "tests/backend/**/*.test.mjs"`. Add it to `npm test`.
- [ ] **Step 2:** Write `database-rules.test.mjs`. As role `cashtrack_app`, against raw SQL:
  - Opening 500000, cash in 3500000 and 2500000, expense 500000 → expected **6000000**. Handovers 5000000 and 300000 → **700000**. Count 690000, lock with −10000 → next opening **690000**.
  - Each of these is refused: edit or delete an entry; entry on a submitted day; entry on a locked day; unlock a day; lock without its adjustment; lock a newer day first; a new day before a locked one; overspend; zero amount; the same batch reference with different case and spaces; correcting one entry twice; reversal of the wrong amount **on an open day**; reversal before the original is superseded; second admin; same username in another case; a category from another department; delete an audit row; change the first opening amount.
  - Every table has `id bigint` as primary key and a unique `public_id uuid`; every foreign key has an index; row-level security is on everywhere; no circular foreign keys.
- [ ] **Step 3:** Write `database-races.test.mjs` with separate connections: 20 expenses of 100000 at once against 590000 **without** taking the lock → exactly 5 saved, 90000 left; an entry during an uncommitted count submission → `business_day_closed`.
- [ ] **Step 4:** Run `npm run db:up && npm run test:backend`. Expect failures: relations do not exist.
- [ ] **Step 5:** Write the Drizzle tables exactly as in the schema draft, then `npm run db:generate`. Add a second, hand-written migration for what Drizzle can't express: the view, guard functions and triggers, role, grants, row-level security and the Supabase role lockdown. Create the role only if it's missing, because roles are shared between databases.
- [ ] **Step 6:** Run `npm run test:backend`. Expect all to pass. Compare the result with the draft: load both into empty databases and diff `pg_dump --schema-only`. Only ordering and constraint names may differ.
- [ ] **Step 7:** Commit: `feat(db): add cash ledger schema with database-level guards`

### Task 3: Route wrapper, errors, settings and audit

**Files:**
- Create: `backend/src/core/*` from the file map except `password`, `session` and `session-cookie`; `backend/src/queries/audit.ts`; `.env.example`; `tests/backend/route-wrapper.test.mjs`; `tests/backend/helpers/call-route.mjs`
- Modify: `.gitignore` (add `!.env.example`)

**Interfaces:**
- Produces:
```ts
export class AppError extends Error { code: string; status: number; retryAfterSeconds?: number }
export function appError(code: ServiceErrorCode | AccessManagementErrorCode, message: string): AppError;
export interface Actor { id: string; sessionId: string; username: string; name: string; role: UserRole;
  departmentId: string | null; version: number; signedInAt: string }
export interface ActionContext { db: Database; actor: Actor; clock: () => Date; ip: string | null }
export function defineRoute<TBody, TQuery>(spec: {
  access: "public" | "signed_in"; role?: UserRole; body?: ZodType<TBody>; query?: ZodType<TQuery>;
  touchesSession?: false;
}, handler: (ctx: ActionContext & { request: Request; params: Record<string, string>; body: TBody; query: TQuery;
  idempotencyKey: string | null }) => Promise<unknown>): (request: Request, context?: RouteContext) => Promise<Response>;
export function newPublicId(): string;      // UUID v7 from crypto.getRandomValues, no package
export async function writeAudit(tx: Transaction, entries: AuditEntry[]): Promise<void>;
```
- Settings (`env.ts`): `DATABASE_URL`, `APP_ORIGIN`, `PASSWORD_PEPPER_V1`, `PASSWORD_PEPPER_CURRENT_VERSION`, `PASSWORD_PBKDF2_ROUNDS` (600000 in production, 1000 in tests), `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RECEIPT_BUCKET`, `CRON_SECRET`.
- Status codes: 400 `invalid_input`, `validation_error` · 401 `unauthenticated`, `session_invalidated` · 403 `forbidden`, `unauthorized` · 404 `not_found` · 429 `too_many_requests` · 502 `receipt_storage_failed` · 503 `unavailable` · every other known code 409. Add `too_many_requests` and `session_changed` to `ServiceErrorCode`.
- `database-errors.ts` maps: `insufficient_cash` → `insufficient_balance`; `business_day_closed` → `closed_day`; `cash_transactions_batch_ref_uq` → `duplicate_reference`; `users_username_key_key` → `duplicate_username`; `categories_department_id_name_key_key` → `duplicate_category`; lock timeout (55P03) → `unavailable`.

- [ ] **Step 1:** Write tests: a wrong `Origin` on a POST → 403; body over 64 KB → 400; a non-UUID `:id` → 404; invalid body → 400 with the first zod message; an unknown thrown error → 503 with a generic message and nothing from the error in the log; every response has `no-store`; staff calling an admin route → 403; **header `X-CashTrack-User` naming someone other than the signed-in user → 409 `session_changed`, and the handler doesn't run**; 1,000 ids from `newPublicId` are unique, version 7 and in time order; an audit entry containing a `password` or `token` key throws.
- [ ] **Step 2:** Run them, expect failure.
- [ ] **Step 3:** Implement. Adapt from KTC `web/src/server/core/` (`route-handler-core`, `errors`, `http-responses`, `request-meta`, `audit`), without branches, capabilities, Turnstile or live boards. Order inside the wrapper: origin → session → role → same user → params, body, query → handler. The session loader is passed in, and tests use a fake one until Task 4.
- [ ] **Step 4:** Run `npm run test:backend`, expect pass. Commit: `feat(api): add route wrapper, typed errors and audit writer`

### Task 4: Sign in, sign out and sessions

**Files:**
- Create: `backend/src/core/{password,session,session-cookie}.ts`, `backend/src/queries/{session,sign-in-attempt,user}.ts`, `backend/src/services/auth/{sign-in,sign-out,record-access-denied}.ts`, `backend/src/routes/auth.ts`, `src/app/api/auth/{sign-in,sign-out,session,access-denied}/route.ts`, `shared/src/contracts/auth.ts`, `tests/backend/auth.test.mjs`

**Interfaces:**
- Produces: `signIn(ctx: { db; clock; ip; userAgent }, input: { username; password }): Promise<{ session: Session; token: string }>`, `loadActor(db, token, now): Promise<Actor | null>`, `revokeUserSessions(tx, userPublicId, now): Promise<number>`, `hashPassword`, `verifyPassword`. `Session` loses `isDemoSession`. Cookie name `__Host-cashtrack_session`.

- [ ] **Step 1:** Write tests:
  - Right password → cookie with `HttpOnly; Secure; SameSite=Lax`; the database holds only the token's hash.
  - Wrong password, unknown username and closed account give the **same** 401 message, and unknown usernames still do the hashing work.
  - The third failure starts a delay of 2 s, doubling to at most 300 s. 10 wrong guesses at once from one address are all counted.
  - Staff session ends after 12 idle hours, owner after 7 idle days, everyone after 30 days (use the test clock).
  - `GET /api/revision`-style routes (`touchesSession: false`) don't extend the session.
  - **A password reset committed between the password check and session creation → no session.**
  - Audit rows for `login`, `logout` and `access_denied`; none contain the password.
- [ ] **Step 2:** Run, expect failure. Implement, adapting KTC's `password`, `session`, `session-token`, `session-cookie`, `sign-in-service` and `sign-in-throttle`. Session creation first runs `SELECT … FROM users WHERE id = … AND version = … AND is_active FOR UPDATE`; no row means a failed sign-in.
- [ ] **Step 3:** Run, expect pass. Commit: `feat(auth): add username sign-in with revocable sessions`

### Task 5: Connect the frontend: HTTP client, login and refresh

**Files:**
- Create: `src/services/http-client.ts`, `src/hooks/use-data-refresh.ts`, `src/components/shared/revision-poller.tsx`, `backend/src/services/revision/get-revision.ts`, `backend/src/routes/revision.ts`, `src/app/api/revision/route.ts`, `tests/unit/http-client.test.mjs`, `tests/backend/revision.test.mjs`, `scripts/seed-local.mjs`
- Move: old `src/services/*`, `src/repositories/*`, `src/mocks/*` and the browser ledger, receipt and credential stores → `src/mock/`
- Modify: `src/services/*` (new thin files), `src/stores/session-store.ts`, `src/components/shared/auth-guard.tsx`, both shells, the 21 files using `DEMO_LEDGER_EVENT` or `DEMO_LEDGER_STORAGE_KEY`, old tests (import from `@/mock/services`)

**Interfaces:**
- Produces:
```ts
export function callApi<T>(method: "GET" | "POST" | "PATCH", path: string,
  options?: { body?: unknown; idempotencyKey?: string; signal?: AbortSignal }): Promise<ServiceResult<T>>;
export function useDataRefresh(onChange: () => void): void;
export interface Revision { ledgerRevision: number; catalogRevision: number; unreadCount: number } // unreadCount is 0 for staff
```

- [ ] **Step 1:** Write client tests with a fake `fetch`: sends `X-CashTrack-User` and `Idempotency-Key`; **a network failure or a 5xx on a write returns `unavailable` with "We couldn't confirm this was saved. Try again; it won't be saved twice."**; a 401 clears the session; a successful write announces a data change once; a read doesn't.
- [ ] **Step 2:** Write `revision.test.mjs`: returns the three numbers; needs a session; doesn't change `last_seen_at`.
- [ ] **Step 3:** Run both, expect failure. Implement. `useDataRefresh` listens for one window event, `cashtrack:data-changed`. `RevisionPoller` sits in both shells and checks every **30 seconds while the tab is visible**, on focus, and after a write; it announces a change only when a number differs.
- [ ] **Step 4:** Move the demo code. Every new service method not yet built returns `{ ok: false, error: { code: "unavailable", message: "Not connected yet" } }`. Connect `authService` for real. Replace the demo session, storage listeners and the `authRepository.denied` call in `auth-guard.tsx`.
- [ ] **Step 5:** `scripts/seed-local.mjs` fills a **local** database with the departments and categories from `src/mock` seed, three users and an opening of ₹15,000. Passwords come from the environment. It refuses to run unless the database host is `localhost`.
- [ ] **Step 6:** Run `npm test`, then check in the browser: sign in as each user, land on the right home, sign out, wrong password. Expect "Not connected yet" on data screens.
- [ ] **Step 7:** Commit: `feat: connect sign-in and screen refresh to the API`

### Task 6: Staff accounts and categories

**Files:**
- Create: `backend/src/services/ledger/run-catalog-write.ts`, `backend/src/services/staff/{get-workspace,create-staff,update-staff,reset-password,set-activation}.ts`, `backend/src/services/categories/{get-workspace,create-category,update-category,set-activation}.ts`, `backend/src/queries/{category,counter}.ts`, `backend/src/routes/{staff,categories}.ts`, matching API routes and contracts, `tests/backend/{staff,categories}.test.mjs`
- Modify: `src/services/{staff-management,category-management,catalog}-service.ts`, `category-dialogs.tsx:63,72` and `staff-account-dialogs.tsx:62,78` (replace the `"dept_wellness"` fallback with `""`)

**Interfaces:**
- Consumes: `ActionContext`, `writeAudit`, `revokeUserSessions`.
- Produces: `runCatalogWrite<T>(ctx, expectedCatalogRevision: number | undefined, write: (w: WriteContext) => Promise<T>): Promise<T>`. It locks the counter, reloads the actor, refuses a different revision with `stale_revision`, and adds 1 to `catalog_revision`. Also `lockCounter(tx)` and:
```ts
export interface WriteContext { tx: Transaction; actor: Actor; now: Date; today: string; correlationId: string }
```

- [ ] **Step 1:** Port the scenarios D, E, F, G, H, I, J and K from `tests/integration/administration.test.mjs` and `tests/services/access.test.mjs`. Skip the ones about browser storage damage. Add:
  - Resetting a password, closing an account, or changing username or department signs that person out at once and writes a `session_revoked` audit row.
  - Two admins' tabs saving from the same revision: one wins, the other gets `stale_revision`.
  - Moving someone to another department removes their old category permissions.
  - The owner account can't be closed or edited here (`admin_account_protected`).
- [ ] **Step 2:** Run, expect failure. Implement using the rules now in `shared/src/utils/access-rules.ts`. Entry counts in the staff list come from a grouped SQL count.
- [ ] **Step 3:** Run, expect pass. Check both settings screens in the browser. Commit: `feat: add staff and category management API`

### Task 7: The one way to write cash

**Files:**
- Create: `backend/src/services/ledger/{run-ledger-write,check-balance}.ts`, `backend/src/queries/{idempotency,closing,transaction}.ts`, `backend/src/domain/{balance,entry-impact}.ts`, `tests/backend/ledger-write.test.mjs`

**Interfaces:**
- Consumes: `lockCounter`, `WriteContext`, `loadActor`.
- Produces:
```ts
export function runLedgerWrite<T>(ctx: ActionContext, request: {
  action: string; idempotencyKey: string; payload: unknown; openedBusinessDate?: string;
  write: (w: WriteContext) => Promise<{ resultId: string }>;
  load: (tx: Transaction, resultId: string) => Promise<T>;
}): Promise<T & { wasIdempotentReplay: boolean }>;

export interface DayBalance { businessDate: string; status: "open" | "submitted"; openingPaise: number;
  cashInPaise: number; expensePaise: number; handoverPaise: number; expectedPaise: number }
export function listOpenDays(tx: Transaction): Promise<DayBalance[]>;                    // oldest first
export function ensureDay(tx: Transaction, businessDate: string): Promise<void>;
export function requireOpenDay(days: DayBalance[], businessDate: string): DayBalance;    // else closed_day
export function requireEnoughCash(days: DayBalance[], fromDate: string, deltaPaise: number): void;
export function nextReferenceCode(tx: Transaction, prefix: ReferencePrefix): Promise<string>; // CT-IN-101, CT-EX-101, others from 001
export function insertTransaction(tx: Transaction, entry: NewTransaction): Promise<{ id: string; referenceCode: string }>;
```

`runLedgerWrite` does these in order; the order is the point:

1. Start `writeTransaction`, then `lockCounter`.
2. Read the clock, and work out `today` in IST.
3. Reload the actor by session. Gone, closed or changed → `unauthenticated`.
4. Look up `(actor, key)`. Same payload hash → `load` and return with `wasIdempotentReplay: true`. Different hash → `duplicate_submission`.
5. If `openedBusinessDate` is given and isn't `today` → `date_rollover`.
6. `ensureDay(today)`, then `write`.
7. Save the key with `resultId`, add 1 to `ledger_revision`, `load`, commit.

The hash is SHA-256 of the action plus the payload with sorted keys.

- [ ] **Step 1:** Write tests using a tiny expense as the `write`:
  - 10 identical requests at once → 1 entry, 9 replays, revision up by 1.
  - Same key, different amount → `duplicate_submission`.
  - **A retry just after midnight of a save that had worked → the replay, not `date_rollover`.**
  - **Request waits for the lock past midnight (test clock) → `date_rollover`, nothing saved.**
  - Permission removed, or the account closed, while waiting → refused, nothing saved.
  - `write` throws → no entry, key, audit row, reference number or revision change.
  - `requireEnoughCash` refuses when a **later** open day would go below zero even though the last day ends positive.
- [ ] **Step 2:** Run, expect failure. Implement.
- [ ] **Step 3:** Run, expect pass. Commit: `feat(ledger): add the single locked write path`

### Task 8: Cash in, and entries for earlier days

**Files:**
- Create: `backend/src/services/cash-in/create-cash-in.ts`, `backend/src/services/ledger/{get-entry-options,preview-entry,require-category-access}.ts`, `backend/src/routes/{cash-in,entries}.ts`, API routes, `shared/src/contracts/cash-in.ts`, `tests/backend/cash-in.test.mjs`
- Modify: `src/services/{cash-in,admin-entry}-service.ts`

**Interfaces:**
- Consumes: everything from Task 7.
- Produces: `createCashIn(ctx, input: CreateCashInInput): Promise<CashInCommitResult>`, `previewEntry(ctx, draft, type)` returning the same shape as today's `reviewEntry`, and `requireCategoryAccess(tx, actor, departmentId, categoryId, type): Promise<{ departmentName; categoryName }>` (messages as in `mock-transaction-repository.ts:83-152`).

- [ ] **Step 1:** Port the cash-in, backdating and pharmacy scenarios from `finance.test.mjs` (F5, F6, P2, P3, Q10, E026, E027, "Paise boundaries") and `races.test.mjs`. Add:
  - **Server accepts `1,50,000.50` as 15000050 paise; refuses `10.005`, `1e5`, `-5`, `0` and `10,000,000,000`.**
  - **Reply lost: call twice with one key → one entry, and the same reference code both times.**
  - Batch `ABC-1` then ` abc-1 ` on the same day and department → `duplicate_reference`; allowed the next day and in the other department.
  - Staff can't backdate, or use another department or an unassigned category.
  - Backdating: day 1 open, day 2 open, day 3 submitted. The preview lists all three with before and after amounts; saving updates the openings and makes day 3 need a recount; an `opening_balance_reconciled` audit row is written for each later day. A changed ledger since the preview → `conflict`. A submitted or locked target → `closed_day`.
- [ ] **Step 2:** Run, expect failure. Implement. The preview returns an opaque `revision` (hash of the draft and `ledger_revision`), compared on save.
- [ ] **Step 3:** Run, expect pass. Commit: `feat: add cash in and earlier-day entries`

### Task 9: Staff and owner home screens

**Files:**
- Create: `backend/src/domain/{operational-status,transaction-view,summaries}.ts` (from `src/lib/ledger.ts`, 1,071 lines), `backend/src/services/staff-screens/{get-dashboard,get-today,get-transaction}.ts`, `backend/src/services/admin-screens/{get-dashboard,get-today,get-transaction}.ts`, `backend/src/routes/{staff-screens,admin-screens,transactions}.ts`, API routes, `tests/backend/home-screens.test.mjs`
- Modify: `src/services/{staff-workspace,admin-dashboard}-service.ts`

**Interfaces:**
- Consumes: `listOpenDays`, `readSnapshot`.
- Produces: `toStaffTransaction(row, context): StaffSafeTransaction | null`, `toAdminTransaction(row, context): AdminSafeTransaction`, `buildCounterSnapshot(day: DayBalance, isProvisional: boolean): SharedCounterSnapshot`, `buildOperationalStatus(days, submissions, today)`. Return types are the existing ones in `shared/src/types`.

- [ ] **Step 1:** Port scenarios C and G from `access.test.mjs`, and E034 from `finance.test.mjs`. Add:
  - Staff see only their own entries, today, in a category they still have. **Another person's entry id → `not_found`, the same as a made-up id.**
  - Corrected originals and reversals are hidden from staff.
  - The weekly chart reads only 7 days (check with a query counter, not the whole table).
  - A save during a dashboard read never gives a total that disagrees with its own list.
- [ ] **Step 2:** Run, expect failure. Implement with `readSnapshot`. Staff detail and owner detail share `GET /api/transactions/:id`; the role decides which view comes back.
- [ ] **Step 3:** Run, expect pass. Browser: record cash in as staff; the owner's screen updates within about 30 seconds. Commit: `feat: add live home screens`

### Task 10: Receipts

**Files:**
- Create: `backend/src/core/receipt-storage.ts`, `backend/src/services/receipts/{upload-receipt,get-receipt}.ts`, `backend/src/queries/receipt.ts`, `backend/src/routes/receipts.ts`, API routes, `src/features/expense/shrink-receipt.ts`, `tests/backend/receipts.test.mjs`

**Interfaces:**
- Produces: `uploadReceipt(ctx, file: { bytes: Uint8Array; fileName: string }): Promise<{ receiptId: string }>`, `getReceipt(ctx, transactionId): Promise<{ bytes; mimeType; fileName }>`, `shrinkReceipt(file: File): Promise<File>`, and `interface ReceiptStorage { put(key, bytes, mimeType); get(key); remove(key) }`: one Supabase version using plain `fetch`, one in-memory version for tests and local work.

- [ ] **Step 1:** Write tests: JPEG, PNG and WebP accepted by their first bytes, not by name or declared type; an HTML file renamed `.jpg` → `invalid_input`; empty and over 4,194,304 bytes → `invalid_input`; storage failure → `receipt_storage_failed` and no row; staff without any expense category → 403; staff can open only their own receipt for today; the owner can open any; the reply has `no-store`, `nosniff` and an inline file name that can't break the header.
- [ ] **Step 2:** Run, expect failure. Implement. This route takes raw bytes, so add `rawBody: { maxBytes: number }` to `defineRoute`. The stored key is random. Store the file first, then the row.
- [ ] **Step 3:** `shrinkReceipt`: longest side 2,000 px, JPEG quality 0.8, drawn to a canvas. **If the browser can't read the photo (HEIC on most browsers), show "This photo type isn't supported. Choose a JPEG, PNG or WebP photo." and keep the form.**
- [ ] **Step 4:** Run, expect pass. Check a 12-megapixel photo and a HEIC file in the browser. Commit: `feat: add private receipt storage`

### Task 11: Expenses and the owner's alert

**Files:**
- Create: `backend/src/services/expense/create-expense.ts`, `backend/src/queries/notification.ts`, `backend/src/routes/expense.ts`, API route, `shared/src/contracts/expense.ts`, `tests/backend/expense.test.mjs`
- Modify: `src/services/expense-service.ts`, `src/features/expense/hooks/use-expense-form.ts`

**Interfaces:**
- Produces: `createExpense(ctx, input: CreateExpenseRequest): Promise<ExpenseCommitResult>` (`CreateExpenseInput` with `receiptId?: string` instead of `receiptFile`), and `insertNotification(tx, { eventKey, type, details, transactionId?, closingId?, correctionRequestId? }): Promise<string | null>` (null when that event already exists).

- [ ] **Step 1:** Port F8, F12.2, E021 and E023. Add: expense equal to the balance → saved, ₹0 left; one paisa more → `insufficient_balance`; two expenses at once that don't both fit → one saved; 10 retries → one expense and **one** alert; a receipt already used, or uploaded by someone else → `invalid_input`; the owner's own expense also creates an alert.
- [ ] **Step 2:** Run, expect failure. Implement. The service uploads the shrunk photo first and keeps the `receiptId` for retries, so a retry doesn't upload twice.
- [ ] **Step 3:** Run, expect pass. Commit: `feat: add expenses with owner alerts`

### Task 12: Alerts inbox

**Files:**
- Create: `backend/src/services/notifications/{list,get-detail,mark-read}.ts`, `backend/src/routes/notifications.ts`, API routes, `tests/backend/notifications.test.mjs`
- Modify: `src/services/notification-service.ts`

**Interfaces:**
- Produces: the seven existing `notificationService` methods, over `GET /api/notifications`, `GET /api/notifications/:id` and `POST /api/notifications/read` with `{ ids?: string[] }`.

- [ ] **Step 1:** Port the E067, F13 and Q10 alert scenarios. Add: marking read twice keeps the first time; "mark all" with known ids leaves a newer alert unread; opening a detail with `GET` never marks it read; the list returns the newest 200 and the true unread count.
- [ ] **Step 2:** Run, expect failure. Implement. `getAdminNotificationDetail(id, { markAsRead: true })` makes two calls: read, then mark.
- [ ] **Step 3:** Run, expect pass. Commit: `feat: add owner alerts inbox`

### Task 13: Handovers

**Files:**
- Create: `backend/src/services/handover/{get-workspace,create-handover}.ts`, `backend/src/routes/handover.ts`, API routes, `shared/src/contracts/handover.ts`, `tests/backend/handover.test.mjs`
- Modify: `src/services/handover-service.ts`

**Interfaces:**
- Produces: `createHandover(ctx, input: CreateHandoverInput): Promise<HandoverCommitResult>`. `sourceKey` is `"shared_counter"` or `"staff:<user uuid>"`.

- [ ] **Step 1:** Port F9, E031 and E035. Add: ₹50,000 then ₹3,000 from ₹60,000 → ₹7,000; more than the balance → `insufficient_balance`; `reviewedBalancePaise` differs from the live balance → `conflict`; no physical confirmation → `invalid_input`; staff → `forbidden`; today only; a closed staff account as the source → `conflict`.
- [ ] **Step 2:** Run, expect failure. Implement. Run, expect pass. Commit: `feat: add owner handovers`

### Task 14: Counting the cash and recounts

**Files:**
- Create: `backend/src/services/closing/{get-staff-workspace,get-admin-workspace,get-closing,submit-count,request-recount}.ts`, `backend/src/domain/closing-view.ts`, `backend/src/routes/closing.ts`, API routes, `shared/src/contracts/closing.ts`, `tests/backend/closing-count.test.mjs`
- Modify: `src/services/closing-service.ts`; `RequestClosingRecountInput` and `VerifyAndLockClosingInput` gain `closingId: string`; `use-admin-closing-workspace.ts:386,414` pass `rec.closing.id`

**Interfaces:**
- Consumes: `listOpenDays`, `runLedgerWrite`, `insertNotification`.
- Produces: `submitCount(ctx, input: SubmitClosingInput)`, `requestRecount(ctx, closingId, input)`, and `getLifecycle(closing, latestSubmission, day): ClosingLifecycleStage`, where a submitted day is `recount_required` if a recount was asked for **or** the latest count's expected amount differs from the live one. `toDailyClosing(...)` builds the existing `DailyClosing` type; its `openingReconciliation` comes from the day's latest `opening_balance_reconciled` audit row.

- [ ] **Step 1:** Port E041, E042, E043 and "Q10 I submit closing while expense waits for lock". Add: a difference without remarks → `invalid_input`; `reviewedExpectedPaise` out of date → `conflict`; two staff submit at once → one count; entries refused while submitted; a recount keeps the first count and adds number 2; staff only for today, the owner for any open day; **a quiet day with no entries can be counted**; staff can't see the owner's private reasons.
- [ ] **Step 2:** Run, expect failure. Implement. Run, expect pass. Commit: `feat: add cash counts and recounts`

### Task 15: Locking a day

**Files:**
- Create: `backend/src/services/closing/lock-closing.ts`, `tests/backend/closing-lock.test.mjs`
- Modify: `backend/src/routes/closing.ts`, `src/services/closing-service.ts`

**Interfaces:**
- Produces: `lockClosing(ctx, closingId, input: VerifyAndLockClosingInput): Promise<ClosingFinalizationResult>`.

- [ ] **Step 1:** Port E037–E040, E044–E048 and E055. Exact amounts: expected 1400000; verify 1380000 → −20000; 1430000 → +30000; 1400000 → no adjustment. Add:
  - **Friday, Saturday and Sunday left unlocked: lock in order. Each next opening equals the previous verified count. Locking Sunday first → `conflict` naming Friday.**
  - Locking with a shortage that would leave a later day below zero → `insufficient_balance`, and nothing changes.
  - A later submitted day whose opening moved now needs a recount.
  - Owner's count differs from the staff count without a reason → `invalid_input`. Both reasons are kept.
  - Lock twice with one key → one adjustment.
- [ ] **Step 2:** Run, expect failure. Implement in this order: insert the adjustment (day still `submitted`), then update the closing to `locked`. Write an audit row per later day whose opening changed.
- [ ] **Step 3:** Run, expect pass. Browser: the full day from the design walk-through, ending at ₹2,250. Commit: `feat: add verified day locking`

### Task 16: Correction requests

**Files:**
- Create: `backend/src/services/corrections/{create-request,list-requests,reject-request}.ts`, `backend/src/domain/correction-rules.ts`, `backend/src/queries/correction.ts`, `backend/src/routes/corrections.ts`, API routes, `shared/src/contracts/correction.ts`, `tests/backend/correction-requests.test.mjs`
- Modify: `src/services/correction-service.ts`

**Interfaces:**
- Produces: `createCorrectionRequest(ctx, input: StaffCorrectionRequestInput)`, `rejectCorrectionRequest(ctx, requestId, input)`, `listCorrectionRequests(ctx)`, and `validateCorrectedFields(original, changes): TransactionCorrectionFields`, shared with Task 17.

- [ ] **Step 1:** Port "F G Staff request, rejection and resolution" and "Q19 queued Staff correction rechecks permission". Add: only your own entry, today, on an open day; a second pending request → `duplicate_submission`; a request changes no balance; one owner alert each; rejecting needs a reason; the staff view shows the status and reason only.
- [ ] **Step 2:** Run, expect failure. Implement. Run, expect pass. Commit: `feat: add staff correction requests`

### Task 17: Making a correction

**Files:**
- Create: `backend/src/services/corrections/{preview-correction,commit-correction}.ts`, `tests/backend/corrections.test.mjs`
- Modify: `backend/src/routes/corrections.ts`, `src/services/correction-service.ts`

**Interfaces:**
- Consumes: `validateCorrectedFields`, `requireEnoughCash`, `insertTransaction`.
- Produces: `previewCorrection(ctx, input: PreviewCorrectionInput): Promise<CorrectionImpactPreview>`, `commitCorrection(ctx, input: CommitAdminCorrectionInput): Promise<CommitCorrectionResult>`.

- [ ] **Step 1:** Port E049, E050, E051, E054, E057 and "Pharmacy lineage and competing effective references". Exact amounts: cash in 850000 → 800000 changes the balance by −50000; lowering an expense by 50000 raises it by 50000. Add:
  - Two owners' tabs correct one entry at once → one correction, the other gets `conflict`.
  - Correct the replacement again → allowed. Correct a reversal or a closing adjustment → refused.
  - A locked day → `policy_blocked`; the preview still explains why.
  - Correcting only the category keeps the balance and moves the category totals.
  - The original's person, date and receipt carry over to the replacement.
  - A pending request on that entry becomes `corrected`.
- [ ] **Step 2:** Run, expect failure. Implement in this order: mark the original superseded, insert the reversal, insert the replacement, insert the `corrections` row, resolve the request.
- [ ] **Step 3:** Run, expect pass. Commit: `feat: add audited corrections`

### Task 18: History

**Files:**
- Create: `backend/src/services/history/{list-transactions,list-closings,list-audit}.ts`, `backend/src/queries/history.ts`, `backend/src/routes/history.ts`, API routes, `shared/src/contracts/history.ts`, `tests/backend/history.test.mjs`
- Modify: `src/services/history-service.ts`

**Interfaces:**
- Produces: the three existing `historyService` methods with their current filters and result types.

- [ ] **Step 1:** Port E052, E053, E056, E062 and E069. Add: filters, count and paging run in SQL (page size 5–50, default 15); search text `%` and `_` are treated as plain characters; the same page never repeats a row when times are equal; the totals match the filtered rows, not just the page; old names stay after a rename; staff → `forbidden`; search text isn't logged.
- [ ] **Step 2:** Run, expect failure. Implement. Load 180,000 entries and check with `EXPLAIN ANALYZE` that a 30-day page uses an index and takes under 50 ms.
- [ ] **Step 3:** Run, expect pass. Commit: `feat: add history and audit search`

### Task 19: Reports

**Files:**
- Create: `backend/src/domain/report/{summary,breakdowns,closings,corrections,details,build-report}.ts` and `shared/src/utils/report-options.ts` (both from `src/lib/reports.ts`, 1,868 lines), `backend/src/services/reports/{get-options,build-report}.ts`, `backend/src/queries/report.ts`, `backend/src/routes/reports.ts`, API routes, `tests/backend/reports.test.mjs`
- Modify: `src/services/report-service.ts`, `src/features/reports/hooks/use-admin-reports.ts`, `report-pdf-document.tsx:419` (remove "INTERNAL DEMO REPORT")

**Interfaces:**
- Consumes: `readSnapshot`, `listOpenDays`.
- Produces: `buildReport(ctx, config: ReportConfiguration): Promise<ReportGenerationResult>`. `snapshotRevisionId` is `"<ledgerRevision>.<catalogRevision>"`. `verifyPdfDownloadAuthorization` compares it with a fresh `GET /api/revision` and the signed-in user.

- [ ] **Step 1:** Port every test in `tests/integration/reports.test.mjs`, `tests/services/reports.test.mjs` and `tests/unit/reports.test.mjs`. Keep the ten presets and all expected totals. Add: only the chosen date range is read; the opening comes from the locked day before the range, or from the open days; 499, 500 and 501 detail rows; a save between preview and PDF blocks the download.
- [ ] **Step 2:** Run, expect failure. Move the pure code first, unchanged, then feed it range-limited data.
- [ ] **Step 3:** Run, expect pass. Browser: download one PDF per preset and compare its totals with the screen. Commit: `feat: add reports from the live ledger`

### Task 20: Daily job

**Files:**
- Create: `backend/src/services/maintenance/run-daily-job.ts`, `backend/src/routes/maintenance.ts`, `src/app/api/maintenance/daily/route.ts`, `tests/backend/daily-job.test.mjs`

**Interfaces:**
- Produces: `runDailyJob(deps: { db; clock; storage }): Promise<{ overdueAlerts: number; receiptsRemoved: number; sessionsRemoved: number; keysRemoved: number }>`. The route needs `Authorization: Bearer <CRON_SECRET>`, compared in constant time.

- [ ] **Step 1:** Write tests: an earlier day still `open` → one `closing_overdue:<date>` alert, and still one after a second run; a submitted day → none; unattached receipts older than 24 hours are removed, row first and then file; **a receipt being attached during the job survives, or the expense fails cleanly, never an expense with a missing photo**; ended sessions and retry keys older than 90 days go; a wrong secret → 401.
- [ ] **Step 2:** Run, expect failure. Implement. The receipt step takes the counter lock. Run, expect pass. Commit: `feat: add daily maintenance job`

### Task 21: Remove the demo and add go-live scripts

**Files:**
- Delete: `src/mock/`, `tests/integration/`, `tests/services/`, `tests/fixtures/`, unused parts of `src/lib/` and `src/schemas/`, `src/stores/{demo-storage,ledger-storage,receipt-storage,credential-storage}.ts`
- Create: `scripts/create-owner.mjs`, `scripts/set-opening-cash.mjs`, `tests/backend/go-live-scripts.test.mjs`
- Modify: `README.md`, `package.json`, `tests/browser/*`, `status-badge.tsx` (remove `demo`)

- [ ] **Step 1:** **Stop and ask the user** about their uncommitted change to `src/stores/credential-storage.ts` before deleting that file.
- [ ] **Step 2:** List every scenario name in the old tests, and mark each as ported (with its new test) or dropped (with the reason) in `docs/superpowers/plans/2026-12-29-ported-tests.md`. Every one needs an answer before anything is deleted.
- [ ] **Step 3:** Test the scripts: `create-owner` asks for the password without showing it, and refuses if an owner exists. `set-opening-cash --date --amount` asks to confirm, writes an audit row, and refuses if a counter row exists.
- [ ] **Step 4:** Delete. Then `grep -rniE 'mock|demo|localStorage|indexedDB' src` may find only the device alert preference.
- [ ] **Step 5:** Run `npm run typecheck && npm run lint && npm test && npm run build`. Confirm the built browser files contain none of: `DATABASE_URL`, `PASSWORD_PEPPER`, `pbkdf2`, `drizzle`.
- [ ] **Step 6:** Commit: `refactor: remove browser demo storage`

### Task 22: Final checks

**Files:**
- Create: `tests/backend/{permissions,reconciliation}.test.mjs`
- Modify: `next.config.ts` (security headers), `tests/browser/smoke.test.mjs`

- [ ] **Step 1:** `permissions.test.mjs` goes through **every** file in `src/app/api`: signed out → 401 (except sign-in, session and the daily job), staff on owner routes → 403. A new route with no entry in the test's table makes it fail.
- [ ] **Step 2:** `reconciliation.test.mjs` runs 500 random actions (fixed seed) by three people. After each: the balance equals the sum of entries, no day is below zero, and each locked day's count equals the next day's opening.
- [ ] **Step 3:** Add headers: `Content-Security-Policy` (`default-src 'self'`, with what Next.js and the PDF maker need), `X-Content-Type-Options`, `Referrer-Policy: same-origin`, `frame-ancestors 'none'`, `Strict-Transport-Security`.
- [ ] **Step 4:** Browser at 375 px and 1280 px, as staff and as owner: one full day, an earlier entry, a correction, a recount, a lock, a report. Check empty, loading and error states, and a stopped server during a save.
- [ ] **Step 5:** Run `npm audit --omit=dev` and the full test suite. Commit: `test: add permission sweep and random reconciliation`
- [ ] **Step 6:** Ask for a whole-branch code review before merging.

---

## Design coverage

| Design section | Tasks |
|---|---|
| §4 Folders and code rules | 1, 21 |
| §5 How a save works, race table | 2, 4, 7, 9, 20 |
| §6 Database | 2 |
| §7 API | 3–19 |
| §8 Receipts | 10, 11, 20 |
| §9 Login and security | 3, 4, 6, 22 |
| §10 Alerts and daily job | 11, 12, 20 |
| §11 Steps 1–8 | 1–22 |
| §11 Steps 9–10, §12 | Separate plans |

**Additions the design didn't list:** `POST /api/auth/access-denied` (keeps today's audit of blocked pages), `POST /api/maintenance/daily`, and the `X-CashTrack-User` check.
