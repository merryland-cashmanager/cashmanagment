# CashTrack V5 — GitHub Source Code Upload Manifest

**Audit Date:** 2026-12-27  
**Audit Mode:** Read-Only Verification (no application files, dependencies, or Git state modified)  
**Scope:** Exact file manifest for uploading CashTrack V5 frontend source code (Category A) and backend handover / project documentation (Category B) to a private GitHub repository.

---

## 1. Upload Summary

| Metric | Count | Size |
|---|---|---|
| **Category A — Mandatory (Source, Config, Assets, Tests)** | **223 files** | **2.37 MB** (2,489,258 bytes) |
| **Category B — Recommended (Documentation & Handover)** | **29 files** | **0.48 MB** (507,457 bytes) |
| **Total Proposed Upload (A + B)** | **252 files** | **2.86 MB** (2,996,715 bytes) |
| **Category C — Excluded (see [GITHUB_EXCLUDED_FILES.md](GITHUB_EXCLUDED_FILES.md))** | **48,659 files** | **~1,500.46 MB** (~1.47 GB) |

---

## 2. Application Completeness Verification

All 10 completeness checks were verified against the workspace before finalizing this manifest:

1. **All imported local modules included:** Verified all 188 files under `src/` and 27 files under `tests/` — **0 missing or unresolved local imports** (`@/*`, `./*`, `../*`).
2. **All required public assets included:** `public/fonts/Geist-Regular.ttf` is the sole public asset referenced by application code (`src/features/reports/pdf/report-pdf-document.tsx`) and browser tests (`tests/helpers/browser-ui.mjs`, `tests/helpers/browser-reports.mjs`).
3. **Package dependencies & lockfile included:** Both `package.json` and `package-lock.json` are included.
4. **Next.js & TypeScript configs included:** `next.config.ts` and `tsconfig.json` are included.
5. **Tailwind & UI/lint configs included:** `components.json` (shadcn/ui + Tailwind CSS v4 entry `src/app/globals.css`), `eslint.config.mjs`, and `src/app/globals.css` are included.
6. **Permanent regression tests identified:** All 27 files in `tests/` (`unit`, `services`, `integration`, `browser`, `fixtures`, `helpers`) are included.
7. **No necessary source file excluded:** Every file in `src/` (188/188) is included.
8. **No secret or credential file marked for upload:** `.env.qa.local` is excluded (see [GITHUB_EXCLUDED_FILES.md](GITHUB_EXCLUDED_FILES.md)).
9. **Reconstructible from proposed list:** Running `npm ci && npm run dev` (or `npm run build -- --webpack`) on a fresh checkout of Category A files reconstructs the full application.
10. **Backend developer readiness:** Category B includes `README.md`, `AGENTS.md`, all 7 master docs in `docs/`, all 18 detailed handover chapters in `docs/backend-handover/`, plus optional reference/compiled handover files.

---

## 3. Exact File Manifest (Category A & Category B)

### Inclusion Rules for Source & Test Folders

- **`src/` (188 files — include entire folder):** Every file under `src/` is required to run, build, typecheck, lint, or test the Next.js 16 App Router application. No temporary or unused files exist in `src/`.
- **`tests/` (27 files — include entire folder):** All permanent unit, service, integration, and browser regression suites plus their fixtures and helpers (`resolve.mjs`, `browser-*.mjs`, `*.py`).
- **`docs/backend-handover/` (18 files — include entire folder):** Chapters `00_START_HERE.md` through `17_FINAL_HANDOVER_CHECKLIST.md` form the complete backend specification.
- **`public/` (selective — include only `public/fonts/Geist-Regular.ttf`):** Exclude unreferenced Malayalam font files (`NotoSansMalayalam-Variable.ttf`, `NotoSansMalayalam-OFL.txt`).
- **`FINAL_HANDOVER/` (selective — optionally include only `CashTrack_Backend_Handover.md`):** Exclude generated `.pdf` and duplicate `.zip` archive.

### Detailed Manifest Table

