import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Row } from "./logic";
import { targetGap, revenueSummary } from "./insights.js";
import { Target, ArrowUpRight } from "lucide-react";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
export function Goal({
  sent,
  plan,
}: {
  sent: Row[];
  plan: (goal: string) => void;
}) {
  const [goal, set] = useState("3");
  const r = targetGap(sent, Number(goal));
  return (
    <section className="goalPanel">
      <div>
        <small>
          <Target size={15} /> CLICK GOAL · SCENARIO
        </small>
        <h2>
          {r
            ? r.gap
              ? r.gap.toLocaleString() + " more clicks to reach your target"
              : "Target reached at this volume"
            : "Set a click target"}
        </h2>
        <p>
          {r
            ? r.rate.toFixed(2) +
              "% click rate · " +
              r.clicks.toLocaleString() +
              " clicks / " +
              r.delivered.toLocaleString() +
              " deliveries across " +
              r.n +
              " reports. Assumes the same volume."
            : "Use a target above 0% and up to 100% with reported clicks and deliveries."}
        </p>
      </div>
      <label>
        Target CTR (%)
        <input
          type="number"
          min="0.01"
          max="100"
          step="0.1"
          value={goal}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <button className="primary" disabled={!r} onClick={() => plan(goal)}>
        Plan an experiment <ArrowUpRight size={16} />
      </button>
    </section>
  );
}
export function Usage({
  db,
  enabled,
}: {
  db: SupabaseClient;
  enabled: boolean;
}) {
  const [data, set] = useState<Row>(),
    [note, say] = useState("");
  async function load() {
    say("Loading…");
    const { data, error } = await db.rpc("iq_activity");
    if (error || !data) {
      say("Activity unavailable. Retry.");
      set(undefined);
      return;
    }
    set(data);
    say("");
  }
  const weeks: Row[] = data?.weeks || [],
    current = weeks.at(-1),
    prior = weeks.at(-2);
  return (
    <details
      className="tile usage"
      onToggle={(e) => {
        if (e.currentTarget.open) load();
      }}
    >
      <summary>My product activity · Last 8 weeks</summary>
      <p>
        Personal workspace only · UTC · Activity sync {enabled ? "on" : "off"}.
        Only opted-in actions are counted. Missing activity may mean tracking
        was off.
      </p>
      <button onClick={load}>Refresh activity</button> {note}
      {current && (
        <>
          <div className="miniStats">
            {[
              ["Active days", current.active_days + "/7"],
              ["Actions", current.actions],
              ["AI generations", current.generated],
              ["Copies", current.copied],
            ].map(([label, v]) => (
              <div key={label}>
                {label}
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <p>
            Last 7 days vs prior 7 · {current.actions - prior!.actions} change
            in actions. Active in {weeks.filter((w) => w.active_days).length} of
            8 weeks.
          </p>
          {weeks.some((w) => w.actions) ? (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={weeks}>
                <XAxis dataKey="start_day" tickFormatter={(v) => v.slice(5)} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="actions" fill="#6251ef" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p>No recorded activity over the last 56 days.</p>
          )}
          <h3>Feature usage · 28 days</h3>
          {data?.features.map((x: Row) => (
            <div className="log" key={x.action}>
              {x.action}
              <b>{x.uses} actions</b>
              {x.days} active days
            </div>
          ))}
        </>
      )}
    </details>
  );
}
export function Revenue({ entries, other }: { entries: any[]; other: any[] }) {
  const r = revenueSummary(entries),
    money = (n: number) =>
      "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const alternate = new Map<string, Row>(other);
  const keys = [...new Set([...entries, ...other].map((x) => x[0]))];
  const selected = new Map<string, Row>(entries);
  return (
    <div aria-live="polite">
      <div className="miniStats">
        {[
          ["Orders", r.orders],
          ["Attributed revenue", money(r.attributed)],
          ["Unattributed", money(r.total - r.attributed)],
          ["Average order", r.aov == null ? "—" : money(r.aov)],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <p>
        {r.credited} of {r.orders} orders linked to a click. Credit changes by
        model. It does not establish incremental sales.
      </p>
      <details>
        <summary>Compare with the other click model</summary>
        {keys.map((k) => {
          const diff =
            (selected.get(k)?.cents || 0) - (alternate.get(k)?.cents || 0);
          return (
            <p key={k}>
              {k} · {diff > 0 ? "+" : ""}
              {money(diff)} in the selected model
            </p>
          );
        })}
      </details>
    </div>
  );
}
