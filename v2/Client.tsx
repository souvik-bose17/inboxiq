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
  db,
  owner,
  preview,
}: {
  db: SupabaseClient;
  owner: string;
  preview: boolean;
}) {
  const [view, go] = useState(0),
    [items, load] = useState<Row[] | null>(preview ? demo : null),
    [error, say] = useState(""),
    [tick, poll] = useState(0),
    [search, find] = useState("");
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
  const tabs = ["Overview", "Campaigns", "Connections"];
  const enter = (i: number) => {
    if (view === 2 && !preview) {
      load(null);
      say("");
    }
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
        <div className="clTop">
          {brand}
          <div className="clNav">
            {[LayoutGrid, BarChart3, Plug].map((Icon, i) => (
              <button
                aria-current={view === i ? "page" : undefined}
                key={i}
                onClick={() => enter(i)}
              >
                <Icon size={17} />
                {tabs[i]}
              </button>
            ))}
          </div>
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
        <div className="clBody">
          <div className="clHeading">
            <div>
              <small>
                {preview ? "FICTIONAL PREVIEW" : "PERSONAL WORKSPACE"}
              </small>
              <h1>{view === 0 ? "Marketing overview" : tabs[view]}</h1>
            </div>
            {view !== 2 && !preview && (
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
              owner={owner}
              preview={preview}
              connect={() => enter(2)}
            />
          )}
          {view === 2 ? (
            preview ? (
              <div className="clCard">
                <h2>Connect your own account</h2>
                <p>
                  Exit this fictional preview to manage read-only connections.
                </p>
                <a href="/client">Open my workspace</a>
              </div>
            ) : (
              <>
                <p>
                  Choose an available integration and approve access in your
                  provider’s window. Return to Overview after the first refresh.
                  Allow pop-ups for InboxIQ.
                </p>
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
          ) : !items.length ? (
            <div className="clCard clStart">
              <small>STEP 1 OF 2 · ACCOUNT READY</small>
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
                        ? "Last report " + new Date(x.updated).toLocaleString()
                        : "Report pending"}
                    </span>
                  ))}
                  {items.length < 2 && (
                    <button onClick={() => enter(2)}>Add a connection</button>
                  )}
                </div>
              )}
              {view === 0 ? (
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
                      <p>Unique clicks per delivery · up to 50 recent sends</p>
                      {rank.slice(0, 5).map((x: Row, i: number) => (
                        <div className="clRank" key={i}>
                          <div>
                            {x.name}
                            <b>{rate(x.rate)}</b>
                          </div>
                          <progress value={x.rate} max={rank[0].rate || 1} />
                        </div>
                      ))}
                      {!rank.length && (
                        <p>No campaigns with click and delivery data yet.</p>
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
                              HubSpot counts are separate from email results.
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
                    campaigns with known clicks and positive deliveries. Missing
                    figures appear as —.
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
                    <p>No Brevo campaigns available. Check your connection.</p>
                  ) : (
                    !campaigns.some((x: Row) =>
                      x.name.toLowerCase().includes(search.toLowerCase()),
                    ) && <p>No matching campaigns.</p>
                  )}
                </div>
              )}
            </>
          )}
          {legal}
        </div>
      </div>
    </div>
  );
}
