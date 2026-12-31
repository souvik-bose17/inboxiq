import { Revenue } from "./Insights";
import { pipeline } from "./insights.js";
import React, { useState } from "react";
import Papa from "papaparse";
import { pct, type Row } from "./logic";
export function compare([n, a, m, b]: number[]) {
  if (
    ![n, a, m, b].every(Number.isSafeInteger) ||
    n <= 0 ||
    m <= 0 ||
    a < 0 ||
    b < 0 ||
    a > n ||
    b > m
  )
    return "Enter valid counts.";
  const p = (a + b) / (n + m),
    delta = b / m - a / n;
  if (Math.min(n, m) * Math.min(p, 1 - p) < 10)
    return "Insufficient expected counts for a normal approximation.";
  const z = Math.abs(delta) / Math.sqrt(p * (1 - p) * (1 / n + 1 / m)),
    t = 1 / (1 + 0.2316419 * z);
  const prob = Math.min(
    1,
    ((2 * Math.exp((-z * z) / 2)) / Math.sqrt(2 * Math.PI)) *
      t *
      (0.31938153 +
        t *
          (-0.356563782 +
            t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))),
  );
  const width =
    1.959964 *
    Math.sqrt(((a / n) * (1 - a / n)) / n + ((b / m) * (1 - b / m)) / m);
  return (
    "A " +
    pct(a, n) +
    " · B " +
    pct(b, m) +
    " · B − A " +
    (100 * delta).toFixed(2) +
    " pp · 95% CI " +
    ((delta - width) * 100).toFixed(2) +
    " to " +
    ((delta + width) * 100).toFixed(2) +
    " pp · " +
    (prob < 0.0001 ? "p < 0.0001" : "p = " + prob.toFixed(4)) +
    " · " +
    (prob < 0.05
      ? (delta > 0 ? "B" : "A") + " significantly higher"
      : "No significant difference")
  );
}
const sample =
  "user,event,time,campaign,order,inr\nu1,click,2026-01-01T10:00:00Z,Welcome,,\nu1,click,2026-01-02T10:00:00Z,Offer,,\nu1,purchase,2026-01-03T10:00:00Z,,o1,900\nu2,purchase,2026-01-03T11:00:00Z,,o2,500";
