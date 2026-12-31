# InboxIQ | From campaign analysis to a review workflow

**Product owner** Souvik Bose · [Pilot](https://inboxiq-v2.vercel.app/) · [Source](https://github.com/souvik-bose17/inboxiq/tree/feature/inboxiq-v2/v2)

## The decision

An email marketer has click data in an ESP, lead counts in a CRM and an editorial calendar elsewhere. Which campaign should change next, and how will the team know the change worked? InboxIQ puts the evidence, draft and success metric in one workspace. The first release ends at human review. This keeps a weak hypothesis or stale audience from triggering a real campaign.

The target persona and time-saving hypothesis still need customer validation. This is an individual pilot. No customer adoption, revenue uplift or retention claim is implied.

## Five-minute demonstration

1. Start on Dashboard. Identify the source and last successful refresh. An empty Brevo report means there are no sent campaigns in the result. HubSpot totals do not identify subscribers.
2. Select Sample campaigns and open Cold brew guide. Compare clicks per delivery with another campaign. Record a hypothesis that one prominent product link increases clicks.
3. Open Studio and revise the call to action. In Journeys add a heading and paragraph, reorder them and check mobile preview. Export an HTML draft after adding an HTTPS destination.
4. Build an automation for active, recently engaged profiles with no recent orders. Validate the excluded count with a suppressed test profile. Unknown marketing permission cannot establish consent.
5. In Measurement compare first and last click on the same example order. Revenue changes credit between campaigns without creating another order. Compare 100/1000 against 150/1000 using independent fictional groups. Define the endpoint before running a real experiment.

## How I would measure success

| Decision | Metric | Check |
|---|---|---|
| Is setup usable? | New workspaces reaching their first successful report or valid import within 24 hours / new workspaces | Separate pilot accounts and demos |
| Does the product help marketers act? | Weekly workspaces that review a draft and record an experiment / weekly active workspaces | Count a workspace once |
| Is sync reliable? | Successful eligible refreshes / attempted refreshes | Count interrupted leases separately |
| Are permissions enforced? | Suppressed IDs in eligible outputs | Stop rollout above zero |

These are proposed measures. Existing usage logs alone cannot establish the full funnel. Validate with five moderated sessions using fictional data, record time to first reviewed draft and compare against each participant’s usual process.

## Tradeoffs and release evidence

Read-only OAuth limits accidental edits. Aggregate totals reduce data exposure but prevent contact-level attribution. The optional owner-authorized HubSpot preview uses temporary IDs, so it deliberately cannot join to a consent ledger. CSV attribution needs stable pseudonymous IDs and unique order references. Click credit does not prove incremental revenue.

On December 27, 2026 both connected accounts refreshed in the signed-in production UI. Brevo and the HubSpot developer test account showed new healthy timestamps. The test did not retrieve individual contacts. Desktop and mobile fixtures cover workflow eligibility, draft export, attribution and statistics. Google verification, an external website installation and an unattended review cycle require separate evidence.

## Release gates

Keep delivery disabled. For a new workspace deployment, install and verify the migration described in [the runbook](OPERATIONS.md). Before any sending pilot, require provider-specific unsubscribe handling, a final permission check at dispatch, idempotency, rate controls and an emergency stop. Validate against a test provider account first.

## December 28 release | Turn a click gap into a test

**Scope.** InboxIQ is an email marketing intelligence and planning pilot. A marketer can compare campaign results, choose a target, draft a controlled experiment and review a segment. No message is sent. The primary decision is which single change to test next.

**Problem hypothesis.** Teams can mistake a high click rate on a small campaign for a repeatable growth strategy. The connected view now pairs the highest reported Brevo click rate with its denominator. The sample and import views let the marketer choose an explicit CTR target. For 10,000 deliveries and 230 clicks, a 3% target requires 70 more clicks at fixed volume. This is a scenario, not a forecast. A weekly summary is a separate window. The AI planner shows the aggregate evidence and goal before an optional model request. A reviewer should reject causal claims and invented gains.

**Decision workflow.** From Dashboard choose Sample campaigns, set a target, and open Plan an experiment. In Automations compare the preview with another saved segment before reviewing the draft. On Audience an authorized owner can compare HubSpot lifecycle counts between two on-demand previews. The preview is limited to 200 records and clears on leaving. Changes in sample mix cannot establish individual movement. The CRM view never implies marketing consent.

**Measurement.** Load the fictional CSV in Measurement. Compare first and last click within seven days. Total sales stay at ₹1,400 while ₹900 changes campaign credit. The second ₹500 order remains unmatched. Average order value is ₹700. Import only pseudonymous click and order records. Analysis recalculates locally when data or model settings change. No background website collection is needed. For causal measurement, predefine unique clickers per delivered email, randomize independent eligible groups and check unsubscribe and complaint rates before recommending rollout.

**Product learning.** The personal SQL dashboard shows eight rolling seven-day windows ending today UTC, plus feature usage for 28 days. Counts reflect opt-in activity only. Generations and copy actions are separate totals. Neither establishes activation or incremental revenue. The cohort and day-seven SQL in supabase/analysis.sql is for authorized aggregate analysis. The personal dashboard cannot infer product-wide retention. Test whether five marketers can identify the source, explain attribution and propose one experiment without guidance. Record completion, time and misinterpretations. These are planned tests, with no adoption or revenue claims.

**Release evidence.** See [QA procedure](RELEASE-QA.md). The review queue has been deployed. The first monitored DNS result recorded an unavailable lookup. Keep domain work separate from validating the growth workflow. A live staging-model collection run, user validation and an independent customer onboarding test remain separate evidence requirements.
