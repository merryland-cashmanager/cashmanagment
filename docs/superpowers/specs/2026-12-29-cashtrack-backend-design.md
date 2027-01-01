# CashTrack backend and database design

Date: 2026-12-29 · Status: **waiting for approval** · Schema: [2026-12-29-cashtrack-schema-draft.sql](2026-12-29-cashtrack-schema-draft.sql)

The colleague's handover (`FINAL_HANDOVER/`, `docs/backend-handover/`) was used as a reference only. Where this document differs, this document wins.

## 1. What we are building and why

A real backend for the finished CashTrack frontend, which keeps everything in the browser today. One Ayurveda clinic, one shared cash counter, one owner and a few staff. Rupees only.

**It works when**
- the balance on every device matches the cash in the drawer, even when two people save at once;
- a saved entry can never be edited or deleted, only corrected with a trail;
- staff see only what they are allowed to see, enforced on the server.

**Not building:** refunds, expense approvals, bank/UPI/card, several counters or branches, changing locked days, offline saving, moving demo data across, a link to `ayurveda-erp`.

**It fails, even if it runs, if** the balance is ever silently wrong, or an unsure save gets entered twice.

## 2. Decisions

| Decision | Choice | Decided by |
|---|---|---|
| Database | Supabase Postgres, Mumbai | You, 2026-12-29 |
| API | Route handlers inside this Next.js app | You, 2026-12-29 |
| Login | Our own username login and sessions, adapted from KTC | You, 2026-12-29 |
| Same hospital as `ayurveda-erp` | Separate app and database, same naming and money conventions | You, 2026-12-29 |
| Balances | Calculated from entries, not stored | You, 2026-12-29 |
| Locked days | No changes in version 1 | You, 2026-12-29 |
| Live updates | Visible screens check every 30 seconds | You, 2026-12-29 |
| Session length | Same as KTC: staff 12 h idle, owner 7 days idle, everyone 30 days at most | You, 2026-12-29 |
| IDs | Every table has a `bigint` primary key and a unique UUID. Services, APIs and the browser use only the UUID | You, 2026-12-29 |
| Backend and database code | In their own source folder, `backend/src/`, never in frontend files | You, 2026-12-29 |
| Code style | One concern per file, types in `types/`, services in `services/`, files under about 500 lines, DRY, KISS, no over-engineering | You, 2026-12-29 |
| Two saves at once | Lock one counter row | My call, §5 |
| Database driver | Drizzle with `pg` | My call: runs on both Vercel and Cloudflare, and KTC found Drizzle + postgres.js unsupported behind Cloudflare's connection pooler |
| Receipts | Private Supabase Storage, always through our API | My call, §8 |
| Hosting | Later, see §12 | Open |

## 3. Approaches considered

| | Good | Bad | Result |
|---|---|---|---|
| **A. Next.js API + Supabase Postgres** | Rules in tested TypeScript; Postgres enforces links and uniqueness; close to KTC and SiteOps | We write the permission checks | **Picked** |
| **B. Supabase for everything** (browser talks to Supabase) | Less API code | Money rules in SQL functions; no built-in usernames; old tokens work until expiry; Indian ISPs blocked `supabase.co` 24 Feb – 3 Mar 2026 | Rejected |
| **C. MongoDB** (as in LogStack) | Familiar | Entries, corrections and closings all link to each other, and only our code would check those links | Rejected |
| **D. Separate backend server** | Independent scaling | A second thing to deploy and secure for a handful of users | Rejected |

If we started fresh today, we would still pick A.

## 4. Folders and code rules

One repo and one app, with three source folders:

```
src/                        FRONTEND: screens, hooks, components
├── services/               same names and results as today, now thin calls to the API
└── app/api/**/route.ts     one-line files that point to backend/src/routes (Next.js needs them here)

shared/src/                 used by both sides; no React, no database
├── types/<area>.ts         types that cross the API
├── contracts/<area>.ts     zod checks for each request
└── utils/                  money.ts, dates.ts

backend/src/                BACKEND: marked server-only, never imported by a screen
├── routes/<area>.ts        permission + input check + one service call
├── services/<area>/        one file per action: create-expense.ts, lock-closing.ts
├── domain/<area>.ts        pure rules and maths, no database
├── queries/<area>.ts       the only place with SQL; turns UUIDs into bigint ids
├── types/<area>.ts         backend-only types
├── core/                   session, password, route wrapper, errors, audit, settings
└── db/
    ├── schema/<area>.ts    Drizzle tables
    ├── migrations/
    └── client.ts, transaction.ts
```

