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
export function briefMetrics(rows) {
  const { campaigns, rank, ctr, delivered, crm } = customerReport(rows);
  const count = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : null);
  return Object.fromEntries(
    Object.entries({
      campaigns: campaigns.length || null,
      delivered: count(delivered),
      campaignsWithClicksMeasured: rank.length || null,
      clickPercent: ctr == null ? null : Number(ctr.toFixed(2)),
      contacts: count(crm?.all),
      leads: count(crm?.lead),
      customers: count(crm?.customer),
    }).filter(([, v]) => v !== null),
  );
}
export function dueSources(rows, now) {
  return rows.filter(
    (r) =>
      ["brevo", "hubspot"].includes(r.provider) &&
      !r.running &&
      !r.issue &&
      (!r.updated || now - Date.parse(r.updated) >= 300000),
  );
}
export const toolView = (i) =>
  i === 5
    ? 2
    : i === 6
      ? 0
      : i === 0
        ? 1
        : [1, 2, 3, 4, 7, 9, 10, 11, 12, 13, 14].includes(i)
          ? i + 3
          : 0;
export function signals(rows) {
  const { campaigns, rank, ctr, crm, gap, delivered } = customerReport(rows);
  const total = (k) =>
    campaigns.length &&
    campaigns.every((c) => Number.isSafeInteger(c[k]) && c[k] >= 0)
      ? campaigns.reduce((a, c) => a + c[k], 0)
      : null;
  const fmt = (n) =>
    n == null ? "—" : n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const pct = (n, d) =>
    n != null && d > 0 && n <= d ? fmt((100 * n) / d) + "%" : "—";
  const lead = crm?.lead,
    customers = crm?.customer;
  const audience = crm
    ? [
        ["Contacts", fmt(crm.all)],
        ["Leads", fmt(lead)],
        ["Customers", fmt(customers)],
        ["Customer share", pct(customers, crm.all)],
      ]
    : [];
  const engagement = campaigns.length
    ? [
        ["Delivered", fmt(delivered)],
        ["Click rate", ctr == null ? "—" : fmt(ctr) + "%"],
        ["Unique clicks per send, summed", fmt(total("uniqueClicks"))],
        ["Unsubscribes", fmt(total("unsubscriptions"))],
      ]
    : [];
  const health = campaigns.length
    ? [
        ["Delivery", pct(delivered, total("sent"))],
        ["Hard bounces", fmt(total("hardBounces"))],
        ["Soft bounces", fmt(total("softBounces"))],
        ["Complaints", fmt(total("complaints"))],
      ]
    : [];
  const test = gap
    ? "Test a clearer primary link in “" +
      gap.name +
      "”. Matching the weighted average of " +
      fmt(ctr) +
      "% would mean about " +
      fmt(gap.miss) +
      " additional clicks. This is a comparison, not a forecast."
    : rank.length
      ? "Use “" +
        rank[0].name +
        "” as a control. Change only the call to action and compare unique clicks per delivery."
      : "Connect Brevo with measured clicks and deliveries to identify a test.";
  const plan =
    lead > 0
      ? "Plan a welcome series for opted-in leads. HubSpot counts " +
        fmt(lead) +
        " leads. Confirm eligibility before selecting recipients."
      : customers > 0
        ? "Plan a feedback journey for consenting customers. HubSpot reports " +
          fmt(customers) +
          " customers."
        : "Connect HubSpot with lifecycle data to size a journey.";
  return { audience, engagement, health, test, plan };
}
