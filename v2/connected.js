import Papa from "papaparse";
import { customerReport } from "./customer.js";
export function dated(rows) {
  const months = new Map();
  for (const r of rows) {
    if (!r.sentAt || !Number.isFinite(Date.parse(r.sentAt))) continue;
    const key = new Date(r.sentAt).toISOString().slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(r);
  }
  return [...months]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, campaigns]) => {
      const { ctr, delivered, rank } = customerReport([
        { provider: "brevo", report: { campaigns } },
      ]);
      return {
        month,
        ctr,
        delivered,
        count: campaigns.length,
        measured: rank.length,
      };
    });
}
export function linkedOrders(raw, campaigns, days = 7, first = false) {
  const parsed = Papa.parse(raw.trim(), { header: true, skipEmptyLines: true });
  if (
    ![1, 7, 30].includes(days) ||
    raw.length > 3000000 ||
    parsed.errors.length ||
    parsed.meta.fields?.join(",") !== "user,event,time,campaign,order,inr" ||
    !parsed.data.length ||
    parsed.data.length > 10000
  )
    throw Error("Invalid event file");
  const known = new Map(
    campaigns.filter((c) => c.id != null).map((c) => [String(c.id), c]),
  );
  const clicks = new Map(),
    orders = new Set(),
    byId = new Map();
  let total = 0,
    linked = 0,
    matched = 0;
  const events = parsed.data
    .map((r) => ({ ...r, ms: Date.parse(r.time) }))
    .sort((a, b) => a.ms - b.ms);
  for (const r of events) {
    if (
      !/^[\w-]{1,64}$/.test(r.user) ||
      !Number.isFinite(r.ms) ||
      !/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(r.time)
    )
      throw Error("Invalid user or time");
    const path = clicks.get(r.user) || [];
    if (r.event === "click" && r.campaign.trim()) {
      path.push(r);
      clicks.set(r.user, path);
      continue;
    }
    const id = r.order.trim();
    if (
      r.event !== "purchase" ||
      !id ||
      orders.has(id) ||
      !/^\d{1,9}(\.\d{1,2})?$/.test(r.inr)
    )
      throw Error("Invalid or duplicate order");
    orders.add(id);
    const cents = Math.round(Number(r.inr) * 100);
    total += cents;
    const click = path
      .filter((c) => c.ms < r.ms && r.ms - c.ms <= days * 86400000)
      .at(first ? 0 : -1);
    const source = known.get(click?.campaign);
    if (!source || Date.parse(source.sentAt) > click.ms) continue;
    const row = byId.get(click.campaign) || {
      id: click.campaign,
      name: source.name,
      sales: 0,
      cents: 0,
    };
    row.sales++;
    row.cents += cents;
    byId.set(row.id, row);
    linked += cents;
    matched++;
  }
  if (!orders.size) throw Error("No purchases");
  return {
    total,
    linked,
    matched,
    orders: orders.size,
    rows: [...byId.values()],
  };
}
export function clickPlan(c, p) {
  if (
    !c ||
    !Number.isFinite(p) ||
    p <= 0 ||
    p > 100 ||
    !Number.isSafeInteger(c.delivered) ||
    c.delivered <= 0 ||
    !Number.isSafeInteger(c.uniqueClicks) ||
    c.uniqueClicks < 0 ||
    c.uniqueClicks > c.delivered
  )
    return null;
  return Math.max(
    0,
    Math.ceil((c.delivered * p) / 100 - 1e-9) - c.uniqueClicks,
  );
}