Areas: `auth`, `staff`, `categories`, `cash-in`, `expense`, `receipts`, `handover`, `closing`, `corrections`, `history`, `reports`, `notifications`.

**Imports go one way**, so circles can't form:

`src` → `shared` ← `backend` · inside the backend: `routes → services → queries → db`, with `domain`, `types` and `core` never importing `services` or `routes`.

- A service never imports another area's service. Steps they share live once, in `services/ledger/`: `run-ledger-write.ts` (the save steps in §5) and `check-balance.ts`.
- No `index.ts` files that re-export a folder, because they are a common cause of circles. The one exception is `db/schema/index.ts`, which Drizzle needs.
- ESLint blocks imports in the wrong direction. A small script in `npm test` fails on any circular import.

**DRY and KISS**
- Database types come from the Drizzle tables and request types come from the zod checks. Neither is typed out twice.
- No base classes, generic repositories, dependency-injection framework, event bus, cache or queue. This app doesn't need them.
- Tests pass in the clock and the database. Nothing else is made swappable.

**What happens to today's code**
- **The swap is at `src/services`.** Screens get their data there. The repository layer is the wrong place, because history, reports, corrections and dashboards load the whole ledger through it.
- **Moved and split:** `types/domain.ts` (1,674 lines), `lib/reports.ts` (1,868), `lib/ledger.ts` (1,071), and the closing and correction services (1,256 and 1,392). `money.ts` and `dates.ts` move to `shared`, along with the split types. That changes import lines in about 106 files but no behaviour.
- **Rewritten:** the write logic in `mock-transaction-repository.ts` (2,906 lines), as one file per action.
- **Deleted at the end:** mock repositories, browser ledger/credential/receipt stores, demo users and their password hashes.
- **Adapted from KTC:** session, password, cookie, route wrapper, errors, audit and sign-in delay.
- **Left alone:** large frontend screens. They work, and splitting them is separate work.

The current code has no circular imports (checked 2026-12-29).

## 5. How a save works

Every ledger, staff and category write runs these steps in **one database transaction** (READ COMMITTED):

1. Lock the single `cash_counter` row. Everyone else waits here for a few milliseconds.
2. Re-check the session, active user, role and category permission. They may have changed while waiting.
3. Claim the idempotency key. Same key and same content returns the first result. Same key and different content is refused (`duplicate_submission`).
4. Work out today's date in IST from the server clock, read **after** the lock. If the form was opened on another day, refuse (`date_rollover`).
5. Create today's `daily_closings` row if missing.
6. Check the day is open, then check that **every** open day from the entry's date onward stays at zero or more.
7. Insert the entry, alert and audit rows. Add 1 to `ledger_revision`.
8. Commit. No storage or push calls happen while the lock is held.

**Why a lock and not SERIALIZABLE isolation:** there is one counter and only a few users, so waiting costs nothing and no retry code is needed. Tested: two ₹4,000 expenses against ₹5,900 at the same moment, one saved and one was refused.

### Race conditions checked

| What could collide | What stops it | Tested |
|---|---|---|
| Many people spend the same cash | Counter lock, plus a database check at commit | 20 at once with cash for 5: exactly 5 saved, **even with the app's lock left out** |
| Double tap or retry | Unique key per person, checked inside the lock | 10 at once: 1 saved, 9 replayed |
| Entry saved while a count is submitted | Database rechecks the day after waiting | Refused |
| Two corrections of one entry | One reversal and one correction per entry | Second refused |
| Newer day locked before an older one | Database refuses | Refused |
| Save waits past midnight | Date read after the lock. Postgres `now()` is the time the save **started**, so we use `clock_timestamp()` | Difference confirmed |
| Sign-in with the old password during a reset | Sign-in locks the user and stops if `version` changed since the password check | No session created |
| Permission removed or account closed during a save | Staff and category changes take the same lock; checked again after it | At build |
| Many password guesses at once | Each guess is counted before the password is checked | At build |
| Dashboard reads mixed old and new numbers | Screens needing several queries read one snapshot (REPEATABLE READ, read only) | At build |
| Cleanup deletes a receipt being attached | Cleanup takes the counter lock; the file is deleted after the row | At build |
| Daily job runs twice | One alert per event key | At build |

