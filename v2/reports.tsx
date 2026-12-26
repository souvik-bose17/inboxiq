import React, { useState as state, useRef, useEffect } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type Row } from "./logic";
import { getStats } from "./postmaster";
import DNS from "./domain.js";
export function Reports({
  db,
  delivery,
  crm,
  reports,
  report,
}: {
  db: SupabaseClient;
  delivery: boolean;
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
  const id = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const type = delivery ? "google" : crm ? "hubspot" : "brevo";
  function finish(value: string) {
    if (active.current) {
      report({ ...reports, [type]: value });
      msg("");
      wait(false);
    }
  }
  async function fetchReport() {
    const secret = key.current!.value.trim();
    key.current!.value = "";
    if (!secret)
      return msg(
        crm ? "Enter a HubSpot service key." : "Enter your Brevo key.",
      );
    wait(true);
    msg(crm ? "Reading HubSpot…" : "Reading Brevo…");
    try {
      const token = (await db.auth.getSession()).data.session?.access_token;
      if (!token) throw Error();
      const r = await fetch(crm ? "/api/hubspot" : "/api/brevo", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ key: secret }),
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) {
        msg(
          r.status === 403
            ? crm
              ? "HubSpot denied access. Check the key and contact read scope."
              : "Brevo denied access. Check your key and IP restrictions."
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
      finish(
        [
          new Date().toISOString() +
            " · " +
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
    <details className="vault">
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
            <p>
              Single-account pilot · Use a dedicated service key with only
              crm.objects.contacts.read. InboxIQ forwards it to HubSpot for this
              request and discards returned record IDs. Only counts are shown.
              Saving a workspace includes the report. This does not change
              audience segments.
            </p>
          ) : (
            <p>
              Read up to 50 sent campaigns separately from the dashboard. A
              dedicated Brevo API key passes through the InboxIQ server for this
              request only. The app does not save the key. Use a test account
              with restricted permissions where possible.
            </p>
          )}
          <div className="row">
            <label>
              {crm ? "HubSpot service key" : "Brevo API key"}
              <input ref={key} type="password" autoComplete="off" />
            </label>
            <button disabled={busy} onClick={fetchReport}>
              {crm ? "Fetch counts" : "Fetch reports"}
            </button>
          </div>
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
