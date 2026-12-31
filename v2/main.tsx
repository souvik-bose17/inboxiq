import { Client } from "./Client";
import { customerRoute } from "./customer.js";
import { Command } from "./Command";
import { Target as GoalIcon } from "lucide-react";
import { Analyst } from "./Analyst";
import { Sparkles as AnalystIcon } from "lucide-react";
import { Usage } from "./Insights";
import "./polish.css";
import { Watches } from "./Watches";
import { Health } from "./Health";
import { Desk, eligible as permitted } from "./desk";
import { Measure, CRM } from "./measure";
import { Journey, parseSeries, useSeries } from "./journeys";
import { Route, ChartColumn } from "lucide-react";
import { Live } from "./live";
import { Build, useFlows, parseFlows } from "./flows";
import { Workflow, PanelsTopLeft } from "lucide-react";
import { Spaces, personal, type Space } from "./spaces";
import { Marketplace } from "./marketplace";
import { Dashboard, Toolbar } from "./dashboard";
import { useMonitor, Tickets, Operations } from "./operations";
import { Plug, LayoutGrid, Activity, Inbox } from "lucide-react";
import { Cloud } from "./cloud";
import { Reports } from "./reports";
import { inspectExport, mapExport, pack, unpack } from "./logic";
import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ChartNoAxesCombined,
  PenLine,
  ShieldCheck,
  Users,
  FlaskConical,
  Mail,
  ArrowRight,
  Upload,
  Download,
  ArrowUpRight,
} from "lucide-react";
import { createClient } from "@supabase/supabase-js";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import sample from "./sample-campaigns.json";
import IQ from "./engine.js";
import DNS from "./domain.js";
import {
  campaignFields,
  audienceFields,
  readCSV,
  weekly,
  segment,
  ratio,
  pct,
  sum,
  type Row,
} from "./logic";
import "./style.css";
const isClient = customerRoute(
  location.pathname,
  location.hash,
  (() => {
    try {
      return Number(localStorage.getItem("iq.client.redirect"));
    } catch {
      return 0;
    }
  })(),
  Date.now(),
);
const preview =
  isClient && new URLSearchParams(location.search).get("preview") === "1";
if (isClient) document.title = "InboxIQ · Client workspace";
const db =
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
    ? createClient(
        import.meta.env.VITE_SUPABASE_URL,
        import.meta.env.VITE_SUPABASE_ANON_KEY,
      )
    : null;
const pages = [
  "Campaigns",
  "Studio",
  "Delivery",
  "Audience",
  "Growth",
  "Integrations",
  "Dashboard",
  "Sync monitor",
  "Tickets",
  "Automations",
  "Templates",
  "Journeys",
  "Measurement",
  "AI analyst",
  "Growth center",
];
const icons = [
  ChartNoAxesCombined,
  PenLine,
  ShieldCheck,
  Users,
  FlaskConical,
  Plug,
  LayoutGrid,
  Activity,
  Inbox,
  Workflow,
  PanelsTopLeft,
  Route,
  ChartColumn,
  AnalystIcon,
  GoalIcon,
];
const campaigns: Row[] = sample.campaigns.map((c, i) => ({
  ...c,
  type: ["Promotion", "Newsletter", "Lifecycle"][i % 3],
  opens: c.id === "c11" ? null : c.opens,
  bounces: c.sent ? Math.floor((c.sent - c.delivered) * 0.8) : null,
  complaints: c.sent ? i % 5 : null,
}));
const people = Array.from({ length: 120 }, (_, i) => ({
  id: "NL-" + (1000 + i),
  age_days: i < 6 ? 7 : 180,
  status: i % 11 ? "active" : "suppressed",
  last_click_days: i % 17 ? (i < 6 ? 2 : i % 97) : null,
  clicks_90d: i % 17 && i % 97 < 90 ? (i % 9) + 1 : 0,
  orders_90d: i % 4 ? 0 : 2,
}));
const fmt = (x: number) =>
  x.toLocaleString("en-IN", { maximumFractionDigits: 2 });
function saved<T>(key: string, init: T) {
  const [v, set] = state<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null") ?? init;
    } catch {
      return init;
    }
  });
  return [
    v,
    (x: T) => {
      set(x);
      try {
        localStorage.setItem(key, JSON.stringify(x));
      } catch {}
    },
  ] as const;
}
function download(name: string, text: string) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function DeliveryDemo() {
  const series = [
    {
      title: "Spam reports",
      rates: [
        0.04, 0.05, 0.04, 0.07, 0.06, 0.09, 0.11, 0.12, 0.16, 0.31, 0.19, 0.12,
        0.09, 0.06,
      ],
    },
    {
      title: "SPF",
      rates: [99, 99, 99, 100, 100, 99, 98, 97, 96, 94, 97, 98, 99, 100],
    },
    {
      title: "DKIM",
      rates: [100, 100, 99, 99, 100, 100, 99, 98, 96, 95, 99, 99, 100, 100],
    },
    {
      title: "DMARC",
      rates: [99, 99, 99, 99, 99, 99, 98, 97, 96, 93, 97, 98, 99, 99],
    },
  ];
  const [day, select] = state(9);
  const spam = series[0].rates[day];
  return (
    <details id="demo" className="vault">
      <summary>Postmaster demo · 14 days of fictional data</summary>
      <p>
        Sample only · tea.example · No Google account connected to this demo.
        Select a day to inspect the rates.
      </p>
      <div className="demoBars" aria-label="Daily spam report rate">
        {series[0].rates.map((v, i) => (
          <button
            key={i}
            aria-label={"Day " + (i + 1) + " spam " + v + "%"}
            title={"Day " + (i + 1) + " · " + v + "%"}
            aria-pressed={i === day}
            onClick={() => select(i)}
          >
            <span
              style={{
                height: (v / 0.35) * 100 + "%",
                background:
                  v >= 0.3 ? "#b13a32" : v >= 0.1 ? "#ab6909" : "#167869",
              }}
            />
            {i + 1}
          </button>
        ))}
      </div>
      <p>
        <b>Day {day + 1}</b> ·{" "}
        {spam >= 0.3
          ? "High spam rate. Check consent and recent changes before the next send."
          : spam >= 0.1
            ? "Review complaints by campaign and audience."
            : "Below the 0.1% review threshold."}
      </p>
      <KPI pairs={series.map((s) => [s.title, s.rates[day] + "%"])} />
      <p>
        SPF, DKIM and DMARC show authentication success. A change on the same
        day does not establish the cause of a spam spike.
      </p>
    </details>
  );
}

