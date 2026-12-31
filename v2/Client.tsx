import {HighLevel} from "./HighLevel"
import { Diagnostics } from "./Diagnostics";
import { ListFilter } from "lucide-react";
import { Pulse, usePulse } from "./Pulse";
import { Connected } from "./Connected";
import { tools, goals } from "./Journey";
import { toolView } from "./customer.js";
import { Signals } from "./Signals";
import { Menu, X, type LucideIcon } from "lucide-react";
import { Journey, Fresh } from "./Journey";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  Mail,
  LayoutGrid,
  BarChart3,
  Plug,
  LogOut,
  ArrowRight,
  Users,
  MousePointerClick,
  Target,
  ShieldCheck,
  Lightbulb,
  RefreshCw,
} from "lucide-react";
import type { Row } from "./logic";
import { Connections } from "./connections";
import { customerReport } from "./customer.js";
import "./client.css";
const fmt = (v: number | null | undefined) =>
  v == null ? "—" : v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const rate = (v: number | null) => (v === null ? "—" : fmt(v) + "%");
const brand = (
  <div className="clBrand">
    <Mail />
    InboxIQ
  </div>
);
const legal = (
  <div className="clLinks">
    <a href="/privacy.html">Privacy</a>
    <a href="/terms.html">Terms</a>
    <a href="/support.html">Support</a>
  </div>
);
const demo = [
  {
    provider: "brevo",
    report: {
      campaigns: [
        "Spring collection",
        "Welcome series",
        "Member preview",
        "Weekend edit",
        "Back in stock",
      ].map((name, i) => ({
        name,
        id: String(i + 1),
        sentAt: new Date(
          Date.UTC(2026, 10 - Math.floor(i / 2), 4 + i),
        ).toISOString(),
        sent: [8200, 2450, 5800, 9900, 4300][i],
        hardBounces: [10, 5, 0, 8, 9][i],
        softBounces: [4, 3, 2, 1, 2][i],
        complaints: [0, 0, 1, 0, 0][i],
        unsubscriptions: [4, 3, 2, 5, 3][i],
        delivered: [8100, 2400, 5700, 9800, 4200][i],
        uniqueClicks: [324, 216, 342, 196, 315][i],
        uniqueViews: [3100, 1150, 2100, 2900, 1620][i],
      })),
    },
  },
  { provider: "hubspot", report: { all: 12400, lead: 3600, customer: 2170 } },
];
function Welcome({ db }: { db: SupabaseClient }) {
  const [email, set] = useState(""),
    [note, say] = useState(""),
    [busy, wait] = useState(false);
  return (
    <div className="clWelcome">
      {brand}
      <div className="clWelcomeGrid">
        <div>
          <small>EMAIL MARKETING INTELLIGENCE</small>
          <h1>
            Find your next
            <br /> growth opportunity.
          </h1>
          <p>
            See which campaigns earn clicks and where your audience stands.
            Bring your email and CRM reports into one private workspace.
          </p>
          <a href="/client?preview=1">
            Explore a fictional dashboard <ArrowRight size={16} />
          </a>
        </div>
        <form
          className="clCard"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            wait(true);
            say("");
            try {
              const { error } = await db.auth.signInWithOtp({
                email: email.trim(),
                options: {
                  shouldCreateUser: true,
                  emailRedirectTo: location.origin + "/client",
                },
              });
              if (error) throw error;
              try {
                localStorage.setItem(
                  "iq.client.redirect",
                  String(Date.now() + 3600000),
                );
              } catch {}
              say(
                "Check your inbox for a sign-in link. Open it in this browser.",
              );
            } catch {
              say(
                "Could not request a link. Check your address or wait a minute before trying again.",
              );
            } finally {
              wait(false);
            }
          }}
        >
          <h2>Get started or sign in</h2>
          <p>New here? Your first email link creates your account.</p>
          <label>
            Email address
            <input
              required
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <button className="primary" disabled={busy}>
            {busy ? "Requesting link…" : "Email me a sign-in link"}
            <ArrowRight size={16} />
          </button>
          <p role="status">{note}</p>
          <p>
            <ShieldCheck size={15} /> Read-only reporting. InboxIQ never sends
            campaigns.
          </p>
        </form>
      </div>
      {legal}
    </div>
  );
}
export function Client({
  icons,
  renderTool,
  db,
  owner,
  preview,
}: {
  db: SupabaseClient;
  owner: string;
  icons: LucideIcon[];
  renderTool: (page: number, navigate: (i: number) => void) => React.ReactNode;
  preview: boolean;
}) {
  const [goal, setGoal] = useState(""),
    [saving, save] = useState(""),
    [name, setName] = useState(""),
    [menu, toggle] = useState(false);
  const current = () => {
    const t = new URLSearchParams(location.search).get("tool");
    if (t === "capture") return 18;
    if (t === "quality") return 19;
    return t === null ? 0 : toolView(Number(t));
  };
  const [opened, activate] = useState(false);
  const [view, go] = useState(current),
    [items, load] = useState<Row[] | null>(preview ? demo : null),
    [error, say] = useState(""),
    [tick, poll] = useState(0),
    [search, find] = useState("");
  const pulse = usePulse(db, owner, preview, items);

  useEffect(() => {
    const change = () => {
      go(current());
      toggle(false);
    };
    window.addEventListener("popstate", change);
    return () => window.removeEventListener("popstate", change);
  }, []);
  useEffect(() => {
    if (!owner || preview) return;
    let active = true;
    db.auth.getUser().then(({ data }) => {
      if (!active || data.user?.id !== owner) return;
      const meta = data.user.user_metadata;
      const first =
        meta.first_name || meta.full_name || data.user.email?.split("@")[0];
      if (typeof first === "string")
        setName(first.split(/[ ._-]/)[0].slice(0, 25));
      setGoal((old) => old || goals.find((g) => g === meta.iq_goal) || "");
    });
    return () => {
      active = false;
    };
  }, [owner, preview, db]);
  async function choose(g: string) {
    if (preview) {
      setGoal(g);
      return;
    }
    save("Saving…");
    try {
      const { data } = await db.auth.getSession();
      if (data.session?.user.id !== owner) throw Error();
      const r = await db.auth.updateUser({ data: { iq_goal: g } });
      if (r.error) throw r.error;
      setGoal(g);
      save("Goal saved to your account");
    } catch {
      save("Goal could not be saved. Please retry.");
    }
  }
  useEffect(() => {
    if (!owner || preview) return;
    if (location.pathname === "/")
      window.history.replaceState(null, "", "/client");
    try {
      localStorage.removeItem("iq.client.redirect");
    } catch {}
    let alive = true;
    if (view === 2) return;
    const abort = new AbortController();
    async function refresh() {
      try {
        const session = (await db.auth.getSession()).data.session;
        if (!session || session.user.id !== owner) throw Error();
        const response = await fetch("/api/sync", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + session.access_token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "list", team: "" }),
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
        });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!data.ready || !Array.isArray(data.items)) throw Error();
        if (alive) {
          load(data.items);
          say("");
        }
      } catch {
        if (alive) {
          load(null);
          say("Reports unavailable. Please retry or sign in again.");
        }
      }
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
      abort.abort();
    };
  }, [owner, preview, view, tick, db]);
  if (!owner && !preview)
    return (
      <div className="client">
        <Welcome db={db} />
      </div>
    );
  const { campaigns, rank, delivered, ctr, crm, gap } = customerReport(
    items || [],
  );
  const tabs = [
    "Overview",
    "Campaigns",
    "Connections",
    ...tools,
    "Lead capture",
    "Data quality",
  ];
  const page = view === 0 ? 6 : view === 1 ? 0 : view === 2 ? 5 : view - 3;

  const enter = (i: number) => {
    if (view === 2 && !preview) {
      load(null);
      say("");
    }
    toggle(false);
    const url = new URL(location.href);
    if (i === 0) url.searchParams.delete("tool");
    else
      url.searchParams.set(
        "tool",
        i === 18
          ? "capture"
          : i === 19
            ? "quality"
            : String(i === 1 ? 0 : i === 2 ? 5 : i - 3),
      );
    if (i !== view) history.pushState(null, "", url);
    go(i);
    window.scrollTo(0, 0);
  };
  const cards = [
    ["Delivered", fmt(delivered), Mail, "Brevo"],
    ["Click rate", rate(ctr), MousePointerClick, "Brevo"],
    ["Contacts", fmt(crm?.all), Users, "HubSpot"],
    ["Customers", fmt(crm?.customer), Target, "HubSpot"],
  ] as const;
  return (
    <div className="client">
      <div className="clShell">
        <div className={"iqRail " + (menu ? "expanded" : "")}>
          <div className="iqLogo">
            {brand}
            <button
              aria-expanded={menu}
              aria-controls="moduleLinks"
              onClick={() => toggle(!menu)}
            >
              {menu ? <X size={18} /> : <Menu size={18} />} Menu
            </button>
          </div>
          <div className="iqList" id="moduleLinks">
            {[
              ["Workspace", 6, 14, 13, 0, 3, 2, 12],
              ["Diagnostics", 15, 16],
              ["Planning", 1, 10, 4, 9, 11],
              ["Data", 5, 7],
            ].map(([label, ...ids]) => (
              <div key={label}>
                <small>{label}</small>
                {ids.map((n) => {
                  const i = Number(n),
                    Icon =
                      i === 15 ? ListFilter : i === 16 ? ShieldCheck : icons[i];
                  return (
                    <button
                      key={i}
                      aria-current={page === i ? "page" : undefined}
                      onClick={() => enter(i >= 15 ? i + 3 : toolView(i))}
                    >
                      <Icon size={17} />
                      {i === 6
                        ? "Dashboard"
                        : i === 5
                          ? "Connections"
                          : i >= 15
                            ? tabs[i + 3]
                            : tools[i]}
                    </button>
                  );
                })}
              </div>
            ))}
            {preview ? (
              <a href="/client">Exit preview</a>
            ) : (
              <button
                onClick={async () => {
                  const { error } = await db.auth.signOut({ scope: "local" });
                  if (error) say("Sign out failed. Retry.");
                }}
              >
                <LogOut size={16} /> Sign out
              </button>
            )}
          </div>
        </div>
        <div className="clBody">
          <div className="clHeading">
            <div>
              <small>
                {preview ? "FICTIONAL PREVIEW" : "PERSONAL WORKSPACE"}
              </small>
              <h1>{view === 0 ? "Marketing overview" : tabs[view]}</h1>
            </div>
            {view < 18 && view !== 2 && !preview && (
              <button
                onClick={() => {
                  load(null);
                  say("");
                  poll((x) => x + 1);
                }}
              >
                <RefreshCw size={16} /> Reload reports
              </button>
            )}
          </div>
          {view >= 18 ? (
            <Diagnostics
              key={owner || "preview"}
              quality={view === 19}
              change={() => enter(view === 18 ? 19 : 18)}
            />
          ) : (
            <>
              {error && <p role="alert">{error}</p>}
              {view !== 2 && !preview && !!items?.length && (
                <Fresh
                  rows={items}
                  owner={owner}
                  db={db}
                  reload={() => poll((x) => x + 1)}
                />
              )}
              {view === 0 && (
                <Journey
                  rows={items}
                  goal={goal}
                  choose={choose}
                  saving={saving}
                  name={name}
                  preview={preview}
                  connect={() => enter(2)}
                />
              )}
              {view === 2 ? (
                preview ? (
                  <div className="clCard">
                    <h2>Connect your own account</h2>
                    <p>
                      Exit this fictional preview to manage read-only
                      connections.
                    </p>
                    <a href="/client">Open my workspace</a>
                  </div>
                ) : (
                  <>
                    <p>
                      Choose an available integration and approve access in your
                      provider’s window. Return to Overview after the first
                      refresh. Allow pop-ups for InboxIQ.
                    </p>
                    <HighLevel key={owner!} db={db}/>
                    <Connections
                      db={db}
                      title="Personal"
                      team=""
                      category="All"
                      q=""
                      customer
                    />
                  </>
                )
              ) : !items ? (
                !error && <p role="status">Loading your reports…</p>
              ) : !items.length && view < 3 ? (
                <div className="clCard clStart">
                  <small>AVAILABLE SOURCES</small>
                  <h2>Bring in your first report</h2>
                  <p>
                    Choose a provider, review the permissions and connect. Your
                    dashboard starts with your own data.
                  </p>
                  <div className="clPair">
                    {["Brevo", "HubSpot"].map((n, i) => (
                      <div className="clCard" key={n}>
                        <h3>{n}</h3>
                        <p>
                          {i
                            ? "Review contacts, leads and customers."
                            : "Review delivered emails and unique clicks."}
                        </p>
                        <button className="primary" onClick={() => enter(2)}>
                          View connections <ArrowRight size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <p>
                    Access depends on provider approval and account eligibility.
                  </p>
                </div>
              ) : (
                <>
                  {!preview && (
                    <div className="clSources">
                      {items.map((x) => (
                        <span key={x.provider}>
                          {x.provider === "brevo" ? "Brevo" : "HubSpot"} ·{" "}
                          {x.issue
                            ? "Refresh failed · "
                            : x.running
                              ? "Refreshing · "
                              : ""}
                          {x.updated
                            ? "Last report " +
                              new Date(x.updated).toLocaleString()
                            : "Report pending"}
                        </span>
                      ))}
                      {items.length < 2 && (
                        <button onClick={() => enter(2)}>
                          Add a connection
                        </button>
                      )}
                    </div>
                  )}
                  {view >= 3 ? (
                    <Signals
                      id={page}
                      rows={items}
                      goal={goal}
                      preview={preview}
                      connect={() => enter(2)}
                    />
                  ) : view === 0 ? (
                    <>
                      <div className="clStats">
                        {cards.map(([title, v, Icon, provider]) => (
                          <div className="clCard" key={title}>
                            <div>
                              <Icon size={17} />
                              {title}
                            </div>
                            <strong>{v}</strong>
                            <span>{provider}</span>
                          </div>
                        ))}
                      </div>
                      <div className="clPair">
                        <div className="clCard">
                          <h2>Top campaigns</h2>
                          <p>
                            Unique clicks per delivery · up to 50 recent sends
                          </p>
                          {rank.slice(0, 5).map((x: Row, i: number) => (
                            <div className="clRank" key={i}>
                              <div>
                                {x.name}
                                <b>{rate(x.rate)}</b>
                              </div>
                              <progress
                                value={x.rate}
                                max={rank[0].rate || 1}
                              />
                            </div>
                          ))}
                          {!rank.length && (
                            <p>
                              No campaigns with click and delivery data yet.
                            </p>
                          )}
                          <button onClick={() => enter(1)}>
                            View campaigns <ArrowRight size={15} />
                          </button>
                        </div>
                        <div>
                          <div className="clCard clAction">
                            <small>
                              <Lightbulb size={16} /> NEXT REVIEW
                            </small>
                            <h2>
                              {gap
                                ? gap.name
                                : rank[0]?.name || "Campaign insights"}
                            </h2>
                            <p>
                              {gap
                                ? gap.miss +
                                  " more clicks would match the overall " +
                                  rate(ctr) +
                                  " click rate at this delivery volume. Check the offer and test one clearer call to action. This is a comparison, not predicted growth."
                                : rank.length
                                  ? "Use this campaign as a comparison. Check audience size and offer before changing your next draft."
                                  : "Connect Brevo and refresh a sent campaign to unlock comparisons."}
                            </p>
                          </div>
                          <div className="clCard">
                            <h2>CRM snapshot</h2>
                            {crm ? (
                              <>
                                <p>
                                  HubSpot counts are separate from email
                                  results.
                                </p>
                                {["lead", "customer"].map((k) => (
                                  <div className="clLine" key={k}>
                                    {k === "lead" ? "Leads" : "Customers"}
                                    <b>{fmt(crm[k])}</b>
                                  </div>
                                ))}
                              </>
                            ) : (
                              <button onClick={() => enter(2)}>
                                View HubSpot availability
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                      <p>
                        Click rate includes {rank.length} of {campaigns.length}{" "}
                        campaigns with known clicks and positive deliveries.
                        Missing figures appear as —.
                      </p>
                    </>
                  ) : (
                    <div className="clCard">
                      <label>
                        Search campaigns
                        <input
                          type="search"
                          value={search}
                          onChange={(e) => find(e.target.value)}
                          placeholder="Campaign name"
                        />
                      </label>
                      {campaigns
                        .filter((x: Row) =>
                          x.name.toLowerCase().includes(search.toLowerCase()),
                        )
                        .map((x: Row, i: number) => (
                          <div className="clCampaign" key={i}>
                            <b>{x.name}</b>
                            <span>{fmt(x.delivered)} delivered</span>
                            <span>{fmt(x.uniqueViews)} unique opens</span>
                            <span>{fmt(x.uniqueClicks)} unique clicks</span>
                          </div>
                        ))}
                      {!campaigns.length ? (
                        <p>
                          No Brevo campaigns available. Check your connection.
                        </p>
                      ) : (
                        !campaigns.some((x: Row) =>
                          x.name.toLowerCase().includes(search.toLowerCase()),
                        ) && <p>No matching campaigns.</p>
                      )}
                    </div>
                  )}
                </>
              )}
              {[6, 7, 13, 14].includes(page) && (
                <Pulse pulse={pulse} preview={preview} goal={goal} />
              )}
              {page !== 5 && (
                <Connected
                  pulse={pulse}
                  rows={items || []}
                  page={page}
                  goal={goal}
                  preview={preview}
                />
              )}
              {!preview && (
                <details
                  hidden={page === 5}
                  className="iqPlan"
                  key="planner"
                  onToggle={(e) => {
                    if (e.currentTarget.open) activate(true);
                  }}
                >
                  <summary>
                    {page === 7
                      ? "Show sync activity"
                      : "Separate sample & CSV tools · " + tools[page]}
                  </summary>
                  {opened &&
                    renderTool(page === 5 ? 6 : page, (i) =>
                      enter(toolView(i)),
                    )}
                </details>
              )}
              {preview && (
                <p>
                  Fictional preview ·{" "}
                  <a href="/client">Sign in for planning tools</a>
                </p>
              )}
            </>
          )}
          {legal}
        </div>
      </div>
    </div>
  );
}
