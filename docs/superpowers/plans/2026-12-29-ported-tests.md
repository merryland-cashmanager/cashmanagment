# Old tests: ported or dropped

The old tests drove the browser-storage demo, which is deleted. Each scenario is listed here with where it is checked now.
They can still be read in git (`git show main:tests/...`).

## unit

| Old scenario | Now |
|---|---|
| exact fractional rupee conversion; E015–019 canonical INR | `unit/shared` rupees |
| fixed UTC evening belongs to the next IST date; IST calendar boundaries and ranges | `unit/shared` IST boundaries |
| shared balance includes signed adjustment and both outflows; checked sums | `backend/database-rules`, `backend/home-screens` (one busy day). Overflow can't happen: the database holds paise as bigint and amounts are capped |
| Daily cash flow nets corrections, marks days without records | `backend/home-screens` weekly chart |
| E060 Latin punctuation and INR | `unit/shared` E060 |

## integration/acceptance, session

| Old scenario | Now |
|---|---|
| Two IST days reconcile across dashboards, correction, lock, carry, reports | `backend/reports` two days reconcile; `backend/closing-lock`; `backend/reconciliation` |
| session adapter persists only the reference | dropped: sessions are a server cookie (`backend/auth` stores only its hash) |

## integration/administration, races, services/access

| Old scenario | Now |
|---|---|
| D account validation and grants | `backend/staff` D |
| E F password rotation, stale reset, revocation, reactivation | `backend/staff` E, F, two owner tabs |
| H I M N catalog edits preserve ledger, identity, attribution, audit privacy | `backend/staff` H; `backend/history` renames; `backend/route-wrapper` audit secrets |
| G category validation, deactivation, dormant restoration, stale form | `backend/categories`; `backend/staff` dormant access |
| Authorized current-day collection and expense still work | `backend/cash-in`, `backend/expense` |
| I inactive filters, stale report, stable totals; transaction-time snapshots | `backend/reports` filters and revision; `backend/history` |
| L account change while reading a receipt | `backend/receipts` own receipt only |
| L sign-out during account preparation; G pending commit rechecks after the lock | `backend/staff` L; `backend/ledger-write` signed out while waiting |
| J concurrent duplicates and delayed reset | `backend/ledger-write` identical requests; `backend/auth` reset during sign-in |
| I catalog revision invalidates report snapshot | `backend/reports` revision; client check in `report-service` |
| A generic failures, restoration, logout, no account switching | `backend/auth` |
| B direct Admin reads and mutations denied | `backend/permissions` |
| C Staff projections exclude foreign details | `backend/home-screens` C; `backend/receipts` |
| K credential storage damage, missing crypto, disabled storage, secure context, default privileges (5 scenarios) | dropped: passwords and accounts are in the database, not the browser |
| K failed credential or ledger writes roll back | `backend/ledger-write` fails halfway |

## integration/closing

| Old scenario | Now |
|---|---|
| E037–040, E048 closing outcomes and replay | `backend/closing-lock` |
| E041 E042 F H I J recount, frozen, override, stale revision | `backend/closing-count`, `backend/closing-lock` |
| E044–047 chronological reconciliation and range totals; E044 E045 sparse days, overdue once | `backend/closing-lock` long weekend; `backend/daily-job` |
| E049–050 correction retry and attribution; F G request, rejection, resolution; I K E051; historical correction | `backend/corrections` |
| Storage integrity rejects corrupt revisions, adjustments, lineage | `backend/database-rules` |
| E055 shortage cannot overdraw a later date; negative expected cannot lock | `backend/closing-lock` E055; `backend/database-rules` |
| Q19 queued correction and closing recheck permission and session | `backend/corrections` access after waiting; `backend/ledger-write` |
| Atomic failure (closing, reconciliation, request, rejection, audit, notifications) | `backend/ledger-write` fails halfway (one shared write path) |
| E043 three staff, one submission and lock | `backend/closing-count` E043 |
| E052 E053 renames and inactive historical filters | `backend/history`, `backend/reports` filters |
| E054 receipt-linked replacement; pharmacy lineage and competing references | `backend/corrections` E054; `backend/cash-in` Q10 G |
| Q10 competing submit/collection/correction/verification/recount/backdate (4 scenarios) | `backend/closing-count` Q10; `backend/closing-lock` Q10; `backend/corrections` two tabs; `backend/database-races` |
| C1 invalid counts and unestablished date | `backend/closing-count` C1, any open day |
| C3 queued count cannot cross IST midnight | `backend/ledger-write` waited past midnight |
| C4 month, leap day, year rollover keep the opening | `backend/closing-lock` long weekend; `unit/shared` leap day. Carry is by row order, not calendar arithmetic |
| C5 backdated entries keep their day; alert retries; audited rejection; stale fingerprint | `backend/cash-in` backdate; `backend/daily-job`; `backend/corrections` changed review |
| C6 locked policy and stale-day requests | `backend/database-rules`; `backend/corrections` |
| C7 closing attribution survives rename; rejection stays nonfinancial | `backend/history`; `backend/corrections` F |
| F2 seed calculation and eligible handover correction | `backend/corrections` handover sources |

