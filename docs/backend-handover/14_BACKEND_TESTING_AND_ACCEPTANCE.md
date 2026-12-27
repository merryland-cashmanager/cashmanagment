# 14  Acceptance and traceability

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](13_BACKEND_IMPLEMENTATION_PLAN.md) / [Next](15_DEPLOYMENT_AND_OPERATIONS.md)

### Existing frontend evidence • verified again

At 1fb5d41 lint, typecheck and npm test passed. Six unit, eleven service and 119 integration cases give 136 permanent cases. The Webpack build generated 23/23 static pages. One Chrome scenario executed 136 protected-route combinations and 126 layout samples. Findings are scoped to the browser environment. Chrome tabs share browser state and cannot prove server isolation.

Keep tests/unit for money, dates and report projections. Keep tests/services for authorization and report failures. Run tests/integration/acceptance.test.mjs, finance, closing, reports, administration, session and races against the current mocks. Reuse business expectations in separate provider tests with independent DB connections. Replace injected localStorage, fake session references, local clock and Web Lock coordination with disposable users, server-controlled test dates and real concurrent requests. Reuse tests/helpers/check-acceptance.py with deterministic fixture references or a validated mapping of server-issued references.

### Financial oracles • amounts in INR

Seed only in isolated development. Opening 15000 + receipts 14500 - expenses 2500 - handover 5000 = 22000. Server integration tests must create their own isolated fixtures. Assert exact integer paise and compare ledger, both dashboards, history, alerts, report preview and extracted PDF amounts.

| Fixture | Sequence | Expected checks |
| --- | --- | --- |
| 12.2 separate Admin case | 10000 opening. Wellness 8500, Pharmacy OP 3200 and IP batch 6800, Admin 1000. Wellness expense 1250, Pharmacy 750, Admin 500. Hand over 8000 and 5000. | 19500 receipts, 2500 spending, 13000 transferred, 14000 ending. Nine posts, three expense alerts. Staff receipts 8500 and 10000. Admin excluded from personal totals. |
| 12.6 • day 1 | 10000 opening. Same first three receipts total 18500. Expenses 1250 and 750. Hand over 8000 then 5000. Correct Wellness 8500 to 8000. | Before correction 13500. One -500 net change gives 18000 effective receipts and 13000 expected. Preserve both correction legs. |
| Count and carry | Staff counts 12800. Admin verifies 12800 and repeats the same key. Advance one IST day and post 2000. | One -200 adjustment. Locked closing and next opening 12800. Day 2 expected 14800. No provisional opening label. |
| Combined reports | Export both single-day and the inclusive range. Compare transaction references and original lineage. | 10000 + 20000 - 2000 - 13000 - 200 = 14800. Adjustment separate. Retain locked day and personal attribution. |

### Proposed multi-device protocol

Use two physical devices with separate cookies, networks and user sessions against the same staging database. Synchronize requests behind a test barrier, invert order and repeat after dropped responses. Verify database rows, operation IDs, audit counts, inbox and rendered results on both devices. Include separate sessions of the same authorized Owner. Run each test on a fresh fixture.

| Race or interruption | Required result |
| --- | --- |
| Two expenses of 3000 and 4000 against 5000 | Exactly one succeeds. Ending 2000 or 1000, one alert and one success audit. |
| Simultaneous receipts 1000 and 2000 against 5000 | Ending 8000, two unique references. Same-key double tap produces one posting instead. |
| Expense 4000 versus handover 8000 against 10000 | Only one succeeds. Two transfers of 10000 against 14000 leave 4000. |
| Two Staff initial counts, two Owner verification sessions | Single initial revision. Lock once with at most one adjustment. Recount invalidates old review. |
| Historical correction versus competing correction or close | No fork. Recompute affected chain. Reject stale review, locked dependency or downstream overdraft. |
| Remove a grant or reset session before queued commit | After revocation linearizes, no new unauthorized row, alert or success audit. Test both orders. |
| Disconnect after commit, worker outage, delayed invalidation | One operation after replay, eventual deduplicated inbox, reloaded totals match server. |
| Crash between staging and posting, or during recovery | Reclaim unlinked file only. Restore linked file and verify digest. No orphan financial record. |
| Restore isolated backup and replay events | Reconcile openings, references, audit lineage, subscription state and file manifest. Suppress outgoing push during drill. |

### Requirement-to-test matrix

Each AT identifier is a proposed backend or release acceptance test, not an executed backend result. Chapter numbers refer to the matching numbered documents. The baseline requirement text is from the 44-row Phase 12 register.

