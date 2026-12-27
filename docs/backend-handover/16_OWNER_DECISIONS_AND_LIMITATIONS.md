# 16  Owner decisions and limitations

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](15_DEPLOYMENT_AND_OPERATIONS.md) / [Next](17_FINAL_HANDOVER_CHECKLIST.md)

### Policy ledger • 29 decisions remain pending

The source of authority is docs/OWNER_POLICY_CONFIRMATION.md. P1, P2, P3, P6 and P16 cover the six approvals in 05. The rows below are planning recommendations. “Before Bxx” means before implementing that affected module. “Release” means evidence and decision before production sign-off. “Optional” defers only the enhancement and retains the safe baseline. No additional decision prevents documentation or isolated B00 planning. Unresolved required gates block their indicated work. No proposed default is approval.

| Decision / deadline | Current • options | Recommendation • business impact | Backend • security impact |
| --- | --- | --- | --- |
| P4 • Pharmacy expenses / Before B03 | Medicines & Stock and Packaging & Consumables provisional • Keep or rename | Confirm clinic terminology • Historical labels | Set category seed labels • Protect existing references |
| P5 • Opening balance / Before B04 | INR 15,000 demo • Verified count or imported reconciliation | Owner-confirm initial physical count • All subsequent balances | Specify bootstrap evidence • Restrict initial count authority |
| P7 • Consolidated reference / Before B04 | Normalized per department/day • Daily or longer uniqueness | Retain daily unless references span days • Duplicate prevention | Define uniqueness window • Prevent duplicate receipts |
| P8 • Closing cutoff / Before B07 | Earlier open dates detected when scanned • Earlier EOD or midnight | Agree clinic cutoff and submitted escalation • Late reminders | Schedule overdue scan • Avoid unauthorized escalation |
| P9 • Holiday and missed days / Before B07 | Provisional openings, outstanding alerts • Every day or reasoned holiday waiver | Require reconciliation for active dates • Continuity | Define active-day creation • Audit any approved waiver |
| P10 • Admin initiation / Before B07 | Admin count available • Single or dual control | Record exception when Staff absent • Separation of duties | Set submitter gate • Separate count and review |
| P11 • Tolerance / Before B07 | Nonzero requires remarks • Exact or tolerance | Keep exact paise reasons • Trace differences | Set reason threshold • Keep all variances attributable |
| P12 • Chronology / Before B07 | Earlier unresolved dates gate verification • Strict or formal revisions | Verify oldest first • Stable openings | Validate predecessor locks • Prevent silent carry changes |
| P13 • Recount / Before B07 | Submitted flag freezes writes • Fresh count or separately approved reopen | Preserve freeze and stale recount • Protect signed counts | Define transitions • Preserve frozen revisions |
| P14 • Locked corrections / Before B08 | Preview only • Keep block or versioned reclose | Keep blocked pending revision design • Protect historic physical counts | Keep locked commit denied • Protect signed-off history |
| P15 • Receipt policy / Before B05 | One JPEG, PNG or WebP up to 5 MiB, local • Change sizes, formats and retention period | Confirm device formats and deletion schedule • Quota and privacy | Specify storage cleanup • Minimize retained photos |
| P17 • Passwords / Before B02 | 8–128 characters, Admin reset • Require first-login reset or existing flow | Confirm complexity and rotation • Account takeover risk | Map provider constraints • Prevent weak resets |
| P18 • Session changes / Before B02 | Version revocation for identity changes • Revalidate grants or force logout | Revalidate each write and define expiry • Stale authorization | Bind session lifetimes • Limit stale access |
| P19 • Device preferences / Before B10 | Local toggle only. Real supported mobile delivery required • Core alerts or additional allowed alert classes | Require explicit opt-in per device, define optional alerts • No implied real delivery | Define consent scope • Revoke subscriptions promptly |
| P20 • Dormant assignments / Before B03 | Restored on reactivation • Retain or require fresh grants | Review prior access before restoration • Unintended privilege | Rebuild grants safely • Prevent dormant privilege |
| P21 • Patient names and receipts / Before B05 | Detail names, receipt flag only • Redact or selected details | Minimize identifiers and omit image bytes • Export privacy | Define field projections • Minimize patient exposure |
| P22 • Branding / Optional | CashTrack demo header • Clinic name, logo and signature lines or plain | Approve supplied assets and signature roles • Client acceptance | Keep neutral header • Avoid false certification |
| P23 • Detail cap / Before B09 | 500 selected rows • Retain or change after profiling | Keep guard pending device tests • Memory limits | Bound export workload • Limit resource exhaustion |
| P24 • Malayalam / Release | Unsupported glyph replacement • Explicit language limits or validated shaping | Require legible Malayalam if used • Misidentified names and notes | Qualify supported scripts • Prevent ambiguous identity |
| P25 • iPhone / Release | No physical confirmation • Safari only or Home Screen too | Test both on target iOS versions • Download reliability | Define device support matrix • Test device-local copies |
| P26 • Handover source / Before B06 | Active Staff or shared counter • Allow inactive source or shared only | Agree end-of-day attribution and filter behavior • Unsettled trays | Freeze source labels • Prevent false attribution |
| P27 • Handover controls / Optional | INR 1k, INR 5k, INR 10k and 300-char remarks • Keep or customize | Confirm presets and maximum • Entry speed | Keep existing shortcuts • Require amount confirmation |
| P28 • Input ceilings / Before B01 | 120 name, 64 reference, 300 remarks, 100k sales, 99,999,999,999 paise • Keep or tighten | Confirm practical bounds and expense purpose 160, recipient 120 • Input rejection | Align API and DB checks • Reject unsafe input |
| P29 • Closing visibility and limits / Before B07 | Staff final balance and time, 300-char notes • Change visibility or lengths | Keep internal reasons private and reject negative expected lock • Privacy and reconciliation | Restrict Staff DTO • Hide Admin-only reasons |
| P30 • Correction scope / Before B08 | Direct or request, original actor and receipt retained • Request only or both | Retain links and decide stale request visibility • Accountability | Validate correction actors • Maintain traceability |
| P31 • Report defaults / Optional | Complete today, rolling seven days available • Alternate presets and week boundaries | Confirm Monday week and chosen default • Consistent periods | Keep rolling ranges • Avoid ambiguous date scope |
| P32 • Report retention / Before B09 | Transient Blob • Ephemeral or audited archives | Define retention before production • Privacy and historical proof | Choose archive or expiry • Control downloaded copies |
| P33 • Category administration / Before B03 | 80-char label, explicit assignment, department reset • Change bounds or grant rules | Require explicit grants after transfer • Least privilege | Set grant lifecycle • Prevent inherited access |
| P34 • Username reservation / Before B02 | 3–32 normalized, inactive names reserved • Reuse or reserve | Preserve historical identity • Reassignment confusion | Define username reuse • Avoid principal confusion |

### Frontend limits accepted for demonstration

Browser-local credentials and state can be altered or lost. Cookies across devices, private cloud receipts, hardened audit, real push and conflict-safe remote writes do not exist here. Offline preview survival after load did not make a fresh offline reload succeed. There is no offline financial synchronization. Do not promise disconnected writes. Storage interruption and cross-store atomicity remain unresolved in the mock.

Automated axe checks found zero sampled violations after the earlier 122 findings. The responsive grid passed but some controls remain below 44 CSS pixels on one dimension. Manual keyboard, touch, VoiceOver and TalkBack qualification remains open. Firefox, physical iPhone Safari and installed Home Screen behavior are unverified. HEIC is unsupported. Malayalam and other Indic text may be substituted in PDF. Test fonts and actual names before authorizing such exports. Default Turbopack verification remains open.

### Production blockers

Block live cash until trusted identity, RLS, transactional postings, receipt recovery, immutable evidence, approved opening, restore testing, monitoring, real supported mobile delivery and independent device qualification pass. Resolve affected privacy, export and operational policies. Do not convert optional improvements into conditions for the accepted fictional demo. Q45 and Q46 were fixed within the tested frontend scope. The 46-entry defect register includes historical issues rather than 46 current failures.
