# 03  PostgreSQL data model

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](02_FRONTEND_CODE_MAP.md) / [Next](04_AUTH_AND_PERMISSIONS.md)

### Proposed design • one clinic

Use a private PostgreSQL schema. The single ledger is the authority. A business day row holds the opening, never an opening transaction. Compute balance from posted legs since that opening. A closing records a verified result. Subtype rows add metadata without additional monetary effects. The counter row serializes financial and access changes across dates. Auth identities and Storage objects are external resources.

### Schema notation

Each row below is one proposed table. Column names precede SQL types. All columns are NOT NULL unless marked ?. No default unless shown with =. In a column such as actor_id FK(profiles), FK implies UUID. A question mark on the column name makes that foreign key nullable. The shorthand id PK means id uuid PRIMARY KEY DEFAULT gen_random_uuid(). FK(table) means uuid REFERENCES table(id), except day references explicitly target days(day). PK and U are unique B-tree indexes. IX is an additional B-tree index. Every referencing column also receives an index unless already leading an index. Foreign keys restrict deletion. Enforce cross-row rules in the command plus a deferred constraint trigger where a CHECK cannot read related rows.

All tables deny direct browser writes. A means Admin projection only. S allows a scoped Staff projection in 04. I means internal functions or workers only. H rows and referenced labels are historical, with no update or deletion except the explicit state changes described. C rows are versioned configuration, retired by disabling. O rows are operational and retained through retry and approved retention windows. Audit every configuration and lifecycle change.

### Identity and configuration

| Table and scope | Columns | Constraints and access paths |
| --- | --- | --- |
| counter • I C • serialization | singleton boolean PK=true, revision bigint=0, catalog_version bigint=1, zone text=Asia/Kolkata | CHECK singleton and exact zone, revision &gt;= 0 and catalog_version &gt; 0. Seed exactly once. No deletion or second row. |
| departments • A S C • assignments | id PK, code text, name text, active boolean=true | U(code), CHECK code in wellness, pharmacy and nonblank name. Retain inactive references. |
| profiles • A S C • principals | id PK, auth_id uuid? FK auth.users(id), username_key text, name text, role text, department_id? FK(departments), active boolean=false, session_version bigint=1, created_at timestamptz=now(), created_by? FK(profiles) | CHECK role in admin or staff. U(auth_id), U(username_key), U(role) WHERE role=admin. Staff requires department, Admin has none. Active requires identity. Positive version. Enforce one permanent Owner after bootstrap. IX(department_id, active). |
| identity_links • I O • secure mapping | profile_id FK(profiles) PK, provider_login text, state text, operation_id uuid, changed_at timestamptz=now() | U(provider_login), U(operation_id). State pending, ready, suspended or failed. No password. IX(state, changed_at). |
| sessions • I O • revocation | id PK, profile_id FK(profiles), provider_session text, issued_version bigint, issued_at timestamptz=now(), revoked_at timestamptz? | U(provider_session), IX(profile_id, revoked_at). Positive issued_version. Reject revocation before issue. Store opaque provider ID only. |
| categories • A S C • posted classifications | id PK, department_id FK(departments), name text, name_key text, allow_in boolean, allow_expense boolean, active boolean=true, provisional boolean=false | U(department_id, name_key), CHECK at least one usage, normalized nonempty name. IX(department_id, active). Protect used classifications. |
| grants • A S C • explicit actions | profile_id FK(profiles), category_id FK(categories), can_in boolean=false, can_expense boolean=false, changed_by FK(profiles), changed_at timestamptz=now() | PK(profile_id, category_id). At least one grant. Ensure Staff department and permitted usage match. Removal retires access with audit. |
| settings • A C • approved configuration | key text PK, version bigint=1, value jsonb, changed_by FK(profiles), changed_at timestamptz=now() | CHECK nonempty allowlisted key, schema by key and positive version. No credentials. Record prior versions in audit. |

### Ledger and attachments

