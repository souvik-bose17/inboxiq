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

Keep delivery disabled. Before enabling background reviews, install and verify the migration described in [the runbook](OPERATIONS.md). Before any sending pilot, require provider-specific unsubscribe handling, a final permission check at dispatch, idempotency, rate controls and an emergency stop. Validate against a test provider account first.
