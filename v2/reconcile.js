import Papa from "papaparse";
const header =
  "location_id,form_id,workflow_id,event_id,accepted_at,crm,eligibility,enrollment,utm_source";
export function example(now = Date.now()) {
  return [
    header,
    ...Array.from({ length: 100 }, (_, i) =>
      [
        "demo",
        "offer",
        "welcome",
        "evt" + (i + 1),
        new Date(now - 7200000 - i * 60000).toISOString(),
        i < 75 ? "new" : i < 95 ? "updated" : "unknown",
        i < 80 ? "eligible" : i < 95 ? "excluded" : "unknown",
        i < 70 ? "yes" : i < 80 ? "no" : "unknown",
        i % 6 ? "newsletter" : "",
      ].join(","),
    ),
  ].join("\n");
}
export function reconcile(csv, now = Date.now(), wait = 60) {
  if (![15, 60, 1440].includes(wait))
    throw Error("Choose a valid processing window.");
  if (csv.length > 2000000) throw Error("Use a CSV under 2 MB.");
  const { data, errors } = Papa.parse(csv, {
    delimiter: ",",
    skipEmptyLines: "greedy",
  });
  if (
    errors.length ||
    data.length < 2 ||
    data[0].map((s) => s.trim()).join(",") !== header
  )
    throw Error(
      "Use the sample columns in order with at least one event. Aggregate counts cannot be matched.",
    );
  const seen = new Map(),
    issues = [],
    counts = {
      accepted: 0,
      created: 0,
      updated: 0,
      eligible: 0,
      excluded: 0,
      enrolled: 0,
      pending: 0,
      missingCRM: 0,
      missingEligibility: 0,
      missingWorkflow: 0,
      conflict: 0,
      missingSource: 0,
      retries: 0,
    };
  let scope = "",
    first = Infinity,
    last = 0;
  data.slice(1).forEach((fields, i) => {
    const row = fields.map((s) => s.trim()),
      [location, form, workflow, id, at, crm, eligibility, enrollment, utm] =
        row;
    const fail = (msg) => {
      throw Error("Record " + (i + 1) + " — " + msg);
    };
    if (
      row.length !== 9 ||
      !row.slice(0, 4).every((v) => /^[\w.-]{1,80}$/.test(v))
    )
      fail("Use all nine fields and opaque IDs.");
    const key = JSON.stringify([location, form, workflow]);
    if (scope && scope !== key)
      fail("Use one location, form and workflow per report.");
    scope = key;
    const time = Date.parse(at);
    if (
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(at) ||
      !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 19) !== at.slice(0, 19) ||
      time > now
    )
      fail("Use a valid UTC timestamp ending in Z, no later than now.");
    if (
      !["new", "updated", "unknown"].includes(crm) ||
      !["eligible", "excluded", "unknown"].includes(eligibility) ||
      !["yes", "no", "unknown"].includes(enrollment)
    )
      fail("Check CRM, eligibility and enrollment values against the guide.");
    if (seen.has(id)) {
      if (seen.get(id) !== JSON.stringify(row))
        fail(
          "Conflicting event ID. Resolve the two outcomes before importing.",
        );
      counts.retries++;
      return;
    }
    seen.set(id, JSON.stringify(row));
    first = Math.min(first, time);
    last = Math.max(last, time);
    counts.accepted++;
    if (!utm) counts.missingSource++;
    const issue = (type) => {
      counts[type]++;
      issues.push({ id, type });
    };
    const gap = (type) => issue(now - time < wait * 60000 ? "pending" : type);
    if (crm === "unknown") return gap("missingCRM");
    counts[crm === "new" ? "created" : "updated"]++;
    if (eligibility === "unknown") return gap("missingEligibility");
    if (eligibility === "excluded") {
      counts.excluded++;
      if (enrollment === "yes") issue("conflict");
      return;
    }
    counts.eligible++;
    if (enrollment === "yes") counts.enrolled++;
    else gap("missingWorkflow");
  });
  return { counts, issues, first, last, scope: JSON.parse(scope), now, wait };
}
export const checks = {
  conflict: [
    "Excluded but enrolled",
    "Verify eligibility history and enrollment timestamps before taking any action.",
  ],
  missingCRM: [
    "CRM outcome unknown",
    "Compare acceptance IDs with CRM import logs and mapping.",
  ],
  missingEligibility: [
    "Eligibility unknown",
    "Check eligibility rules and permission evidence. Never assume consent.",
  ],
  missingWorkflow: [
    "Enrollment unresolved",
    "Check trigger filters, re-entry rules and workflow history.",
  ],
  pending: ["Processing window open", "Re-export after the waiting period."],
};
