import Papa from "papaparse";
export type Row = Record<string, any>;
export const pct = (n: number, d: number) =>
  d > 0 ? ((100 * n) / d).toFixed(2) + "%" : "—";
export const sum = (rows: Row[], key: string) =>
  rows.reduce((n, x) => n + (x[key] ?? 0), 0);
export const ratio = (rows: Row[], key: string, base = "delivered") => {
  const subset = rows.filter((x) => x[key] != null && x[base] > 0);
  return pct(sum(subset, key), sum(subset, base));
};
export const campaignFields =
  "name,sent_at,sent,delivered,opens,clicks,conversions,revenue,unsubscribes,bounces,complaints,type";
export const audienceFields =
  "id,status,age_days,last_click_days,clicks_90d,orders_90d";
export function readCSV(text: string, audience = false) {
  const p = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transform: (v) => v.trim(),
  });
  const cols = (audience ? audienceFields : campaignFields).split(",");
  if (
    p.errors.length ||
    !p.data.length ||
    p.data.length > 10000 ||
    !cols.slice(0, audience ? 6 : 8).every((k) => p.meta.fields?.includes(k)) ||
    p.meta.fields?.some((k) => !cols.includes(k))
  )
    throw Error(
      "Use the template headers and 1–10,000 complete rows. Remove extra columns.",
    );
  let ids = new Set();
  return p.data.map((v, i): Row => {
    function fail(): never {
      throw Error(
        "Check row " + (i + 2) + " for invalid counts, dates, IDs or status.",
      );
    }
    const r: Row = {};
    for (const k of cols) {
      if (["name", "sent_at", "type", "id", "status"].includes(k)) {
        r[k] = v[k];
        continue;
      }
      if (
        !v[k] &&
        [
          "opens",
          "bounces",
          "complaints",
          "unsubscribes",
          "last_click_days",
        ].includes(k)
      ) {
        r[k] = null;
        continue;
      }
      if (
        !/^\d+(\.\d+)?$/.test(v[k]) ||
        +v[k] > 1e10 ||
        (k !== "revenue" && !Number.isInteger(+v[k]))
      )
        fail();
      r[k] = +v[k];
    }
    if (audience) {
      if (
        !/^[\w-]{1,50}$/.test(r.id) ||
        ids.has(r.id) ||
        !["active", "suppressed", "unsubscribed", "unknown"].includes(
          r.status,
        ) ||
        r.last_click_days > r.age_days
      )
        fail();
      ids.add(r.id);
      return r;
    }
    if (
      !r.name ||
      !/^\d{4}-\d\d-\d\d$/.test(r.sent_at) ||
      !Number.isFinite(Date.parse(r.sent_at)) ||
      new Date(r.sent_at).toISOString().slice(0, 10) !== r.sent_at ||
      !r.delivered ||
      r.delivered > r.sent ||
      ["opens", "clicks", "unsubscribes", "complaints", "conversions"].some(
        (k) => r[k] > r.delivered,
      ) ||
      r.bounces > r.sent - r.delivered
    )
      fail();
    return {
      ...r,
      id: "upload" + i,
      status: "Sent",
      type: r.type || "Other",
      subject: r.name,
      brief: "",
      audience: "",
      goal: "",
    };
  });
}
export function segment(x: Row) {
  let d = x.last_click_days;
  let score = Math.min(
    100,
    (d == null ? 0 : d <= 14 ? 40 : d <= 30 ? 25 : d <= 60 ? 10 : 0) +
      Math.min(x.clicks_90d * 5, 30) +
      Math.min(x.orders_90d * 15, 30),
  );
  const group =
    x.status !== "active"
      ? "Excluded"
      : x.age_days < 14
        ? "New"
        : d == null && !x.orders_90d
          ? "Unknown"
          : score >= 65
            ? "Highly engaged"
            : x.orders_90d || d <= 30
              ? "Active"
              : d <= 60
                ? "Cooling"
                : "Inactive";
  return { ...x, score, group } as Row;
}
export function weekly(rows: Row[]) {
  let end = Math.max(...rows.map((x) => Date.parse(x.sent_at)));
  return rows.filter((x) => end - Date.parse(x.sent_at) < 7 * 86400000);
}

export function pack(rows: Row[], aud = false) {
  return Papa.unparse(rows, {
    columns: (aud ? audienceFields : campaignFields).split(","),
  });
}
export function unpack(x: Row) {
  const strings = (v: any) =>
    v &&
    typeof v === "object" &&
    !Array.isArray(v) &&
    Object.values(v).every((a) => typeof a === "string");
  if (
    x?.version !== 1 ||
    (x.history !== undefined &&
      (!Array.isArray(x.history) ||
        x.history.length > 12 ||
        x.history.some(
          (h: Row) =>
            typeof h?.host !== "string" ||
            typeof h.time !== "string" ||
            !Array.isArray(h.items) ||
            h.items.some(
              (v: Row) =>
                !v ||
                (v.a != null && typeof v.a !== "string") ||
                !["k", "s", "t", "p"].every((k) => typeof v[k] === "string") ||
                (v.r != null &&
                  (!Array.isArray(v.r) ||
                    !v.r.every((r: any) => typeof r === "string"))),
            ),
        ))) ||
    !strings(x.fields) ||
    !strings(x.form) ||
    !x.plan ||
    typeof x.plan !== "object" ||
    !Object.values(x.plan).every(strings) ||
    !strings(x.reports)
  )
    throw Error("Invalid workspace format");
  return {
    rows: x.rows === null ? null : readCSV(x.rows),
    subs: x.subs === null ? null : readCSV(x.subs, true),
  };
}

export function inspectExport(text: string, aud: boolean) {
  const p = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
  const [h, ...rows] = p.data;
  const headers = h?.map((x) => x.trim()) || [];
  if (
    p.errors.length ||
    !rows.length ||
    rows.length > 10000 ||
    headers.length > 150 ||
    headers.some((x) => !x) ||
    new Set(headers).size !== headers.length ||
    rows.some((r) => r.length !== headers.length)
  )
    throw Error(
      "Check export headers, row lengths and delimiter. Use 1–10,000 rows with unique headers.",
    );
  const fields = (aud ? audienceFields : campaignFields).split(",");
  const aliases: Record<string, string[]> = {
    name: ["campaign_name", "campaign"],
    sent_at: ["send_date", "date_sent"],
    opens: ["unique_opens"],
    clicks: ["unique_clicks", "unique_clickers"],
    id: ["subscriber_id", "contact_id"],
    status: ["subscription_status"],
    revenue: ["revenue_inr"],
  };
  const mapping = fields.map((f) =>
    headers.findIndex((h) =>
      [f, ...(aliases[f] || [])].includes(
        h.toLowerCase().replace(/[ -]+/g, "_"),
      ),
    ),
  );
  return { headers, rows, fields, mapping, aud };
}
export function mapExport(x: ReturnType<typeof inspectExport>) {
  const used = x.mapping.filter((i) => i >= 0);
  if (new Set(used).size !== used.length)
    throw Error("Select a different source column for each field.");
  if (
    x.fields.some(
      (f, i) =>
        x.mapping[i] < 0 &&
        (x.aud ||
          [
            "name",
            "sent_at",
            "sent",
            "delivered",
            "clicks",
            "conversions",
            "revenue",
          ].includes(f)),
    )
  )
    throw Error("Map every required field before importing.");
  const mapped = x.rows.map((row) =>
    x.mapping.map((i) => (i < 0 ? "" : row[i])),
  );
  return readCSV(Papa.unparse([x.fields, ...mapped]), x.aud);
}