| Table and scope | Columns | Constraints and access paths |
| --- | --- | --- |
| days • A S H • opening chain | day date PK, prior_day date? FK days(day), opening_paise bigint, provisional boolean, version bigint=1, created_at timestamptz=now() | U(prior_day), unique constant index WHERE prior_day IS NULL for first day. CHECK prior_day &lt; day when present and opening &gt;= 0. Only commands update unverified carry. IX(provisional, day). |
| entries • A S H • financial fact | id PK, ref text, day date FK days(day), posted_at timestamptz=now(), actor_id FK(profiles), recorded_by FK(profiles), actor_label text, department_id? FK(departments), department_label text?, category_id? FK(categories), category_label text?, kind text, leg text=standard, amount_paise bigint, remarks text?, backdate_reason text?, receipt_id? FK(receipts) | U(ref), IX(day, posted_at, id), IX(actor_id, day), IX(category_id, day). Kinds cash_in, expense, handover, adjustment. Standard and replacement positive except signed adjustment. Reversal negates original. No zero legs. Only expense may reference receipt. |
| collections • A S H • Cash In details | entry_id uuid PK FK entries(id), mode text, customer text?, batch_ref text?, sale_count integer?, overlap_confirmed boolean=false | Individual requires customer and no batch fields. Consolidated requires Pharmacy, batch_ref, confirmation and no customer. Optional sales 1–100000. Every cash_in has exactly one row including reversals. |
| batch_claims • I O • effective reservation | day date FK days(day), department_id FK(departments), ref_key text, root_entry_id FK(entries) | PK(day, department_id, ref_key). Uppercase trimmed nonblank key. Same lineage can retain a reference. Release superseded claims in the correction transaction. Keep prior reference text in collections. |
| expenses • A S H • spending detail | entry_id uuid PK FK entries(id), purpose text, recipient text? | Nonblank purpose. Exactly one for each expense leg. Original receipt association retained through lineage. |
| handovers • A H • physical receipt | entry_id uuid PK FK entries(id), source_type text, source_user? FK(profiles), source_label text, received_by FK(profiles), confirmed_at timestamptz | Staff source requires source_user. shared_counter requires NULL. Require Admin receiver. Reversals retain original metadata. |
| receipts • I O • protected object | id PK, uploader FK(profiles), object_key text, mime text, bytes integer, digest text, state text, created_at timestamptz=now(), expires_at timestamptz?, root_entry_id? FK(entries) | U(object_key), U(root_entry_id), IX(state, expires_at). Enforce 1–5242880 bytes, allowlisted MIME and one root per linked receipt. States staged, verified, linked, quarantined or expired. Defer circular link validation until commit. |

### Close and correction history

| Table and scope | Columns | Constraints and access paths |
| --- | --- | --- |
| closings • A S H • one per day | id PK, day date FK days(day), status text=open, revision integer=0, recount boolean=false, stale boolean=false, version bigint=1, verified_by? FK(profiles), verified_at timestamptz?, verified_paise bigint?, override_reason text?, adjustment_reason text?, adjustment_id? FK(entries) | U(day), U(adjustment_id), IX(status, day). Valid transitions in 07. Locked requires latest revision, nonnegative verified amount, actor and time. Only nonzero variance links a single standard adjustment. No edits after lock. |
| submissions • A S H • immutable counts | closing_id FK(closings), revision integer, submitted_by FK(profiles), submitter_label text, submitter_role text, submitted_at timestamptz=now(), expected_paise bigint, counted_paise bigint, snapshot jsonb, remarks text? | PK(closing_id, revision). Positive gapless revision, nonnegative count, snapshot of opening and component totals. Require explanation for difference. |
| recounts • A H • requests | closing_id FK(closings), revision integer, requested_by? FK(profiles), requested_at timestamptz=now(), reason text, automatic boolean=false | PK and composite FK(closing_id, revision) to submissions. Nonempty reason. Explicit Admin or automatic stale event. Preserve later invalidations in carry_events. |
| carry_events • A H • changes to provisional openings | id PK, day date FK days(day), origin_day date FK days(day), before_paise bigint, after_paise bigint, reason text, actor_id FK(profiles), at timestamptz=now(), revision bigint | U(day, revision), CHECK origin_day &lt; day, both amounts &gt;= 0. Preserve alert when later submission is stale. |
| requests • A S H • correction queue | id PK, original_id FK(entries), requester FK(profiles), fingerprint text, kind text, proposal jsonb, reason text, status text=pending, requested_at timestamptz=now(), reviewer? FK(profiles), reviewed_at timestamptz?, rejection text? | U(original_id) WHERE status=pending. IX(status, requested_at). Only pending to rejected or corrected. Preserve proposal. Rejected requires reason. Validate kind as in corrections. |
| corrections • A H • immutable lineage | id PK, original_id FK(entries), reversal_id FK(entries), replacement_id? FK(entries), request_id? FK(requests), admin_id FK(profiles), kind text, reason text, fingerprint text, committed_at timestamptz=now() | U separately on original_id, reversal_id, replacement_id and request_id. Distinct legs on same day and of same kind. reversal_only has no replacement. reversal_and_replacement requires one. No cycle, fork or unmatched reversal. |

