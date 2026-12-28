import { signals, briefMetrics } from "./customer.js";
import { Brief } from "./Journey";
import type { Row } from "./logic";
export function Signals({
  rows,
  id,
  goal,
  connect,
  preview,
}: {
  rows: Row[];
  id: number;
  goal: string;
  connect: () => void;
  preview: boolean;
}) {
  const { audience, engagement, health, test, plan } = signals(rows);
  const group = [3, 9, 11].includes(id)
    ? audience
    : id === 2
      ? health
      : [13, 14].includes(id)
        ? [...engagement, ...audience]
        : engagement;
  const direction: Record<number, string> = {
    1: test,
    2: "Delivery measures acceptance by the receiving server. Inbox placement and domain reputation require separate evidence.",
    3: "Lifecycle stages are a snapshot. Confirm consent before selecting a segment.",
    4: test,
    9: plan,
    10: test,
    11: plan,
    12: "Connect or import order data with campaign identifiers to measure revenue. Clicks alone do not establish sales.",
    13: "Review the totals before authorizing an analysis.",
    14: goal === "Improve clicks" || !audience.length ? test : plan,
  };
  if (id === 7)
    return (
      <section className="iqCard">
        <h2>Report status</h2>
        {rows.map((r) => (
          <p key={r.provider}>
            {r.provider} ·{" "}
            {r.issue
              ? "Check connection"
              : r.running
                ? "Refreshing"
                : r.updated
                  ? "Report available"
                  : "Awaiting first report"}
          </p>
        ))}
        <button onClick={connect}>Manage connections</button>
      </section>
    );
  const metrics = briefMetrics(rows);
  return (
    <section className="iqCard">
      <small>
        {preview ? "FICTIONAL PREVIEW" : "CONNECTED REPORTS"} ·{" "}
        {goal || "Performance review"}
      </small>
      {group.length ? (
        <>
          <h2>
            {id === 2
              ? "Brevo delivery health"
              : group === audience
                ? "HubSpot lifecycle"
                : group === engagement
                  ? "Brevo engagement"
                  : "Marketing priorities"}
          </h2>
          <div className="iqNumbers">
            {group.map(([label, value]) => (
              <div key={label}>
                {label}
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <p>{direction[id]}</p>
          {[13, 14].includes(id) && !!Object.keys(metrics).length && (
            <Brief
              key={JSON.stringify([metrics, goal, rows.map((x) => x.updated)])}
              metrics={metrics}
              goal={goal || "Review performance"}
            />
          )}
          <small>
            Brevo covers up to 50 campaigns. HubSpot counts are separate. A dash
            means unavailable.
          </small>
        </>
      ) : (
        <>
          <h2>
            Waiting for{" "}
            {group === audience
              ? "HubSpot"
              : [13, 14].includes(id)
                ? "a connected report"
                : "Brevo"}
          </h2>
          <button onClick={connect}>View connections</button>
        </>
      )}
    </section>
  );
}