**Lock order, always:** counter, then user, then everything else. This prevents deadlocks.

**If the reply is lost**, the screen keeps the form and retries with the same key, so nothing is entered twice.

## 6. Database

17 tables (the handover proposed 27). An 18th, `push_subscriptions`, arrives with phone alerts.

| Group | Tables |
|---|---|
| People | `departments`, `categories`, `users`, `user_category_permissions`, `user_sessions`, `sign_in_attempts` |
| Cash | `cash_counter`, `cash_transactions`, `receipts`, `document_sequences` |
| Closing | `daily_closings`, `closing_submissions` |
| Corrections | `correction_requests`, `corrections` |
| Records | `notifications`, `audit_logs`, `idempotency_keys` |

**IDs.** `id` is a `bigint` primary key, used only for joins because it is small and fast. `public_id` is a UUID v7 and is the only id services, APIs, logs and the browser see. Only `queries/` knows both.

**Main ideas**
- **One entries table.** Cash in, expense, handover and adjustment share `cash_transactions`. Checks make sure each type has exactly its own fields.
- **Balance = last locked count + entries since.** The `open_day_balances` view gives opening and expected cash for each open day. Nothing needs rewriting after a correction.
- **A locked day keeps a permanent snapshot**: opening, expected, verified count and adjustment. The database checks that they add up.
- **Stale counts are worked out, not flagged.** If a submitted count's expected amount no longer matches the live one, the day needs a recount. If later changes bring it back to the same amount, the count is valid again. (The mock kept the flag on; this is a small deliberate change.)
- **Corrections** mark the original as superseded, add a reversal, and usually add a replacement. An entry can be corrected only once; after that you correct its replacement. Order: mark the original, add the reversal, add the replacement.
- **Names are copied onto entries**, so renaming a category or person never changes history.
- **Reference numbers have no gaps** (`CT-IN-101`, …). They come from a counter inside the same transaction. The mock used "count + 1".
- **Links between tables go one way only**, so table files never import each other in a circle.
- **Days with no activity** have no row and need no closing.

**What the database refuses by itself:** editing or deleting entries, entries on submitted or locked days, unlocking a day, a second owner, permissions from another department, duplicate pharmacy batch references, a receipt on two expenses, an adjustment that doesn't add up, a reversal that doesn't match its original, locking days out of order, and **any save that would leave less than zero cash**.

**Access:** the app connects as a limited role. It cannot edit or delete entries or audit rows, or change the first opening amount. Queries stop after 10 seconds and lock waits after 5. Row-level security is on for every table, and Supabase's public API roles get no access at all.

**Tested on Postgres 18** with a throwaway database:

| Check | Result |
|---|---|
| ₹5,000 + 35,000 + 25,000 − 5,000 | ₹60,000 |
| Handovers of ₹50,000 and ₹3,000 | ₹7,000 left |
| Count ₹6,900, lock with −₹100 | Next opening ₹6,900 |
| 20 attempts to break the rules above, as the limited role | All refused |
| Every table has both ids; every foreign key has an index; no circular links | Yes |
| 5 years of data (182,800 entries) | Balance in 0.1 ms; an entry insert with all checks in 0.2 ms; 86 MB before audit and alert rows |

Times are inside the database only, on a laptop. Network time to Mumbai comes on top.

Supabase's free limit is 500 MB. Audit and alert rows add to the 86 MB, so check the size each year.

## 7. API

- JSON in and out, using the app's existing shape: `{ ok: true, data }` or `{ ok: false, error: { code, message } }`, with matching HTTP status codes. Staff and category screens expect thrown errors, so their thin client turns errors back into throws.
- Input is checked with zod on the server. The browser never sends who it is, its role or a balance to trust. Reviewed amounts are sent only to be compared.
- Every id in a URL, request or reply is a UUID. A wrong or someone else's id gives the same "not found".
- Every write sends an `Idempotency-Key`. The form creates it once and reuses it on retry.
- Lists are paged. Reports cover a date range and keep the 500 detail-row limit.
- Customer names never go in a URL, so history search is a POST.
- No response is cached.

