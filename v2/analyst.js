export const tasks = {
  diagnose: [
    "Campaign analyst",
    "Identify the biggest observable gap versus the other sends. Separate evidence from two possible explanations. Give one diagnostic check and a test.",
  ],
  strategy: [
    "Growth strategist",
    "Propose a one-week experiment based on the weekly evidence. Give a hypothesis, control, single change, primary metric, guardrail and decision rule. Avoid projections.",
  ],
  subject: [
    "Subject lines",
    "Critique the supplied subject for clarity, relevance and specificity. Offer three truthful alternatives and a one-variable test. Do not introduce offers or urgency.",
  ],
  audience: [
    "Audience opportunities",
    "Rank the observed segments by test priority. Explain the choice and suggest a different hypothesis per nonempty segment. Do not infer spend, consent or eligibility.",
  ],
  compare: [
    "Compare campaigns",
    "Compare A with B using supplied rates and denominators. Explain trade-offs and one confounder. Do not claim significance. Suggest one next experiment.",
  ],
  ask: [
    "Ask your data",
    "Answer the latest question using the supplied snapshot and previous questions only. Cite A or B and exact supporting values. If data is unavailable say what to add.",
  ],
  weekly: [
    "Weekly brief",
    "Write a concise executive memo covering period, movement versus prior week, risks, and one recommended decision. Mention gaps. Do not infer trends from absent periods.",
  ],
};
const metrics = [
  "delivered",
  "clicks",
  "opens",
  "conversions",
  "revenue",
  "unsubscribes",
];
export function summary(rows) {
  if (!rows.length) return { campaigns: 0 };
  const values = { campaigns: rows.length };
  for (const k of metrics)
    values[k] = rows.every((x) => Number.isFinite(x[k]))
      ? Math.round(rows.reduce((a, x) => a + x[k], 0) * 100) / 100
      : null;
  for (const k of metrics.slice(1))
    if (k !== "revenue")
      values[k + "PerDeliveryPct"] =
        values[k] === null
          ? null
          : +((values[k] * 100) / values.delivered).toFixed(2);
  return values;
}
export function segments(rows) {
  const counts = {
    active: 0,
    recentBuyers: 0,
    recentNonBuyers: 0,
    olderClick: 0,
    unknown: 0,
  };
  for (const x of rows)
    if (x.status === "active") {
      counts.active++;
      if (!Number.isFinite(x.last_click_days)) counts.unknown++;
      else if (x.last_click_days > 30) counts.olderClick++;
      else if (!Number.isFinite(x.orders_90d)) counts.unknown++;
      else counts[x.orders_90d > 0 ? "recentBuyers" : "recentNonBuyers"]++;
    }
  return counts;
}
export function snapshot(mode, rows, people, a, b, subject) {
  if (mode === "audience")
    return {
      activeProfiles: segments(people),
      definitions:
        "Recent click within 30 days. Buyer means orders in 90 days. Unknown means missing click recency or recent order data.",
    };
  if (mode === "subject")
    return { subject, characters: Array.from(subject).length };
  if (!a) return {};
  if (["weekly", "strategy"].includes(mode)) {
    const end = Math.max(...rows.map((x) => Date.parse(x.sent_at)));
    const week = (n) =>
      summary(
        rows.filter((x) => {
          const age = (end - Date.parse(x.sent_at)) / 86400000;
          return age >= 7 * n && age < 7 * (n + 1);
        }),
      );
    return {
      endingUTC: new Date(end).toISOString().slice(0, 10),
      latest7Days: week(0),
      prior7Days: week(1),
    };
  }
  if (mode === "diagnose")
    return {
      A: summary([a]),
      otherCampaigns: summary(rows.filter((x) => x !== a)),
    };
  return { A: summary([a]), ...(b && b !== a ? { B: summary([b]) } : {}) };
}
export function takeaway(data) {
  const a = data.A || data.latest7Days,
    b = data.B || data.otherCampaigns || data.prior7Days;
  if (data.activeProfiles) {
    const s = data.activeProfiles;
    return (
      s.recentNonBuyers +
      " active profiles clicked recently with no orders in 90 days. Check permission before planning outreach."
    );
  }
  if (data.subject != null)
    return (
      "First 35 characters · " +
      (Array.from(data.subject).slice(0, 35).join("") || "Enter a subject")
    );
  if (
    !a ||
    !b ||
    a.clicksPerDeliveryPct == null ||
    b.clicksPerDeliveryPct == null
  )
    return "A comparison needs reported clicks and deliveries on both sides.";
  const delta = +(a.clicksPerDeliveryPct - b.clicksPerDeliveryPct).toFixed(2);
  return (
    (data.latest7Days
      ? "Latest week vs previous week"
      : data.B
        ? "A vs B"
        : "A vs other campaigns") +
    " · " +
    (delta > 0 ? "+" : "") +
    delta +
    " percentage points in click rate."
  );
}
