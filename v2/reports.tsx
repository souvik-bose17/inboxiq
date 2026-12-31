import { BrevoNotice } from "./brevo-notice";
import React, { useState as state, useRef, useEffect } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type Row } from "./logic";
import { getStats } from "./postmaster";
import DNS from "./domain.js";
export function Reports({
  db,
  delivery,
  team,
  crm,
  reports,
  report,
}: {
  db: SupabaseClient;
  delivery: boolean;
  team: string;
  crm: boolean;
  reports: Row;
  report: (x: Row) => void;
}) {
  const [host, set] = state(""),
    [note, msg] = state(""),
    [busy, wait] = state(false),
    [ready, enable] = state(false);
  const key = useRef<HTMLInputElement>(null),
    active = useRef(true);
  useEffect(
    () => () => {
      active.current = false;
    },
    [],
  );
  const [clientId, changeClient] = state("");
  const id =
    import.meta.env.VITE_GOOGLE_CLIENT_ID ||
    (/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId.trim())
      ? clientId.trim()
      : "");
  const type = delivery ? "google" : crm ? "hubspot" : "brevo";
  function finish(value: string) {
    if (active.current) {
      report({ ...reports, [type]: value });
      msg("");
      wait(false);
    }
  }
  const [configured, config] = state("checking");
  const popup = useRef<Window | null>(null);
  useEffect(() => {
    if (type !== "brevo") return;
    fetch("/api/brevo", { method: "HEAD", cache: "no-store" })
      .then((r) =>
        config(
          r.headers.get("X-InboxIQ-Brevo") === "configured"
            ? "ready"
            : "pending",
        ),
      )
      .catch(() => config("unavailable"));
    return () => {
      popup.current?.close();
    };
  }, [type]);
  async function authorize() {
    if (
      !confirm(
        "By selecting OK you agree to the InboxIQ Terms of Service and acknowledge the Privacy Policy. Continue to Brevo?",
      )
    )
      return;
    const win = window.open(
      "about:blank",
      "_blank",
      "popup,width=580,height=760",
    );
    if (!win) return msg("Allow a popup for InboxIQ and retry.");
    popup.current = win;
    wait(true);
    msg("Waiting for Brevo approval…");
    async function request(body: Row) {
      const token = (await db.auth.getSession()).data.session?.access_token;
      if (!token) throw Error("Sign in again.");
      const r = await fetch("/api/brevo", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...body, team }),
        redirect: "error",
        signal: AbortSignal.timeout(25000),
      });
      if (!r.ok)
        throw Error(
          r.status === 403
            ? "Authorization expired or permissions differ. Retry with email campaign read only."
            : r.status === 429
              ? "Rate limit reached. Try later."
              : "Brevo unavailable · " + r.status,
        );
      return r.json();
    }
    try {
      const target = new URL((await request({ action: "start" })).url);
      if (
        target.origin !== "https://oauth.brevo.com" ||
        target.searchParams.get("scope") !== "campaigns.email:read" ||
        !target.searchParams.get("state")
      )
        throw Error("Invalid authorization request.");
      const result = await new Promise<Row>((resolve, reject) => {
        function cleanup() {
          clearInterval(timer);
          window.removeEventListener("message", receive);
        }
        function receive(event: MessageEvent) {
          if (
            event.origin !== location.origin ||
            event.source !== win ||
            event.data?.type !== "iq-brevo"
          )
            return;
          cleanup();
          if (
            !event.data.code ||
            event.data.state !== target.searchParams.get("state")
          )
            reject(Error("Consent cancelled or invalid."));
          else resolve(event.data);
        }
        const deadline = Date.now() + 300000;
        const timer = setInterval(() => {
          if (win.closed || Date.now() > deadline) {
            cleanup();
            reject(Error("Authorization closed or expired."));
          }
        }, 1000);
        window.addEventListener("message", receive);
        win.location.replace(target.href);
      });
      if (!active.current) return;
      const data = await request({
        action: "finish",
        code: result.code,
        state: result.state,
      });
      finish(
        [
          new Date().toISOString() +
            " · Brevo · " +
            data.campaigns.length +
            " sent campaigns",
          ...data.campaigns.map(
            (x: Row) =>
              x.name +
              "\n" +
              Object.entries(x)
                .slice(1)
                .map(([k, v]) => k + " " + (v ?? "—"))
                .join(" · "),
          ),
        ].join("\n\n"),
      );
    } catch (e) {
      msg(e instanceof Error ? e.message : "Try again later.");
    } finally {
      win.close();
      wait(false);
    }
  }
  async function fetchReport() {
    const secret = key.current!.value.trim();
    key.current!.value = "";
    if (!secret) return msg("Enter a HubSpot service key.");
    wait(true);
    msg("Reading HubSpot…");
    try {
      const token = (await db.auth.getSession()).data.session?.access_token;
      if (!token) throw Error();
      const r = await fetch("/api/hubspot", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ key: secret, team }),
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) {
        msg(
          r.status === 403
            ? "HubSpot denied access. Check the key and contact read scope."
            : "Report unavailable · " + r.status,
        );
        return;
      }
      const data = await r.json();
      if (crm) {
        if (
          ![data.all, data.lead, data.customer].every(
            (n) => Number.isSafeInteger(n) && n >= 0,
          )
        )
          throw Error();
        return finish(
          [
            new Date().toISOString(),
            "All contacts · " + data.all,
            "Lead · " + data.lead,
            "Customer · " + data.customer,
            "Other stages are included only in the total. These counts do not establish marketing consent.",
          ].join("\n"),
        );
      }
    } catch {
      msg("Could not fetch the report. Retry later.");
    } finally {
      wait(false);
    }
  }
  function google() {
    const domain = DNS.clean(host);
    if (!domain || domain !== host.trim().toLowerCase())
      return msg("Enter a plain domain name.");
    if (!ready) {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.onload = () => {
        enable(true);
        wait(false);
        msg("Ready for Google authorization.");
      };
      s.onerror = () => {
        wait(false);
        msg("Could not load Google sign-in.");
      };
      wait(true);
      document.head.appendChild(s);
      return;
    }
    const cancel = () => {
      wait(false);
      msg("Google authorization unavailable or cancelled.");
    };
    wait(true);
    msg("Waiting for Google…");
    try {
      (window as any).google.accounts.oauth2
        .initTokenClient({
          client_id: id,
          scope: "https://www.googleapis.com/auth/postmaster.traffic.readonly",
          include_granted_scopes: false,
          error_callback: cancel,
          callback: async (r: any) => {
            if (!active.current || !r.access_token) return cancel();
            try {
              finish(await getStats(domain, r.access_token));
            } catch (e) {
              msg(String(e));
              wait(false);
            }
          },
        })
        .requestAccessToken();
    } catch {
      cancel();
    }
  }
  return (
    <details id="provider" className="vault">
      <summary>
        {delivery
          ? "Google Postmaster Tools · Gmail metrics"
          : crm
            ? "HubSpot · Lifecycle counts"
            : "Brevo · Campaign reports"}
      </summary>
      {delivery ? (
        <>
          <p>
            Previous 14 days · read-only Google authorization. Missing rates
            show as —. Spam flags start at 0.1% and 0.3%. No background polling.
          </p>
          <a
            href="https://postmaster.google.com/"
            target="_blank"
            rel="noreferrer"
          >
            Verify your sending domain
          </a>
          {!import.meta.env.VITE_GOOGLE_CLIENT_ID && (
            <label>
              Google OAuth web client ID · this session only
              <input
                value={clientId}
                disabled={busy}
                placeholder="Public client ID only"
                onChange={(e) => changeClient(e.target.value)}
              />
              <p>
                Enable Gmail Postmaster Tools API and register {location.origin}{" "}
                as an authorized JavaScript origin. Never enter a secret.
              </p>
            </label>
          )}
          {!id ? (
            <p>
              Google OAuth client setup pending. DNS checks below work
              independently.
            </p>
          ) : (
            <div className="row">
              <label>
                Verified domain
                <input value={host} onChange={(e) => set(e.target.value)} />
              </label>
              <button disabled={busy} onClick={google}>
                {ready ? "Authorize and fetch" : "Load Google sign-in"}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          {crm ? (
            <>
              <p>
                Single-account pilot · Use a dedicated service key with only
                crm.objects.contacts.read. InboxIQ forwards it to HubSpot for
                this request and discards returned record IDs. Only counts are
                shown. Saving a workspace includes the report. This does not
                change audience segments.
              </p>
              <div className="row">
                <label>
                  HubSpot service key
                  <input ref={key} type="password" autoComplete="off" />
                </label>
                <button disabled={busy} onClick={fetchReport}>
                  Fetch counts
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                Read up to 50 sent campaigns with Brevo OAuth. Only email
                campaign read access is requested. InboxIQ discards tokens after
                each report. Save a workspace to keep the displayed numbers.
              </p>
              <BrevoNotice />
              <button
                className="primary"
                disabled={busy || configured !== "ready"}
                onClick={authorize}
              >
                Connect with Brevo
              </button>
              {configured !== "ready" && (
                <p>
                  {configured === "checking"
                    ? "Checking setup…"
                    : configured === "pending"
                      ? "Brevo OAuth registration pending. CSV import is available."
                      : "Unable to check Brevo setup."}
                </p>
              )}
            </>
          )}
        </>
      )}
      <p role="status">{note}</p>
      {reports[type] && (
        <>
          <pre>{reports[type]}</pre>
          <button disabled={busy} onClick={() => finish("")}>
            Clear displayed report
          </button>
        </>
      )}
    </details>
  );
}
