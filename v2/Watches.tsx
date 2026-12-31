import { useState } from "react";
import type { useMonitor } from "./operations";
import type { Row } from "./logic";
import DNS from "./domain.js";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
const date = (v: string) => new Date(v).toLocaleString();
const labels: Record<string, string> = {
  limit: "Three monitors already saved in this workspace.",
  capacity: "Daily monitoring is at pilot capacity.",
  recent: "Already scheduled. Allow five minutes between manual checks.",
  duplicate: "Already saved. Resume the existing monitor if paused.",
  saved: "Saved.",
};
export function Watches({
  m,
  domain,
  selector,
}: {
  m: ReturnType<typeof useMonitor>;
  domain: string;
  selector: string;
}) {
  const [busy, set] = useState(false),
    [message, say] = useState("");
  const watches: Row[] | undefined = m.info?.watches;
  const owner = m.info?.owner;
  const host = DNS.clean(domain);
  async function run(action: string, id?: string) {
    set(true);
    say("Updating monitor…");
    try {
      const result = await m.request(
        "dns:" + action,
        id ? { id } : { host, selector },
      );
      say(labels[result.status] || "Refresh to check status.");
    } catch {
      say("Could not confirm this change. Refresh before retrying.");
    } finally {
      set(false);
      m.reload();
    }
  }
  if (!m.signed)
    return (
      <article>
        Sign in through Workspace settings to save daily checks and see change
        alerts.
      </article>
    );
  if (!watches)
    return (
      <article>
        {m.info ? "Domain monitoring unavailable" : "Loading monitors…"}{" "}
        <button onClick={m.reload}>Refresh</button>
      </article>
    );
  return (
    <article aria-label="Domain monitoring">
      <div className="dnsHead">
        <h3>Daily monitoring · {watches.length}/3</h3>
        <button onClick={m.reload}>Refresh monitors</button>
      </div>
      <p>
        Daily at 02:00 UTC · 07:30 IST. The last 30 checks are visible in this
        workspace. Alerts stay inside InboxIQ. Pausing keeps history.
      </p>
      {owner ? (
        <>
          <p>
            Use the domain and optional selector above. Add your exact DKIM
            selector for reliable tracking. Checks use public DNS through
            Cloudflare or Google.
          </p>
          <button
            className="primary"
            disabled={
              busy ||
              !host ||
              !/^([\w-]{1,63})?$/.test(selector) ||
              !m.info?.ready ||
              watches.length >= 3
            }
            onClick={() => run("add")}
          >
            Monitor {host || "domain"} daily
          </button>
        </>
      ) : (
        <p>Workspace owners manage monitors.</p>
      )}
      <p role="status">{message}</p>
      {watches.map((x) => {
        const rows: Row[] = x.samples,
          latest = rows[0];
        const chart = rows
          .slice()
          .reverse()
          .map((s) => ({ ...s, label: date(s.at) }));
        return (
          <section className="dnsHealth" key={x.id}>
            <div className="dnsHead">
              <div>
                <h3>{x.host}</h3>
                {x.selector || "Common selectors"} ·{" "}
                {!x.active ? "Paused" : x.busy ? "Checking…" : "Active"}
              </div>
              <strong>
                {latest?.score != null
                  ? latest.score + " / 100"
                  : latest?.state || "Awaiting baseline"}
              </strong>
            </div>
            {latest && (
              <p>
                {date(latest.at)} ·{" "}
                {Object.entries(latest.checks || {})
                  .map(([k, v]) => k + " " + v)
                  .join(" · ") || "No score available"}
              </p>
            )}
            {latest?.changes.length > 0 && (
              <p className="warn" role="alert">
                Records changed · {latest.changes.join(", ")}
              </p>
            )}
            {rows.some((s) => s.score != null) ? (
              <div style={{ height: 180, minWidth: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chart}
                    margin={{ top: 10, right: 16, bottom: 5, left: 0 }}
                  >
                    <CartesianGrid vertical={false} stroke="#ebebf4" />
                    <XAxis
                      dataKey="label"
                      tickFormatter={(v) => v.split(",")[0]}
                      minTickGap={24}
                    />
                    <YAxis width={36} domain={[0, 100]} />
                    <Tooltip />
                    <Line
                      dataKey="score"
                      name="Health"
                      stroke="#6046da"
                      strokeWidth={3}
                      isAnimationActive={false}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p>
                The chart starts with the first scored check. Unavailable scores
                leave gaps.
              </p>
            )}
            <details>
              <summary>History and alerts · {rows.length} checks</summary>
              {rows.map((s) => (
                <p key={s.at}>
                  {date(s.at)} · {s.score ?? s.state}
                  {s.changes.length ? " · Changed " + s.changes.join(", ") : ""}
                </p>
              ))}
            </details>
            {owner && (
              <div className="row">
                {x.active && (
                  <button
                    disabled={busy || x.busy}
                    onClick={() => run("check", x.id)}
                  >
                    Check now
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() => run(x.active ? "pause" : "resume", x.id)}
                >
                  {x.active ? "Pause" : "Resume"}
                </button>
              </div>
            )}
          </section>
        );
      })}
    </article>
  );
}
