import { useState, type ReactNode } from "react";
import { Sparkles, ArrowUpRight, Target, CheckCircle2 } from "lucide-react";
import { goals, stages, opportunities, brief } from "./opportunities.js";
import type { Row } from "./logic";
import "./command.css";
const fmt = (n: number | null, money = false) =>
  n == null
    ? "—"
    : (money ? "₹" : "") +
      n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
export function Command({
  sent,
  plan,
  update,
  source,
  nav,
  run,
  disabled,
  busy,
  picker,
  reset,
}: {
  sent: Row[];
  plan: Row;
  update: (p: Row) => void;
  source: string;
  nav: (i: number) => void;
  run: (mode: string, input: string) => Promise<string | undefined>;
  disabled: boolean;
  busy: boolean;
  picker: ReactNode;
  reset: () => void;
}) {
  const [selected, pick] = useState(""),
    [answer, set] = useState<{ text: string; input: string }>();
  const metric: keyof typeof goals = Object.hasOwn(goals, plan.command?.goal)
    ? plan.command.goal
    : "revenue";
  const money = metric === "revenue";
  const list: Row[] = opportunities(sent, metric);
  const tracked = Object.entries(plan).filter(
    ([k, v]) =>
      k.startsWith("campaign-") &&
      v.status &&
      v.status !== "New" &&
      v.status !== "Dismissed",
  );
  const done = tracked.filter(([, v]) => v.status === "Completed").length;
  const active =
    list.find((r) => r.key === selected) ||
    list.find(
      (r) => !["Completed", "Dismissed"].includes(plan[r.key]?.status),
    ) ||
    list[0];
  const r = (active && plan[active.key]) || {};
  const payload = active ? brief(active, metric) : "";
  const revenue = sent.filter((x) => Number.isFinite(x.revenue));
  const change = (key: string, patch: Row) =>
    update({ ...plan, [key]: { ...plan[key], ...patch } });
  function choose(key: string) {
    pick(key);
    reset();
    set(undefined);
  }
  function track() {
    if (!active) return;
    if (r.status === "Dismissed") {
      change(active.key, { status: "Accepted" });
      return;
    }
    change(active.key, {
      title: active.x.name,
      metric: goals[metric] + " per 1,000 deliveries",
      baseline: fmt(active.rate * 1000, money),
      hypothesis: active.step,
      status: "Accepted",
      outcome: r.outcome || "",
      due: "",
    });
  }
  return (
    <div className="cmd">
      <div className="cmdHead">
        <div>
          <small>GROWTH COMMAND CENTER</small>
          <h1>Where to focus next</h1>
          <p>
            {source} · {sent.length} reported campaigns · Current campaign
            filters
          </p>
        </div>
        <label>
          Prioritize by
          <select
            value={metric}
            disabled={busy}
            onChange={(e) => {
              choose("");
              change("command", { goal: e.target.value });
            }}
          >
            {Object.entries(goals).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="miniStats">
        <div>
          Reported revenue
          <strong>
            {fmt(
              revenue.length
                ? revenue.reduce((s, x) => s + x.revenue, 0)
                : null,
              true,
            )}
          </strong>
          {revenue.length} of {sent.length} reporting
        </div>
        <div>
          Click rate
          <strong>
            {(() => {
              const rows = sent.filter((x) => Number.isFinite(x.clicks));
              return rows.length
                ? fmt(
                    (100 * rows.reduce((a, x) => a + x.clicks, 0)) /
                      rows.reduce((a, x) => a + x.delivered, 0),
                  ) + "%"
                : "—";
            })()}
          </strong>
          Clicks / deliveries
        </div>
        <div>
          Below peer median
          <strong>
            {list.filter((x) => x.gap != null && x.gap > 0).length}
          </strong>
          {list.length} with {goals[metric].toLowerCase()} data
        </div>
        <div>
          Open experiments<strong>{tracked.length - done}</strong>
          {done} completed · all campaigns
        </div>
      </div>
      {!active ? (
        <section className="tile">
          <h2>No {goals[metric].toLowerCase()} data in this view</h2>
          <p>
            Choose another goal or import campaigns with the selected metric.
          </p>
          <button onClick={() => nav(0)}>View campaigns</button>
        </section>
      ) : (
        <div className="cmdGrid">
          <section className="tile">
            <div className="cmdHead">
              <h2>Priority list</h2>
              <button onClick={() => nav(0)}>
                Filters <ArrowUpRight size={14} />
              </button>
            </div>
            <p>
              Largest {goals[metric].toLowerCase()} gap first · {list.length}{" "}
              campaigns
            </p>
            <div className="cmdList">
              {list.map((it, i) => (
                <button
                  disabled={busy}
                  aria-pressed={active.key === it.key}
                  key={it.key}
                  onClick={() => choose(it.key)}
                >
                  <span>{i + 1}</span>
                  <span>
                    <b>{it.x.name}</b>
                    <small>
                      {it.x.sent_at} · {plan[it.key]?.status || "New"}
                      {it.risk ? " · Review risk" : ""}
                    </small>
                  </span>
                  <b>{fmt(it.gap, money)}</b>
                  <i
                    style={{
                      width: ((it.gap || 0) / (list[0].gap || 1)) * 100 + "%",
                    }}
                  />
                </button>
              ))}
            </div>
            <details>
              <summary>How priorities work</summary>
              <p>
                For each campaign, apply the median{" "}
                {goals[metric].toLowerCase()} per delivery of the other
                reporting campaigns to its delivery volume. Subtract its actual
                result and floor at zero. Counts are rounded. These are
                scenarios, not forecasts. Different audiences and offers can
                affect the comparison. Review flags use 3% bounces per send or
                0.5% unsubscribes per delivery where available.
              </p>
            </details>
          </section>
          <section className="tile cmdFocus">
            <small>
              <Target size={15} /> SELECTED OPPORTUNITY
            </small>
            <h2>{active.x.name}</h2>
            <div className="cmdNum">
              {fmt(active.gap, money)}{" "}
              <span>{goals[metric].toLowerCase()} gap</span>
            </div>
            <p>
              {fmt(active.rate * 1000, money)} per 1,000 deliveries ·{" "}
              {active.peer == null
                ? "No peer benchmark"
                : fmt(active.peer * 1000, money) + " peer median"}{" "}
              · {fmt(active.x.delivered)} delivered
            </p>
            <p className="cmdAdvice">
              {active.gap === 0 && !active.risk
                ? "At or above the rounded benchmark. Consider this campaign as a control."
                : active.step}
            </p>
            <div className="row">
              {!r.status || ["New", "Dismissed"].includes(r.status) ? (
                <button className="primary" disabled={busy} onClick={track}>
                  Track experiment
                </button>
              ) : (
                <b>
                  <CheckCircle2 size={15} /> {r.status}
                </b>
              )}
              <button onClick={() => nav(12)}>Measure results</button>
            </div>
            <details className="cmdAI">
              <summary>
                <Sparkles size={16} /> AI experiment brief
              </summary>
              <p>
                Request one hypothesis, a control, a variant and a decision
                rule. Only the following summary goes to the provider.
              </p>
              <pre>{JSON.stringify(JSON.parse(payload), null, 2)}</pre>
              {picker}
              <button
                disabled={disabled || busy}
                onClick={async () => {
                  set(undefined);
                  const text = await run("command", payload);
                  set({
                    input: payload,
                    text:
                      text ||
                      "No response. Check provider access or retry later.",
                  });
                }}
              >
                {busy ? "Preparing…" : "Generate brief"}
              </button>
              {answer?.input === payload && (
                <pre role="status">{answer.text}</pre>
              )}
            </details>
          </section>
        </div>
      )}
      <section className="tile cmdTrack">
        <div className="cmdHead">
          <h2>Experiment tracker</h2>
          <button onClick={() => nav(4)}>
            Growth lab <ArrowUpRight size={14} />
          </button>
        </div>
        <p>
          Review only · Save a workspace version to keep changes after refresh.
          Experiments include campaigns outside the current filters.
        </p>
        {!tracked.length && (
          <p>Choose a campaign and click Track experiment to start a plan.</p>
        )}
        {tracked.map(([key, v]) => {
          const title =
            v.title ||
            sent.find((x) => "campaign-" + x.id === key)?.name ||
            key;
          return (
            <details key={key}>
              <summary>
                {title} · {v.status}
                {v.due ? " · " + v.due : ""}
              </summary>
              <p>
                {v.metric || "Metric from Growth lab"}{" "}
                {v.baseline ? " · Baseline " + v.baseline : ""}
              </p>
              <div className="row">
                <label>
                  Stage
                  <select
                    value={v.status}
                    onChange={(e) => change(key, { status: e.target.value })}
                  >
                    {stages.slice(1).map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Review date
                  <input
                    type="date"
                    value={v.due || ""}
                    onChange={(e) => change(key, { due: e.target.value })}
                  />
                </label>
              </div>
              <label>
                Hypothesis
                <input
                  maxLength={500}
                  value={v.hypothesis || ""}
                  onChange={(e) => change(key, { hypothesis: e.target.value })}
                />
              </label>
              <label>
                Observed outcome
                <input
                  maxLength={500}
                  value={v.outcome || ""}
                  onChange={(e) => change(key, { outcome: e.target.value })}
                />
              </label>
            </details>
          );
        })}
      </section>
    </div>
  );
}