### Delivery and evidence

| Table and scope | Columns | Constraints and access paths |
| --- | --- | --- |
| notifications • A H • Owner inbox | id PK, recipient FK(profiles), event_key text, kind text, actor_id? FK(profiles), entry_id? FK(entries), closing_id? FK(closings), request_id? FK(requests), payload jsonb, created_at timestamptz=now(), read_at timestamptz? | U(recipient, event_key), IX(recipient, read_at, created_at). Validate event and target per 08. Only first read timestamp mutable. Payload retains authorized event snapshots. |
| subscriptions • I O • device enrollment | id PK, owner_id FK(profiles), endpoint_hash text, encrypted_subscription bytea, key_version text, enabled boolean=true, created_at timestamptz=now(), revoked_at timestamptz? | U(endpoint_hash), IX(owner_id, enabled). Only active Admin. Revoked implies disabled. Encrypt push endpoint and subscription material. |
| outbox • I O • retryable delivery | id PK, event_key text, topic text, revision bigint, notification_id? FK(notifications), device_id? FK(subscriptions), state text=pending, attempts integer=0, due_at timestamptz=now(), lease_until timestamptz?, error_code text? | U(event_key, topic, device_id) NULLS NOT DISTINCT on PostgreSQL 15+. IX(state, due_at). Topic realtime or push. Push requires device and alert. State pending, leased, delivered or dead. Attempts &gt;= 0. |
| audit • A H • append-only events | id PK, at timestamptz=now(), actor_id? FK(profiles), actor_label text?, event_type text, entity_type text, entity_id text, day date?, correlation_id uuid, detail jsonb | IX(day, at, id), IX(correlation_id), IX(actor_id, at). Validate event and redacted payload. System actions use explicit system attribution. Generic target validated by emitting command. |
| operations • I O • replay record | actor_id FK(profiles), action text, request_key text, digest text, outcome jsonb, revision bigint, created_at timestamptz=now() | PK(actor_id, action, request_key). Nonempty key and canonical hash. IX(created_at). Store safe result IDs, never credentials or attachment bytes. Retain financial keys through replay horizon. |
| report_snapshots • I O • export authorization | id PK, session_id FK(sessions), revision bigint, catalog_version bigint, config jsonb, content_hash text, generated_at timestamptz=now(), expires_at timestamptz | IX(session_id, expires_at). Expiry after creation. Hash canonical dataset plus config and generated time. Recompute from unchanged revision or invalidate. No PDF archive by default. |

### Core relationships

```mermaid
erDiagram
    departments ||--o{ categories : groups
    profiles ||--o{ grants : receives
    categories ||--o{ grants : permits
    profiles ||--o{ entries : attributed
    days ||--o{ entries : includes
    days ||--|| closings : controls
    closings ||--o{ submissions : records
    entries ||--o| corrections : corrected
    entries ||--o{ requests : reviewed
    receipts |o--o{ entries : supports
    notifications |o--o{ outbox : dispatches
```

Use deferred subtype and lineage checks at commit. Validate snapshots on insertion. Actor is the attributed collector or spender, recorded_by is the authenticated executor. A replacement keeps the original attribution while the Admin signs the correction. A handover or adjustment has no department or category. Reversal references and supersession are derived through corrections. Use separate unique generated display references. Do not derive identifiers from row counts.

PostgreSQL bigint spans -9223372036854775808 to 9223372036854775807. Sum in numeric, check every intermediate and reject out-of-contract totals. Transport integer paise as signed base-10 strings. Parse to BigInt and enforce the current safe integer boundary of ±9007199254740991 before conversion to the frontend MoneyAmount. Apply the smaller input limit separately. Use timestamptz for instants and date for IST business dates.

### Proposed SQL fragments • illustrative only

```sql
CREATE UNIQUE INDEX one_admin ON profiles (role)
  WHERE role = 'admin';
CREATE UNIQUE INDEX pending_per_entry ON requests (original_id)
  WHERE status = 'pending';
SELECT revision FROM counter WHERE singleton FOR UPDATE;
```

An index alone only caps the number of Owners. Bootstrap the first Owner under restricted control and reject removal or demotion of the last Owner. Install the foreign keys between receipts and entries after both tables exist. The examples are documentation, never executed migrations.
