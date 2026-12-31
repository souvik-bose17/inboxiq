# InboxIQ release verification

Run from v2 on Node 24. Use npm ci, npm test and npm run build. Then run
`node prepare-release.mjs ../iq-release` with an unused output directory.
Upload that directory as the Vercel project root. The release script removes TypeScript annotations from the five handlers after type-checking and translates the Vercel duration rule to api/sync.js. It excludes local credentials. The existing daily schedule remains 02:00 UTC. Inspect the deployment log and confirm both the app and API response types before sharing the URL.

## API checks

- InboxIQ-Smoke.postman_collection.json contains eleven credential-free requests, including the web app. The sync rejection checks use unsigned POST and PUT. Never submit an authenticated worker GET for QA.
- contracts.test.mjs reads the ten API cases and checks their expected statuses, caching and response shape directly against the handlers. This covers handler logic independently of transport or Postman execution.
- InboxIQ.postman_collection.json is the separate staging suite. Set baseUrl to an authorized staging origin, provider to a configured model and accessToken to a short-lived staging user token in a private Postman environment. Do not export the token. Draft and growth cases consume provider quota.
- Check sign-in, open Measurement and expand My product activity. Check eight UTC buckets. In a second account confirm no first-account activity is visible.
- Run the fictional attribution example. Expect two orders, ₹1,400 in total, ₹900 attributed, ₹500 unmatched and ₹700 average order value. Switching to first click moves ₹900 from Offer to Welcome.
- Verify that disabled or absent CRM authorization never loads profiles. With a consented test account compare two previews. Clear the preview and confirm there is no lifecycle table.
- Compare saved workflows with overlapping and disjoint samples. Check both manual and import-triggered review plans. Do not send.
- If production fails, restore the last known good deployment. The additive activity function can remain without a consuming UI.
