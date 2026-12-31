# InboxIQ · Lead capture and data quality
## Product brief
An agency analyst needs to explain why accepted submissions exceed workflow enrollments. The first release supports one location, form and workflow per import. Measure median time to a correct explanation against native reporting using equivalent synthetic cases with five operators. Target under five minutes and 30% faster without lower accuracy. These are targets. No customer outcomes have been measured.

## Customer journey
Open /client?preview=1&tool=capture, try the 100-event dataset, then open Data quality. Review missing evidence, open checks and compare event IDs with authorized source logs. Change the waiting period to 24 hours and verify that 15 unresolved handoffs move to pending. Clear the report before leaving a shared device.

## Data contract
Use Download example. Start from the accepted submission ledger and left join outcomes using a stable event ID within the same tenant, location, form and workflow. Never join by email or assume that a missing CRM record means no form submission. Use unknown when evidence is missing. Upload only pseudonymous values. The CSV cannot detect events omitted from the ledger or verify the truth of supplied outcomes.

Each row is one event. The exact header is location_id,form_id,workflow_id,event_id,accepted_at,crm,eligibility,enrollment,utm_source. UTC timestamps end in Z. CRM is new, updated or unknown. Eligibility is eligible, excluded or unknown. Enrollment is yes, no or unknown. Source is optional. Identical repeats collapse and conflicting IDs block import. One eligible event expects one enrollment. The first unresolved stage wins. Excluded with enrollment is a separate rule conflict. Missing source overlaps other counts. CRM coverage is known CRM outcomes divided by accepted events. Enrollment rate uses only known eligible events. Zero denominators are undefined.

## Implementation and privacy
Client.tsx maps capture and quality to adjacent client views. Diagnostics.tsx shares state only within these views. reconcile.js parses CSV with Papa Parse and evaluates a single snapshot in linear time. No new persistence, telemetry, API, mail, background job or external AI call. Only totals are passed to the optional browser LanguageModel after a button click. Unsupported devices retain deterministic checks. Output is advisory. Existing workspace report refreshes are independent.

Supabase metadata review found RLS enabled on 5 public, 9 iq_jobs and 2 iq_support tables. Policy effectiveness was not penetration tested. No schema migration is needed.

## HighLevel feasibility
Trial settings showed Private Integrations with a creation button. No token issued or connected. [Form submissions](https://marketplace.gohighlevel.com/docs/ghl/forms/get-forms-submissions/) require forms.readonly. [Workflow list](https://marketplace.gohighlevel.com/docs/ghl/workflows/get-workflow/) alone cannot establish event-level enrollment. Validate a durable per-event join and access to enrollment evidence in an isolated account before offering native sync. Keep customer OAuth separate from a private pilot. Never enter tokens in CSV.

## Release checks
Run npm test and npm run build. Use the preview link on narrow and wide screens. Check menu, report switching, consent, clear, bad file, duplicate event, pending status and back navigation. Revert the diagnostics commit to roll back. No data migration is involved.