| No. | Exact Relative Path | Category | Mandatory / Optional | Reason |
|---|---|---|---|---|
| 1 | `.gitignore` | A — Source & Config | Mandatory | Prevents accidental commit of `node_modules/`, `.next/`, `.env*`, `.DS_Store`, `*.tsbuildinfo`, `next-env.d.ts` |
| 2 | `package.json` | A — Source & Config | Mandatory | Project manifest, dependencies, and npm scripts (`dev`, `build`, `lint`, `typecheck`, `test*`) |
| 3 | `package-lock.json` | A — Source & Config | Mandatory | Deterministic dependency lockfile for `npm ci` |
| 4 | `next.config.ts` | A — Source & Config | Mandatory | Next.js 16 configuration (`cacheComponents`, `partialPrefetching`, Webpack/Turbopack Tailwind rules) |
| 5 | `tsconfig.json` | A — Source & Config | Mandatory | Strict TypeScript configuration and `@/*` path alias to `./src/*` |
| 6 | `components.json` | A — Source & Config | Mandatory | shadcn/ui (`radix-nova`) and Tailwind CSS v4 component registry configuration |
| 7 | `eslint.config.mjs` | A — Source & Config | Mandatory | ESLint flat config (`eslint-config-next/core-web-vitals` and `typescript`) |
| 8 | `public/fonts/Geist-Regular.ttf` | A — Public Asset | Mandatory | Bundled font loaded by `@react-pdf/renderer` (`report-pdf-document.tsx`) and verified in browser tests |
| 9 | `src/app/` (27 files: `favicon.ico`, `globals.css`, `layout.tsx`, `page.tsx`, `login/layout.tsx`, `login/page.tsx`, `dev/design-system/page.tsx`, `admin/{layout,page,cash-in/page,closing/page,expense/page,handover/page,history/page,notifications/page,reports/page,settings/page,staff/page,today/page}.tsx`, `staff/{layout,page,cash-in/page,closing/page,expense/page,today/page,profile/layout,profile/page}.tsx`) | A — App Routes & Styles | Mandatory | All Next.js App Router pages, layouts, global Tailwind/Neumorphic CSS tokens, and favicon |
| 10 | `src/components/layouts/` (3 files: `admin-shell.tsx`, `staff-shell.tsx`, `index.ts`) | A — Components | Mandatory | Role-based navigation shells for Admin and Staff workspaces |
| 11 | `src/components/shared/` (13 files: `access-denied.tsx`, `amount-display.tsx`, `auth-guard.tsx`, `confirm-action-dialog.tsx`, `empty-state.tsx`, `error-state.tsx`, `index.ts`, `loading-state.tsx`, `page-header.tsx`, `phase-placeholder.tsx`, `responsive-container.tsx`, `section-header.tsx`, `status-badge.tsx`) | A — Components | Mandatory | Shared domain-neutral UI blocks, auth guards, and feedback states |
| 12 | `src/components/ui/` (24 files: `alert-dialog.tsx`, `avatar.tsx`, `badge.tsx`, `button.tsx`, `card.tsx`, `checkbox.tsx`, `dialog.tsx`, `dropdown-menu.tsx`, `icon-button.tsx`, `index.ts`, `input.tsx`, `label.tsx`, `radio-group.tsx`, `search-input.tsx`, `select.tsx`, `separator.tsx`, `sheet.tsx`, `skeleton.tsx`, `slider.tsx`, `switch.tsx`, `tabs.tsx`, `textarea.tsx`, `toast.tsx`, `tooltip.tsx`) | A — Components | Mandatory | Neumorphic shadcn/ui + Radix primitives |
| 13 | `src/features/admin-entry.tsx` | A — Feature Module | Mandatory | Shared Admin entry helper component |
| 14 | `src/features/admin-dashboard/` (11 files: `index.ts`, `components/{admin-dashboard-view,admin-today-view,admin-transaction-detail-dialog,admin-transaction-list-item,category-breakdown-section,department-overview-section,staff-overview-section}.tsx`, `hooks/{use-admin-dashboard,use-admin-today}.ts`, `selectors/admin-selectors.ts`) | A — Feature Module | Mandatory | Admin dashboard, today view, breakdowns, and transaction detail UI |
| 15 | `src/features/cash-in/` (4 files: `index.ts`, `components/cash-in-form.tsx`, `hooks/use-cash-in-form.ts`, `schemas/cash-in-schema.ts`) | A — Feature Module | Mandatory | Cash In recording form, hook, and Zod schema |
| 16 | `src/features/category-management/` (3 files: `components/{category-dialogs,category-management-view}.tsx`, `hooks/use-category-management.ts`) | A — Feature Module | Mandatory | Admin category management UI and hooks |
| 17 | `src/features/closing/` (5 files: `index.ts`, `components/{admin-closing-workspace-view,staff-closing-workspace-view}.tsx`, `hooks/{use-admin-closing-workspace,use-staff-closing-workspace}.ts`, `schemas/closing-schema.ts`) | A — Feature Module | Mandatory | Daily closing workspace for Admin and Staff |
| 18 | `src/features/corrections/` (2 files: `components/{admin-correction-dialog,staff-correction-request-dialog}.tsx`) | A — Feature Module | Mandatory | Correction request and Admin review dialogs |
| 19 | `src/features/design-system/` (1 file: `design-system-showcase.tsx`) | A — Feature Module | Mandatory | Imported by `src/app/dev/design-system/page.tsx` (required for Next.js build) |
| 20 | `src/features/expense/` (4 files: `index.ts`, `components/expense-form.tsx`, `hooks/use-expense-form.ts`, `schemas/expense-schema.ts`) | A — Feature Module | Mandatory | Expense recording form, receipt upload, and Zod schema |
| 21 | `src/features/handover/` (4 files: `index.ts`, `components/handover-workspace-view.tsx`, `hooks/use-handover.ts`, `schemas/handover-schema.ts`) | A — Feature Module | Mandatory | Owner cash handover workflow |
| 22 | `src/features/history/` (6 files: `index.ts`, `components/{admin-history-view,history-audit-tab,history-closings-tab,history-corrections-tab,history-transactions-tab}.tsx`) | A — Feature Module | Mandatory | Historical ledger, closings, corrections, and audit log tabs |
| 23 | `src/features/notifications/` (5 files: `index.ts`, `components/{admin-notification-detail-dialog,admin-notifications-view,device-preference}.tsx`, `hooks/use-admin-notifications.ts`) | A — Feature Module | Mandatory | Admin notification center and device preference controls |
| 24 | `src/features/reports/` (6 files: `index.ts`, `components/{admin-reports-view,report-preview-panel}.tsx`, `hooks/use-admin-reports.ts`, `pdf/{generate-report-pdf.ts,report-pdf-document.tsx}`) | A — Feature Module | Mandatory | Report builder, preview panel, and client-side PDF generator |
| 25 | `src/features/staff-dashboard/` (16 files: `components/{assigned-categories-card,closing-status-card,operational-alerts-banner,personal-summary-cards,quick-actions-row,recent-activity-card,shared-balance-card,staff-closing-view,staff-dashboard-view,staff-today-view,transaction-detail-dialog,transaction-list-item}.tsx`, `hooks/{use-staff-closing,use-staff-dashboard,use-staff-today}.ts`, `selectors/staff-selectors.ts`) | A — Feature Module | Mandatory | Staff dashboard, today view, closing status, and transaction details |
| 26 | `src/features/staff-management/` (4 files: `components/{staff-account-dialogs,staff-category-assignment-editor,staff-management-view}.tsx`, `hooks/use-staff-management.ts`) | A — Feature Module | Mandatory | Admin staff account provisioning, editing, and permissions UI |
| 27 | `src/hooks/use-ist-business-date.ts` | A — Hooks | Mandatory | IST business date reactive hook |
| 28 | `src/lib/` (10 files: `access-management.ts`, `correction-review.ts`, `dates.ts`, `entry-impact.ts`, `index.ts`, `ledger.ts`, `money.ts`, `permissions.ts`, `reports.ts`, `utils.ts`) | A — Domain Logic | Mandatory | Core financial math (INR), IST dates, ledger projections, permissions, and PDF/report helpers |
| 29 | `src/mocks/seed.ts` | A — Mock Data | Mandatory | Baseline seed data for accounts, departments, categories, and initial balance |
| 30 | `src/repositories/` (6 files: `contracts.ts`, `index.ts`, `mock/mock-auth-repository.ts`, `mock/mock-catalog-repository.ts`, `mock/mock-notification-repository.ts`, `mock/mock-transaction-repository.ts`) | A — Repositories | Mandatory | Repository interfaces and browser-local mock implementations |
| 31 | `src/schemas/` (3 files: `access-management.ts`, `auth.ts`, `index.ts`) | A — Validation | Mandatory | Shared Zod schemas for authentication and access management |
| 32 | `src/services/` (16 files: `admin-dashboard-service.ts`, `admin-entry-service.ts`, `auth-service.ts`, `cash-in-service.ts`, `catalog-service.ts`, `category-management-service.ts`, `closing-service.ts`, `correction-service.ts`, `expense-service.ts`, `handover-service.ts`, `history-service.ts`, `index.ts`, `notification-service.ts`, `report-service.ts`, `staff-management-service.ts`, `staff-workspace-service.ts`) | A — Services | Mandatory | Business workflow services enforcing authorization, balance guards, and audit events |
| 33 | `src/stores/` (7 files: `credential-storage.ts`, `demo-storage.ts`, `index.ts`, `ledger-storage.ts`, `receipt-storage.ts`, `session-store.ts`, `toast-store.ts`) | A — State & Storage | Mandatory | Zustand stores, Web Crypto PBKDF2 credential store, localStorage ledger, and IndexedDB receipt store |
| 34 | `src/types/` (4 files: `auth.ts`, `domain.ts`, `index.ts`, `money.ts`) | A — TypeScript Types | Mandatory | Strict domain, auth, and money type contracts |
| 35 | `tests/unit/` (3 files: `baseline.test.mjs`, `finance.test.mjs`, `reports.test.mjs`) | A — Regression Tests | Mandatory | Permanent unit tests (`npm run test:unit`) |
| 36 | `tests/services/` (3 files: `README.md`, `access.test.mjs`, `reports.test.mjs`) | A — Regression Tests | Mandatory | Permanent service-layer tests (`npm run test:services`) |
| 37 | `tests/integration/` (7 files: `acceptance.test.mjs`, `administration.test.mjs`, `closing.test.mjs`, `finance.test.mjs`, `races.test.mjs`, `reports.test.mjs`, `session.test.mjs`) | A — Regression Tests | Mandatory | Permanent integration tests (`npm run test:integration`) |
| 38 | `tests/browser/smoke.test.mjs` | A — Regression Tests | Mandatory | Isolated Chrome production smoke test (`npm run test:browser`) |
| 39 | `tests/fixtures/` (4 files: `acceptance.mjs`, `access.mjs`, `counter.mjs`, `reports.mjs`) | A — Test Fixtures | Mandatory | Deterministic test fixtures imported by unit, service, and integration tests |
| 40 | `tests/helpers/` (9 files: `resolve.mjs`, `browser-access.mjs`, `browser-closing.mjs`, `browser-finance.mjs`, `browser-reports.mjs`, `browser-ui.mjs`, `check-acceptance.py`, `check-pagination.py`, `inspect-reports.py`) | A — Test Helpers | Mandatory | ESM TypeScript loader (`resolve.mjs`), browser test modules, and PDF acceptance/pagination verifiers |
| 41 | `README.md` | B — Documentation | Recommended | Project overview, setup commands, demo account instructions, and architecture summary |
| 42 | `AGENTS.md` | B — Documentation | Recommended | Next.js 16 agent rules and upgrade guidance |
| 43 | `docs/PROJECT_REQUIREMENTS.md` | B — Documentation | Recommended | Functional and non-functional product requirements |
| 44 | `docs/BUSINESS_RULES.md` | B — Documentation | Recommended | Authoritative financial, closing, correction, and permission rules |
| 45 | `docs/FRONTEND_PLAN.md` | B — Documentation | Recommended | Frontend phase architecture and implementation plan |
| 46 | `docs/DESIGN_SYSTEM.md` | B — Documentation | Recommended | Neumorphic Soft UI tokens, typography, and component standards |
| 47 | `docs/DEVELOPMENT_PROGRESS.md` | B — Documentation | Recommended | Chronological implementation & QA history across Phases 01–12 |
| 48 | `docs/OWNER_POLICY_CONFIRMATION.md` | B — Documentation | Recommended | Register of Owner-approved decisions and 29 pending policy gates |
| 49 | `docs/BACKEND_HANDOVER.md` | B — Documentation | Recommended | Authoritative backend handover entry point and chapter index |
| 50 | `docs/backend-handover/00_START_HERE.md` | B — Handover Docs | Recommended | Backend developer briefing |
| 51 | `docs/backend-handover/01_SYSTEM_ARCHITECTURE.md` | B — Handover Docs | Recommended | System architecture and trust boundaries |
| 52 | `docs/backend-handover/02_FRONTEND_CODE_MAP.md` | B — Handover Docs | Recommended | Exact mapping of frontend services, repositories, and UI |
| 53 | `docs/backend-handover/03_DATABASE_SCHEMA.md` | B — Handover Docs | Recommended | Proposed PostgreSQL schema |
| 54 | `docs/backend-handover/04_AUTH_AND_PERMISSIONS.md` | B — Handover Docs | Recommended | Proposed Supabase Auth & RBAC/RLS model |
| 55 | `docs/backend-handover/05_FINANCIAL_BUSINESS_LOGIC.md` | B — Handover Docs | Recommended | Server-side financial posting rules |
| 56 | `docs/backend-handover/06_API_AND_REPOSITORY_CONTRACTS.md` | B — Handover Docs | Recommended | API & repository contracts |
| 57 | `docs/backend-handover/07_CLOSING_AND_CORRECTIONS.md` | B — Handover Docs | Recommended | Closing and correction workflows |
| 58 | `docs/backend-handover/08_NOTIFICATIONS_AND_REALTIME.md` | B — Handover Docs | Recommended | Notifications and realtime sync |
| 59 | `docs/backend-handover/09_RECEIPT_STORAGE.md` | B — Handover Docs | Recommended | Private receipt storage architecture |
| 60 | `docs/backend-handover/10_REPORTS_AND_PDF.md` | B — Handover Docs | Recommended | Reporting and PDF export specification |
| 61 | `docs/backend-handover/11_SECURITY_AND_DATA_INTEGRITY.md` | B — Handover Docs | Recommended | Security controls and data integrity |
| 62 | `docs/backend-handover/12_MOCK_TO_BACKEND_MIGRATION.md` | B — Handover Docs | Recommended | Replacing browser persistence with backend adapters |
| 63 | `docs/backend-handover/13_BACKEND_IMPLEMENTATION_PLAN.md` | B — Handover Docs | Recommended | Phased backend implementation sequence |
| 64 | `docs/backend-handover/14_BACKEND_TESTING_AND_ACCEPTANCE.md` | B — Handover Docs | Recommended | Backend testing & acceptance criteria |
| 65 | `docs/backend-handover/15_DEPLOYMENT_AND_OPERATIONS.md` | B — Handover Docs | Recommended | Deployment and operations runbook |
| 66 | `docs/backend-handover/16_OWNER_DECISIONS_AND_LIMITATIONS.md` | B — Handover Docs | Recommended | Pending Owner decisions and known frontend limitations |
| 67 | `docs/backend-handover/17_FINAL_HANDOVER_CHECKLIST.md` | B — Handover Docs | Recommended | Developer sign-off checklist |
| 68 | `docs/references/neumorphism-reference.jpg` | B — Documentation | Optional | Visual reference image linked from `docs/DESIGN_SYSTEM.md` |
| 69 | `FINAL_HANDOVER/CashTrack_Backend_Handover.md` | B — Handover Docs | Optional | Single-file compiled Markdown version of Chapters 00–17 linked from `docs/BACKEND_HANDOVER.md` (safe to omit if preferring `docs/backend-handover/` only) |

