# Cash Management System V5.0 — Project Requirements
Status: approved functional baseline; implementation not started. Working name: CashTrack (configurable).

## Purpose and scope
Internal physical cash management for an Ayurveda treatment centre. One shared cash counter, one Owner/Admin and multiple Staff accounts. INR only. Mobile-first responsive web application, with desktop admin support. Frontend only initially, using fictional mock data; Supabase integration later. No Google Stitch.

## Roles and categories
Staff 01 (Wellness & Treatment): Yoga, Food, Treatment, each available for Cash In and Expense. Staff 02 (Pharmacy): IP, OP, Counter Sale for individual and consolidated collections. Pharmacy expense categories are configurable; exact names require owner confirmation. Admin can manage categories and assignments; deactivation preserves history.

| Capability | Staff | Admin |
|---|---|---|
| Shared balance and opening amount | Yes | Yes |
| Cash In and Expense | Assigned categories only | All |
| Current-day transaction details | Own entries only | All |
| Historical records and photos | No | Yes |
| Backdated entries | No | Yes, audited |
| Handover initiation and confirmation | No | Yes |
| Submit consolidated closing | Yes | Yes |
| Verify, adjust and lock closing | No | Yes |
| Request correction | Own current-day entries | Yes |
| Correct saved entries | No | Yes, audited |
| Reports, PDF, audit and settings | No | Yes |
| Permanent transaction deletion | No | No |

## Functional modules
- Login: common username-and-password login screen for all users (one Owner/Admin and two seeded Staff, with additional Staff allowed); no demo account selection cards, no self-selected role/department, no direct account switching, no public registration, and no self-service password recovery. Role and department derive strictly from the authenticated user record; invalid login returns a generic error without revealing username existence. Mock credential validation in frontend only; production must enforce identity, password hashing, and role server-side.
- Staff dashboard: shared current cash, opening amount if nonzero, own today's collection and expense totals, category breakdown, recent entries, closing alerts. Handover action visible but disabled. No historical filters, old photos or reports. Pending alerts must not reveal old records.
- Cash In: category, positive amount, customer/patient name for individual entry, optional remarks; automatic department, actor, date/time and unique reference. Save increases shared balance without approval. Internal record only; no customer receipt required.
- Pharmacy: individual mode as above; consolidated mode includes category, total, collection reference, optional sales count and remarks. Warn against counting previously recorded individual sales again.
- Expense: assigned category, amount, mandatory purpose, optional recipient and receipt photo, automatic actor/time. Record after actual spending; deduct immediately and notify admin. No approval or payment status workflow.
- Handover: admin records cash actually received; full or partial, unlimited per day, source staff/shared counter reference, optional remarks, amount and remaining balance preview, explicit confirmation. Deduct once.
- Daily closing: one shared reconciliation daily. Staff submits actual counted cash; admin reviews difference, records reasoned adjustment if needed, verifies and locks. Carry reconciled balance forward. Show provisional opening and alert if previous day unclosed.
- Corrections: staff requests correction for own current-day entry; admin records audited reversal/replacement or adjustment. Historical correction must preserve original closing and reconcile affected periods.
- Admin dashboard: live balance independent of historical filters; opening, collections, expenses, handovers, adjustments, department/category breakdown, recent activity and closing status.
- Notifications: every expense creates persistent informational admin alert and future mobile push even when app closed. Include actor, category, amount, purpose, time and transaction reference. Read/unread only. Closing, discrepancy and correction alerts are proposed additional events. Mock notifications only initially.
- History: admin searches all transactions by date, department, category, staff, type; views attachments, closing and correction records. Activity log tracks login/logout, detectable expiry, financial actions, settings changes and unauthorized attempts where observable.
- Settings: closed Admin-managed user account model. Only Owner/Admin can create Staff accounts, assign usernames, set initial Staff passwords, assign departments/categories, manage Staff permissions, reset Staff passwords, and activate/deactivate Staff accounts (deactivation preserves history); Staff cannot create accounts or manage users, and existing passwords are never retrievable or displayed to Admin. Staff profile is view/sign-out only. Initial Owner/Admin account is provisioned securely during backend setup.

## Reports
Admin-only Report Builder: Complete Cash, Cash Collection (customer receipts), Expense, Balance on Hand, Handover, Department, Category, Staff, Daily Closing and Custom. Today, Yesterday, rolling seven days, month to date and inclusive From–To ranges. Filter by department, category, staff and transaction type. Choose opening, collection, expense, handover, signed adjustments, closing, category/department/staff breakdowns, detailed transactions and reconciliation sections. Summary, detail or both. Preview and actual PDF download with mock data in frontend. PDF includes title, period, filters, generated timestamp, page numbers and accurate totals. Global opening/closing balances must be labelled as shared counter figures, not filtered staff balances. Live balance distinct from historical closing. No fabricated customer-level breakdown for consolidated entries.

## Screen inventory
Common: login, profile. Staff: two dashboard variants, Cash In, pharmacy individual/consolidated, expense, today list/details, correction request, closing. Admin: dashboard, handover, all transactions/details/corrections, notifications, closing management, report builder/preview, activity, users, categories, notification settings. Forms may be dialogs or bottom sheets.

## Exclusions
No refunds anywhere (UI, models, ledger, reports, notifications). No expense approvals, bank/UPI/card, tax, payroll, P&L, EMR, prescriptions, inventory, CRM, payment gateway, Google Sheets or native mobile apps. No real backend, auth or push in frontend phase.

## Acceptance criteria
Staff can complete assigned daily workflows; cannot navigate to old data or admin actions in demo. Both roles share consistent mock ledger. Expense updates balance and creates one alert. Handover only admin, repeated partial transfers supported. Closing carries forward correct amount. PDF output matches selected dates, filters and sections. No refund/approval features. Responsive UI, validation and error states. Production security requires later backend verification.

## Decisions to confirm before production
Pharmacy expense category names, closing cutoff and missed-day policy, exact correction/reopening policy, receipt retention and size, initial opening amount, owner device compatibility. Proposed defaults in BUSINESS_RULES.md are not separately approved requirements.

## Owner amendments · Phase 12.2

The Owner may record both Cash In and Expense across active, compatible categories, including Pharmacy individual and consolidated collections. Staff can enter only current IST activity within live assignments. More than two Staff are allowed. Keep one cash counter and record the authenticated actor, historical category and department labels, business date and actual event time. Earlier entries are Admin-only and need an existing open day, a reason, impact review and confirmation. No outgoing operation may create negative cash. Record simulated login, logout, observed revocation and authenticated access denial. Session expiry remains undecided. [Acceptance evidence](qa/phase-12/codex/12.2/RESULTS.md).

## Phase 12.6 · 16 December 2026

The Owner amendments remain controlling. A verified prior count can supply a firm opening even when the selected period ends on an open day. The [44-row assessment](qa/phase-12/codex/12.6/REQUIREMENTS-COVERAGE-SUMMARY.md) distinguishes local verification, simulation, device gaps and backend work.
