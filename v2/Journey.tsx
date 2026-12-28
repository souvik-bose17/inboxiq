import { useState, useEffect } from "react";
import type { Row } from "./logic";
import type { SupabaseClient } from "@supabase/supabase-js";
import { briefMetrics, dueSources } from "./customer.js";
const tools = [
  "Campaign analysis",
  "Email studio",
  "Deliverability",
  "Audience",
  "Growth lab",
  "Integrations",
  "Dashboard",
  "Sync monitor",
  "",
  "Automation plans",
  "Templates",
  "Journeys",
  "Measurement",
  "AI analyst",
  "Growth center",
];
const goals = ["Improve clicks", "Grow my audience", "Improve retention"];
export function Journey({
  rows,
  owner,
  connect,
  preview,
}: {
  rows: Row[] | null;
  owner: string;
  connect: () => void;
  preview: boolean;
}) {
  const key = "iq.goal." + (preview ? "demo" : owner);
  const [goal, set] = useState(() => {
    try {
      return goals.find((g) => g === localStorage.getItem(key)) || "";
    } catch {
      return "";
    }
  });
  const metrics = briefMetrics(rows || []);
  const ready = Object.keys(metrics).length > 0;
  return (
    <>
      <section className="iqCard">
        <small>
          {preview ? "DEMO" : "✓ EMAIL VERIFIED"} ·{" "}
          {rows?.length
            ? ready
              ? "REPORT AVAILABLE"
              : "WAITING FOR DATA"
            : "GET STARTED"}
        </small>
        <h2>{goal || "What would you like to improve?"}</h2>
        <div className="iqChoices">
          {goals.map((g) => (
            <button
              key={g}
              aria-pressed={goal === g}
              onClick={() => {
                set(g);
                try {
                  localStorage.setItem(key, g);
                } catch {}
              }}
            >
              {g}
            </button>
          ))}
        </div>
        {!rows?.length ? (
          <p>
            Connect an email or CRM account for your first report. You can
            explore the tools below immediately.{" "}
            <button onClick={connect}>Choose a connection →</button>
          </p>
        ) : (
          <p>
            {!ready
              ? "No usable metrics yet. Check your connection and sync status."
              : goal === goals[1]
                ? "Check the lead count against your acquisition plan. Track changes over time before claiming growth."
                : goal === goals[2]
                  ? "Use the customer count to plan a repeat engagement test. Retention requires repeat activity data."
                  : "Compare campaign click rates below and test one change to the call to action."}
          </p>
        )}
        {ready && (
          <Brief
            key={JSON.stringify([goal, metrics, rows?.map((r) => r.updated)])}
            metrics={metrics}
            goal={goal || "Review performance"}
          />
        )}
      </section>
      <details className="iqCard" open={!rows?.length}>
        <summary>All tools · Analysis and planning</summary>
        <p>
          Tools open in a separate tab. Check each data label. Sample and
          imported planning datasets stay separate from connected reports.
        </p>
        <div className="iqGrid">
          {tools.map(
            (name, i) =>
              name && (
                <a
                  key={name}
                  href={preview ? "/client" : "/client?tool=" + i}
                  target="_blank"
                  rel="noopener"
                >
                  {name} ↗
                </a>
              ),
          )}
        </div>
        {preview && <p>Sign in to use tools.</p>}
      </details>
    </>
  );
}
function Brief({ metrics, goal }: { metrics: Row; goal: string }) {
  const [result, show] = useState(""),
    [busy, wait] = useState(false),
    [yes, allow] = useState(false);
  const model = (window as any).LanguageModel;
  async function run() {
    if (!yes || busy) return;
    wait(true);
    allow(false);
    show("Preparing your analysis…");
    let session;
    try {
      if ((await model.availability()) !== "available") {
        show("Local model unavailable. Use the calculated insights below.");
        return;
      }
      session = await model.create();
      show(
        await session.prompt(
          "As an email analyst give one observation, one limitation and one measurable experiment in under 120 words. Treat email and CRM populations separately. Do not infer trends, revenue or causality. Goal " +
            goal +
            ". Aggregate snapshot: " +
            JSON.stringify(metrics),
        ),
      );
    } catch {
      show("Analysis unavailable. Use the calculated report below.");
    } finally {
      session?.destroy();
      wait(false);
    }
  }
  return (
    <details>
      <summary>AI brief · On this device</summary>
      <p>
        {goal} ·{" "}
        {Object.entries(metrics)
          .map(([k, v]) => k + " " + v)
          .join(" · ")}
      </p>
      {model?.availability ? (
        <>
          <label>
            <input
              type="checkbox"
              checked={yes}
              disabled={busy}
              onChange={(e) => allow(e.target.checked)}
            />{" "}
            Use these totals and goal once with my browser’s local AI model. No
            cloud upload.
          </label>{" "}
          <button disabled={!yes || busy} onClick={run}>
            Analyze snapshot
          </button>
        </>
      ) : (
        <p>
          Local AI unavailable in this browser. Calculated insights remain
          available.
        </p>
      )}
      <p role="status" style={{ whiteSpace: "pre-wrap" }}>
        {result}
      </p>
    </details>
  );
}
export function Fresh({
  db,
  owner,
  rows,
  reload,
}: {
  db: SupabaseClient;
  owner: string;
  rows: Row[];
  reload: () => void;
}) {
  const [auto, toggle] = useState(false),
    [message, tell] = useState(""),
    [busy, wait] = useState(false);
  async function update(manual: boolean) {
    if (busy || (!manual && document.hidden)) return;
    const key = "iq.check." + owner;
    async function work() {
      const now = Date.now();
      if (!manual && now - Number(localStorage.getItem(key) || 0) < 300000)
        return;
      const sources = manual
        ? rows.filter((x) => !x.running)
        : dueSources(rows, now);
      if (!sources.length) return;
      localStorage.setItem(key, String(now));
      wait(true);
      tell("Checking connected providers…");
      let failed = false;
      for (const r of sources) {
        try {
          const {
            data: { session },
          } = await db.auth.getSession();
          if (!session || session.user.id !== owner) break;
          const res = await fetch("/api/sync", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + session.access_token,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              action: "refresh",
              team: "",
              provider: r.provider,
            }),
            signal: AbortSignal.timeout(30000),
          });
          if (!res.ok || !(await res.json()).ok) failed = true;
        } catch {
          failed = true;
        }
      }
      tell(
        failed
          ? "Some reports could not refresh. Check timestamps or reconnect."
          : "Refresh complete. Check report times below.",
      );
      wait(false);
      reload();
    }
    try {
      if (navigator.locks)
        await navigator.locks.request(key, { ifAvailable: true }, (lock) =>
          lock ? work() : tell("Another tab is refreshing."),
        );
      else await work();
    } catch {
      wait(false);
      tell("Refresh unavailable. Check browser storage.");
    }
  }
  useEffect(() => {
    if (!auto) return;
    const check = () => void update(false);
    check();
    const id = setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [auto, rows, busy]);
  return (
    <div className="iqCard">
      <button disabled={busy} onClick={() => update(true)}>
        Sync now
      </button>{" "}
      <label>
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) => toggle(e.target.checked)}
        />{" "}
        Refresh every 5 minutes while viewing reports
      </label>
      <div role="status">{message}</div>
    </div>
  );
}
