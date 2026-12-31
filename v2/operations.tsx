import React, { useState, useEffect } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Row } from "./logic";
import { Activity, Bell, RefreshCw } from "lucide-react";
type Call = (action: string, args?: Row) => Promise<Row>;
const date = (v: string) => (v ? new Date(v).toLocaleString() : "Never");
const age = (v: string) => Date.now() - Date.parse(v);
const names: Record<string, string> = { hubspot: "HubSpot", brevo: "Brevo" };
const failures: Record<string, string> = {
  retry: "Sync failed · retry from Integrations",
  limit: "Rate limited · retry later",
  reauthorize: "Authorization expired · reconnect",
};
export function health(s: Row) {
  if (age(s.until) < 0) return "Syncing";
  if (s.until) return "Interrupted · retry sync";
  if (s.issue) return failures[s.issue] || "Sync failed";
  if (!s.updated && !s.attempted) return "No attempt · refresh report";
  if (!s.updated)
    return age(s.attempted) > 180000
      ? "No report · retry sync"
      : "Waiting for first report";
  if (age(s.updated) > 48 * 3600000) return "Overdue · refresh report";
  return "Healthy";
}
export function useMonitor(
  db: SupabaseClient | null,
  owner: string,
  team: string,
  page: number,
) {
  const [info, set] = useState<Row>(),
    [tick, poll] = useState(0);
  const request: Call = async (action, args = {}) => {
    const session = (await db?.auth.getSession())?.data.session;
    if (!session || session.user.id !== owner)
      throw Error("Please sign in again.");
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + session.access_token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...args, action, team }),
      signal: AbortSignal.timeout(14000),
    });
    if (!res.ok)
      throw Error(
        res.status === 409
          ? "Ticket changed. Reload before editing."
          : "Request failed. Check your access and try again.",
      );
    return res.json();
  };
  useEffect(() => {
    if (!db || !owner) return;
    let active = true;
    request("monitor")
      .then((x) => active && set(x))
      .catch(() => active && set({ error: true }));
    const timer = setTimeout(() => poll((t) => t + 1), 60000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [owner, team, page, tick]);
  const sources: Row[] = info?.sources || [];
  const alerts = sources
    .filter(
      (s) =>
        !["Healthy", "Syncing", "Waiting for first report"].includes(health(s)),
    )
    .map((s) => names[s.provider] + " • " + health(s));
  for (const w of info?.watches || []) {
    const latest = w.samples[0];
    if (!w.active || !latest) continue;
    const label = w.host + " · " + (w.selector || "auto");
    if (latest.changes.length)
      alerts.push(label + " · Changed " + latest.changes.join(", "));
    if (latest.score == null) alerts.push(label + " · " + latest.state);
    if (age(latest.at) > 36 * 3600000)
      alerts.push(label + " · DNS check overdue");
  }
  const beat = info?.heartbeat;
  if (info?.error) alerts.push("Unable to load sync status");
  else if (info && !info.ready) alerts.push("Daily sync is unavailable");
  else if (
    beat &&
    (age(beat.time) > 26 * 3600000 ||
      (beat.event === "started" && age(beat.time) > 180000))
  )
    alerts.push("Daily worker overdue or interrupted");
  return {
    info,
    sources,
    alerts,
    request,
    reload: () => poll((t) => t + 1),
    signed: !!owner,
  };
}
type Monitor = ReturnType<typeof useMonitor>;
export function Operations({
  m,
  nav,
}: {
  m: Monitor;
  nav: (i: number) => void;
}) {
  const [filter, choose] = useState("all"),
    [kind, show] = useState("all");
  const { info, alerts, sources } = m;
  if (!m.signed)
    return (
      <div className="tile">
        <h2>Connect a workspace</h2>
        <p>Sign in to monitor real reports and sync history.</p>
        <button
          onClick={() => {
            const el = document.querySelector<HTMLDetailsElement>("#settings")!;
            el.open = true;
            el.scrollIntoView();
          }}
        >
          Workspace settings
        </button>
      </div>
    );
  if (!info || info.error)
    return (
      <p role="status">
        {info ? "Status unavailable" : "Checking integrations…"}{" "}
        <button onClick={m.reload}>Retry</button>
      </p>
    );
  const events: Row[] = info.events.filter(
    (e: Row) =>
      (filter === "all" || filter === e.provider) &&
      (kind === "all" || kind === e.event),
  );
  return (
    <>
      <div className="row">
        <button onClick={m.reload}>
          <RefreshCw />
          Check status
        </button>
        <button className="primary" onClick={() => nav(5)}>
          Manage connections
        </button>
        <button onClick={() => nav(2)}>Domain monitoring</button>
      </div>
      <div className="tile">
        <h3>
          <Bell /> Sync alerts · {alerts.length}
        </h3>
        {alerts.map((a) => (
          <p className="warn" key={a} role="alert">
            {a}
          </p>
        ))}
        <p>
          Daily check at 02:00 UTC ·{" "}
          {info.heartbeat
            ? "Worker " + info.heartbeat.event + " " + date(info.heartbeat.time)
            : "Awaiting first worker check-in"}
          . This page checks every minute.
        </p>
        {!info.owner && <p>Ask the workspace owner to refresh or reconnect.</p>}
      </div>
      <div className="split">
        {Object.entries(names).map(([id, name]) => {
          const s = sources.find((x) => x.provider === id);
          return (
            <div className="tile" key={id}>
              <h2>{name}</h2>
              <strong>{s ? health(s) : "Not connected"}</strong>
              {s && (
                <p>
                  {s.mode} OAuth
                  <br />
                  Last attempt · {date(s.attempted)}
                  <br />
                  Last success · {date(s.updated)}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <div className="tile">
        <h2>
          <Activity /> Integration activity
        </h2>
        <div className="row">
          <select
            aria-label="Provider filter"
            value={filter}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="all">All integrations</option>
            {Object.entries(names).map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
          <select
            aria-label="Event filter"
            value={kind}
            onChange={(e) => show(e.target.value)}
          >
            <option value="all">All events</option>
            {[
              "Connected",
              "Disconnected",
              "Sync started",
              "Sync failed",
              "Report updated",
            ].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </div>
        <p>
          Latest 200 events · Local time · History begins when monitoring was
          enabled.
        </p>
        {events.length
          ? events.map((e) => (
              <div key={e.id} className="log">
                <span>{date(e.happened)}</span>
                <strong>{names[e.provider]}</strong>
                <span>
                  {e.event} {e.issue && " · " + e.issue}
                </span>
              </div>
            ))
          : "No matching activity yet."}
      </div>
    </>
  );
}
const status = (r: Row) =>
  r.resolved_at ? "Resolved" : r.working ? "In progress" : "Open";
export function Tickets({ request }: { request: Call }) {
  const [list, set] = useState<Row[]>([]),
    [page, go] = useState(0),
    [q, search] = useState(""),
    [filter, choose] = useState("All"),
    [detail, view] = useState<Row>(),
    [busy, lock] = useState(false),
    [error, say] = useState("");
  async function run(fn: () => Promise<void>) {
    lock(true);
    say("");
    view(undefined);
    try {
      await fn();
    } catch (e) {
      say((e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function load(n: number) {
    const x = await request("tickets", { page: n });
    set(x.result);
    go(n);
  }
  useEffect(() => {
    run(() => load(0));
  }, []);
  const rows = list
    .slice(0, 50)
    .filter(
      (r) =>
        (filter === "All" || filter === status(r)) &&
        (r.id + " " + r.topic).toLowerCase().includes(q.toLowerCase()),
    );
  return (
    <div className="tile">
      <h2>Support inbox</h2>
      <p>
        Operator only · Filters apply to this page of 50 requests. Status
        changes do not send a reply or delete data.
      </p>
      <div className="row">
        <input
          placeholder="Topic or receipt ID"
          aria-label="Search tickets"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Ticket status"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          {["All", "Open", "In progress", "Resolved"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button disabled={busy} onClick={() => run(() => load(page))}>
          Reload
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {busy ? "Loading…" : !rows.length ? "No matching tickets." : null}
      {rows.map((r) => (
        <div key={r.id}>
          <div className="log">
            <span>{date(r.created_at)}</span>
            <strong>
              {r.topic} · {status(r)}
            </strong>
            <button
              disabled={busy}
              onClick={() =>
                detail?.id === r.id
                  ? view(undefined)
                  : run(async () =>
                      view({
                        ...(await request("ticket", { id: r.id })).result,
                        id: r.id,
                      }),
                    )
              }
            >
              {detail?.id === r.id ? "Close" : "Read " + r.id.slice(0, 8)}
            </button>
          </div>
          {detail?.id === r.id && (
            <div className="ticket">
              <small>{r.id}</small>
              <p>{detail?.reply}</p>
              <p style={{ whiteSpace: "pre-wrap" }}>{detail?.message}</p>
              {["Open", "In progress", "Resolved"]
                .filter((x) => x !== status(r))
                .map((x) => (
                  <button
                    key={x}
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await request("updateTicket", {
                          id: r.id,
                          revision: r.revision,
                          status: x,
                        });
                        await load(page);
                      })
                    }
                  >
                    {x === "Open" ? "Reopen" : "Mark " + x}
                  </button>
                ))}
            </div>
          )}
        </div>
      ))}
      <div className="row">
        <button
          disabled={!page || busy}
          onClick={() => run(() => load(page - 1))}
        >
          Previous
        </button>
        Page {page + 1}
        <button
          disabled={list.length <= 50 || busy}
          onClick={() => run(() => load(page + 1))}
        >
          Next
        </button>
      </div>
    </div>
  );
}