| Area | Routes | Who |
|---|---|---|
| Session | `POST /api/auth/sign-in`, `POST /api/auth/sign-out`, `GET /api/auth/session` | Everyone |
| Updates | `GET /api/revision` | Signed in |
| Staff screens | `GET /api/staff/dashboard`, `/today`, `/closing` | Staff, own entries for today |
| Admin screens | `GET /api/admin/dashboard`, `/today` | Owner |
| Entries | `POST /api/cash-ins`, `POST /api/expenses` | Owner, or staff with that category |
| Earlier dates | `GET /api/entry-options`, `POST /api/entry-previews` | Owner |
| Receipts | `POST /api/receipts` | Owner, or staff who can record expenses |
| One entry | `GET /api/transactions/:id`, `GET /api/transactions/:id/receipt` | Owner, or staff for own entry today |
| Handover | `GET /api/handovers`, `POST /api/handovers` | Owner |
| Closing | `GET /api/closings?date=`, `GET /api/closings/:id`, `POST …/:id/recounts`, `POST …/:id/lock` | Owner |
| Count | `POST /api/closing-submissions` (date in the body, as a quiet day has no id yet) | Staff for today, owner for any open day |
| Correction requests | `POST /api/correction-requests` | Staff, own entry today |
| Corrections | `GET /api/correction-requests`, `POST …/:id/reject`, `POST /api/correction-previews`, `POST /api/corrections` | Owner |
| History | `POST /api/history/transactions`, `POST /api/history/audit`, `GET /api/history/closings` | Owner |
| Reports | `GET /api/reports/options`, `POST /api/reports` | Owner |
| Alerts | `GET /api/notifications`, `GET …/:id`, `POST …/read` | Owner |
| People | `GET/POST /api/staff-accounts`, `PATCH …/:id`, `POST …/:id/password`, `POST …/:id/activation` | Owner |
| Categories | `GET/POST /api/categories`, `PATCH …/:id`, `POST …/:id/activation` | Owner |

**Updates.** `GET /api/revision` returns the ledger number, category number and unread count. A visible tab asks every 30 seconds, when it regains focus, and after its own saves. It reloads data only if a number changed. This check **does not** keep a session alive; otherwise an open tab would never sign out.

**Reports.** A report carries the ledger number it was made from. The PDF is still made in the browser. The app compares the number before and after making the PDF, and refuses if the ledger changed.

## 8. Receipts

1. The browser shrinks the photo before upload. This saves space, is faster on mobile data and drops location data.
2. `POST /api/receipts` checks the real file type and size (4 MB at most, because Vercel accepts 4.5 MB), then stores it privately under a random name.
3. The expense is saved with the receipt's id. If the upload fails, the expense is not saved and the user can retry.
4. Viewing goes through our API with a fresh permission check. There are no public or signed links.
5. A daily job deletes uploads that were never attached after 24 hours.

## 9. Login and security

- **Cookie:** random token, `HttpOnly`, `Secure`, `SameSite=Lax`. The database stores only its hash.
- **Signed out at once** after a password reset, deactivation, or a change of username or department.
- **Wrong passwords** cause a growing delay per username and network address, stored in the database. The error never says whether the username exists.
- **Passwords** are 8–128 characters, hashed with KTC's method, with a secret key kept outside the database.
- **Other sites** can't trigger saves: writes from any other origin are refused.
- **First owner** is created by a one-time script that asks for the password. No password is stored in the code.

| Threat | Protection |
|---|---|
| Staff guess another entry's id | Ownership, date and category checked on every read |
| Permission removed during a save | Checked again after the lock |
| Changed clock or amount in the browser | Server date, server maths |
| Database password leaks from the app | The limited role still can't rewrite entries or audit rows |
| Names or amounts leak in alerts or logs | Phone alerts say only "Open CashTrack"; logs hold no names, amounts or passwords |

