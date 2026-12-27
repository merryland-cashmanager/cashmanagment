# 17  Developer sign-off

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](16_OWNER_DECISIONS_AND_LIMITATIONS.md)

### Receiving developer • record reviewer, date and evidence for each gate

- [ ] Obtain repository and restricted test access separately. Verify main checkpoint 1fb5d41 and read the 18 chapters.
- [ ] Install the lockfile in isolation. Confirm the normal INR 22,000 demo and all three role landings. Preserve private QA credentials outside the package.
- [ ] Repeat lint, typecheck, Node, Webpack and browser QA. Investigate any variance against the 136-case baseline and rerun the default build on a suitable host.
- [ ] Review the 27 proposed tables, foreign keys, indexes, deferred checks, single Owner invariant, grants and server authorization with the database reviewer.
- [ ] Walk all 60 service operations and 47 repository interface entries. Assign adapters, validation ownership, retry handling and DTO redaction.
- [ ] Record the 29 decisions against their proposed gates. Keep approved rules and change history separate.
- [ ] Plan B00–B13 with named reviewers. Have authentication, security, privacy and recovery owners approve the designs before production access.
- [ ] Prove atomic posting, exact-zero guard, nonnegative downstream balances, freeze, immutable revisions, replay and historical protection under actual multi-device races.
- [ ] Exercise private receipt staging, malware and content checks, orphan recovery and restore. Confirm redacted push while closed, revocation, reconnect and event deduplication.
- [ ] Reconcile the two financial oracles and three downloaded reports. Verify row caps, snapshot revocation, scripts and physical-device usability.
- [ ] Rehearse configuration-only migration without demo data. Bootstrap the real Owner and opening only under separate release authorization.
- [ ] Attach results to all 44 AT cases, a release rollback rehearsal, monitoring contacts and recorded production decision. Keep production disabled while a mandatory gate is open.

### Phase 13 verification record

At the handover checkpoint npm run lint, npm run typecheck, npm test, npm run build -- --webpack and npm run test:browser each returned exit 0. Node tests passed 6 unit, 11 service and 119 integration. Next generated 23/23 static pages. The isolated Chrome run took about 126.4 seconds and logged 136 guarded combinations and 126 responsive samples, with zero observed console errors, exceptions or hydration errors. The Node module-type warning remains. The standard Turbopack build was not requalified. No backend tests, migration, real notification, production authentication or deployment was executed.

The handover inventory uses the checked-in TypeScript program, actual page exports, service signatures, repository interfaces, storage adapters, locked package versions, report preset constants, existing tests and Phase 12 registers. The underlying QA inventory contains 44 requirements, 110 edge cases and 46 findings including historical fixes. Financial examples and current behavior are traceable to the checkpoint. All SQL, endpoint designs, delivery plans and deadlines are proposals for review.

### Provider references • verify again at implementation

[Supabase password authentication](https://supabase.com/docs/guides/auth/passwords) and [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) inform the identity boundary in 04.

[PostgreSQL explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) and [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control) support the proposals in 05 and 09.

[WebKit Home Screen push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) and [MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) inform the delivery design in 08. Verify current support on the intended devices.

**Handover status** • The accepted frontend is ready for developer review and backend planning. Backend implementation has not started. Acceptance of these documents and approval to operate real clinic cash are separate decisions.

### Review record to complete

Record the receiving developer, exact revision, environment and review date. Link the agreed schema and threat review, decision log, unresolved risks and first implementation gate. The Owner should record documentation acceptance separately from any instruction to begin backend work.