---

## 4. Target Folder Structure in GitHub

```text
.
├── .gitignore
├── AGENTS.md
├── FINAL_HANDOVER/
│   └── CashTrack_Backend_Handover.md          # Optional compiled handover
├── README.md
├── components.json
├── docs/
│   ├── BACKEND_HANDOVER.md
│   ├── BUSINESS_RULES.md
│   ├── DESIGN_SYSTEM.md
│   ├── DEVELOPMENT_PROGRESS.md
│   ├── FRONTEND_PLAN.md
│   ├── OWNER_POLICY_CONFIRMATION.md
│   ├── PROJECT_REQUIREMENTS.md
│   ├── backend-handover/
│   │   ├── 00_START_HERE.md ... 17_FINAL_HANDOVER_CHECKLIST.md (18 files)
│   └── references/
│       └── neumorphism-reference.jpg          # Optional design reference
├── eslint.config.mjs
├── next.config.ts
├── package-lock.json
├── package.json
├── public/
│   └── fonts/
│       └── Geist-Regular.ttf
├── src/
│   ├── app/                                   # 27 files
│   ├── components/                            # 40 files (layouts, shared, ui)
│   ├── features/                              # 73 files (13 feature modules + admin-entry.tsx)
│   ├── hooks/                                 # 1 file
│   ├── lib/                                   # 10 files
│   ├── mocks/                                 # 1 file
│   ├── repositories/                          # 6 files
│   ├── schemas/                               # 3 files
│   ├── services/                              # 16 files
│   ├── stores/                                # 7 files
│   └── types/                                 # 4 files
├── tests/
│   ├── browser/                               # 1 file
│   ├── fixtures/                              # 4 files
│   ├── helpers/                               # 9 files
│   ├── integration/                           # 7 files
│   ├── services/                              # 3 files
│   └── unit/                                  # 3 files
└── tsconfig.json
```

