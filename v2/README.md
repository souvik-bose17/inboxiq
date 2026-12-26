# InboxIQ V2 • review build

The goal is to help an email marketer pick one campaign to improve, inspect the evidence and log the outcome of an experiment. Campaigns cannot be sent. Requesting a sign-in link sends an authentication email. Built from Souvik Bose’s public InboxIQ source including the original engine, DNS logic and Nilgiri Leaf sample. The original live app remains separate.

## Try it

Open dist/index.html locally in Chromium. Select Cold brew guide, inspect the click gap and choose Start a new draft → Use template. In Audience select Excluded to see which records cannot enter a reactivation test. In Growth accept a test, enter an outcome and export the weekly report. Delivery can query a domain you manage. Network access is needed for DNS. An offline build cannot invoke OpenAI.

## Development and release

Use Node 24. Run `npm ci`, `npm test`, `npm run build` and `npm run dev`. The Vite dev server serves UI only. Use a separate Vercel preview project rooted in this directory for the API. Use Vite, build command npm run build, output dist. Do not change the V1 Pages source. If nested under v2, move the workflow to repository root and set defaults.run.working-directory to v2 for the job. Do not publish environment files or uploads.

1. In an isolated Supabase project review and run supabase/setup.sql once. Use the exact preview origin for sign-in links. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY with the project URL and publishable key respectively. Configure the exact deployed callback URL including the trailing slash in Supabase Auth. Never give the browser a service credential.
2. Set up at least one optional provider using the server-only settings below. Use separate test keys, check free-tier availability or budgets first, and redeploy after changes. Without credentials local templates remain available. Reservations are shared across providers and limited to ten per user and 100 overall in a rolling day. Failed generations count toward the limit.
3. Sign in with a test account via Workspace settings. Use two test accounts to verify row isolation and disable automatic registration until reviewed. Event sync is opt-in. Run supabase/analysis.sql to examine event cohorts. Copy counts can include templates. No measured uplift is implied.
4. Import InboxIQ.postman_collection.json into Postman. Use private local variables baseUrl (no trailing slash) and accessToken (temporary signed-in test token). Never export tokens. Successful generation requests consume API credit. Check 401, 400, valid draft and growth, quota and timeout behavior in staging. Review any generated copy for unsupported claims and brand fit.
5. Check permissions, quota enforcement, auth redirects, mobile navigation, DNS timeouts and rollback before any production release. Roll back by withdrawing the preview deployment. No V1 migration is required.

## Data and limitations

Campaign CSV uses the downloaded template and INR. Use unique clicks and orders, ISO dates and one row per send. Blank opens, complaints and bounces are excluded from their denominators. Type, bounces and complaints on the demo are synthetic additions. Rankings and the latest seven-day window respect campaign filters. A comparison with the previous week only includes records in view. Cross-campaign mix can distort findings. Estimates are scenarios, never measured gains.

Audience CSV requires unique pseudonymous IDs, status (active, unknown, unsubscribed or suppressed), age in days, days since last click (blank allowed), 90-day clicks and orders. Active must mean explicit current consent. Segments are rule-based, independent of campaigns. Never infer real-world consent from an engagement score. No churn model has been validated.

Files stay in memory. Imported campaign names can populate the editable brief. Only submit non-personal copy. Generation sends visible brief fields or the weekly aggregate to the endpoint and model. DNS sends public names to Cloudflare or Google and stores up to 12 checks locally. Sample decisions, local review counts and usage may persist on this device. Clear site data to erase them. Cloud activity, if enabled, includes account ID, action and time. Review retention and deletion before inviting real users.

## Evidence and outstanding work

Local verification on 26 Dec 2026 included the 32 existing baseline tests separately, 12 V2 tests, TypeScript, production bundling and Playwright at 1440 and 390 pixels. Run the browser test with Python Playwright and CHROME pointing to a Chromium executable. See browser_test.py for actual coverage. Bundling emitted non-fatal use-client directive warnings. The initial GitHub Actions runs passed. Supabase staging has been provisioned. Run supabase/verify.sql only against isolated staging as the database owner. It tests simulated authenticated and anonymous roles in a rolled-back transaction. Real mailbox sign-in, live DNS success, a paid model response and public V2 deployment still need verification.

The server route validates a nonempty text response. Field-level structured review, AI evaluation benchmarks, scheduled DNS checks, authenticated reputation data, validated churn prediction, linked subscriber events, ESP sync, automated weekly delivery, persistent team experiments, privacy review and real-user studies remain open. V1 CSV mapping and public usage and feedback have not been migrated. This is a parallel preview.

The Figma prototype includes five desktop and five mobile views plus recovery states. Lovable work remains pending. In Lovable prototype the campaign comparison flow against synthetic data and compare it to this React implementation in a separate branch. Keep evidence of the actual work before claiming either tool in a portfolio. Postman collection and Actions workflow are supplied but have not run in those services.

## Model routing

Studio and Growth request a list of configured providers with HEAD /api/generate. Configuration does not guarantee a key works. Select one provider explicitly in the dropdown before requesting a generation. POST accepts mode (draft or growth), brief and provider (gemini, cloudflare or openai), plus sampleOnly set to true for Gemini. Use a signed-in Supabase access token. The response includes provider, model and text. The app never forwards failed requests to another provider. Local templates do not require external API credentials.

- Gemini requires GEMINI_API_KEY. Default model gemini-3.5-flash-lite. Override with GEMINI_MODEL only for a compatible Interactions API model. This unpaid pilot uses Vercel's country header to limit availability to India and requires fictional-data confirmation. Imported data disables this option in the UI. Confirmation is self-attested. Do not submit proprietary or personal data. Google may use free inputs and outputs for improvement. Check eligibility, available quotas and terms in AI Studio.
- Cloudflare Workers AI requires CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN with Workers AI inference permission. Calls Gemma directly via the account API. V1 stays independent.
- OpenAI requires OPENAI_API_KEY. Optional OPENAI_MODEL defaults to gpt-5.4-mini. Do not configure paid access without budget approval.

Use Vercel Secret environment variables for keys, never VITE_ variables. Restrict test use to controlled accounts before connecting billing. The public prototype has no per-user cost ledger. Only the selected provider receives the submitted brief. No subscriber CSV is posted to the inference endpoint. The built-in personal information checks are not exhaustive. The automated provider tests use simulated network responses and do not exercise live billing or keys. The Postman provider variable defaults to gemini. Select an available provider and use sample data only.
