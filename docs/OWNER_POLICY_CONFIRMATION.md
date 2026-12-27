# Owner policy confirmation

Five grouped decisions approved, 29 pending. Recommendations do not authorize changes. Record decision, date and approver in the final column. Evidence IDs refer to [the traceability matrix](qa/phase-12/codex/REQUIREMENTS_TRACEABILITY.md). For cross-cutting defaults also see BACKEND_HANDOVER Phase 04–11 provisional constraints and DEVELOPMENT_PROGRESS Phase 07. Submitted, recount and locked dates stay frozen.

|ID|Evidence|Decision|Current implementation|Options|Recommendation|Implication|Owner decision|
|---|---|---|---|---|---|---|---|
|P1|F10 R Roles table|Admin financial entry|Admin Cash In and Expense across active eligible categories|Owner selected|Retain approved scope|Actor attribution and least privilege|Owner Approved · Prompt 14C · 12 Dec 2026 · [evidence](qa/phase-12/codex/12.2/RESULTS.md)|
|P2|F11 R Roles, B Time|Backdating|Reasoned, reviewed Admin Cash In and Expense on existing earlier open days only|Owner selected|Retain approved scope|Avoid retroactive drift|Owner Approved · Prompt 14C · 12 Dec 2026 · [evidence](qa/phase-12/codex/12.2/RESULTS.md)|
|P3|A6 R Purpose, H Phase 11|Staff count|More than two Staff allowed, including shared departments|Owner selected|Retain approved scope|Staff turnover|Owner Approved · Prompt 14C · 12 Dec 2026 · [evidence](qa/phase-12/codex/12.2/RESULTS.md)|
|P4|F6 R Pharmacy, H Phase 04|Pharmacy expenses|Medicines & Stock and Packaging & Consumables provisional|Keep or rename|Confirm clinic terminology|Historical labels|Pending — ____|
|P5|U3 README Demo, R dashboard|Opening balance|₹15,000 demo|Verified count or imported reconciliation|Owner-confirm initial physical count|All subsequent balances|Pending — ____|
|P6|F7 R Expense, B Collections|Insufficient cash|Reject deductions that would overdraw any affected balance|Owner selected|Retain approved scope|Prevent invisible spending|Owner Approved · Prompt 14C · 12 Dec 2026 · [evidence](qa/phase-12/codex/12.2/RESULTS.md)|
|P7|F6 R Pharmacy, H Phase 04|Consolidated reference|Normalized per department/day|Daily or longer uniqueness|Retain daily unless references span days|Duplicate prevention|Pending — ____|
|P8|C4 R Daily closing, B Closing|Closing cutoff|Midnight IST historical open alert|Earlier EOD or midnight|Agree clinic cutoff and submitted escalation|Late reminders|Pending — ____|
|P9|C4 R Daily closing, B Closing|Holiday and missed days|Provisional openings, outstanding alerts|Every day or reasoned holiday waiver|Require reconciliation for active dates|Continuity|Pending — ____|
|P10|C1 R Daily closing|Admin initiation|Admin count available|Single or dual control|Record exception when Staff absent|Separation of duties|Pending — ____|
|P11|C2 B Closing, H Phase 08|Tolerance|Nonzero requires remarks|Exact or tolerance|Keep exact paise reasons|Trace differences|Pending — ____|
|P12|C4 R Daily closing, B Closing|Chronology|Earlier unresolved dates gate verification|Strict or formal revisions|Verify oldest first|Stable openings|Pending — ____|
|P13|C3 H Phase 09, Prompt 14A §11|Recount|Submitted flag freezes writes|Fresh count or separately approved reopen|Preserve freeze and stale recount|Protect signed counts|Pending — ____|
|P14|C6 B Corrections, H Phase 09|Locked corrections|Preview only|Keep block or versioned reclose|Keep blocked pending revision design|Protect historic physical counts|Pending — ____|
|P15|F8 R Expense, H Phase 05|Receipt policy|One JPEG, PNG or WebP up to 5 MiB, local|Change sizes, formats and retention period|Confirm device formats and deletion schedule|Quota and privacy|Pending — ____|
|P16|A8 R History, B Notifications|Authentication audit|Simulate login, logout, detected revocation and authenticated access denial|Owner selected|Retain approved scope|Incident traceability|Owner Approved · Prompt 14C · 12 Dec 2026 · [evidence](qa/phase-12/codex/12.2/RESULTS.md)|
|P17|A5 R Settings|Passwords|8–128 characters, Admin reset|Require first-login reset or existing flow|Confirm complexity and rotation|Account takeover risk|Pending — ____|
|P18|A3 R Login, B Time|Session changes|Version revocation for identity changes|Revalidate grants or force logout|Revalidate each write and define expiry|Stale authorization|Pending — ____|
|P19|F14 R Screen inventory, P gate 11|Device preferences|Local Admin toggle only|Simulated enrollment or explicit deferral|Confirm simulation and optional alerts|No implied real delivery|Pending — ____|
|P20|A7 R Settings, H Phase 11|Dormant assignments|Restored on reactivation|Retain or require fresh grants|Review prior access before restoration|Unintended privilege|Pending — ____|
|P21|R3 R Reports|Patient names and receipts|Detail names, receipt flag only|Redact or selected details|Minimize identifiers and omit image bytes|Export privacy|Pending — ____|
|P22|R3 R Reports|Branding|CashTrack demo header|Clinic name, logo and signature lines or plain|Approve supplied assets and signature roles|Client acceptance|Pending — ____|
|P23|R4 H Phase 10|Detail cap|500 selected rows|Retain or change after profiling|Keep guard pending device tests|Memory limits|Pending — ____|
|P24|R5 H Phase 10|Malayalam|Unsupported glyph replacement|Explicit language limits or validated shaping|Require legible Malayalam if used|Misidentified names and notes|Pending — ____|
|P25|U2 H Phase 10|iPhone|No physical confirmation|Safari only or Home Screen too|Test both on target iOS versions|Download reliability|Pending — ____|
|P26|F9 R Handover|Handover source|Active Staff or shared counter|Allow inactive source or shared only|Agree end-of-day attribution and filter behavior|Unsettled trays|Pending — ____|
|P27|F9 R Handover|Handover controls|₹1k, ₹5k, ₹10k and 300-char remarks|Keep or customize|Confirm presets and maximum|Entry speed|Pending — ____|
|P28|F5 R Cash In|Input ceilings|120 name, 64 reference, 300 remarks, 100k sales, 99,999,999,999 paise|Keep or tighten|Confirm practical bounds and expense purpose 160, recipient 120|Input rejection|Pending — ____|
|P29|C2 B Closing, H Phase 08|Closing visibility and limits|Staff final balance and time, 300-char notes|Change visibility or lengths|Keep internal reasons private and reject negative expected lock|Privacy and reconciliation|Pending — ____|
|P30|C5 R Corrections|Correction scope|Direct or request, original actor and receipt retained|Request only or both|Retain links and decide stale request visibility|Accountability|Pending — ____|
|P31|R1 R Reports|Report defaults|Complete today, summary plus detail|Alternate presets and week boundaries|Confirm Monday week and chosen default|Consistent periods|Pending — ____|
|P32|R3 R Reports|Report retention|Transient Blob|Ephemeral or audited archives|Define retention before production|Privacy and historical proof|Pending — ____|
|P33|A7 R Settings, H Phase 11|Category administration|80-char label, explicit assignment, department reset|Change bounds or grant rules|Require explicit grants after transfer|Least privilege|Pending — ____|
|P34|A5 R Settings|Username reservation|3–32 normalized, inactive names reserved|Reuse or reserve|Preserve historical identity|Reassignment confusion|Pending — ____|

