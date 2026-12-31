# InboxIQ reporting operations

The home dashboard reads the current campaign and audience datasets. Sample data is labeled independently. Saved versions must be opened to restore their data. Provider snapshots remain in Integrations. The notification bell opens Sync monitor.

## Provisioning

Apply supabase/operations.sql once after support.sql and sync.sql. Run supabase/test-operations.sql in a transaction ending with ROLLBACK only. To grant ticket management, an administrator inserts a verified auth.users ID in iq_support.operators via the database console. Never grant by workspace ownership or email alone. Remove the row to revoke access. The operator uses the Personal workspace. The browser never receives the server key.

## Triage

The scheduler calls GET /api/sync at 02:00 UTC daily. An eligible source has not been attempted for 20 hours. A manual refresh can therefore defer the next scheduled refresh. The worker processes at most 50 jobs within its time budget. Review overdue sources as volume grows. The status check polls every minute while signed in. A worker running over three minutes or silent over 26 hours raises an in-app alert after the first recorded heartbeat. A heartbeat confirms worker execution only. Review source-level failures separately.

- Retry transient errors in Integrations. Wait for provider limits to reset before retrying.
- Reauthorize expired grants by disconnecting and reconnecting. Disconnect deletes the current credential and snapshot. Only owners can do this.
- Check worker logs for expired leases or reports older than 48 hours. Do not copy credentials or OAuth URLs into support requests.
- The latest 200 workspace events are visible. The worker prunes records older than 90 days. No historical backfill.
- Tickets are paginated by 50. Read only the specific request needed. Mark work in progress and resolve only after handling it. A status change neither sends a response nor executes a deletion request. Reload after an edit conflict.

## Verification

Run npm test, npm run build, python browser_test.py and python support_test.py with Chromium available. For team_browser_test.py build with VITE_SUPABASE_URL=https://fixture.supabase.co and VITE_SUPABASE_ANON_KEY=fake. Never publish this fixture build.

## Background reviews and decisions

The release gate IQ_REVIEWS defaults to off. Apply supabase/reviews.sql once after sync and team setup in an approved database. Run supabase/test-reviews.sql only in an isolated fixture inside a rolled-back transaction. Set IQ_REVIEWS to enabled on the server and redeploy after verification. Keep this gate on once real decisions exist. If the ledger fails, stop imports and restore service before resuming. Do not disable suppression checks to recover a failed queue.

A workspace owner publishes a separate schedule in Journeys. Only step subjects and due times are copied. Publication replaces the queue, including previous completion state. Local edits do not modify it. GET /api/sync calls tick after reporting, daily at 02:00 UTC. A single conditional update transitions each pending due row once. Confirm readiness and mark reviewed in Journeys. This is a background review queue, not an ESP sender.

In Audience record a reference to opt-in evidence or a withdrawal against a stable pseudonymous ID. Never use raw personal details or temporary HubSpot IDs. With enforcement enabled, imported workflows require active source status and a current confirmed decision. The latest decision wins. Older versions do not override the ledger. Anonymous runs and sample data are simulations. No remote ESP list is changed.

## Website events

Download /inboxiq-events.js and host it on the site you control. Initialize createTracker once per page. Call consent(true) only after permission, click(userAlias,campaignAlias) on an attributable click and purchase(userAlias,orderAlias,inr) after payment confirmation. Use stable alphanumeric aliases. Export csv() into Measurement. The SDK keeps up to 10,000 events in page memory. Navigation loses the buffer. For multi-page capture, use a consent-aware first-party collector and deduplicate by order before import. Call consent(false) on withdrawal. Delete exported copies separately.

## Google Postmaster

Use a verified sending domain, enable the Gmail Postmaster Tools API in your Google project and configure a Web OAuth client with https://inboxiq-v2.vercel.app as a JavaScript origin. Sign in, open Delivery, enter the public client ID if prompted, enter the domain and authorize the read-only request. Check the 14-day response and distinguish absent data from zero values. Never enter a client secret.
