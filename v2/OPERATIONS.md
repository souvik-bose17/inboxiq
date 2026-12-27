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
