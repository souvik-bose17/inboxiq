# InboxIQ V2 | Product and release handbook

26 December 2026 · Owner Souvik Bose · Portfolio pilot · [Live V2](https://inboxiq-v2.vercel.app/) · [Draft PR](https://github.com/souvik-bose17/inboxiq/pull/1)

## Product brief

A lifecycle marketer reviewing a newsletter needs to separate delivery failures from engagement problems, propose one test and return next week to record the outcome. Today this requires moving between ESP reports, DNS checks, a spreadsheet and a writing tool. Our hypothesis is that keeping the evidence and proposed action together shortens that review. No customer interviews, causal lift or adoption figures are asserted here.

**Primary journey** — Import aggregate sends or explore Nilgiri Leaf. Compare two campaigns, check delivery and audience eligibility, edit a draft, accept a test and save a version. After the external experiment, reopen the version, record the observed outcome and save again. Sending, consent collection, list management, autonomous remediation and conversion attribution remain outside the pilot.

| Module | Decision | Acceptance check |
| --- | --- | --- |
| Campaigns | Which send needs attention? | Filter, compare and explain a gap. A CSV with 2 unique clicks on 9 deliveries shows 22.22%. Invalid imports keep existing rows. Brevo has a separate sent-campaign report. |
| Studio | What should change? | Edit a brief, request a draft or use a template, review claims, save and recover the text. A failed request retains an existing draft. |
| Delivery | Is there a sending problem? | Compare two DNS checks for the same host and selector. Distinguish unknown from failed. With Google configured, query daily Gmail rates and preserve missing days. |
| Audience | Who qualifies? | Import pseudonymous IDs, inspect recency-based segments and exclude every non-active record. A score never establishes consent. |
| Growth | How will we know? | Inspect the underlying counts, accept or dismiss a suggestion, log an outcome, export and reopen the version. No automated causal claim. |

## Priorities and tradeoffs

1. **P0** Protect account isolation and recover work. Immutable named saves prevent silent overwrites. Ten slots limit storage. Imported rows are serialized as CSV inside a versioned JSONB document. Segments are recalculated from those rows on open. Sample rows reference the bundled dataset. This design supports replay under current rules. Historical reproducibility across scoring releases needs versioned rules and sample data.
2. **P1** Make external evidence useful. Report Brevo totals separately because orders and INR revenue cannot be inferred. DNS checks compare visible record changes. Google covers Gmail traffic for authorized domains. Checks are manual. A scheduled job needs secure offline authorization, retry policy, deduplication and a notification preference.
3. **P1** Measure usage with permission. The account dashboard uses a security-invoker SQL view over opted-in event names. Analysts can run the cohort queries with appropriate database access.
4. **P2** Validate demand before adding other ESPs, automatic imports or paid inference. Prioritize reliability over expanding provider count.

## Measurement plan

The proposed north star is weekly accounts recording an experiment outcome following a review. Outcome events are not currently instrumented. Do not estimate this metric from copies or version counts. The available activation proxy is first successful AI generation after first observed activity. It omits template users. Use supabase/analysis.sql to inspect activation lag and mature day-seven return cohorts. First seen is the first synced event, which can follow signup.

| Event | Trigger | Interpretation |
| --- | --- | --- |
| Campaigns, Studio, Delivery, Audience, Growth | Navigation click | Includes repeat visits. Initial page load is excluded. |
| Generated | Successful AI result | Draft or plan. Count excludes failed attempts. |
| Copied | Clipboard success | May include local templates. |

The saved workspace panel shows rolling 30-day event counts, distinct UTC days, generations and daily breakdown. Sharing starts off. Local counters are independent. Proposed pilot gates are zero cross-account access, zero secret disclosures, successful reopen after reload, and at least four of five moderated participants completing the core journey unaided. These are targets. Recruit marketers with permission to use fictional data. Ask them to explain the denominator, missing rates and why a suppressed profile is excluded. Record time, errors and confusion without collecting message content.

## Experiment protocol

Test moving one CTA earlier in the email. Randomize eligible opted-in recipients once, split equally, keep timing, copy, audience criteria and frequency fixed. Pre-register the baseline, minimum useful lift, sample size, attribution window and stopping rule before sending through the ESP. Primary metric is unique clickers divided by delivered emails per arm. Inspect complaint and unsubscribe rates as guardrails. Record both numerators and denominators, dates, exclusions, uncertainty and decision in Observed outcome. Mark inconclusive results as such. A before/after chart alone cannot establish lift.

## Data flow and operating limits

- React and TypeScript run in a Vite bundle on Vercel. Supabase Auth issues magic-link sessions. PostgreSQL enforces account ownership using RLS. A version stores visible edits, selected filters, audience rows, plans, reports and DNS findings. It excludes provider credentials and raw upload files. The 2.8 MB browser limit is lower than the 3 MB SQL limit. Delete removes a version from the active table. The working copy remains until replaced or refreshed. A login change resets the working copy. Save before signing out.
- Save records are private to the signed-in user under app policies. Database administrators retain operational access. Use only authorized, pseudonymous test data. Existing browser activity and review counters may persist on shared devices. Cloud events and saved versions have no automatic expiry. Define retention, account erasure and incident handling before accepting real customer data.
- Vercel validates Supabase tokens for generation and Brevo. The selected model receives the brief or summary. Use fictional content only for the Gemini pilot. Imported rows are blocked for Gemini in the applicable UI. The API cannot independently prove content is fictional. Review all outputs. OpenAI and Cloudflare remain optional.
- Public DNS goes to Cloudflare with Google fallback. DNS findings cannot prove inbox placement. A selector change starts a new comparison. Saved checks include public record text.
- No third-party keys belong in Git, exported Postman environments, screenshots or chat. A Brevo key may carry broader account permissions than InboxIQ uses. Use an isolated test account, restrict access where supported and revoke the key after testing.

## Provider activation

### Brevo

Run `node InboxIQ-Brevo-Setup.mjs` on the same computer as Chrome with Node 22 or 24 and npm. The helper installs the pinned official CLI under your home directory, starts browser login and creates a private app for the signed-in organization. It replaces the default scopes with only `campaigns.email:read` before any consent step, uploads the configuration, checks the result and opens the official credential display prompt. Keep the terminal private. Existing API keys are unchanged. The CLI retains its own local login. Reruns reuse the saved registration marker.

Set BREVO_CLIENT_ID and BREVO_CLIENT_SECRET in the Vercel production environment, with the secret marked sensitive. Redeploy. The exact redirect is https://inboxiq-v2.vercel.app/api/brevo. Never use a VITE_ prefix for client secrets. Sign in to InboxIQ and choose Campaigns → Brevo → Connect with Brevo. Check the permission on the consent screen before approving. Compare the result to a known sent campaign or confirm an empty account returns zero rows.

The one-time private flow uses a popup, an account-bound five-minute state check in an HttpOnly cookie, and server-side code exchange. It rejects additional or missing scopes and discards tokens after the report. Each import requires a new authorization flow. No background sync, refresh-token storage, sending or external customer installation is enabled. Removing a displayed report does not remove saved workspace copies or revoke consent in Brevo. The next step for outside customers is a separate public PKCE app and provider review.

### Google Postmaster Tools v2

1. In [Postmaster Tools](https://postmaster.google.com/) add a sending domain you control. Add the exact verification TXT or CNAME issued by Google without replacing existing SPF, DMARC or DKIM records. Verify ownership or obtain access from the verified owner.
2. Enable the Gmail Postmaster Tools API in the relevant Google Cloud project. Configure the OAuth audience and consent screen. Add the authorized Google account as a test user if required. Create a Web application client with JavaScript origin `https://inboxiq-v2.vercel.app`. Use the public client ID as Vercel production variable `VITE_GOOGLE_CLIENT_ID` and rebuild. No client secret is used by this browser flow.
3. Open Delivery → Google Postmaster Tools, enter the verified domain, load Google sign-in and authorize read-only traffic access. The browser queries Google's v2 domainStats endpoint for the previous 14 complete UTC dates. The access token is used in memory. Review spam and SPF, DKIM and DMARC rates against the Google UI. Check consent cancellation, 403, no data, missing days and pagination. The internal review flags are 0.1% and 0.3% spam. Low volume can suppress results and data may lag. No estimate is substituted.
4. Before wider distribution review Google app verification, privacy policy and consent obligations. The Postmaster pilot has no background refresh token store.

[Google verification](https://support.google.com/mail/answer/9981691) · [Query contract](https://developers.google.com/workspace/gmail/postmaster/reference/rest/v2/domains.domainStats/query) · [Brevo reference](https://developers.brevo.com/reference/get-email-campaigns)

## Release and rollback

Run npm ci, npm test, npm run build and browser_test.py with Python Playwright and CHROME set. On a fresh Supabase project apply setup.sql then workspaces.sql once. Use test-workspaces.sql to validate identities in a rolled-back transaction. On deployed environments review migration history before applying anything. Never replay initial setup on production.

Run `newman run InboxIQ-Smoke.postman_collection.json` for credential-free checks. An unsigned AI call can return 503 outside the enabled region. A 204 capability response alone cannot validate inference. Keep the separate authenticated generation collection in a private staging environment. Never run paid model requests without budget authorization.

Release gates include desktop and mobile flows, cross-user isolation, explicit save and delete, no one-time credential persistence, failed provider behavior and signed-in checks. Keep the V1 Pages site and V2 deployment independent. If regressions occur restore the previous Vercel deployment and retain the additive SQL schema. If isolation fails revoke app grants immediately, investigate access and follow incident response before restoring service. Review Supabase's leaked-password protection warning before adding password login.

## Verification log · 26 December 2026

- Vercel production deployment dpl_6nME5pYDzmUfWUUNn2kN95EzpkMU reached READY. V1 remained separate.
- 27 automated checks passed locally. TypeScript and Vite built successfully with non-blocking library directive warnings. Playwright passed at 1440 px and 390 px.
- Two synthetic database users passed read, insert, immutable version, deletion, aggregate isolation and anonymous denial checks in a rolled-back transaction. Performance advisor reported no issues. Security advisor flagged disabled leaked-password protection.
- In signed-in production Chrome a fictional draft was saved, recovered after reload with exact text and removed. The list returned to zero. Imported CSV round-trip verification was automated locally.
- The first Newman run reached the old build during rollout. After the release became ready, all 16 assertions across six production requests passed. Root returned 200, provider HEAD 204, both unsupported GETs 405 and both anonymous POSTs 401. No valid provider key or paid generation was used in the smoke run.
- Brevo field mapping and Google response parsing were tested using fixtures. Real provider acceptance and scheduled monitoring remain open.

## Customer integrations roadmap · 26 December update

Available now — Delivery includes an independent interactive 14-day fictional Postmaster example. It is never passed to AI, saved as provider evidence or used to rank actual campaigns. Campaigns and Audience support matching custom CSV headers to the template fields. Template-compatible files import directly. Other exports require manual confirmation. Files need compatible values and units. Unmapped fields are discarded and there is no write-back. Use anonymous data for the pilot.

### Next release · one ESP and one CRM

Prioritize Brevo campaign reporting and HubSpot lifecycle reporting. The goal is for a customer to authorize their own account and reach a trustworthy first report. Track time to first reconciled report and the fraction of connections that reach one within 24 hours. Separate connection failures, no data, missing permissions and incomplete imports. Do not log tokens or customer content.

1. Add an Integrations page with available, connected, action required and disconnected states. Show permissions, external account label, last successful import and data freshness. Offer manual refresh first.
2. Establish workspace memberships and roles before sharing data with teams. Bind each authorization to a user and workspace, verify membership again on callback, use one-time state and provider-supported PKCE, and keep refresh credentials in a server-only encrypted store. Existing user-owned snapshots are independent of team access.
3. Build separate provider adapters using minimal read permissions. Request Brevo public app review for external installs. Use HubSpot OAuth for multiple customer accounts. Start with counts by CRM lifecycle stage. Avoid persisting personal contact details. Keep campaign, contact and deal metrics separate until a valid join and attribution model exist.
4. Deduplicate by workspace, connection, object type and external ID. Preserve provider definitions, source dates and currencies. Handle pagination, revoked access, rate limits, retries and stale reads. Show the last successful result with its timestamp on failure. On disconnect stop future jobs, revoke where supported, and offer a separate confirmed data purge.
5. Validate two independent accounts, including overlapping external IDs, denied scopes, duplicate deliveries, expired credentials, partial sync and an empty account. Reconcile one real authorized report per provider. Require privacy and retention review and a supported production hosting plan before a commercial launch.

### Later releases

- Segment builder with nested conditions, suppression precedence, explainable exclusions and audience preview. A first example is opted-in customers with an order in 90 days and no click in 30 days.
- Conversion templates for onboarding, first purchase and win-back. Each includes a hypothesis, CTA, eligible segment, goal, attribution window and guardrail. Measure observed results against a holdout.
- Workflow drafts with a trigger, conditions, delay, action preview, run history and dry run. Keep sending disabled until a separate permission grant, explicit approval, send-time consent checks, deduplication, frequency caps and an emergency stop are tested.

[Brevo authorization](https://developers.brevo.com/docs/authentication-schemes) · [HubSpot authorization](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/overview)

## HubSpot single-account pilot and Brevo OAuth plan

Audience → HubSpot accepts a temporary input of a dedicated service key with crm.objects.contacts.read only. The authenticated server requests total, lead and customer counts with three CRM searches requesting only the object ID for at most one result per query. It drops those records and returns counts. No key is stored by the app. Saved reports include counts and timestamps. Counts are independent of the audience import, may lag CRM changes and must never be interpreted as consent. Revoke the service key in HubSpot after testing. No external customer installation is supported by this pilot.

For Brevo keep existing account keys unchanged. Register a separate OAuth app for development with the minimum campaign reporting permissions. Validate read permissions against a dedicated account before public review. Use an authorization code with PKCE, a fixed callback, one-time session-bound state, server-side token protection, tenant checks on every refresh, an explicit disconnect action and revocation tests. Verify that the granted permissions exclude sends and contact writes before onboarding customers.

## Customer workspaces and Integration Marketplace · 27 December 2026

### Getting started

Sign in under Workspace settings. Open Workspaces, enter a customer name and select Create workspace. The new entry is selected in the list. Choose Switch workspace and confirm. The working copy starts with fictional examples. Use Saved versions to load a saved report. To change customers, save any edits first. Reload and sign-in start in Personal.

For teammates, each person signs in separately and shares the account ID displayed in Workspaces privately with the owner. In the intended customer workspace, the owner enters that ID and selects a role. Check the workspace identifier and recipient before granting access. Access includes existing versions. No email is sent. A member can refresh access or reload to see the new workspace.

| Action | Owner | Editor | Viewer |
| --- | --- | --- | --- |
| Open or export shared versions | Yes | Yes | Yes |
| Explore reports using own credentials | Yes | Yes | Yes |
| Save a new shared version | Yes | Yes | No |
| Delete a version or manage membership | Yes | No | No |
| Leave the workspace | Delete workspace only | Yes | Yes |

The pilot allows ten owned workspaces and ten immutable versions per workspace, plus the existing personal versions. Team versions include the visible report, draft and imported data when a user confirms sharing. Personal versions remain separate. Shared saves do not contain provider keys or tokens. Activity sharing stays personal. Workspace switching remounts the working copy and clears pending provider inputs. Access rules apply on each database request. Open tabs refresh access on focus and once per minute in a shared workspace. Revocation cannot recall downloaded files, exports or data already viewed. Use synthetic or explicitly authorized data.

### Marketplace

Open Integrations and search or filter by Email, CRM or Delivery. Brevo launches a private, read-only authorization flow for each report. HubSpot accepts a one-request service key. Google shows a fictional demo until configured. DNS runs public lookups. Campaign and audience CSV imports support manual column mapping. A report in the working copy can be historical. It does not imply a persistent connection. For optional owner-managed daily snapshots and public app registration see [OAUTH.md](OAUTH.md). Sending remains disabled.

### Deployment and validation

After setup.sql and workspaces.sql, apply supabase/teams.sql and supabase/team-index.sql once on a fresh installation. Existing installations keep the personal tables. Team membership is enforced by PostgreSQL row policies and a composite owner reference. Test with supabase/test-teams.sql in a rollback transaction. Provider requests with a workspace ID check membership using the signed-in user's token. The Brevo proof includes the workspace. One-time credentials remain per request.

Use npm test, npm run build and browser_test.py. To run team_browser_test.py separately, build with VITE_SUPABASE_URL=https://fixture.supabase.co and VITE_SUPABASE_ANON_KEY=fake. This test intercepts all network traffic and covers creating a workspace, switching, saving and restoring a draft, opening a provider and returning to a clean personal copy. Rebuild with real project settings before publishing. For rollback restore the prior V2 build and retain the additive database tables. Avoid dropping customer data.