---

## 5. Files Needing Special Attention

1. **`public/fonts/Geist-Regular.ttf` vs Malayalam fonts:** Only `Geist-Regular.ttf` is referenced by `src/features/reports/pdf/report-pdf-document.tsx` and `tests/helpers/browser-*.mjs`. Do not upload `NotoSansMalayalam-*` unless you intentionally want unused assets staged for future Owner Policy P24.
2. **`.env.qa.local` (Excluded):** `tests/browser/smoke.test.mjs` reads `CT_ADMIN_PASSWORD`, `CT_STAFF01_PASSWORD`, and `CT_STAFF02_PASSWORD` from `.env.qa.local` if present. Never upload `.env.qa.local`; share those test variables privately with your backend developer.
3. **`next.config.ts`:** Contains Webpack + Turbopack rules for `@tailwindcss/turbopack`. Handover docs note `npm run build -- --webpack` was the verified production build command.
4. **`FINAL_HANDOVER/CashTrack_Backend_Handover.md`:** `docs/BACKEND_HANDOVER.md` links to this file (`../FINAL_HANDOVER/CashTrack_Backend_Handover.md`) as well as to `CashTrack_Backend_Handover.pdf` (excluded). Keep `CashTrack_Backend_Handover.md` if you want all Markdown links in `docs/BACKEND_HANDOVER.md` to resolve on GitHub.
5. **`tests/services/README.md`:** Links to `../../docs/qa/phase-12/codex/REGRESSION_COVERAGE.md` (in excluded `docs/qa/`). This is a documentation-only link inside a README and does not affect test execution.

