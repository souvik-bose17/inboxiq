# InboxIQ V2 · Activating daily reports

The one-time pilots work independently. No past authorization is imported. Each workspace owner opts in separately in Integrations → Daily reports. Only enable a team connection if all members may see the results.

## 1. Activate storage privately

The current Supabase project already has the queue. For a fresh project only, apply supabase/sync.sql after the team migrations. Run supabase/test-sync.sql in a test environment for rollback checks.

1. Open [Supabase API keys](https://supabase.com/dashboard/project/oozmzcbnykgmienfkwny/settings/api-keys). Create a dedicated secret key for the InboxIQ server. This key has project-wide privileges and bypasses row policies. Keep it out of client code, local logs, Git, screenshots and chat.
2. In [Vercel production variables](https://vercel.com/sb-18/inboxiq-v2/settings/environment-variables), save it as a **Secret** named `SUPABASE_SECRET_KEY`. Use the modern sb_secret_ format. Never use a VITE_ prefix. Redeploy V2 after changing variables.
3. Keep IQ_SYNC_KEY, IQ_WORKER_KEY and CRON_SECRET in production. The first two are independent 32-byte hex keys. Replacing IQ_SYNC_KEY without re-encryption requires reconnecting every account. The worker key protects the five-minute browser authorization cookie. CRON_SECRET authenticates the scheduled request.
4. In a personal test workspace, enable daily Brevo reports using the existing private app. Verify the account and campaign read scope. Compare against Brevo, wait at least 30 seconds and refresh manually. Verify the next scheduled run changes the success timestamp without opening the app. No connection should be assumed until these checks pass.

## 2. Register two separate customer apps

Both use the exact redirect URL `https://inboxiq-v2.vercel.app/api/sync`. Keep the original private Brevo configuration and /api/brevo redirect unchanged.

### Brevo

On the Windows computer that ran the private setup, use a separate folder. Review all developer terms personally. If the app already exists, resume there instead of creating a duplicate.

```powershell
$cli = "$HOME\.inboxiq-brevo-pilot\node_modules\@getbrevo\cli\dist\bin\index.js"
New-Item -ItemType Directory -Path "$HOME\inboxiq-public-brevo" -ErrorAction Stop
Set-Location "$HOME\inboxiq-public-brevo"
node $cli app create --name "InboxIQ Public" --distribution public --redirect-uri https://inboxiq-v2.vercel.app/api/sync
```

If login expired, run `node $cli login --browser` and decline automatic app creation. Inside the new app directory, set auth.scopes in app-config.json to only `["campaigns.email:read"]`. Check the callback and public distribution. Complete the required listing, support, privacy and review material. Run `node $cli app upload` and then `node $cli app submit` when authorized for submission. Review [Brevo distribution](https://developers.brevo.com/changelog/2026/10/17) and [OAuth](https://developers.brevo.com/docs/oauth-integration-guide).

Once approved for customer access, set BREVO_PUBLIC_CLIENT_ID and redeploy. Public connections use PKCE S256. Existing private connections keep their original mode. A private owner must disconnect and reconnect to switch modes.

### HubSpot

Use a developer project with marketplace distribution and OAuth. In the app configuration, use only the above callback in redirectUrls and requiredScopes of `["oauth","crm.objects.contacts.read"]`. Upload the project, inspect installation permissions with a test account, then save HUBSPOT_CLIENT_ID and HUBSPOT_CLIENT_SECRET in Vercel production and redeploy. A service key cannot substitute for these. Follow [HubSpot OAuth](https://developers.hubspot.com/docs/api-reference/legacy/authentication/manage-oauth-tokens) and complete distribution requirements before opening access.

## 3. Verify before customer launch

- Test two different provider accounts in separate workspaces. Verify an empty campaign list, aggregate HubSpot counts, rejected consent and a revoked grant. Verify the other workspace remains unchanged. A viewer may read the report but may not connect, refresh or disconnect.
- Brevo stores up to 50 recent sent campaign names and aggregate metrics. HubSpot stores three counts. Access tokens stay in memory. Refresh tokens are encrypted with workspace, owner, mode and provider as authenticated context. Only the latest successful snapshot is kept. No automatic writing to campaign tables, sending, or contact import.
- Check Vercel Cron Jobs and function logs for GET /api/sync during the 02:00 UTC hour. The daily worker claims up to 50 jobs within a 65-second start window, oldest first. Jobs attempted in the last 20 hours are skipped. Each lease lasts three minutes. At scale, monitor overdue jobs and move to a higher-throughput scheduler before promising daily updates. No automatic failure notifications yet.
- A failed read retains the previous snapshot with its timestamp. Rate limits and temporary errors retry on the next eligible run. For expired grants disconnect, revoke access at the provider and reconnect. Disconnect deletes the current InboxIQ row immediately. Independently saved one-time versions remain.
- To pause jobs, remove the schedule and redeploy. To roll back the UI, restore the prior V2 deployment. Keep the database and keys intact. Review provider grants separately. Never log authorization URLs, token bodies, secret headers or report content.
