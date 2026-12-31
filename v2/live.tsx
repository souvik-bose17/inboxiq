import React, { useState, useEffect } from "react";
import { Mail, Users, Target, ShoppingBag } from "lucide-react";
import { type Row, pct, sum } from "./logic";
import { health, type useMonitor } from "./operations";
const fmt = (x: number) => (x == null ? "—" : x.toLocaleString());
export function Live({
  m,
  nav,
}: {
  m: ReturnType<typeof useMonitor>;
  nav: (n: number) => void;
}) {
  const [items, set] = useState<Row[]>(),
    [err, fail] = useState(false),
    [q, search] = useState("");
  useEffect(() => {
    let ok = true;
    if (!m.info || m.info.error || !m.info.ready) {
      set(undefined);
      return;
    }
    m.request("list")
      .then((r) => {
        if (ok) {
          set(r.items);
          fail(false);
        }
      })
      .catch(() => {
        if (ok) {
          set(undefined);
          fail(true);
        }
      });
    return () => {
      ok = false;
    };
  }, [m.info]);
  const b = items?.find((x) => x.provider === "brevo"),
    h = items?.find((x) => x.provider === "hubspot"),
    c = h?.report;
  const rows: Row[] = b?.report?.campaigns || [];
  const total = (k: string) =>
    rows.length && rows.every((x) => x[k] != null) ? sum(rows, k) : null;
  const rate = (k: string) =>
    total(k) == null || !total("delivered")
      ? "—"
      : pct(total(k)!, total("delivered")!);
  const ranked = rows
    .filter(
      (x) =>
        x.delivered > 0 &&
        Number.isFinite(x.uniqueClicks) &&
        x.uniqueClicks <= x.delivered,
    )
    .sort(
      (x, y) => y.uniqueClicks / y.delivered - x.uniqueClicks / x.delivered,
    );
  const leader = ranked[0];
  const cards = [
    ["Brevo · Sent", total("sent"), Mail],
    ["HubSpot · Contacts", c?.all, Users],
    ["Leads", c?.lead, Target],
    ["Customers", c?.customer, ShoppingBag],
  ] as const;
  const visible = rows.filter((x) =>
    x.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <div className="home">
      <div className="intro">
        <div>
          <h1>Connected reports</h1>
          <p>Latest successful snapshots · Daily sync · Local times</p>
        </div>
        <button onClick={() => nav(7)}>Check health</button>
        <button className="primary" onClick={() => nav(5)}>
          Manage integrations
        </button>
      </div>
      {m.alerts.map((a) => (
        <p key={a} className="warn">
          {a}
        </p>
      ))}
      {!items ? (
        <p role="status">
          {err || m.info?.error || m.info?.ready === false
            ? "Reports unavailable."
            : "Loading reports…"}{" "}
          <button onClick={m.reload}>Retry</button>
        </p>
      ) : (
        <>
          <div className="numbers">
            {cards.map(([name, n, Icon]) => (
              <button className="tile" key={name} onClick={() => nav(5)}>
                <span>
                  <Icon />
                  {name}
                </span>
                <strong>{fmt(n)}</strong>
              </button>
            ))}
          </div>
          <section
            className="goalPanel"
            style={{ gridTemplateColumns: "minmax(0,1fr)" }}
          >
            <div>
              <small>BREVO · NEXT REVIEW</small>
              <h2>
                {leader
                  ? "Inspect the strongest click rate"
                  : b
                    ? "Waiting for delivery and click data"
                    : "Connect a campaign report"}
              </h2>
              <p>
                {leader ? (
                  <>
                    <b>{leader.name}</b> ·{" "}
                    {pct(leader.uniqueClicks, leader.delivered)} (
                    {fmt(leader.uniqueClicks)} unique clicks /{" "}
                    {fmt(leader.delivered)} delivered). Compare audience size
                    and offer before testing its call to action. Ranking uses{" "}
                    {ranked.length} reported campaigns.
                  </>
                ) : (
                  "Use Integrations for a read-only connection or switch to the campaign view to explore a sample."
                )}
              </p>
            </div>
          </section>
          <div className="split">
            {(
              [
                ["Brevo", b],
                ["HubSpot", h],
              ] as const
            ).map(([name, s]) => (
              <div className="tile" key={name}>
                <h3>{name}</h3>
                {!s ? (
                  <button onClick={() => nav(5)}>Connect {name}</button>
                ) : (
                  <>
                    <p>
                      {health(s)} ·{" "}
                      {s.updated
                        ? new Date(s.updated).toLocaleString()
                        : "No report yet"}
                    </p>
                    {s === b ? (
                      rows.length ? (
                        <>
                          <strong>{rate("uniqueClicks")} click rate</strong>
                          <p>
                            {rate("uniqueViews")} open rate ·{" "}
                            {fmt(total("delivered") as number)} delivered
                          </p>
                        </>
                      ) : (
                        "No campaign metrics available"
                      )
                    ) : (
                      c &&
                      ["lead", "customer"].map((k) => (
                        <div key={k}>
                          {k === "lead" ? "Leads" : "Customers"} ·{" "}
                          {pct(c[k], c.all)}
                          <progress max={c.all || 1} value={c[k]} />
                        </div>
                      ))
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
          {b?.report && (
            <div className="tile">
              <h3>Brevo · {rows.length} recent sent campaigns</h3>
              <p>
                Up to 50 campaigns. Rates use delivered emails. Missing metrics
                appear as —.
              </p>
              {rows.length ? (
                <>
                  <input
                    aria-label="Filter Brevo campaigns"
                    placeholder="Find a Brevo campaign"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          {[
                            "Campaign",
                            "Sent",
                            "Delivered",
                            "Unique opens",
                            "Unique clicks",
                            "Unsubscribes",
                            "Complaints",
                          ].map((k) => (
                            <th key={k}>{k}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {visible.map((r, i) => (
                          <tr key={i}>
                            <td>{r.name}</td>
                            {[
                              "sent",
                              "delivered",
                              "uniqueViews",
                              "uniqueClicks",
                              "unsubscriptions",
                              "complaints",
                            ].map((k) => (
                              <td key={k}>{fmt(r[k])}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!visible.length && "No matching campaigns"}
                </>
              ) : (
                <p>Brevo returned no sent campaigns.</p>
              )}
            </div>
          )}
          <p>
            HubSpot provides counts only. For individual segmentation, use a
            pseudonymous audience CSV.
          </p>
        </>
      )}
    </div>
  );
}
