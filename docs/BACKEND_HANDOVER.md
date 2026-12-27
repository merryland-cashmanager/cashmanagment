# CashTrack V5 | Authoritative backend handover

Phase 13 • 16 December 2026 • frontend source checkpoint 1fb5d41 on main.

The Owner accepted Phase 12.6 within the documented fictional scope. The frontend uses Next.js, TypeScript services, mock repositories, localStorage, IndexedDB and browser-generated reports. It supports one Owner and multiple Staff at one shared counter. Admin and granted Staff can collect and spend. Only Admin may backdate eligible open-day entries. Preserve simulated identity audit coverage and reject any negative affected balance.

Chapters 00–02 identify the existing app. Chapters 03–11 specify proposed PostgreSQL, Supabase Auth, private storage, privileged financial commands, delivery and controls. Chapters 12–17 cover integration and approval. The proposed backend is unimplemented. Do not migrate demo data or treat this as production approval.

The production Webpack build passed 23/23 with 136 permanent tests. Default Turbopack remains unverified. Device, script, storage recovery, real push and multi-device assurance remain open. Resolve the 29 pending Owner policies at their indicated gates. The preliminary handover is preserved in Git at 1fb5d41.

[Complete Markdown](../FINAL_HANDOVER/CashTrack_Backend_Handover.md) • [A4 PDF](../FINAL_HANDOVER/CashTrack_Backend_Handover.pdf) • [Rules](BUSINESS_RULES.md) • [Owner register](OWNER_POLICY_CONFIRMATION.md)

## Technical chapters

- [00  Developer briefing](backend-handover/00_START_HERE.md)
- [01  Architecture and trust boundaries](backend-handover/01_SYSTEM_ARCHITECTURE.md)
- [02  Frontend integration map](backend-handover/02_FRONTEND_CODE_MAP.md)
- [03  PostgreSQL data model](backend-handover/03_DATABASE_SCHEMA.md)
- [04  Identity and permissions](backend-handover/04_AUTH_AND_PERMISSIONS.md)
- [05  Financial posting rules](backend-handover/05_FINANCIAL_BUSINESS_LOGIC.md)
- [06  Service and API contracts](backend-handover/06_API_AND_REPOSITORY_CONTRACTS.md)
- [07  Closing and corrections](backend-handover/07_CLOSING_AND_CORRECTIONS.md)
- [08  Notifications and synchronization](backend-handover/08_NOTIFICATIONS_AND_REALTIME.md)
- [09  Private receipt storage](backend-handover/09_RECEIPT_STORAGE.md)
- [10  Reports and PDF export](backend-handover/10_REPORTS_AND_PDF.md)
- [11  Security and integrity](backend-handover/11_SECURITY_AND_DATA_INTEGRITY.md)
- [12  Replacing browser persistence](backend-handover/12_MOCK_TO_BACKEND_MIGRATION.md)
- [13  Implementation sequence](backend-handover/13_BACKEND_IMPLEMENTATION_PLAN.md)
- [14  Acceptance and traceability](backend-handover/14_BACKEND_TESTING_AND_ACCEPTANCE.md)
- [15  Deployment and operations](backend-handover/15_DEPLOYMENT_AND_OPERATIONS.md)
- [16  Owner decisions and limitations](backend-handover/16_OWNER_DECISIONS_AND_LIMITATIONS.md)
- [17  Developer sign-off](backend-handover/17_FINAL_HANDOVER_CHECKLIST.md)
