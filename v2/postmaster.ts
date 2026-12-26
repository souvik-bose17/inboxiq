const date = (ms: number) => {
  const d = new Date(ms);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
};
export function query(now: number) {
  return {
    metricDefinitions: [
      { name: "spam", baseMetric: { standardMetric: "SPAM_RATE" } },
      ...["spf", "dkim", "dmarc"].map((name) => ({
        name,
        baseMetric: { standardMetric: "AUTH_SUCCESS_RATE" },
        filter: 'auth_type = "' + name + '"',
      })),
    ],
    timeQuery: {
      dateRanges: {
        dateRanges: [
          { start: date(now - 14 * 86400000), end: date(now - 86400000) },
        ],
      },
    },
    aggregationGranularity: "DAILY",
    pageSize: 200,
  };
}
export function formatStats(stats: any[], now: number) {
  const days = new Map<string, Record<string, number>>();
  for (let i = 1; i <= 14; i++)
    days.set(new Date(now - i * 86400000).toISOString().slice(0, 10), {});
  for (const x of stats) {
    const d = x.date;
    if (!d) continue;
    const row = days.get(
      new Date(Date.UTC(d.year, d.month - 1, d.day)).toISOString().slice(0, 10),
    );
    const v = x.value?.doubleValue ?? x.value?.floatValue;
    if (
      row &&
      ["spam", "spf", "dkim", "dmarc"].includes(x.metric) &&
      Number.isFinite(v) &&
      v >= 0 &&
      v <= 1
    )
      row[x.metric] = v;
  }
  if (![...days.values()].some((r) => Object.keys(r).length))
    return "No reportable rates for the previous 14 days. Check domain access, volume and reporting delay.";
  return [
    "Date · Spam / SPF / DKIM / DMARC",
    ...[...days].map(
      ([day, r]) =>
        day +
        " · " +
        ["spam", "spf", "dkim", "dmarc"]
          .map((k) => (r[k] == null ? "—" : (r[k] * 100).toFixed(3) + "%"))
          .join(" / ") +
        (r.spam >= 0.003
          ? " · Review spam urgently"
          : r.spam >= 0.001
            ? " · Review spam"
            : ""),
    ),
  ].join("\n");
}
export async function getStats(domain: string, token: string) {
  const now = Date.now(),
    body = query(now),
    rows: any[] = [];
  let pageToken = "";
  for (let i = 0; i < 8; i++) {
    const r = await fetch(
      "https://gmailpostmastertools.googleapis.com/v2/domains/" +
        encodeURIComponent(domain) +
        "/domainStats:query",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...body, ...(pageToken && { pageToken }) }),
        signal: AbortSignal.timeout(15000),
        redirect: "error",
      },
    );
    if (!r.ok)
      throw Error(
        "Google " +
          r.status +
          " · Check domain verification, API access and permissions.",
      );
    const j = await r.json();
    rows.push(...(j.domainStats ?? []));
    pageToken = j.nextPageToken;
    if (!pageToken)
      return (
        domain +
        " · " +
        new Date(now).toISOString() +
        "\n" +
        formatStats(rows, now)
      );
  }
  throw Error("Incomplete response. Retry later.");
}
