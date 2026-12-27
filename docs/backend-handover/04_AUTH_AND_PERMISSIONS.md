# 04  Identity and permissions

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](03_DATABASE_SCHEMA.md) / [Next](05_FINANCIAL_BUSINESS_LOGIC.md)

### Current controls and approved boundaries

The common username/password form selects the role from the active user. src/lib/permissions.ts routes Admin to /admin and Staff to /staff. The current session is simulated. Staff have one assigned department and explicit per-category cash and expense flags. The Owner has no Staff impersonation control. There is no public signup or self-service recovery.

### Proposed identity exchange

Retain the username form. Supabase password sign-in uses an email or phone identity. Create a unique, private provider login address for each provisioned subject on an organization-controlled domain. Resolve the normalized username to that address in identity_links through a server-only lookup. Use signInWithPassword on the server. Never derive the authorization role from the submitted name, URL, local store or editable metadata.

Disable public enrollment. Throttle by network and account key with comparable handling of unknown, invalid, disabled and pending identities. Use a generic rejection, avoid enumeration through timing and never return the provider alias. On success verify the provider token and subject. Require a ready link and active profile. Issue an opaque Secure, HttpOnly, SameSite session cookie backed by protected server token storage. Bind the verified provider session to the issued profile version. Rotate on renewal and reject replay after revocation. Validate origin and CSRF protection on mutations.

Bootstrap one Owner through a controlled operator procedure. For Staff creation reserve a normalized username and pending profile in a transaction. Provision via a server-only provider client with an operation ID. Record the subject and grants, then enable login. On partial failure keep the account disabled, reconcile by operation ID and remove orphan provider identities only after checking references. Never store a retrievable password or log the provisioning body.

Reset or deactivate by disabling the local access gate and incrementing session_version before the remote change. Invalidate sessions, private channels, delivery targets and cached exports. Resolve provider failure before restoring access. Reactivation requires a fresh login. Username or department changes invalidate old versions. Reassign categories explicitly after department changes. Recheck live grants even without a version change. Existing provisional limits are 3–32 username characters from letters, digits, underscore, dot and hyphen, 8–128 password characters and 80 characters for Staff or category name. P17, P18 and P34 remain open.

| Capability | Owner / Admin | Staff • Wellness or Pharmacy |
| --- | --- | --- |
| Counter and activity | Global plus raw history and breakdowns | Shared balance, safe warnings and own authorized current-day effective entries |
| Cash In / expense | Own identity across compatible active categories | Today, own department and matching action grant |
| Earlier posting | Existing eligible open day, reviewed reason | Denied |
| Receipt | Authorized transaction inspection | Reauthorize own eligible current-day expense for each fetch |
| Handover | Physical confirmation only | Denied including direct invocation |
| Submit / resubmit | Existing provisional initiation policy, real Admin attribution | Current day, eligible count revision only |
| Recount request / lock | Latest eligible submission | Denied |
| Correction | Review, reject or commit on eligible originals | Request only on own eligible current-day collection or expense |
| History, reports, export, audit | Allowed, refreshed session required | Denied |
| Inbox and device | Own Admin inbox and preferences | Denied |
| Access settings | Manage Staff, categories and grants | Own read-only profile only |

### Proposed row-level security

Enable RLS on every exposed table. Revoke anonymous and authenticated direct table mutations. Keep critical tables in an unexposed schema. Permit only scoped API views or narrow functions. Resolve auth.uid() to active profiles.auth_id and check the server session, role and live version. If the API uses a separate database role, bind the verified subject in trusted transaction context. Do not accept a caller-supplied principal parameter.

For S rows expose only self profile and grants, permitted catalog metadata and aggregate counter or safe closing fields. A Staff entry projection requires actor = current profile, current IST date, matching department, matching action grant, cash_in or expense, no reversal and no successor. Prevent joins exposing peers, internal reasons, object paths or credential fields. Check receipt authorization again after asynchronous retrieval. A rows require the live Owner. Notifications additionally require recipient equality. No direct user access to I rows. Return sanitized login results even if a provider has detailed error codes.

Service credentials bypass ordinary user protections. Limit their use to isolated workers. For privileged SQL functions pin search_path, schema-qualify relations, revoke public execution and check the principal inside each function. Test via direct database and API clients, including an authenticated Staff session with a guessed transaction ID. Route guards alone cannot stop these reads.
