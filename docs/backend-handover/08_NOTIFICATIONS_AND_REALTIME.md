# 08  Notifications and synchronization

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](07_CLOSING_AND_CORRECTIONS.md) / [Next](09_RECEIPT_STORAGE.md)

### Current • local Admin inbox

The browser stores notifications with eventId, recipientUserId, actor, related IDs, business date, event time, contextual snapshots and nullable readAt. notificationService lists the inbox, retrieves detail, counts unread, marks individual or selected notifications read and checks the active Admin. src/features/notifications/hooks/use-admin-notifications.ts refreshes UI state. Settings stores a simulated toggle. No push subscriber or application service worker delivers messages.

| Event | Creation and uniqueness | Authorized destination |
| --- | --- | --- |
| expense_recorded | One per committed expense, including Admin and earlier entries. Capture business date and actual recording time. | Admin detail with authorized receipt lookup via relatedTransactionId |
| closing_submitted | One per business date and revision, including resubmission. Preserve the actual submitter. | /admin/closing after session check |
| closing_overdue | Existing earlier open dates only. Deduplicate by date. Local scan runs when invoked. | /admin/closing with outstanding date review |
| correction_requested | One per committed Staff request. Resolve request ID after authorization. | /admin/history?tab=corrections |
| closing_discrepancy | Declared NotificationType. No separate creation path identified in mock repositories. | Do not invent a second event or delivery policy |

### Proposed delivery sequence

Create the inbox event and outbox intents within the posting transaction. Select the active Owner on the server. Reject missing required recipient configuration instead of losing an expense alert. A retry must resolve the same event ID. Overdue detection is a scheduled idempotent scan against trusted IST dates, subject to P8 and P9. Use no implicit escalation for submitted dates. Mark read with server time only where read_at is null and recipient matches. Mark-all accepts known IDs or a captured boundary so a new arrival stays unread. Emit a revision invalidation after read-state commit.

### Proposed closed-app delivery

```mermaid
flowchart LR
    N0["Committed alert"] --> N1["Outbox lease"] --> N2["Push service"] --> N3["Service worker"] --> N4["Secure inbox"]
```

1. On an authenticated Admin action, explain the purpose, feature-detect secure context, service worker, PushManager and Notifications, then request permission in the user gesture. Handle denial without prompting on every visit. Register the proposed worker over HTTPS. Never cache protected financial responses.
2. Subscribe with userVisibleOnly and a public VAPID application key. Send the subscription endpoint, browser encryption material and device consent to the authenticated enrollment endpoint. Bind to verified Owner and endpoint hash. Keep the encrypted subscription server-side. Reject arbitrary delivery targets. Reconcile endpoint changes on launch and renewal. Allow multiple devices.
3. Store the VAPID private key in a secret manager. Version key pairs, maintain old signing keys during a planned transition and resubscribe affected devices. Remove or disable on logout, consent withdrawal, account suspension or provider expiry. Verify enrollment again at delivery.
4. Claim due rows with a lease and a bounded worker batch. Recheck authorization. Emit only an opaque event token with a generic message such as “Open CashTrack to review an update.” No amounts, customer names, purpose or receipt data on lock screens. The worker displays a visible notification and uses the event key as a tag. On click focus or open an allowlisted same-origin route. Reauthenticate and resolve the destination server-side.
5. Handle expired endpoints such as 404 or 410 by revoking them. Back off with jitter on 429 and transient failures. Honor Retry-After. Track exhausted attempts in the dead queue for controlled replay. Record provider acceptance separately from display and read state. Outbox is at-least-once. Deduplicate per event and device. Push failure never reverses a financial posting.

### Realtime and platform qualification

Use authenticated private channels scoped to profile and counter visibility. Publish minimal revision and topic signals after commit. Discard older revisions, refresh after missed events, reconnect, resume or midnight and replace rather than accumulate the server totals. A Staff channel receives safe counter invalidation only, never another user’s rows. A revocation signal closes subscriptions, clears local details and cancels downloads. Every command and read rechecks the server even if that signal is delayed.

Closed-app push is a production requirement on supported platforms. For iPhone and iPad test a Home Screen web app on supported iOS/iPadOS versions, including the WebKit 16.4 introduction baseline. Supply a manifest with stable identity, icons, start URL and standalone display. Install, launch from the icon, grant permission by direct interaction, lock the phone, close the app and send an event from another device. Test denied permissions, badge reconciliation, expiration, offline recovery and multiple subscriptions. Safari tab behavior alone is insufficient. Retain in-app delivery and report unsupported platforms explicitly.