---

## 6. Manual GitHub Upload Procedure & Web UI Assessment

### GitHub Web Interface vs. Git-Based Upload

- **GitHub Web UI ("Add file → Upload files"):**
  - Enforces a **100-file limit per upload batch** and **25 MB per file**.
  - With **252 files** (223 mandatory + 29 recommended) nested across ~50 folders, you **cannot** upload the entire project in a single drag-and-drop. You would have to split the upload into **at least 3 manual batches** while preserving exact nested folder paths—which is error-prone.
- **Recommendation — Git-Based Upload is Safer:**
  - Pushing via `git` preserves all 252 files, exact nested directories, permissions, and `.gitignore` rules in one atomic operation with zero risk of misplaced files.

### Option A: Safer Manual Procedure Using a Clean Staging Copy + Git CLI (Recommended)

1. Create a temporary staging folder outside the project (e.g., `~/Desktop/cashtrack-v5-upload`).
2. Copy **only** the Category A and Category B files/folders listed in Section 3 into that staging folder, preserving the exact relative paths.
3. Verify `.env.qa.local`, `node_modules/`, `.next/`, `.git/`, `docs/qa/`, and `.DS_Store` are **not** in the staging folder.
4. Inside the staging folder, initialize a fresh repo (`git init`), add your private GitHub remote, commit, and push to `main`.
5. On a separate clean folder, clone your private GitHub repo and run `npm ci && npm run typecheck && npm test` to confirm completeness.

### Option B: Manual GitHub Web Interface Upload (3-Batch Method)

If you must use the GitHub web browser UI:
1. Create your private repository on GitHub (empty, or initialized without conflicting files).
2. **Batch 1 (~66 files):** Upload root files (`.gitignore`, `package.json`, `package-lock.json`, `next.config.ts`, `tsconfig.json`, `components.json`, `eslint.config.mjs`, `README.md`, `AGENTS.md`), `public/` (with only `Geist-Regular.ttf`), `docs/` (excluding `docs/qa/`), `FINAL_HANDOVER/CashTrack_Backend_Handover.md`, and `tests/`.
3. **Batch 2 (~99 files):** Upload `src/app/`, `src/components/`, `src/hooks/`, `src/lib/`, `src/mocks/`, `src/repositories/`, `src/schemas/`, `src/services/`, `src/stores/`, `src/types/` (verify the target path in GitHub is `src/...`, or upload inside a `src` folder).
4. **Batch 3 (73 files):** Upload `src/features/` into `src/`.
5. Verify on GitHub that `src/features/`, `src/app/`, `public/fonts/Geist-Regular.ttf`, and `package-lock.json` are all in their exact paths.
