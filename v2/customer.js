export function customerReport(items) {
  const brevo = items.find((x) => x.provider === "brevo"),
    hubspot = items.find((x) => x.provider === "hubspot");
  const campaigns = brevo?.report?.campaigns || [];
  const valid = campaigns.filter(
    (c) =>
      c.delivered > 0 &&
      Number.isFinite(c.uniqueClicks) &&
      c.uniqueClicks >= 0 &&
      c.uniqueClicks <= c.delivered,
  );
  const sum = (rows, k) => rows.reduce((a, c) => a + c[k], 0);
  const delivered =
    campaigns.length && campaigns.every((x) => Number.isFinite(x.delivered))
      ? sum(campaigns, "delivered")
      : null;
  const ctr = valid.length
    ? (100 * sum(valid, "uniqueClicks")) / sum(valid, "delivered")
    : null;
  const rank = valid
    .map((c) => ({ ...c, rate: (100 * c.uniqueClicks) / c.delivered }))
    .sort((a, b) => b.rate - a.rate);
  const gap = rank
    .map((c) => ({
      ...c,
      miss: Math.round((ctr * c.delivered) / 100 - c.uniqueClicks),
    }))
    .sort((a, b) => b.miss - a.miss)[0];
  return {
    brevo,
    hubspot,
    campaigns,
    rank,
    delivered,
    ctr,
    gap: gap?.miss > 0 ? gap : null,
    crm: hubspot?.report,
  };
}
export function customerRoute(path, hash, pending, now) {
  return (
    /^\/client\/?$/.test(path) ||
    (path === "/" &&
      /access_token=|error_description=/.test(hash) &&
      pending > now &&
      pending <= now + 3600000)
  );
}