function Import({
  aud = false,
  apply,
}: {
  aud?: boolean;
  apply: (rows: Row[]) => void;
}) {
  const [error, set] = state("");
  const [mapping, map] = state<ReturnType<typeof inspectExport> | null>(null);
  return (
    <>
      <p>
        {aud ? "CRM" : "ESP"} export · Import a CSV to match custom column
        names. Use the template for a direct import.
      </p>
      <div className="row">
        <button
          onClick={() =>
            download(
              "template.csv",
              (aud ? audienceFields : campaignFields) +
                "\n" +
                (aud
                  ? "A1,active,180,50,2,0"
                  : "Spring,2026-03-01,1000,980,400,40,5,100,1,10,0,Promotion"),
            )
          }
        >
          <Download /> Template
        </button>
        <label className="btn" id="importBox">
          <Upload /> Import CSV
          <input
            type="file"
            accept=".csv"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              map(null);
              try {
                if (f.size > 2000000) throw Error("Limit 2 MB");
                const text = await f.text();
                const details = inspectExport(text, aud);
                if (
                  details.headers.every((h) => details.fields.includes(h)) &&
                  details.fields
                    .slice(0, aud ? 6 : 8)
                    .every((h) => details.headers.includes(h))
                )
                  apply(readCSV(text, aud));
                else map(details);
                set("");
              } catch (x) {
                set(String(x));
              }
            }}
          />
        </label>
        <button
          onClick={() => {
            map(null);
            apply(aud ? people : campaigns);
            set("");
          }}
        >
          Reset
        </button>
      </div>
      {mapping && (
        <article>
          <h3>Map your {aud ? "CRM" : "ESP"} export</h3>
          <p>
            {mapping.rows.length} rows · Match each required field (*) to one
            column. Only mapped fields will be imported. Remove personal
            information before importing.
          </p>
          <p>
            {aud
              ? "Use pseudonymous IDs and status values active, suppressed, unsubscribed or unknown. Active requires confirmed consent."
              : "Use YYYY-MM-DD dates, unique opens and clicks, counts rather than percentages, and INR revenue. Leave optional fields blank if unknown."}
          </p>
          <div className="mapping">
            {mapping.fields.map((f, i) => (
              <label key={f}>
                {f}
                {aud ||
                [
                  "name",
                  "sent_at",
                  "sent",
                  "delivered",
                  "clicks",
                  "conversions",
                  "revenue",
                ].includes(f)
                  ? " *"
                  : ""}
                <select
                  value={mapping.mapping[i]}
                  onChange={(e) => {
                    set("");
                    map({
                      ...mapping,
                      mapping: mapping.mapping.map((v, j) =>
                        j === i ? Number(e.target.value) : v,
                      ),
                    });
                  }}
                >
                  <option value={-1}>Skip column</option>
                  {mapping.headers.map((h, j) => (
                    <option key={j} value={j}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <button
            className="primary"
            onClick={() => {
              try {
                apply(mapExport(mapping));
                map(null);
                set("");
              } catch (x) {
                set(String(x));
              }
            }}
          >
            Import mapped rows
          </button>{" "}
          <button
            onClick={() => {
              map(null);
              set("");
            }}
          >
            Cancel import
          </button>
        </article>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function KPI({ pairs }: { pairs: any[][] }) {
  return (
    <div className="stats">
      {pairs.map(([k, v]) => (
        <article key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </article>
      ))}
    </div>
  );
}
function field(
  k: string,
  v: string,
  set: (s: string) => void,
  opts?: string[],
  type = "text",
) {
  return (
    <label>
      {k}
      {opts ? (
        <select value={v} onChange={(e) => set(e.target.value)}>
          {opts.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : (
        <input
          type={type}
          value={v}
          maxLength={300}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </label>
  );
}
function Account() {
  const [owner, set] = state<string | null>(null);
  useEffect(() => {
    const sub = db?.auth.onAuthStateChange((_, s) => set(s?.user.id || ""));
    return () => sub?.data.subscription.unsubscribe();
  }, []);
  if (db && owner === null && !preview)
    return <p role="status">Opening InboxIQ…</p>;
  if (isClient) {
    if (!db) return <p>Sign-in unavailable. Please try again later.</p>;
    return (
      <Client
        key={owner || "guest"}
        db={db}
        owner={owner || ""}
        preview={preview}
        icons={icons}
        renderTool={(page, navigate) => (
          <App
            owner={owner || ""}
            space={personal}
            changeSpace={() => {}}
            embedded={page}
            navigate={navigate}
          />
        )}
      />
    );
  }
  return <Session key={owner || ""} owner={owner || ""} />;
}
function Session({ owner }: { owner: string }) {
  const [space, changeSpace] = state<Space>(personal);
  return (
    <App key={space.id} owner={owner} space={space} changeSpace={changeSpace} />
  );
}
function App({
  embedded,
  navigate,
  owner,
  space,
  changeSpace,
}: {
  owner: string;
  space: Space;
  changeSpace: (s: Space) => void;
  embedded?: number;
  navigate?: (i: number) => void;
}) {
  const [sourcePage, openSource] = state("");
  const partition = owner + "." + space.id;
  function launch(i: number, k: string) {
    if (!owner && ["hubspot", "brevo"].includes(k)) {
      const el = document.getElementById("settings") as HTMLDetailsElement;
      el.open = true;
      el.scrollIntoView({ block: "center" });
      el.querySelector<HTMLInputElement>("input[type=email]")?.focus();
      return;
    }
    nav(i);
    openSource(k);
  }
  useEffect(() => {
    if (!sourcePage) return;
    const index =
      sourcePage === "dns"
        ? "dnsCheck"
        : sourcePage === "google" && !owner
          ? "demo"
          : ["audience", "campaigns"].includes(sourcePage)
            ? "importBox"
            : "provider";
    const el = document.getElementById(index);
    if (el instanceof HTMLDetailsElement) el.open = true;
    el?.scrollIntoView({ block: "start" });
    openSource("");
  }, [sourcePage]);
  const [revision, change] = state(0);
  const [reports, report] = state<Row>({}),
    [archive, archived] = state("");

  const [localPage, go] = state(6),
    page = embedded ?? localPage,
    [rows, load] = state(campaigns),
    [subs, importSubs] = state<Row[]>(people),
    [picked, pick] = state("c07"),
    [start, from] = state(""),
    [end, to] = state(""),
    [type, filter] = state("All"),
    [status, show] = state("All"),
    [against, compare] = state(""),
    [group, choose] = state("All");
  const names: Record<string, string> = {
    gemini: "Gemini",
    cloudflare: "Cloudflare Workers AI",
    openai: "OpenAI",
  };
  const [available, setAvailable] = state<string[]>([]),
    [provider, selectProvider] = state(""),
    [sampleOnly, confirmSample] = state(false);
  useEffect(() => {
    confirmSample(false);
  }, [page]);
  const aiReady = available.includes(provider);
  const consentNeeded = provider === "gemini" && !sampleOnly;
  useEffect(() => {
    if (!db || !/^https?:$/.test(location.protocol)) return;
    const controller = new AbortController();
    fetch("/api/generate", {
      method: "HEAD",
      signal: controller.signal,
      cache: "no-store",
    })
      .then((r) => {
        const ready =
          r.status === 204
            ? (r.headers.get("X-InboxIQ-Providers") || "")
                .split(",")
                .filter((x) => Object.hasOwn(names, x))
            : [];
        setAvailable(ready);
        selectProvider(ready[0] || "");
      })
      .catch(() => setAvailable([]));
    return () => controller.abort();
  }, []);
  const [email, setEmail] = state(""),
    [logged, login] = state(false),
    [notice, msg] = state(""),
    [usage, count] = saved<Row>("usage." + partition, {}),
    [sync, toggle] = state(false);
  useEffect(() => {
    let activeUser: string | undefined;
    const sub = db?.auth.onAuthStateChange((_, s) => {
      if (activeUser !== s?.user.id) {
        toggle(false);
        msg("");
        setEmail("");
      }
      activeUser = s?.user.id;
      login(!!s);
    });
    return () => sub?.data.subscription.unsubscribe();
  }, []);
  function track(action: string) {
    count({ ...usage, [action]: (usage[action] || 0) + 1 });
    if (sync && logged && !space.id && action !== "Integrations")
      db?.from("events")
        .insert({ action })
        .then(({ error }) => {
          if (error) msg("Sync failed");
        });
  }
  function nav(i: number) {
    confirmSample(false);
    if (navigate) navigate(i);
    else go(i);
    if (i < 6) track(pages[i]);
    window.scrollTo(0, 0);
  }
  const filtered = rows.filter(
    (x) =>
      (!start || x.sent_at >= start) &&
      (!end || (x.sent_at && x.sent_at <= end)) &&
      (type === "All" || x.type === type) &&
      (status === "All" || x.status === status),
  );
  const sent = filtered
    .filter(IQ.ran)
    .sort((a, b) => a.sent_at.localeCompare(b.sent_at));
  const ranked = IQ.ranked(sent),
    top = ranked[0],
    c = filtered.find((x) => x.id === picked) || top?.c || filtered[0],
    other =
      sent.find((x) => x.id === against && x !== c) ||
      sent.find((x) => x !== c);
  const d = c ? IQ.diagnose(c, sent) : null;
  const total = sum(sent, "delivered"),
    rev = sum(sent, "revenue");
  const seg = subs.map(segment),
    groups = Array.from(new Set(seg.map((x) => x.group))),
    members = seg.filter((x) => group === "All" || group === x.group);
  const sampleMode = rows === campaigns;
  const [domain, setDomain] = state(""),
    [selector, setSel] = state(""),
    [history, save] = state<Row[]>([]),
    [busy, wait] = state(false),
    [error, err] = state("");
  async function check() {
    const host = DNS.clean(domain);
    if (!host || !/^([\w-]{1,63})?$/.test(selector))
      return err("Check the domain and selector.");
    wait(true);
    err("");
    try {
      const res = await DNS.check(host, selector);
      if (res.missing)
        err(
          host +
            " · DNS returned NXDOMAIN. Check the spelling and DNS publication before retrying. No score calculated.",
        );
      else
        save(
          [
            {
              host,
              selector,
              time: new Date().toLocaleString(),
              items: res.items,
            },
            ...history,
          ].slice(0, 12),
        );
    } catch {
      err("DNS unavailable. Retry later.");
    } finally {
      wait(false);
    }
  }
  const [form, edit] = state<Row>({}),
    [draft, write] = state(""),
    [source, tag] = state(""),
    [thinking, think] = state(false),
    [growth, advise] = state(""),
    [rating, rate] = state("");
  const base: Row = {
    Goal: c?.goal || "",
    Audience: c?.audience || "",
    Subject: c?.subject || "",
    Tone: "Friendly",
    Brand: "Nilgiri Leaf",
    Offer: "",
    CTA: "Explore the collection",
    Brief: c?.brief || "",
    Instruction: "",
  };
  const brief = { ...base, ...form };
  const [reviews, review] = saved<Row>("reviews." + partition, {});
  const providerPicker = (canUseGemini: boolean) => (
    <div>
      <label>
        AI provider
        <select
          disabled={thinking || !available.length}
          value={provider}
          onChange={(e) => {
            selectProvider(e.target.value);
            confirmSample(false);
          }}
        >
          {!available.length && <option value="">No provider connected</option>}
          {Object.entries(names).map(([id, name]) => (
            <option key={id} value={id} disabled={!available.includes(id)}>
              {name}
              {available.includes(id) ? "" : " · unavailable"}
            </option>
          ))}
        </select>
      </label>
      {provider === "gemini" && (
        <>
          <p>
            India pilot · Google may review free-tier inputs and outputs. Use
            fictional examples only.
          </p>
          {canUseGemini ? (
            <label>
              <input
                type="checkbox"
                checked={sampleOnly}
                onChange={(e) => confirmSample(e.target.checked)}
              />{" "}
              I confirm this example contains only fictional data.
            </label>
          ) : (
            <p>Reset imported data to use Gemini.</p>
          )}
        </>
      )}
      {aiReady && !logged && <p>Sign in from Workspace settings to use AI.</p>}
    </div>
  );
  async function generate(mode: string, input: string) {
    if (!aiReady || consentNeeded) return;
    confirmSample(false);
    think(true);
    try {
      const token = (await db?.auth.getSession())?.data.session?.access_token;
      if (!token) throw Error();
      const r = await fetch("/api/generate", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode,
          brief: input,
          provider,
          sampleOnly: provider === "gemini" && sampleOnly,
        }),
        signal: AbortSignal.timeout(25000),
      });
      const j = await r.json();
      if (
        !r.ok ||
        j.provider !== provider ||
        typeof j.text !== "string" ||
        !j.text.trim()
      )
        throw Error();
      if (mode !== "draft" && mode !== "growth") {
        track("Generated");
        return (
          names[provider] +
          " · " +
          j.model +
          " · Review before use\n\n" +
          j.text
        );
      }
      if (mode === "draft") {
        write(j.text);
        tag(names[provider] + " · " + j.model + " • review before use");
      } else advise(names[provider] + " · " + j.model + "\n" + j.text);
      track("Generated");
    } catch {
      if (mode !== "draft" && mode !== "growth") return;
      if (mode === "draft") {
        if (!draft) template("AI unavailable • local template");
        else tag("Request failed • previous draft retained");
      } else advise("AI unavailable. Use the evidence cards below.");
    } finally {
      think(false);
    }
  }
  function template(label: string) {
    const f = IQ.fallback(
      brief,
      d?.key,
      c?.subject === brief.Subject ? c?.saved : null,
    );
    write(
      [
        ...f.subjectLines,
        "Preview • " + f.previewText,
        "Hi there,",
        brief.Brief,
        brief.Offer,
        brief.CTA,
        brief.Brand,
        "Editing notes",
        ...f.contentSuggestions,
        f.experiment,
        f.rationale,
      ]
        .filter(Boolean)
        .join("\n\n"),
    );
    tag(label);
  }
  const wk = weekly(sent);
  const lastDate = Date.parse(wk.at(-1)?.sent_at || "");
  const previous = sent.filter((r) => {
    const days = (lastDate - Date.parse(r.sent_at)) / 86400000;
    return days >= 7 && days < 14;
  });
  const cool = seg.filter((x) => x.group === "Cooling").length;
  const evidence =
    "Latest 7 days ending " +
    (wk.at(-1)?.sent_at || "—") +
    " • " +
    wk.length +
    " sends • " +
    fmt(sum(wk, "delivered")) +
    " delivered • " +
    ratio(wk, "clicks") +
    " CTR • ₹" +
    fmt(sum(wk, "revenue")) +
    " revenue • Previous 7 days CTR " +
    ratio(previous, "clicks");
  const tasks: Row[] = [
    ...(history[0]?.items
      .filter((i: Row) => ["bad", "warn"].includes(i.s))
      .map((i: Row) => ({
        id: history[0].host + i.k,
        title: i.t,
        proof: history[0].host,
        step: i.a,
        metric: "Repeat the DNS check after review",
        weight: 5,
      })) || []),
    ...ranked.slice(0, 4).map(({ c: x, d: y }: any) => ({
      id: "campaign-" + x.id,
      title: x.name,
      proof: y.why,
      step: y.a[0],
      metric:
        y.key === "list"
          ? "Delivery rate"
          : y.key === "page"
            ? "Conversions per delivery"
            : "Clicks per delivery",
      weight: 4,
      extra: y.size,
    })),
    ...(cool
      ? [
          {
            title: "Re-engage cooling readers",
            proof: cool + " opted-in records last clicked 31–60 days ago",
            step: "Test a preference reminder against the regular email. Recheck consent before sending.",
            metric: "Clicks per delivery",
            weight: 3,
          },
        ]
      : []),
    ...(sent.length
      ? [
          {
            title: "Test send time",
            proof:
              sent.length + " sent campaigns in view. Timing effect unknown.",
            step: "Randomly split eligible readers between 9 am and 4 pm in their local time. Keep copy fixed.",
            metric: "Clicks per delivery",
            weight: 2,
          },
        ]
      : []),
  ];
  const [plans, record] = state<Row>({}),
    [temp, remember] = state<Row>({});
  const local = sampleMode && subs === people;
  const plan = local ? plans : temp;
  const [copy, done] = state("");
  const summary = [
    subs === people ? "Fictional audience" : "Imported audience",
    sampleMode ? "Sample campaigns" : "Imported campaigns",
    evidence,
    "Across the current filters",
    ...tasks.map((t) =>
      [
        t.title,
        t.proof,
        t.step,
        t.metric,
        plan[t.id || t.title]?.status,
        plan[t.id || t.title]?.outcome,
      ].join(" • "),
    ),
  ].join("\n\n");
  const workflows = useFlows();
  const series = useSeries();
  const [live, setLive] = state(!!owner);
  const [noticeFlow, announce] = state("");
  function snapshot() {
    return {
      version: 1,
      workflows: JSON.stringify(workflows.list),
      series: JSON.stringify(series.series),
      rows: sampleMode ? null : pack(rows),
      subs: subs === people ? null : pack(subs, true),
      form,
      plan,
      reports,
      history,
      fields: {
        picked,
        start,
        end,
        type,
        status,
        against,
        group,
        draft,
        source,
        growth,
        summary,
      },
    };
  }
  function restore(x: Row) {
    const r = unpack(x),
      f = x.fields;
    const parsed = parseSeries(x.series);
    workflows.restore(parseFlows(x.workflows));
    series.set(parsed);
    announce("");
    load(r.rows ?? campaigns);
    importSubs(r.subs ?? people);
    pick(f.picked);
    from(f.start);
    to(f.end);
    filter(f.type);
    show(f.status);
    compare(f.against);
    choose(f.group);
    edit(x.form);
    write(f.draft);
    tag(f.source);
    advise(f.growth);
    archived(f.summary);
    record(!r.rows && !r.subs ? x.plan : {});
    remember(r.rows || r.subs ? x.plan : {});
    change((n) => n + 1);
    report(x.reports);
    confirmSample(false);
    done("");
    rate("");
    save(x.history || []);
    setDomain("");
    setSel("");
    err("");
  }
  const [target, setTarget] = state("");
  const monitor = useMonitor(db, owner, space.id, page);
  const props = {
    rows,
    nav,
    m: monitor,
    open: (x: Row) => {
      from("");
      to("");
      filter("All");
      show("All");
      pick(x.id);
      nav(0);
    },
  };
  return (
    <div className={embedded != null ? "frame iqEmbedded" : "frame"}>
      <aside>
        <h2>
          <Mail /> InboxIQ
        </h2>
        <small>WORKSPACE</small>
        <nav>
          {[
            6,
            14,
            13,
            0,
            1,
            9,
            3,
            10,
            11,
            12,
            2,
            4,
            5,
            7,
            ...(!isClient && monitor.info?.operator ? [8] : []),
          ].map((i) => {
            const p = pages[i];
            const Icon = icons[i];
            return (
              <button
                key={p}
                className={i === page ? "active" : ""}
                onClick={() => nav(i)}
              >
                <Icon />
                {p}
              </button>
            );
          })}
        </nav>
        <details id="settings">
          <summary>Workspace settings</summary>
          <a href="/client" target="_blank" rel="noopener">
            Open client dashboard ↗
          </a>
          <p>Local activity since first use</p>
          {Object.entries(usage).map(([k, v]) => (
            <p key={k}>
              {k} · {v}
            </p>
          ))}
          <button onClick={() => count({})}>Reset activity</button>
          {!db ? (
            <p>Offline edition • AI and account sync disabled</p>
          ) : logged ? (
            <>
              {!space.id && (
                <label>
                  <input
                    type="checkbox"
                    checked={sync}
                    onChange={() => toggle(!sync)}
                  />{" "}
                  Share future action names and timestamps with Supabase
                </label>
              )}
              <button onClick={() => db.auth.signOut()}>Sign out</button>
            </>
          ) : (
            <>
              {field("Email", email, setEmail, undefined, "email")}
              <button
                onClick={async () => {
                  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
                    msg("Enter a valid email address");
                    return;
                  }
                  if (!["http:", "https:"].includes(location.protocol)) {
                    msg("Sign in from the hosted app");
                    return;
                  }
                  let r = await db.auth.signInWithOtp({
                    email: email.trim(),
                    options: {
                      emailRedirectTo: location.origin + location.pathname,
                    },
                  });
                  msg(r.error?.message || "Check your inbox");
                }}
              >
                Email sign-in link
              </button>
            </>
          )}
          <p role="status">{notice}</p>
        </details>
        <div className="profile">
          <span>IQ</span>
          <div>
            {space.title}
            <p>{owner ? "Signed in" : "Local preview"}</p>
          </div>
        </div>
      </aside>
      <main>
        {isClient && (
          <p>
            Planning data ·{" "}
            {sampleMode ? "Fictional sample" : "Imported campaigns"} · Separate
            from the connected report above
          </p>
        )}
        <Toolbar key={`toolbar-${page}`} {...props} title={pages[page]} />
        {page !== 6 && page < 6 && (
          <p className="context">
            {space.title} ·{" "}
            {sampleMode ? "Nilgiri Leaf · Sample" : "Imported campaigns"} · INR
          </p>
        )}
        {db && owner && (
          <div className="vaults">
            {!isClient && (
              <Spaces
                db={db}
                current={space}
                owner={owner}
                change={changeSpace}
              />
            )}
            <Cloud
              space={space}
              db={db}
              owner={owner}
              snapshot={snapshot}
              restore={restore}
              locked={thinking || busy}
            />
          </div>
        )}
        {page === 6 && series.ready > 0 && (
          <button onClick={() => nav(11)}>
            {series.ready} journey steps due
          </button>
        )}
        {(page === 3 || page === 11) && (
          <Desk
            key={`desk-${page}`}
            m={monitor}
            model={series}
            consent={page === 3}
            clear={() => workflows.update([])}
          />
        )}
        {page === 11 && (
          <Journey
            model={series}
            open={(text) => {
              if (thinking || (draft && !confirm("Replace Studio draft?")))
                return;
              write(text);
              tag("Journey draft");
              rate("");
              done("");
              nav(1);
            }}
          />
        )}
        {page === 14 && (
          <Command
            key={`command-${revision}`}
            sent={sent}
            plan={plan}
            update={local ? record : remember}
            source={sampleMode ? "Sample campaigns" : "Imported campaigns"}
            nav={nav}
            run={generate}
            disabled={
              !logged ||
              !aiReady ||
              consentNeeded ||
              (provider === "gemini" && !local)
            }
            busy={thinking}
            picker={providerPicker(local)}
            reset={() => confirmSample(false)}
          />
        )}
        {page === 13 && (
          <Analyst
            rows={rows}
            people={subs}
            sample={local}
            provider={provider}
            picker={providerPicker(local)}
            run={generate}
            disabled={
              !logged ||
              !aiReady ||
              consentNeeded ||
              (provider === "gemini" && !local)
            }
            busy={thinking}
            reset={() => confirmSample(false)}
          />
        )}
        {page === 12 && (
          <>
            <Measure />
            {db && owner && !space.id && <Usage db={db} enabled={sync} />}
          </>
        )}
        {page === 3 && <CRM m={monitor} />}
        {(page === 9 || page === 10) && (
          <Build
            key={`build-${page}`}
            model={workflows}
            rows={subs === people ? subs : permitted(subs, monitor)}
            sample={subs === people}
            library={page === 10}
            studio={(text, values) => {
              if (thinking) {
                alert("Wait for generation to finish.");
                return;
              }
              if (draft && !confirm("Replace your current Studio draft?"))
                return;
              edit(values);
              write(text);
              tag("Template · review placeholders");
              rate("");
              done("");
              nav(1);
            }}
          />
        )}
        {page === 6 && owner && (
          <div className="row">
            <button
              className={live ? "primary" : ""}
              onClick={() => setLive(true)}
            >
              Connected data
            </button>
            <button
              className={!live ? "primary" : ""}
              onClick={() => setLive(false)}
            >
              {sampleMode ? "Sample campaigns" : "Imported campaigns"}
            </button>
          </div>
        )}
        {page === 6 && live && <Live m={monitor} nav={nav} />}
        {page === 6 && !live && (
          <Dashboard
            plan={(v) => {
              setTarget(v);
              nav(4);
            }}
            {...props}
            subs={subs}
            sample={sampleMode}
            demoPeople={subs === people}
          />
        )}
        {page === 7 && (
          <>
            <h1>Sync monitor</h1>
            <p>{space.title} · Integration health and activity</p>
            <Operations m={monitor} nav={nav} />
          </>
        )}
        {page === 8 &&
          (!isClient && monitor.info?.operator ? (
            <Tickets request={monitor.request} />
          ) : (
            <p>Operator access required.</p>
          ))}
        {page < 6 && (
          <>
            <h1>
              {
                [
                  "Campaign intelligence",
                  "Email studio",
                  "Deliverability",
                  "Audience intelligence",
                  "Growth lab",
                  "Integration Marketplace",
                ][page]
              }
            </h1>
            <p>
              {
                [
                  "Find where engagement drops and decide what to test next.",
                  "Turn a campaign brief into an editable email.",
                  "Review sending signals and public DNS records.",
                  "Explore engagement by recency, clicks and purchases.",
                  "Review the evidence, run a test and record the result.",
                  "Choose a source to bring data into this workspace.",
                ][page]
              }
            </p>
          </>
        )}
        {page === 5 && (
          <Marketplace
            key={JSON.stringify([owner, space.id])}
            db={db}
            title={space.title}
            team={space.id}
            signed={!!db && !!owner}
            nav={launch}
            reports={reports}
            sample={sampleMode}
            fictional={subs === people}
            checked={!!history.length}
          />
        )}
        {page === 2 && <DeliveryDemo />}
        {page === 4 && archive && (
          <details className="vault">
            <summary>Saved recommendations and outcomes</summary>
            <pre>{archive}</pre>
          </details>
        )}
        {db && owner && (page === 0 || page === 2 || page === 3) && (
          <Reports
            key={page + "-" + revision}
            team={space.id}
            delivery={page === 2}
            crm={page === 3}
            db={db}
            reports={reports}
            report={report}
          />
        )}
        {page === 0 && (
          <>
            <Import
              key={revision}
              apply={(r) => {
                load(r);
                setLive(false);
                from("");
                to("");
                filter("All");
                show("All");
                pick("");
                tag("");
                done("");
                edit({ Brand: r === campaigns ? "Nilgiri Leaf" : "" });
                write("");
                advise("");
                remember({});
                archived("");
              }}
            />
            <div className="row">
              {field("From", start, from, undefined, "date")}
              {field("Until", end, to, undefined, "date")}
              {field("Type", type, filter, [
                "All",
                ...new Set(rows.map((x) => x.type)),
              ])}
              {field("Status", status, show, ["All", "Sent", "Draft"])}
            </div>
            <KPI
              pairs={[
                ["Delivered", fmt(total)],
                ["Click rate", ratio(sent, "clicks")],
                ["Order rate", ratio(sent, "conversions")],
                ["Revenue", "₹" + fmt(rev)],
              ]}
            />
            <div className="split">
              <article>
                <h3>Click rate by send</h3>
                {sent.length ? (
                  <ResponsiveContainer width="100%" height={190}>
                    <AreaChart
                      data={sent.map((x) => ({
                        date: x.sent_at.slice(5),
                        CTR: +((x.clicks * 100) / x.delivered).toFixed(2),
                      }))}
                    >
                      <CartesianGrid vertical={false} stroke="#edf0ef" />
                      <XAxis dataKey="date" fontSize={11} />
                      <YAxis width={38} unit="%" fontSize={11} />
                      <Tooltip />
                      <Area
                        dataKey="CTR"
                        stroke="#087969"
                        strokeWidth={3}
                        fill="#bbebda"
                        dot
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <p>No sends in view</p>
                )}
              </article>
              <article className="dark">
                <small>PRIORITY REVIEW</small>
                <h2>{top?.c.name || "No priority flagged"}</h2>
                <p>{top?.d.why || "Compare more sent campaigns."}</p>
                {top && (
                  <button
                    onClick={() => {
                      pick(top.c.id);
                      document.getElementById("detail")?.scrollIntoView();
                    }}
                  >
                    Review campaign <ArrowUpRight />
                  </button>
                )}
              </article>
            </div>
            <article>
              <h3>Campaigns · {filtered.length}</h3>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Campaign",
                        "Sent",
                        "Delivered",
                        "Open",
                        "CTR",
                        "Order rate",
                        "₹ / delivered",
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((x) => (
                      <tr key={x.id} className={x === c ? "chosen" : ""}>
                        <td>
                          <button
                            onClick={() => {
                              pick(x.id);
                              document
                                .getElementById("detail")
                                ?.scrollIntoView();
                            }}
                          >
                            {x.name}
                          </button>
                        </td>
                        <td>{x.sent_at || "Draft"}</td>
                        <td>{x.delivered ?? "—"}</td>
                        <td>{ratio([x], "opens")}</td>
                        <td>{ratio([x], "clicks")}</td>
                        <td>{ratio([x], "conversions")}</td>
                        <td>
                          {x.delivered
                            ? (x.revenue / x.delivered).toFixed(2)
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                Unique opens, unique clicks and orders use delivered mail as
                denominator. Open tracking is approximate. Missing values show
                —. Imports stay in this tab unless saved.
              </p>
            </article>
            {c && (
              <article id="detail">
                <h2>{c.name}</h2>
                <h3>{d.h}</h3>
                <p>
                  {d.why} {d.no}
                </p>
                {d.a.map((x: string) => (
                  <p key={x}>{x}</p>
                ))}
                {other && c.delivered && (
                  <>
                    {field(
                      "Compare CTR with",
                      other.name,
                      (n) => compare(sent.find((x) => x.name === n)?.id),
                      sent.filter((x) => x !== c).map((x) => x.name),
                    )}
                    <h3>
                      {ratio([c], "clicks")} vs {ratio([other], "clicks")}
                    </h3>
                  </>
                )}
                <button
                  className="primary"
                  onClick={() => {
                    edit({ Brand: sampleMode ? "Nilgiri Leaf" : "" });
                    write("");
                    rate("");
                    tag("");
                    done("");
                    nav(1);
                  }}
                >
                  Start a new draft <ArrowRight />
                </button>
              </article>
            )}
          </>
        )}
        {page === 1 && (
          <div className="split">
            <article>
              <h3>Campaign brief</h3>
              {Object.keys(base).map((k) => (
                <React.Fragment key={k}>
                  {field(k, brief[k], (v) => {
                    confirmSample(false);
                    edit({ ...brief, [k]: v });
                  })}
                </React.Fragment>
              ))}
              <p>
                Use non-confidential, non-personal copy only. Only the selected
                provider receives the fields above when you choose Generate. The
                local template uses saved sample lines or fill-in prompts.
              </p>
              {providerPicker(sampleMode)}
              <div className="row">
                <button
                  disabled={thinking}
                  onClick={() => template("Local template")}
                >
                  Use template
                </button>
                <button
                  className="primary"
                  disabled={
                    !aiReady ||
                    !logged ||
                    thinking ||
                    !brief.Brief ||
                    consentNeeded ||
                    (provider === "gemini" && !sampleMode)
                  }
                  onClick={() => generate("draft", JSON.stringify(brief))}
                >
                  {!aiReady
                    ? "AI unavailable"
                    : thinking
                      ? "Writing…"
                      : logged
                        ? "Generate with " + names[provider]
                        : "Sign in for AI"}
                </button>
              </div>
            </article>
            <article>
              <h3>Editable draft</h3>
              <p>{source}</p>
              <textarea
                aria-label="Editable draft"
                rows={19}
                value={draft}
                onChange={(e) => {
                  write(e.target.value);
                  done("");
                }}
              />
              <p>
                Brief readiness ·{" "}
                {
                  [
                    brief.Goal,
                    brief.Audience,
                    brief.Subject,
                    brief.CTA,
                    brief.Brief,
                  ].filter((v) => v.trim()).length
                }
                /5 fields filled. No performance prediction.
              </p>
              <p>
                Subject checklist ·{" "}
                {IQ.checkSubject(brief.Subject)
                  .map((x: any) => x[1])
                  .join(" • ")}
              </p>
              {field("Your review", rating, rate, [
                "",
                "Useful",
                "Needs editing",
                "Off brand",
                "Unsupported claim",
              ])}
              <button
                disabled={!rating || !draft}
                onClick={() => {
                  review({ ...reviews, [rating]: (reviews[rating] || 0) + 1 });
                  rate("");
                }}
              >
                Record review
              </button>
              <p>
                {Object.entries(reviews)
                  .map(([k, v]) => k + " · " + v)
                  .join(" / ")}
              </p>
              <button
                disabled={!draft}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(draft);
                    done("Copied");
                    track("Copied");
                  } catch {
                    done("Select text above and copy manually");
                  }
                }}
              >
                Copy draft
              </button>{" "}
              {copy}
            </article>
          </div>
        )}
        {page === 2 && (
          <>
            <KPI
              pairs={[
                ["Delivery", ratio(sent, "delivered", "sent")],
                ["Bounce / sent", ratio(sent, "bounces", "sent")],
                ["Complaint / delivered", ratio(sent, "complaints")],
                ["Unsubscribe", ratio(sent, "unsubscribes")],
              ]}
            />
            <p>
              Current campaign filters apply. Rates exclude rows missing that
              metric. Demo bounce and complaint counts are synthetic.
            </p>
            <article>
              <h3 id="dnsCheck">Check domain health</h3>
              <div className="row">
                {field("Domain", domain, setDomain)}
                {field("DKIM selector (optional)", selector, setSel)}
                <button className="primary" disabled={busy} onClick={check}>
                  {busy ? "Checking…" : "Check records"}
                </button>
              </div>
              <p>
                Queries Cloudflare DNS with Google as fallback. Last 12 checks
                stay in this tab unless saved. Record checks cannot determine
                reputation or inbox placement. SPF lookup counts are estimates.
              </p>
              <p role="alert">{error}</p>
            </article>
            <Watches
              m={monitor}
              domain={domain}
              selector={selector.trim().toLowerCase()}
            />
            {history[0] && !error && !busy && (
              <Health
                report={history[0]}
                previous={history
                  .slice(1)
                  .find(
                    (x) =>
                      x.host === history[0].host &&
                      x.selector === history[0].selector,
                  )}
              />
            )}
            {history[0] && (
              <article>
                <h3>Previous checks · {history[0].host}</h3>
                {(() => {
                  const h = history[0],
                    prev = history
                      .slice(1)
                      .find(
                        (x) => x.host === h.host && x.selector === h.selector,
                      );
                  if (!prev)
                    return (
                      <p>
                        Baseline recorded. Repeat with the same selector to
                        compare.
                      </p>
                    );
                  const diff = h.items.filter((i: Row) => {
                    const v = prev.items.find((x: Row) => x.k === i.k);
                    return (
                      i.s !== v?.s ||
                      JSON.stringify(i.r) !== JSON.stringify(v?.r)
                    );
                  });
                  return (
                    <p>
                      {diff.length
                        ? diff.map((i: Row) => i.k + " · " + i.t).join(" / ")
                        : "No status or displayed record changes"}{" "}
                      since {prev.time}
                    </p>
                  );
                })()}
              </article>
            )}
            {history.map((h, i) => (
              <article key={i}>
                <h3>
                  {h.host} · {h.time}
                </h3>
                {h.items.map((x: Row) => (
                  <details key={x.k}>
                    <summary>
                      {x.k} · {x.t}
                    </summary>
                    <p>
                      {x.p} {x.a}
                    </p>
                    <code>{x.r?.join(" ")}</code>
                  </details>
                ))}
              </article>
            ))}
            <button onClick={() => save([])}>Clear history</button>
          </>
        )}
        {page === 3 && (
          <>
            {noticeFlow && (
              <button onClick={() => nav(9)}>{noticeFlow} · Automations</button>
            )}
            <Import
              key={revision}
              aud
              apply={(x) => {
                importSubs(x);
                const eligible =
                  x === people ? [] : workflows.list.filter((f) => f.auto);
                const count = workflows.run(
                  eligible,
                  permitted(x, monitor),
                  x === people,
                );
                announce(
                  eligible.length ? count + " drafts queued for review" : "",
                );
                choose("All");
                remember({});
                archived("");
                advise("");
              }}
            />
            <p>
              {subs === people
                ? "120 fictional profiles, independent of the campaigns."
                : "Imported audience."}{" "}
              Use pseudonymous IDs only. Only active records qualify for
              outreach.
            </p>
            <div className="stats">
              {groups.map((g) => (
                <article key={g}>
                  <button onClick={() => choose(g)}>{g}</button>
                  <strong>{seg.filter((x) => x.group === g).length}</strong>
                </article>
              ))}
            </div>
            <article>
              {field("Segment", group, choose, ["All", ...groups])}
              <p>
                Score out of 100 combines last click (40 within 14 days, 25
                within 30, 10 within 60), 5 per click and 15 per order (each
                capped at 30). Inactive means over 60 days without a click and
                no recent order. This is a rule of thumb for churn risk.
              </p>
              <p>
                {group === "Cooling"
                  ? "Test one preference reminder."
                  : group === "Inactive"
                    ? "Review consent and reduce frequency."
                    : group === "Excluded"
                      ? "Do not contact these profiles."
                      : "Check consent and recency before selecting an audience."}
              </p>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "ID",
                        "Status",
                        "Last click (days)",
                        "Clicks · 90d",
                        "Orders · 90d",
                        "Score",
                        "Segment",
                      ].map((k) => (
                        <th key={k}>{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((x) => (
                      <tr key={x.id}>
                        {[
                          x.id,
                          x.status,
                          x.last_click_days ?? "—",
                          x.clicks_90d,
                          x.orders_90d,
                          x.score,
                          x.group,
                        ].map((v, i) => (
                          <td key={i}>{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </>
        )}
        {page === 4 && (
          <>
            <article className="dark">
              <small>WEEKLY REPORT</small>
              {target && (
                <p>
                  Planning target · {target}% click rate across all dates.
                  Weekly data below uses the current filters.{" "}
                  <button onClick={() => setTarget("")}>Clear target</button>
                </p>
              )}
              <h3>{evidence}</h3>
              <button onClick={() => download("InboxIQ-report.md", summary)}>
                Export report <Download />
              </button>
            </article>
            <p>
              {subs === people ? "Sample audience" : "Imported audience"} · DNS
              issues first, then campaign gaps, engagement and timing. Order
              estimates are hypothetical. Compare the existing version to one
              change over a full send cycle. Monitor complaints and
              unsubscribes.
            </p>
            <article>
              <h3>AI experiment planner</h3>
              <p>
                Only this aggregate summary will be submitted to the selected
                provider.
              </p>
              <p>
                {evidence} · Cooling audience {cool}
                {target && " · Planning target " + target + "% CTR"}
              </p>
              {providerPicker(local)}
              <button
                disabled={
                  !aiReady ||
                  !logged ||
                  thinking ||
                  !sent.length ||
                  consentNeeded ||
                  (provider === "gemini" && !local)
                }
                onClick={() =>
                  generate(
                    "growth",
                    evidence +
                      " Cooling audience " +
                      cool +
                      (target
                        ? " Planning target " +
                          target +
                          "% CTR, a goal only. Evaluate progress without forecasting."
                        : ""),
                  )
                }
              >
                {!aiReady
                  ? "AI unavailable"
                  : thinking
                    ? "Preparing…"
                    : logged
                      ? "Generate plan"
                      : "Sign in for AI"}
              </button>
              <pre>{growth}</pre>
            </article>
            {tasks.map((t, i) => {
              const key = t.id || t.title;
              const item = plan[key] || {};
              function update(k: string, v: string) {
                (local ? record : remember)({
                  ...plan,
                  [key]: { ...item, [k]: v },
                });
              }
              return (
                <article key={i}>
                  <small>
                    #{i + 1}　{t.weight >= 4 ? "REVIEW FIRST" : "EXPERIMENT"}
                  </small>
                  <h3>{t.title}</h3>
                  <p>
                    {t.proof} {t.extra}
                  </p>
                  <b>{t.step}</b>
                  <p>Measure · {t.metric}</p>
                  <div className="row">
                    {field(
                      "Stage",
                      item.status || "New",
                      (v) => update("status", v),
                      [
                        "New",
                        "Accepted",
                        "In progress",
                        "Completed",
                        "Dismissed",
                      ],
                    )}
                    {field("Observed outcome", item.outcome || "", (v) =>
                      update("outcome", v),
                    )}
                  </div>
                </article>
              );
            })}
            <p>
              {local
                ? "Decisions stay in this tab unless saved."
                : "Save a version or export before resetting."}
            </p>
            <button
              onClick={() => {
                record({});
                remember({});
                archived("");
              }}
            >
              Clear decisions
            </button>
          </>
        )}
        <footer>
          InboxIQ　 /　 V2 preview　 ·　 No email is sent. Refresh clears
          unsaved edits.
          <div>
            <a href="/privacy.html" target="_blank" rel="noopener">
              Privacy
            </a>{" "}
            ·{" "}
            <a href="/terms.html" target="_blank" rel="noopener">
              Terms
            </a>{" "}
            ·{" "}
            <a href="/support.html" target="_blank" rel="noopener">
              Support
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Account />);
