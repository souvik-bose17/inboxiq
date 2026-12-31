// InboxIQ's configuration rubric, independent of provider and campaign metrics.
export function health(items) {
  const rows = ["SPF", "DKIM", "DMARC"].map((k, i) => {
    const item = items.find((x) => x.k === k);
    const max = [30, 35, 35][i];
    const points =
      { ok: max, bad: 0, warn: Math.floor(max / 2) }[item?.s] ?? null;
    return { ...item, k, max, points };
  });
  const total = rows.some((x) => x.points === null)
    ? null
    : rows.reduce((n, x) => n + x.points, 0);
  const next = ["bad", "unknown", "warn"]
    .map((s) => rows.find((x) => x.s === s))
    .find(Boolean);
  return { rows, total, next };
}