| Requirement | Chapters | Proposed test and pass condition |
| --- | --- | --- |
| A1 • Common login and role landing | 04 | AT-A1 • All valid identities reach only their authorized landing page. |
| A2 • Generic invalid credentials | 04 | AT-A2 • Unknown, wrong and disabled logins have indistinguishable public errors. |
| A3 • No self-registration, switching or recovery | 04 | AT-A3 • Reject public provisioning, self-reset and unauthenticated role change. |
| A4 • Persist minimal session reference | 04, 12 | AT-A4 • Reload resolves the current session without exposed credentials. |
| A5 • Admin creates, edits, resets and deactivates Staff | 04 | AT-A5 • Reset revokes old sessions. Reactivate with fresh login and current grants. |
| A6 • One Owner and multiple Staff | 03, 04 | AT-A6 • Reject second Owner. Add and authenticate a third Staff user. |
| A7 • Department and category grants with retained history | 04, 05 | AT-A7 • Reassign department and deny stale grants. Earlier labels remain intact. |
| A8 • Simulated login, logout, detected revocation and authenticated denial | 11 | AT-A8 • Compare login, logout, denial and revocation with redacted audit. |
| A9 • View-only Staff profile and sign out | 04 | AT-A9 • Staff cannot edit profile or another account. Logout prevents return via Back. |
| F1 • Exact paise input | 05 | AT-F1 • Reject fractional paise, scientific notation and unsafe sums. Accept exact paise. |
| F2 • Shared balance equation | 05 | AT-F2 • Compute both fixtures independently including zero and overdraft. |
| F3 • IST date from timestamp | 05 | AT-F3 • Cross midnight IST, leap day, month and year boundary using server time. |
| F4 • Own current-day effective entries and safe warnings | 04, 05 | AT-F4 • Attempt peer and prior-day lookups. Only own effective activity returns. |
| F5 • Assigned category, positive individual amount, customer and unique reference | 05 | AT-F5 • Reject blank individual customer and unauthorized category. Capture stable reference. |
| F6 • Individual and consolidated with reference and overlap warning | 05 | AT-F6 • Post IP, OP and Counter Sale in both modes. Race normalized batch references. |
| F7 • Purpose, optional recipient, immediate deduction and one informational alert | 05, 08 | AT-F7 • One eligible expense deducts immediately with exactly one Owner notification. |
| F8 • Optional photo with safe retry | 09 | AT-F8 • Reject oversized or invalid bytes. Reauthorize after session loss and retry safely. |
| F9 • Admin only, physical confirmation, repeat full or partial transfer | 05 | AT-F9 • Deny Staff transfers. Repeat partial then full amount to reach zero. |
| F10 • Admin Cash In and Expense for all categories | 05 | AT-F10 • Admin posts own collection and expense without Staff attribution. |
| F11 • Reasoned audited Admin backdates, never Staff or future | 05, 07 | AT-F11 • Earlier open day recomputes downstream cash. Reject future, frozen or locked days. |
| F12 • Live balance separate from historical totals, breakdowns | 05, 10 | AT-F12 • Change filter. Counter stays global and historical labels do not drift. |
| F13 • Persistent expense details, read/unread only | 08 | AT-F13 • Read one then read all across two devices. New arrivals remain unread. |
| F14 • Notification settings and simulated devices | 08 | AT-F14 • Revoke one device and retain the other. No hidden enrollment. |
| F15 • Closed-app delivery | 08, 15 | AT-F15 • Prove closed-app delivery on supported hardware with generic lock-screen text. |
| C1 • One physical count and Admin review | 07 | AT-C1 • One closing per date across concurrent Staff submissions. |
| C2 • Reasoned signed discrepancy then lock | 07 | AT-C2 • Test exact, excess, shortage, zero, full shortage and Admin override. |
| C3 • Freeze submitted and recount-required dates | 07 | AT-C3 • Invoke all ordinary writes directly when submitted and in recount. All fail. |
| C4 • Carry reconciled balance once, provisional if missed | 07 | AT-C4 • Carry once across missing dates and reconcile in order. |
| C5 • Own today request, Admin append-only replacement or reversal | 07 | AT-C5 • Approve or reject own-day request. Verify reversal and replacement references. |
| C6 • Preserve locked physical count | 07 | AT-C6 • Attempt locked historical correction and assert unchanged signed count. |
| C7 • Admin search, attachments, closing and audit history | 06, 07 | AT-C7 • Search and paginate raw history and verify protected attachment and audit access. |
| R1 • Ten report types, custom sections and summary/detail | 10 | AT-R1 • All ten presets and custom sections reconcile to oracle. |
| R2 • Inclusive periods and multidimensional filters, global opening/closing | 10 | AT-R2 • Change range and filters. Keep global opening and ending independent. |
| R3 • Preview and PDF match, timestamps, pagination and labels | 10 | AT-R3 • Parse downloaded PDF and reject stale or revoked preview. |
| R4 • PDF detail ceiling | 10 | AT-R4 • Verify 499 and 500 references. Block 501 and allow reduced summary. |
| R5 • Multilingual output decision | 10, 16 | AT-R5 • Validate chosen language policy with actual names and rendered glyphs. |
| R6 • Empty and correction-aware results, no invented consolidated customers | 10 | AT-R6 • Empty and corrected results have no invented individual batch customers. |
| U1 • Responsive Neumorphism, keyboard and accessible states | 02, 16 | AT-U1 • Repeat 18 screens at seven widths and assistive technology checks. |
| U2 • Physical Safari and Home Screen download | 08, 10 | AT-U2 • Use physical Safari and Home Screen to save, open and share the range export. |
| U3 • Seed balance visible to three accounts | 00, 12 | AT-U3 • Seed 22000 only in test and verify all roles. Confirm production is empty. |
| U4 • Admin reports, Staff and category pages open | 02, 04 | AT-U4 • Open protected Admin screens. Reject equivalent Staff deep links. |
| D1 • Phase sequence | 13 | AT-D1 • Record signed prerequisite gates. No release by documentation alone. |
| D2 • Server identity, atomic storage and push | 03, 11, 15 | AT-D2 • Verify independent clients, database roles, atomic recovery and real delivery. |
| D3 • No refunds, approvals, wallets, non-cash or unrelated clinic modules | 00, 05 | AT-D3 • Check schema and APIs exclude refunds, wallets and unapproved modules. |

Release requires passing schema constraints and direct RLS denial tests, evidence from real devices, replay and restore drills, immutable audit and reconciliation, secure delivery and no unresolved critical integrity or privacy failure. Keep test evidence sanitized and versioned. Resolve applicable Owner decisions and obtain independent release authorization.