**Privacy:** customer names and receipt photos are personal data. The main parts of India's data protection rules are reported to apply from May 2027. How long to keep this data is an owner question (§13).

## 10. Alerts and daily job

- An alert is saved in the same transaction as its event, so it can't be lost. Types: expense, count submitted, closing overdue, correction requested.
- A daily job after midnight IST creates overdue alerts and clears old uploads, expired sessions and retry keys older than 90 days.
- Phone alerts come last. They are sent after the save, and a failed push never affects it. On iPhone the app must be added to the Home Screen.

## 11. Build order

Each step works end to end (database, API, screen, tests) before the next begins. The work stays on a branch until step 8, so mock and real data never mix.

1. **Base:** schema, migrations, limited role, API wrapper, tests against real Postgres.
2. **Login, staff and categories.**
3. **Cash in:** the save steps in §5, live balance, dashboards, earlier dates, 30-second check.
4. **Expenses:** receipts and owner alerts.
5. **Handovers.**
6. **Daily closing:** count, recount, lock, next opening.
7. **Corrections:** requests, preview, reject, commit.
8. **History and reports**, then delete the mocks and demo accounts.
9. **Go-live:** hosting, nightly backup and a restore test, owner account, first cash count.
10. **Phone alerts.**

**Testing:** the existing unit tests for money, dates and reports stay. The scenarios in `tests/integration` are carried over to run against real Postgres, including two saves at once, a lost reply, midnight, and permission removed mid-save. A test compares entry totals with closing snapshots.

## 12. Hosting (decide before step 9)

| Option | Cost | Note |
|---|---|---|
| Vercel free | ₹0 | **Not suitable.** Non-commercial use only, and it pauses when over the limit |
| Vercel Pro | From about $20 a month (check the current price) | Simplest for Next.js, Mumbai region |
| Cloudflare free | ₹0 | KTC had to drop Next.js to fit the 10 ms limit, so it means moving this app to Vite as well |
| Cloudflare paid | Price to check | May fit Next.js; needs a trial first |

**Supabase free** can work: no pausing while the clinic uses it daily, and 500 MB is enough for years. It has no backups, so we need KTC's nightly encrypted backup from day one. Supabase Pro ($25 a month) adds daily backups.

## 13. Questions for the clinic owner

None of these block steps 1–8. Until answered, we use the default.

| Question | Default | Needed by |
|---|---|---|
| Starting cash amount and date | None; must be a real count | Go-live |
| Pharmacy expense category names | "Medicines & Stock", "Packaging & Consumables" | Go-live |
| How long to keep receipts and customer names | Keep everything | Go-live |
| When does a day count as overdue? | After midnight IST | Step 6 |
| Can the owner count the cash alone? | Yes, recorded as the owner | Step 6 |
| Malayalam names in PDFs | Shown as replacement characters, as now | Step 8 |
| Clinic name and logo on reports | "CashTrack" header | Step 8 |

The other pending items in `docs/OWNER_POLICY_CONFIRMATION.md` keep the frontend's current behaviour.

## 14. Risks

| Risk | Angle | Answer |
|---|---|---|
| A future write path forgets the counter lock | Fit | One shared function starts every write, and the database still blocks overspending without it |
| One lock limits how many saves run at once | Speed | Fine for one counter, where a save holds it for milliseconds. More counters would mean one lock row each |
| Old demo behaviour differs from the new server | Reality | Carry over the existing scenarios and list each deliberate change |
| Totals look right but the cash is wrong | Success measure | Success is the daily physical count, not our own sums |
| Owner needs to fix a locked day | Other people | Blocked for now. Never "just add it today": the lock adjustment already covered the cash, so it would count twice |
| Staff stay signed in on a shared device (up to 30 days) | Security | Accepted, as in KTC; staff should sign out after a shift |
| Free database has no backup | Operations | Nightly backup and a tested restore before go-live |
| Supabase or the network is down | Failure | Saving stops with a clear message and the form is kept; no offline saving |

## 15. Left to the builder

File names inside each folder, exact zod schemas (start from `src/schemas` and the current input types), query details for dashboards, message wording, and image shrink settings. Read `node_modules/next/dist/docs/` before writing route handlers, because this Next.js version differs from older ones.