## integration/finance

| Old scenario | Now |
|---|---|
| F12.2 nine writes and three expense alerts; E034 one total everywhere | `backend/home-screens` busy day |
| Backdate and backdate rejection matrices; E026 failure then one retry | `backend/cash-in` backdate; `backend/expense` backdate C; `backend/ledger-write` |
| Q10 submission, stale impact, catalog interleaving, rename | `backend/cash-in`; `backend/closing-count` Q10; `backend/ledger-write` |
| P3 third staff and P2 restrictions | `backend/cash-in` P2 |
| Q4 session events and privacy | `backend/auth`; `backend/route-wrapper` audit secrets |
| Q4 failed logout audit clears local identity | dropped: sign-out is one server transaction |
| Storage, receipt compensation, unsupported coordinator; E036 no Web Locks | dropped: the database locks do this. Receipt failures are in `backend/receipts` |
| Paise boundaries, IST rollover, overdraft; E027 E033 | `unit/shared`; `backend/expense`; `backend/ledger-write` |
| E021 E023 E031 E035 retries and full handover | `backend/expense` E021; `backend/handover` |
| F5 F6 payloads and pharmacy scopes | `backend/cash-in` F5 F6; `backend/expense` F5 |
| F8 receipt refusals, 5 MiB cap, revoke during staging, missing blob | `backend/receipts` (limit is now 4 MB) |
| F9 frozen day and failures reject handovers | `backend/handover` |
| F13 alert attribution and read all | `backend/notifications` |
| Q10 G, I injected sessions and submit while expense waits | `backend/database-races`; `backend/closing-count` Q10 I |

## integration/reports, services/reports

| Old scenario | Now |
|---|---|
| Staff breakdown excludes Admin | `backend/reports` filters |
| Same Admin new login invalidates issued PDF | dropped: the PDF check now compares admin, IST date and revision with the server |
| Ten presets, shortage, two-day reconciliation | `backend/reports` |
| E056 E062, E057, E058, E059 E068 | `backend/reports` (same numbers) |
| Pharmacy batch counts, admin counter sale, receipt privacy E067 | `backend/reports` batch sales |
| Q28 corrupt storage keeps original bytes | dropped: no browser storage |
| E069 signed closing pages, rollover gap, attributed handovers | `backend/reports` closings and handover sources |
| Pending and rejected requests don't affect totals | `backend/reports` E057 |
| Long custom spans count missing days | `backend/reports` dates before the books began |
| E059 interleaved writes and IST rollover | `backend/reports` revision (a report is read in one snapshot) |
| E063–65 PDF limit without preview truncation | `backend/reports` E063 E065; limit check in `report-service` |
| Q19 authorization for options, generation, download | `backend/reports` staff refused |

## browser

| Old scenario | Now |
|---|---|
| isolated production dashboard smoke (demo sign-in and storage) | dropped with its helpers. The screens were checked by hand in the browser; there is no automated browser test now |
