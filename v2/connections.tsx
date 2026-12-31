import { BrevoNotice } from "./brevo-notice";
import React, { useEffect, useState, useRef } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Row } from "./logic";
export function Connections({
  db,
  team,
  title,
  category,
  q,
  customer = false,
}: {
  db: SupabaseClient;
  team: string;
  title: string;
  category: string;
  q: string;
  customer?: boolean;
}) {
  const [info, set] = useState<Row>(),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const pop = useRef<Window | null>(null),
    mounted = useRef(true);
  async function request(action: string, provider?: string, extra?: Row) {
    const token = (await db.auth.getSession()).data.session?.access_token;
    if (!token || !mounted.current) throw Error("Sign in again.");
    const r = await fetch("/api/sync", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action, team, provider, ...extra }),
      redirect: "error",
      signal: AbortSignal.timeout(55000),
    });
    if (!r.ok)
      throw Error(
        r.status === 409
          ? "Already connected or refreshed recently. Wait 30 seconds and reload status."
          : r.status === 403
            ? "Access denied or authorization expired. Check your workspace and permissions."
            : "Service unavailable. Reload status and try again.",
      );
    return r.json();
  }
  async function load() {
    try {
      const data = await request("list");
      if (mounted.current) set(data);
    } catch {
      if (mounted.current) {
        set(undefined);
        say("Could not load connections. Check access and reload status.");
      }
    }
  }
  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      pop.current?.close();
    };
  }, [team]);
  async function act(provider: string, action: string) {
    const name = provider === "brevo" ? "Brevo" : "HubSpot";
    if (
      action === "disconnect" &&
      !confirm(
        "Stop daily refresh and delete the stored credential and latest " +
          name +
          " report from " +
          title +
          "? This also permanently deletes related history, drafts, experiments and saved briefs. For full revocation, also remove the app in " +
          name +
          ".",
      )
    )
      return;
    wait(true);
    say("");
    try {
      if (action === "start") {
        if (
          !confirm(
            "By selecting OK you agree to the InboxIQ Terms of Service and acknowledge the Privacy Policy. " +
              "Enable daily read-only " +
              name +
              " reports for " +
              title +
              "? InboxIQ stores an encrypted refresh token and the latest report until disconnected. " +
              (team
                ? "All workspace members can view the report."
                : "Only your account can view the report."),
          )
        )
          return;
        const w = window.open(
          "about:blank",
          "_blank",
          "popup,width=590,height=760",
        );
        if (!w) throw Error("Allow popups for InboxIQ and retry.");
        pop.current = w;
        const dest = new URL((await request("start", provider)).url);
        if (
          !mounted.current ||
          dest.origin !==
            (provider === "brevo"
              ? "https://oauth.brevo.com"
              : "https://app.hubspot.com") ||
          !dest.searchParams.get("state")
        )
          throw Error("Unexpected authorization address.");
        say("Waiting for " + name + " approval…");
        const result = await new Promise<Row>((resolve, reject) => {
          const cleanup = () => {
            window.removeEventListener("message", receive);
            clearInterval(timer);
          };
          const receive = (e: MessageEvent) => {
            if (
              e.origin !== location.origin ||
              e.source !== w ||
              !["iq-sync", "iq-brevo"].includes(e.data?.type)
            )
              return;
            cleanup();
            if (!e.data.code || e.data.state !== dest.searchParams.get("state"))
              reject(Error("Consent cancelled or invalid."));
            else resolve({ state: e.data.state, code: e.data.code });
          };
          const until = Date.now() + 300000;
          const timer = setInterval(() => {
            if (w.closed || Date.now() > until) {
              cleanup();
              reject(Error("Authorization closed or expired."));
            }
          }, 1200);
          window.addEventListener("message", receive);
          w.location.replace(dest.href);
        });
        say("Fetching the first report…");
        const done = await request("finish", provider, result);
        say(
          done.ok
            ? "Connected and refreshed."
            : "Check the connection status below.",
        );
      } else {
        const result = await request(action, provider);
        say(
          action === "disconnect"
            ? "Disconnected from InboxIQ. Remove access in " +
                name +
                " to revoke the provider grant."
            : result.ok
              ? "Report refreshed."
              : "Refresh failed. Check the last successful report below.",
        );
      }
    } catch (e) {
      say(e instanceof Error ? e.message : "Connection failed.");
    } finally {
      pop.current?.close();
      if (mounted.current) {
        await load();
        wait(false);
      }
    }
  }
  const filtered = ["brevo", "hubspot"].filter(
    (p) =>
      (category === "All" || category === (p === "brevo" ? "Email" : "CRM")) &&
      p.includes(q.trim().toLowerCase()),
  );
  if (!filtered.length) return null;
  return (
    <article className="daily">
      <div className="row">
        <h3>Daily reports · {title}</h3>
        <button
          disabled={busy}
          onClick={() => {
            say("");
            void load();
          }}
        >
          Reload status
        </button>
      </div>
      <p>
        Owners can authorize ongoing access. Refresh runs daily around 02:00
        UTC. Shared reports are visible to all members and stay separate from
        imported rows.
      </p>
      <p role="status">{message}</p>
      {info && !info.ready && <p>Background reporting awaits server setup.</p>}
      {info &&
        filtered.map((p) => {
          const item = info.items.find((x: Row) => x.provider === p),
            label = p === "brevo" ? "Brevo" : "HubSpot";
          const mode = item?.mode || info.modes[p];
          if (customer && !item && mode === "private")
            return (
              <section key={p}>
                <b>{label} · Limited pilot</b>
                <p>
                  Public access is pending. This connection is currently limited
                  to the pilot organization.
                </p>
              </section>
            );
          return (
            <section key={p}>
              <b>
                {label} ·{" "}
                {mode === "private"
                  ? "Private organization only"
                  : mode
                    ? "OAuth"
                    : "App registration pending"}
              </b>
              {item ? (
                <>
                  <p>
                    {item.running
                      ? "Refreshing…"
                      : item.issue === "reauthorize"
                        ? "Authorization expired. Disconnect and reconnect."
                        : item.issue === "limit"
                          ? "Rate limited. Retry later."
                          : item.issue
                            ? "Last refresh failed. Next daily run will retry."
                            : "Connected"}{" "}
                    · Last successful report{" "}
                    {item.updated
                      ? new Date(item.updated).toLocaleString()
                      : "pending"}
                  </p>
                  {item.report && (
                    <details>
                      <summary>Latest {label} report</summary>
                      {p === "brevo" ? (
                        <>
                          <p>
                            {item.report.campaigns.length} sent campaigns ·
                            latest 50
                          </p>
                          {item.report.campaigns.map((c: Row, i: number) => (
                            <p key={i}>
                              <b>{c.name}</b> · Sent {c.sent ?? "—"} · Delivered{" "}
                              {c.delivered ?? "—"} · Unique clicks{" "}
                              {c.uniqueClicks ?? "—"} · Complaints{" "}
                              {c.complaints ?? "—"}
                            </p>
                          ))}
                        </>
                      ) : (
                        <p>
                          Contacts {item.report.all} · Leads {item.report.lead}{" "}
                          · Customers {item.report.customer}
                        </p>
                      )}
                    </details>
                  )}
                  {info.owner && (
                    <div className="row">
                      <button
                        disabled={
                          busy || item.running || item.issue === "reauthorize"
                        }
                        onClick={() => act(p, "refresh")}
                      >
                        Refresh {label}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => act(p, "disconnect")}
                      >
                        Disconnect {label}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <p>
                    {p === "brevo"
                      ? "IDs, send dates, names and aggregate performance of up to 50 sent campaigns."
                      : "Contact totals and lead and customer counts. No contact list stored."}
                  </p>
                  {p === "hubspot" && (
                    <p>
                      <a href="/hubspot.html" target="_blank" rel="noopener">
                        HubSpot setup and data access
                      </a>{" "}
                      ·{" "}
                      <a href="/terms.html" target="_blank" rel="noopener">
                        Terms
                      </a>{" "}
                      ·{" "}
                      <a href="/privacy.html" target="_blank" rel="noopener">
                        Privacy
                      </a>
                    </p>
                  )}
                  {p === "brevo" && info.owner && info.ready && mode && (
                    <BrevoNotice />
                  )}
                  {info.owner && info.ready && mode && (
                    <button
                      disabled={busy}
                      className="primary"
                      onClick={() => act(p, "start")}
                    >
                      Enable daily {label} reports
                    </button>
                  )}
                </>
              )}
            </section>
          );
        })}
    </article>
  );
}
