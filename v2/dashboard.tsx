import { Goal } from "./Insights";
import React, { useState } from "react";
import {
  AreaChart,
  Area,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from "recharts";
import {
  Search,
  Mail,
  Users,
  MousePointer2,
  Wallet,
  Sparkles,
  Bell,
  ArrowUpRight,
  Lightbulb,
} from "lucide-react";
import { type Row, sum, ratio } from "./logic";
import IQ from "./engine.js";
import { health, type useMonitor } from "./operations";
type Props = {
  rows: Row[];
  nav: (i: number) => void;
  open: (x: Row) => void;
  m: ReturnType<typeof useMonitor>;
};
const palette = ["#6251ef", "#c3bbff", "#dedee8", "#8dc3ff", "#f6ba97"];
export function Toolbar({
  rows,
  nav,
  open,
  m,
  title,
}: Props & { title: string }) {
  const [q, set] = useState("");
  const matches = q.trim()
    ? rows
        .filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()))
        .slice(0, 6)
    : [];
  function select(x: Row) {
    set("");
    open(x);
  }
  return (
    <header className="bar">
      <b>{title}</b>
      <div className="finder">
        <Search />
        <input
          type="search"
          placeholder="Search campaigns…"
          aria-label="Search campaigns"
          value={q}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") set("");
            if (e.key === "Enter" && matches.length) select(matches[0]);
          }}
        />
        {q.trim() && (
          <div>
            {matches.length
              ? matches.map((x) => (
                  <button key={x.id} onClick={() => select(x)}>
                    {x.name}
                  </button>
                ))
              : "No campaigns found"}
          </div>
        )}
      </div>
      <button
        aria-label={"Sync alerts · " + m.alerts.length}
        onClick={() => nav(7)}
      >
        <Bell />
        {m.alerts.length > 0 && <em>{m.alerts.length}</em>}
      </button>
      <button className="glow" onClick={() => nav(13)}>
        <Sparkles /> AI insights
      </button>
    </header>
  );
}
export function Dashboard({
  rows,
  nav,
  open,
  m,
  subs,
  sample,
  demoPeople,
  plan,
}: Props & {
  subs: Row[];
  sample: boolean;
  demoPeople: boolean;
  plan: (goal: string) => void;
}) {
  const sent = rows
    .filter(IQ.ran)
    .sort((a, b) => a.sent_at.localeCompare(b.sent_at));
  const top = [...sent]
    .sort((a, b) => b.clicks / b.delivered - a.clicks / a.delivered)
    .slice(0, 3);
  const counts = new Map<string, number>();
  for (const r of rows)
    counts.set(
      r.type || "Unclassified",
      (counts.get(r.type || "Unclassified") || 0) + 1,
    );
  const types = Array.from(counts, ([name, value]) => ({ name, value })).sort(
    (a, b) => b.value - a.value,
  );
  if (types.length > 5)
    types.push({ name: "Other", value: sum(types.splice(4), "value") });
  const num = (n: number) =>
    n.toLocaleString("en-IN", { maximumFractionDigits: 1 });
  const stats = [
    {
      title: "Total campaigns",
      icon: Mail,
      value: rows.length,
      sub: sent.length + " reported",
      link: 0,
    },
    {
      title: "Active contacts",
      icon: Users,
      value: num(subs.filter((x) => x.status === "active").length),
      sub: demoPeople ? "Sample" : "Imported",
      link: 3,
    },
    {
      title: "Open rate",
      icon: MousePointer2,
      value: ratio(sent, "opens"),
      sub: "Tracked",
      link: 0,
    },
    {
      title: "Revenue",
      icon: Wallet,
      value: sent.some((s) => s.revenue != null)
        ? "₹" + num(sum(sent, "revenue"))
        : "—",
      sub: "All dates",
      link: 0,
    },
  ];
  const bars = ["0–7", "8–30", "31–60", "61–90", "91+", "None"].map((name) => ({
    name,
    Contacts: 0,
  }));
  for (const x of subs) {
    const d = x.last_click_days;
    bars[
      d == null ? 5 : d <= 7 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4
    ].Contacts++;
  }
  const high = Math.max(...bars.map((b) => b.Contacts));
  const points = sent
    .slice(-30)
    .map((x) => ({ ...x, date: x.sent_at.slice(5).replace("-", "/") }));
  const axis = {
    axisLine: false,
    tickLine: false,
    tick: { fontSize: 10, fill: "#777788" },
  };
  const recent = [...sent].reverse().slice(0, 4);
  return (
    <div className="home">
      <div className="intro">
        <div>
          <h1>Campaign overview</h1>
          <p>
            {sample ? "Nilgiri Leaf · Sample campaigns" : "Imported campaigns"}{" "}
            · All dates · INR
          </p>
        </div>
        <button onClick={() => nav(0)}>View campaigns</button>
        <button className="primary" onClick={() => nav(1)}>
          Open studio <ArrowUpRight />
        </button>
      </div>
      {!!m.alerts.length && (
        <button className="warn" onClick={() => nav(7)}>
          {m.alerts[0]} · View alerts
        </button>
      )}
      <div className="numbers">
        {stats.map((s) => (
          <button className="tile" key={s.title} onClick={() => nav(s.link)}>
            <span>
              <s.icon />
              {s.title}
            </span>
            <div>
              <strong>{s.value}</strong>
              <small>{s.sub}</small>
            </div>
          </button>
        ))}
      </div>
      <Goal sent={sent} plan={plan} />
      <div className="charts">
        <section className="tile">
          <h3>Campaign performance</h3>
          <p>Last {points.length} reported sends</p>
          <div className="key">
            {["Opens", "Clicks", "Conversions"].map((k, i) => (
              <span key={k}>
                <i
                  style={{ background: [palette[0], "#9495a6", "#f2a567"][i] }}
                />
                {k}
              </span>
            ))}
          </div>
          {points.length ? (
            <ResponsiveContainer width="100%" height={177}>
              <AreaChart
                data={points}
                margin={{ right: 13, top: 10, bottom: 0, left: -19 }}
              >
                <defs>
                  <linearGradient id="lav" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#6351ee" stopOpacity=".19" />
                    <stop offset="1" stopColor="#6351ee" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#f2f2f6" />
                <XAxis dataKey="date" {...axis} minTickGap={16} />
                <YAxis {...axis} />
                <Tooltip
                  labelFormatter={(_, items) => items[0]?.payload?.name}
                />
                {["opens", "clicks", "conversions"].map((k, i) => (
                  <Area
                    key={k}
                    type="monotone"
                    dataKey={k}
                    stroke={[palette[0], "#9495a6", "#f2a567"][i]}
                    fill={i ? "none" : "url(#lav)"}
                    strokeWidth={1.8}
                    dot={{ r: 2 }}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            "No reported sends."
          )}
        </section>
        <section className="tile">
          <h3>Campaign types</h3>
          <p>Distribution</p>
          <div className="ring">
            <ResponsiveContainer width="100%" height={168}>
              <PieChart>
                <Pie
                  data={types}
                  dataKey="value"
                  innerRadius="58%"
                  outerRadius="97%"
                  startAngle={110}
                  endAngle={-250}
                  isAnimationActive={false}
                >
                  {types.map((x, i) => (
                    <Cell key={i} fill={palette[i]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div>
              {types[0]?.name}
              <strong>
                {rows.length
                  ? Math.round((100 * types[0].value) / rows.length) + "%"
                  : "—"}
              </strong>
            </div>
          </div>
          <div className="key">
            {types.map((x, i) => (
              <span key={i}>
                <i style={{ background: palette[i] }} />
                {x.name}
              </span>
            ))}
          </div>
        </section>
        <section className="tile">
          <button className="more" onClick={() => nav(0)}>
            View all
          </button>
          <h3>Top campaigns</h3>
          <p>Clicks per delivery</p>
          {top.map((x) => (
            <button className="leader" key={x.id} onClick={() => open(x)}>
              {x.name}
              <b>{ratio([x], "clicks")}</b>
              <progress max={1} value={x.clicks / x.delivered} />
            </button>
          ))}
          {!top.length && "No sends yet."}
        </section>
        <section className="tile">
          <h3>Audience engagement</h3>
          <p>Days since last click · {demoPeople ? "Sample" : "Imported"}</p>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={bars} margin={{ left: -27, top: 12 }}>
              <CartesianGrid vertical={false} stroke="#f5f5f7" />
              <XAxis {...axis} dataKey="name" interval={0} />
              <YAxis {...axis} allowDecimals={false} />
              <Tooltip />
              <Bar
                dataKey="Contacts"
                radius={[5, 5, 0, 0]}
                isAnimationActive={false}
              >
                {bars.map((b, i) => (
                  <Cell
                    key={i}
                    fill={b.Contacts === high ? palette[0] : "#e1defb"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </section>
        <section className="tile">
          <button className="more" onClick={() => nav(0)}>
            View all
          </button>
          <h3>Recent campaigns</h3>
          <div className="mini">
            <span>Campaign</span>
            <span>Sent</span>
            <span>Opens</span>
          </div>
          {recent.map((x) => (
            <button className="mini" key={x.id} onClick={() => open(x)}>
              <span>{x.name}</span>
              <span>{num(x.sent)}</span>
              <span>{x.opens == null ? "—" : num(x.opens)}</span>
            </button>
          ))}
          {!recent.length && "No sends yet."}
        </section>
        <section className="tile">
          <h3>Integration health</h3>
          {!m.signed ? (
            <p>Sign in to monitor your daily reports.</p>
          ) : !m.info ? (
            <p>Checking status…</p>
          ) : m.info.error ? (
            <p>Check sync alerts.</p>
          ) : !m.sources.length ? (
            <p>No connections yet.</p>
          ) : (
            m.sources.map((s) => (
              <p className="source" key={s.provider}>
                {s.provider === "hubspot" ? "HubSpot" : "Brevo"} · {health(s)}
              </p>
            ))
          )}
          <button className="glow" onClick={() => nav(7)}>
            <Lightbulb />
            Open sync monitor
          </button>
        </section>
      </div>
    </div>
  );
}
