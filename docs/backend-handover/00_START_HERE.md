# 00  Developer briefing

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Next](01_SYSTEM_ARCHITECTURE.md)

CashTrack V5 tracks physical INR at one clinic counter shared by Wellness and Pharmacy. One Owner acts as Admin. Multiple Staff can work in either department. There is one cash position, even when two people collect simultaneously.

**Handover baseline** • main at 1fb5d41, 16 December 2026. The Owner accepted Phase 12.6 for the documented frontend mock scope. Phase 13 supplies specifications only. No production financial system, backend project, database, provider account, push service or deployment is supplied.

### How to read this specification

“Current” describes source at the checkpoint. “Verified” means a stated fictional test passed. “Simulated” means the browser stands in for a trusted service. “Proposed” describes implementation work for the receiver. P-numbers identify Owner decisions. A deadline in this document is a recommended dependency gate. It never confers approval.

Read 00–02 before changing adapters. Review 03–07 together with the Owner for identity, money and corrections. Use 08–11 for storage, delivery, reporting and security. Follow 12–15 for rollout. Resolve applicable items in 16 before signing 17. Chapter numbers match the detailed file prefixes.

### Run a disposable copy

Obtain repository access and the private QA credential file from the authorized maintainer through an approved secret-sharing channel. Never include that file in a ticket, commit, client build or deployment. Use the locked dependency tree and a fresh browser profile on localhost. Keep the normal demo profile separate. Check the revision before installing.

```sh
git rev-parse --short HEAD
npm ci
npm run dev
```

Stop development before production checks. The browser test starts its own server on 127.0.0.1 port 34789 and creates a temporary Chrome profile. Supply the ignored .env.qa.local privately. CHROME_BIN can select an installed Chrome executable. Run npm run start only for a separate manual production preview.

```sh
npm run lint
npm run typecheck
npm test
npm run build -- --webpack
npm run test:browser
```

npm test runs test:unit, test:services and test:integration. The Phase 12.6 baseline is 6 + 11 + 119 = 136 tests, plus one browser scenario. A normal seeded login shows INR 22,000. A separate two-day fixture ends at INR 14,800 expected. Never import either amount as a real opening.

### Toolchain at the checkpoint

| Layer | Locked packages or environment |
| --- | --- |
| UI | next 16.5.1, react 19.3.1, react-dom 19.3.1, radix-ui 1.8.4, recharts 3.11.3 |
| Forms and state | react-hook-form 7.93.0, zod 4.6.7, zustand 5.1.0 |
| CSS | tailwindcss 4.3.3, @tailwindcss/turbopack 4.3.3, shadcn 4.24.1 |
| Tools and export | typescript 5.9.3, eslint 10.16.0, @react-pdf/renderer 4.9.2, date-fns 4.4.0 |
| Verification host | v26.13.0 • npm 11.20.0 • macOS arm64 |

package.json defines commands. package-lock.json pins dependencies. tsconfig.json enables strict checking, bundler resolution, ES2017 and @/* mapped to src/*. next.config.ts enables cacheComponents and partialPrefetching. src/app/globals.css supplies Tailwind and design tokens. No checked-in environment example was found. See 15 for proposed configuration.

### Operator walkthrough

Admin signs in, checks the live shared amount and overdue dates, sets category access and provisions Staff. Review Today for actual postings. Record your own receipts or expenses, select the department explicitly, and review earlier dates before submitting. Confirm each cash handover only on physical receipt. Follow alerts into closing or correction review. Use History for ledger lineage and Reports for export.

Wellness Staff sign in, choose an assigned category such as Yoga, record an individual collection with customer name, and enter spending with purpose and optional receipt. Verify the entry under Today. Request a correction there before the day freezes. Profile is read-only.

Pharmacy Staff choose an eligible IP, OP or Counter Sale category. Use an individual record for one named customer or a consolidated reference for a disjoint batch. Confirm no overlap before posting. Never enter the same sales both ways. Both departments see the same counter.

At day end one authorized person counts all physical cash. Submit even when the count is zero. Admin may request a recount or verify the latest submission. Explain differences, post one signed variance if necessary and lock. The next business day uses the reconciled balance. Sign out before switching users.

No refunds, expense approvals, multiple wallets, bank payments, tax accounting, inventory, clinical records or public registration are implied.
