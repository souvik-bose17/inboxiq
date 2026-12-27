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

Open PowerShell on the Windows computer used for the private pilot. From a trusted checkout of this V2 directory, run `node .\InboxIQ-Brevo-Public.mjs --prepare`. It uses the existing Brevo CLI 2.6.2, leaves the private app unchanged and creates a separate project under `$HOME\.inboxiq-public-brevo\inboxiq-public`. If the CLI session has expired, run the helper with `--login`, decline automatic app creation, then repeat preparation. If the CLI reports an existing app without a local project, stop and recover the original directory.

1. Review Brevo's developer terms personally. Choose OAuth, keep the default directory and decline optional additions. Brevo initially generates default contact and CRM scopes. Do not install or authorize that version.
2. Verify the upload summary adds only `campaigns.email:read`, removes all defaults, uses public distribution and has the exact /api/sync callback above. Confirm only if correct. The helper checks remote settings and stops before submission.
3. Run `node .\InboxIQ-Brevo-Public.mjs --status`. Resolve any missing fields in the public app-config.json and repeat preparation if needed. Use accurate contact information, support and privacy URLs. Never use placeholder URLs or personal credentials in review material.
4. When ready, run `node .\InboxIQ-Brevo-Public.mjs --submit`. Read the certification, confirm only if accurate and complete the form in your browser. Do not repeat an existing submission. Check progress with `--status`. See [Brevo distribution](https://developers.brevo.com/changelog/2026/10/17) and [OAuth](https://developers.brevo.com/docs/oauth-integration-guide).

**Suggested review description**

InboxIQ helps workspace owners review the performance of sent email campaigns. Owners explicitly connect Brevo from Integrations → Daily reports. The app reads up to 50 recent sent campaigns and displays campaign names, sends, deliveries, unique clicks and complaints. It keeps the latest report and an encrypted refresh token for daily or manual refresh. Members of a shared workspace can view the report. Only the owner can connect or disconnect. Disconnect removes the stored token and current report. The owner can revoke access in Brevo. The integration does not send email, edit campaigns or import contact lists.

**Reviewer checks**

Use a dedicated test workspace with synthetic campaigns. Confirm the read-only scope, compare campaign results, reload the workspace, wait at least 30 seconds before a manual refresh, then disconnect. Verify any reviewer-access requirements with Brevo before submission. Do not claim a successful external account test until it runs.

Once approved for customer access, set BREVO_PUBLIC_CLIENT_ID and redeploy. Public connections use PKCE S256. Existing private connections keep their original mode. A private owner must disconnect and reconnect to switch modes.

### HubSpot

Run `node .\InboxIQ-HubSpot.mjs --setup ACCOUNT_ID` from a private terminal with the numeric HubSpot account ID. Node 22+ is required. This creates a separate project under the home directory (.inboxiq-hubspot/project), checks the InboxIQ logo, installs HubSpot CLI 8.21.0 locally, authenticates via the CLI, validates, uploads and opens the project. Enter the developer personal access key only at HubSpot’s own interactive prompt. The CLI saves local account configuration. Do not paste it into code, Vercel or chat. Verify the account and project name before approving the upload.

Use `--check` for local generation only, `--upload ACCOUNT_ID` to retry after authentication or `--info ACCOUNT_ID` to inspect project status. Existing source files that differ stop the helper. Preserve any changes before retrying. Marketplace distribution does not submit a listing. Install only after verifying the callback, requested permissions and active deployment. See the [customer guide](https://inboxiq-v2.vercel.app/hubspot.html).

Use a developer project with marketplace distribution and OAuth. In the app configuration, use only the above callback in redirectUrls and requiredScopes of `["oauth","crm.objects.contacts.read"]`. Upload the project, inspect installation permissions with a test account, then save HUBSPOT_CLIENT_ID and HUBSPOT_CLIENT_SECRET in Vercel production and redeploy. A service key cannot substitute for these. Follow [HubSpot OAuth](https://developers.hubspot.com/docs/api-reference/legacy/authentication/manage-oauth-tokens) and complete distribution requirements before opening access.

## 3. Verify before customer launch

- Test two different provider accounts in separate workspaces. Verify an empty campaign list, aggregate HubSpot counts, rejected consent and a revoked grant. Verify the other workspace remains unchanged. A viewer may read the report but may not connect, refresh or disconnect.
- Brevo stores up to 50 recent sent campaign names and aggregate metrics. HubSpot stores three counts. Access tokens stay in memory. Refresh tokens are encrypted with workspace, owner, mode and provider as authenticated context. Only the latest successful snapshot is kept. No automatic writing to campaign tables, sending, or contact import.
- Check Vercel Cron Jobs and function logs for GET /api/sync during the 02:00 UTC hour. The daily worker claims up to 50 jobs within a 65-second start window, oldest first. Jobs attempted in the last 20 hours are skipped. Each lease lasts three minutes. At scale, monitor overdue jobs and move to a higher-throughput scheduler before promising daily updates. No automatic failure notifications yet.
- A failed read retains the previous snapshot with its timestamp. Rate limits and temporary errors retry on the next eligible run. For expired grants disconnect, revoke access at the provider and reconnect. Disconnect deletes the current InboxIQ row immediately. Independently saved one-time versions remain.
- To pause jobs, remove the schedule and redeploy. To roll back the UI, restore the prior V2 deployment. Keep the database and keys intact. Review provider grants separately. Never log authorization URLs, token bodies, secret headers or report content.

## Support operations

The public contact form writes via /api/support and the service-only iq_support_create function. On fresh installations apply supabase/support.sql once. No email notification is sent. The project operator should review the private queue in the Supabase dashboard regularly, verify identity before any account change, and avoid exposing request content in issue trackers. Treat messages as untrusted input. Contact the requester using a suitable support address without exposing personal addresses. Record resolution time in resolved_at and review resolved records for deletion. Never automatically delete accounts based on form submissions.

For the operator only, run this in the Supabase SQL editor.

```sql
select id, created_at, topic, reply_to, message
from iq_support.requests where resolved_at is null order by created_at;
```

Run python support_test.py after building to verify the static pages and a simulated form submission. Production hosts /terms.html, /privacy.html and /support.html. Confirm the operator, processing arrangements and retention commitments before any broader launch.