## Phase 12.1 observations • historical, superseded by Phase 12.2

P3 includes active and total historical Staff limits. The seed has two Staff. No enforced seat cap was found. Confirm each count separately before setting one. P34 currently reserves inactive names ignoring case and surrounding whitespace. Retain reservation until a documented reassignment policy exists. P17 preserves the existing 8–128 character requirement with no first-login reset. P18 has version invalidation, live grants and no elapsed-time expiry. Decide duration and idle behavior separately. P19 now includes a simulated Admin preference. P20 retains dormant grants and restores them after reactivation. Confirm before changing any of these.

At Phase 12.1 P16 was open. Checkpoint approval did not select an audit scope. Recommend successful sign-in, explicit sign-out, detected revocation and authenticated route denial only, with expiry only if defined later. Never attribute anonymous attempts to a guessed account. Decide event scope, retention and duplicate handling before implementation. Existing administrative audit checks are documented in [12.1 results](qa/phase-12/codex/12.1/RESULTS.md).

## Phase 12.2 decisions

Prompt 14C supersedes the earlier observations for P1, P2, P3, P6 and P16. P1 combines two permissions. Six approvals therefore cover five of 34 rows. No additional seat limit, session expiry or retention rule was set. All 29 other rows remain pending. See the [decision tests and limitations](qa/phase-12/codex/12.2/RESULTS.md).

## Phase 12.3 observations · no policy change

Five of 34 rows approved, 29 pending. [Observed behavior](qa/phase-12/codex/12.3/RESULTS.md) includes provisional Admin-initiated counts recorded as Admin, explained count overrides, exact discrepancies, frozen recounts with another authorized submitter, chronological verification and one signed adjustment. P8–P14 remain pending, including cutoff, holidays, zero-activity handling, escalation, final submitter responsibility, tolerance and locked corrections. Locked history permits inspection and impact review only. Handover eligibility, receipt retention and authentication expiry remain unresolved. No broader permissions or policies were granted.

## Phase 12.4 review • no new approval

[Reporting evidence](qa/phase-12/codex/12.4/RESULTS.md) records current behavior only. All 34 rows retain their dispositions, including 29 pending. P21–P24, P31 and P32 still require review. The Admin detail output can contain customer names and notes, but only receipt references. No image availability guarantee is made. Keep the 500 selected-row ceiling, existing demo branding and ephemeral local export behavior pending decisions. Malayalam substitution is a known limitation. Confirm permitted scripts, name visibility, receipt scope, signatures and certification, retention, export access, default ranges, physical iPhone requirements and locked-history policy separately. No locked-day correction was enabled.

## Phase 12.5

P19 remains pending. The local preference grants no permission and registers no device. All 29 pending decisions remain open. Offline writes, installation, notification retention, expiry, receipt formats, PDF limits and language support, name visibility and locked-day rules received no new approval.

## Phase 12.6 · 16 December 2026

No pending choice was adopted. [Decision summary](qa/phase-12/codex/12.6/OWNER-DECISION-SUMMARY.md) covers all 29. P31 currently uses a rolling seven-day range. A calendar week remains a proposal.

## Phase 13 • Final backend handover · 16 December 2026

The Owner accepted the fictional frontend scope. The six approvals recorded under P1, P2, P3, P6 and P16 remain controlling. All 29 other rows are pending. [Chapter 16](backend-handover/16_OWNER_DECISIONS_AND_LIMITATIONS.md) supplies recommended decision gates. P19 concerns preference and enrollment choices. Real closed-app mobile delivery on supported devices remains a production requirement. No production policy is approved by this handover.
