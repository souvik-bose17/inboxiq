export const goals = {
  revenue: "Revenue",
  clicks: "Clicks",
  conversions: "Conversions",
};
export const stages = [
  "New",
  "Accepted",
  "In progress",
  "Completed",
  "Dismissed",
];
export function opportunities(rows, metric) {
  const valid = rows.filter(
    (x) =>
      x.status !== "Draft" &&
      Number.isFinite(x.delivered) &&
      x.delivered > 0 &&
      Number.isFinite(x[metric]) &&
      x[metric] >= 0,
  );
  const sorted = valid
    .map((x) => ({ x, rate: x[metric] / x.delivered }))
    .sort((a, b) => a.rate - b.rate);
  const n = sorted.length - 1;
  return sorted
    .map(({ x, rate }, i) => {
      const at = (j) => sorted[j >= i ? j + 1 : j].rate;
      const peer =
        n > 0
          ? (at(Math.floor((n - 1) / 2)) + at(Math.floor(n / 2))) / 2
          : null;
      const raw =
        peer == null ? null : Math.max(0, peer * x.delivered - x[metric]);
      const gap =
        raw === null
          ? null
          : metric === "revenue"
            ? Math.round(raw * 100) / 100
            : Math.round(raw);
      const risk =
        (x.sent > 0 && x.bounces != null && x.bounces / x.sent >= 0.03) ||
        (x.unsubscribes != null && x.unsubscribes / x.delivered >= 0.005);
      const step = risk
        ? "Review bounce and unsubscribe rates before planning a test."
        : metric === "clicks"
          ? "Test moving the same call to action above the first paragraph."
          : metric === "conversions"
            ? "Test a direct product link against the current landing page."
            : "Test a single featured offer against the current product selection.";
      return { x, key: "campaign-" + x.id, peer, rate, gap, risk, step };
    })
    .sort(
      (a, b) => (b.gap || 0) - (a.gap || 0) || b.x.delivered - a.x.delivered,
    );
}
export function brief(item, goal) {
  return JSON.stringify({
    goal: goals[goal],
    delivered: item.x.delivered,
    observed: item.x[goal],
    per1000: +(1000 * item.rate).toFixed(3),
    medianOtherPer1000:
      item.peer == null ? null : +(1000 * item.peer).toFixed(3),
    scenarioGap: item.gap,
    reviewFirst: item.risk,
    proposal: item.step,
  });
}
