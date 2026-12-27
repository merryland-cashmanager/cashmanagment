# 15  Deployment and operations

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](14_BACKEND_TESTING_AND_ACCEPTANCE.md) / [Next](16_OWNER_DECISIONS_AND_LIMITATIONS.md)

### Proposed deployment • no resources created

Local development uses the existing browser mocks until adapters are ready. Use a disposable database and private test bucket for integration, isolated provider tenants for automated tests and a production-like staging environment with synthetic data. Separate domains, credentials, keys, databases, buckets, channels and alert recipients. Prevent Vercel preview deployments from accessing production resources.

In production use a reviewed Vercel project, HTTPS custom domain, strict redirect allowlist, protected deployment pipeline and managed secrets. Configure the Supabase project region, schema exposure, database roles, RLS, Auth enrollment restrictions, bucket policies, backup capability and private broadcast access before connecting clients. Run durable jobs in a managed worker or scheduled service with leases. Verify manifest scope, worker upgrade, VAPID pair, push origin and CSP on the actual domain.

| Setting • proposed unless stated | Visibility | Use |
| --- | --- | --- |
| NODE_ENV • current | Runtime | Development-only design route guard. Use production builds for verification. |
| CHROME_BIN, CT_ADMIN_PASSWORD, CT_STAFF01_PASSWORD, CT_STAFF02_PASSWORD • current | Private QA only | Browser runner. No values in source, handover, screenshots or deployment. |
| APP_ORIGIN, SUPABASE_URL | Server configuration | Canonical HTTPS origin and environment-specific provider URL. |
| NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Public only if browser Realtime client needs them | Expose only intentionally publishable configuration. Issue narrowly scoped short-lived channel access. |
| DATABASE_URL, MIGRATION_DATABASE_URL | Restricted server and CI respectively | Least-privilege runtime connection distinct from schema owner. |
| SUPABASE_SECRET_KEY, SESSION_ENCRYPTION_KEY | Server-only secret store | Isolated provider administration and encrypted session vault. Never NEXT_PUBLIC. |
| RECEIPT_BUCKET, PUSH_SUBSCRIPTION_KEY | Server only | Private bucket identifier and subscription encryption key. |
| NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | Public key only in browser | Versioned sender keys and operator contact. Private key in worker only. |
| ERROR_REPORTING_DSN, WORKER_AUTH_SECRET | Restricted operations | Sanitized telemetry and authenticated scheduled invocations. |

### Build and release procedure

1. Pin the reviewed lockfile. Run lint, typecheck, npm test, npm run build -- --webpack and npm run test:browser. Require isolated Chrome and controlled network access for fonts. Inspect generated assets for secrets. Q45 configured the existing Tailwind loader for Webpack after the fallback omitted styles and History overflowed 133px at 320px. Retain the responsive test.
2. Default npm run build was blocked in Phase 12.6 first by Google font fetch and then by Turbopack child-process socket binding. The successful production verification used Webpack. Reverify the default build on CI with dynamic loopback and font access before changing build method. Do not bypass worker protections.
3. Review migration checksums, plans, lock duration, RLS and reversible application compatibility in staging. Take a verified backup. Apply additive changes, deploy compatible readers then commands, validate data and enable traffic gradually. Remove obsolete columns only after the rollback window. No migrations are included here.
4. Provision the Owner and confirm the first physical count via 12. Run login, negative permission, reconciliation and generic push smoke checks. Record first-day close and independent verification. Never post fictional financial transactions in production.
5. Monitor availability, latency, DB capacity, lock contention, denial rate, conflict and replay counts, balance mismatches, outstanding closings, queue lag, push failures, object linkage and backup age. Route alerts to named operators. Redact personal fields and tokens from logs. Rotate secrets and test permissions after each change.

### Incident and rollback runbook

For suspected cash divergence stop writes, preserve audit and relevant versions, record time and affected dates, reconcile raw and effective totals and alert the Owner. For identity exposure revoke sessions and keys and review accessed objects. Restore service only after independent verification. Delivery outages should isolate the worker and preserve the inbox and replay ledger.

Agree recovery time and data-loss objectives, backup frequency, geographic constraints, retention, restore-drill schedule and incident contacts before launch. Include encrypted DB backups, log-based recovery where available, independent object backups and configuration/key recovery. Restore to isolated infrastructure with push disabled. Check totals, operation IDs, receipts, grants, snapshots and audit before controlled traffic switch. Roll back the application only to schema-compatible versions. A destructive migration cannot safely be undone by redeploying code. Prefer a reviewed forward repair and reconcile post-backup writes before any restoration.