function credit(raw: string, days: number, first: boolean) {
  const data = Papa.parse<Row>(raw.trim(), {
    header: true,
    skipEmptyLines: true,
  });
  if (
    data.errors.length ||
    !data.data.length ||
    data.data.length > 10000 ||
    data.meta.fields?.join(",") !== "user,event,time,campaign,order,inr"
  )
    throw Error();
  const clicks = new Map<string, Row[]>(),
    seen = new Set(),
    result = new Map<string, { sales: number; cents: number }>();
  const rows = data.data
    .map((x) => ({ ...x, ms: Date.parse(x.time) }) as Row)
    .sort((a, b) => a.ms - b.ms);
  for (const r of rows) {
    if (
      !/^[\w-]{1,64}$/.test(r.user) ||
      !Number.isFinite(r.ms) ||
      !/(Z|[+-]\d\d:\d\d)$/.test(r.time)
    )
      throw Error();
    const history = clicks.get(r.user) || [];
    if (r.event === "click" && r.campaign.trim()) {
      history.push(r);
      clicks.set(r.user, history);
      continue;
    }
    if (
      r.event !== "purchase" ||
      !r.order.trim() ||
      seen.has(r.order) ||
      !/^\d{1,9}(\.\d{1,2})?$/.test(r.inr)
    )
      throw Error();
    seen.add(r.order);
    const candidates = history.filter(
      (x) => x.ms < r.ms && r.ms - x.ms <= days * 86400000,
    );
    const c = candidates.at(first ? 0 : -1),
      key = c ? "Campaign · " + c.campaign : "Unattributed";
    const v = result.get(key) || { sales: 0, cents: 0 };
    v.sales++;
    v.cents += Math.round(Number(r.inr) * 100);
    result.set(key, v);
  }
  return [...result];
}
export function Measure() {
  const [values, set] = useState(["", "", "", ""]),
    [raw, input] = useState(sample),
    [days, windowDays] = useState(7),
    [first, choose] = useState(false);
  let totals, other;
  try {
    totals = credit(raw, days, first);
    other = credit(raw, days, !first);
  } catch {}
  return (
    <>
      <h1>Measurement</h1>
      <section className="tile">
        <h3>Revenue attribution · INR</h3>
        <details>
          <summary>Website event SDK</summary>
          <p>
            Self-host this module. Call consent(true) only after consent. Export
            CSV before navigation. Withdrawing consent clears the in-memory
            events. Use aliases only.
          </p>
          <a href="/inboxiq-events.js" download>
            Download SDK
          </a>
          <pre style={{ whiteSpace: "pre-wrap" }}>
            {" "}
            {`import {createTracker} from "./inboxiq-events.js"\nconst iq = createTracker()\niq.consent(userOptedIn)\niq.click("u1", "Welcome")\n// On confirmed order\niq.purchase("u1", "o1", 900)\nconsole.log(iq.csv())`}
          </pre>
        </details>
        <p>
          {raw === sample ? "Fictional example" : "Custom events"} · Paste up to
          10,000 CSV events with pseudonymous user IDs, timezone-qualified
          timestamps and unique order IDs. Only earlier clicks receive credit.
          Calculated locally.
        </p>
        <label>
          Import event CSV
          <input
            className="eventUpload"
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 3000000) {
                alert("Choose a CSV under 3 MB.");
                return;
              }
              try {
                input(await file.text());
              } catch {
                alert("Unable to read CSV.");
              }
            }}
          />
        </label>
        <textarea
          aria-label="Event CSV"
          rows={6}
          value={raw}
          onChange={(e) => input(e.target.value)}
        />
        <div className="row">
          <label>
            Credit
            <select onChange={(e) => choose(e.target.value === "First click")}>
              <option>Last click</option>
              <option>First click</option>
            </select>
          </label>
          <label>
            Window in days
            <select value={days} onChange={(e) => windowDays(+e.target.value)}>
              {[1, 7, 14, 30].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <button onClick={() => input(sample)}>Load example</button>
        </div>
        {totals && other ? (
          <>
            <Revenue entries={totals} other={other} />
            <strong>
              ₹
              {(
                totals.reduce((v, [, x]) => v + x.cents, 0) / 100
              ).toLocaleString("en-IN")}{" "}
              total
            </strong>
            {totals.map(([name, v]) => (
              <div className="log" key={name}>
                <b>{name}</b>
                {v.sales} orders <span>₹{v.cents / 100}</span>
              </div>
            ))}
          </>
        ) : (
          <p role="alert">
            Invalid CSV or duplicate order. Follow the example format.
          </p>
        )}
      </section>
      <section className="tile">
        <h3>A/B conversion test</h3>
        <p>
          Use independent randomized groups with one outcome per person at a
          fixed endpoint. Two-sided pooled z-test · α = 0.05 · approximate
          unpooled confidence interval in percentage points.
        </p>
        <div className="row">
          {[
            "A participants",
            "A converters",
            "B participants",
            "B converters",
          ].map((k, i) => (
            <label key={k}>
              {k}
              <input
                type="number"
                min="0"
                value={values[i]}
                onChange={(e) =>
                  set(values.map((x, j) => (i === j ? e.target.value : x)))
                }
              />
            </label>
          ))}
        </div>
        <strong>
          {values.every(Boolean)
            ? compare(values.map(Number))
            : "Enter all four counts"}
        </strong>
      </section>
    </>
  );
}
export function CRM({
  m,
}: {
  m: ReturnType<typeof import("./operations").useMonitor>;
}) {
  const [prior, remember] = useState<Record<string, number>>();
  const [consent, agree] = useState(false),
    [data, set] = useState<Row>(),
    [stage, filter] = useState("All"),
    [msg, say] = useState(""),
    [busy, lock] = useState(false);
  if (!m.info?.owner || !m.sources.some((x) => x.provider === "hubspot"))
    return <p>Connect HubSpot as workspace owner to enable audience sync.</p>;
  async function pull() {
    lock(true);
    set(undefined);
    say("Syncing…");
    try {
      const r = await m.request("audience", {
        provider: "hubspot",
        consent: true,
      });
      if (!r.ok || !r.audience) throw Error();
      if (data)
        remember(
          Object.fromEntries(
            pipeline(data.rows).map((x) => [x.stage, x.count]),
          ),
        );
      set(r.audience);
      say("Synced " + new Date().toLocaleString());
      filter("All");
    } catch {
      say(
        "Sync failed. Check the connection and wait 30 seconds before retrying.",
      );
    } finally {
      lock(false);
      agree(false);
    }
  }
  const rows: Row[] = data?.rows || [];
  const matches = rows.filter((x) => stage === "All" || stage === x.stage);
  return (
    <section className="tile">
      <h3>HubSpot audience · On demand</h3>
      <p>
        Reads up to 200 contact IDs and lifecycle stages, refreshes the
        aggregate report and returns masked IDs. This view clears when closed.
        Subscription status is unknown. All records are excluded from outreach.
      </p>
      <label>
        <input
          type="checkbox"
          disabled={busy}
          checked={consent}
          onChange={(e) => agree(e.target.checked)}
        />{" "}
        I have permission to process these contacts for analysis.
      </label>
      <button disabled={!consent || busy} onClick={pull}>
        Sync HubSpot audience
      </button>
      <p role="status">{msg}</p>
      {data && (
        <>
          <label>
            Lifecycle stage
            <select value={stage} onChange={(e) => filter(e.target.value)}>
              {["All", ...new Set(rows.map((x) => x.stage))].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <p>
            {matches.length} matches in {rows.length} loaded of {data.total}{" "}
            contacts
          </p>
          <h3>Lifecycle mix</h3>
          <p>
            Loaded sample only · Changes compare the last two successful
            previews in this session. They do not prove stage transitions.
          </p>
          {pipeline(rows, prior).map((x) => (
            <div className="stageMix" key={x.stage}>
              <b>{x.stage}</b>
              <progress value={x.count} max={rows.length || 1} />
              <span>
                {x.count}{" "}
                {prior && " (" + (x.delta > 0 ? "+" : "") + x.delta + ")"}
              </span>
            </div>
          ))}
          <button
            onClick={() => {
              remember(undefined);
              set(undefined);
              say("Cleared");
            }}
          >
            Clear audience
          </button>
          <div className="scroll">
            {matches.map((x) => (
              <div className="log" key={x.id}>
                {x.id}
                <b>{x.stage}</b>Excluded
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
