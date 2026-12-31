export function revenueSummary(entries) {
  let total = 0,
    attributed = 0,
    orders = 0,
    credited = 0;
  for (const [name, v] of entries) {
    total += v.cents;
    orders += v.sales;
    if (name !== "Unattributed") {
      attributed += v.cents;
      credited += v.sales;
    }
  }
  return {
    total,
    orders,
    attributed,
    credited,
    aov: orders ? Math.round(total / orders) : null,
  };
}
export function pipeline(rows, previous = {}) {
  const counts = Object.create(null);
  for (const x of rows) counts[x.stage] = (counts[x.stage] || 0) + 1;
  return [...new Set([...Object.keys(counts), ...Object.keys(previous)])]
    .map((stage) => ({
      stage,
      count: counts[stage] || 0,
      delta:
        (counts[stage] || 0) -
        (Object.hasOwn(previous, stage) ? previous[stage] : 0),
    }))
    .sort((a, b) => b.count - a.count);
}
export function targetGap(sent, goal) {
  const complete = sent.filter(
    (x) =>
      Number.isFinite(x.clicks) && x.delivered > 0 && x.clicks <= x.delivered,
  );
  const delivered = complete.reduce((a, b) => a + b.delivered, 0);
  const clicks = complete.reduce((a, b) => a + b.clicks, 0);
  if (!delivered || !Number.isFinite(goal) || goal <= 0 || goal > 100)
    return null;
  return {
    clicks,
    delivered,
    n: complete.length,
    rate: (100 * clicks) / delivered,
    gap: Math.max(0, Math.ceil((delivered * goal) / 100 - 1e-9) - clicks),
  };
}
