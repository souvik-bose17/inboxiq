import { Connections } from "./connections";
import type { SupabaseClient } from "@supabase/supabase-js";
import React, { useState as state, useEffect } from "react";
import {
  ArrowRight,
  Search,
  Plug,
  FileSpreadsheet,
  ShieldCheck,
} from "lucide-react";
import { type Row } from "./logic";
const items = [
  [
    "Brevo",
    "Email",
    "Private OAuth",
    "Read up to 50 sent campaigns. Available to members of the registered Brevo organization.",
    "View Brevo",
    0,
    "brevo",
  ],
  [
    "HubSpot",
    "CRM",
    "Service key pilot",
    "Fetch total contacts, leads and customers with a dedicated read-only key.",
    "View HubSpot",
    3,
    "hubspot",
  ],
  [
    "Google Postmaster",
    "Delivery",
    "Domain verification",
    "Inspect Gmail spam and authentication rates. Explore a fictional 14-day example without an account.",
    "View Postmaster",
    2,
    "google",
  ],
  [
    "Domain checks",
    "Delivery",
    "Live DNS",
    "Inspect public SPF, DKIM, DMARC and MX records. Compare repeated checks.",
    "Check domain",
    2,
    "dns",
  ],
  [
    "Campaign CSV",
    "Email",
    "File import",
    "Match export columns from Mailchimp, Klaviyo or another ESP to campaign counts and INR revenue.",
    "Import campaigns",
    0,
    "campaigns",
  ],
  [
    "Audience CSV",
    "CRM",
    "File import",
    "Map compatible Salesforce, Zoho CRM or other exports. Use pseudonymous IDs and explicit consent status.",
    "Import audience",
    3,
    "audience",
  ],
] as const;
export function Marketplace({
  signed,
  db,
  team,
  title,
  reports,
  nav,
  sample,
  fictional,
  checked,
}: {
  signed: boolean;
  db: SupabaseClient | null;
  team: string;
  title: string;
  reports: Row;
  nav: (i: number, key: string) => void;
  sample: boolean;
  fictional: boolean;
  checked: boolean;
}) {
  const [q, search] = state(""),
    [category, filter] = state("All"),
    [brevo, check] = state("Checking setup");
  useEffect(() => {
    if (signed)
      fetch("/api/brevo", { method: "HEAD", cache: "no-store" })
        .then((r) =>
          check(
            r.headers.get("X-InboxIQ-Brevo") === "configured"
              ? "Private OAuth"
              : "Setup pending",
          ),
        )
        .catch(() => check("Setup unavailable"));
  }, [signed]);
  const matches = items.filter(
    (x) =>
      (category === "All" || x[1] === category) &&
      x.join(" ").toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <section className="catalog">
      <div className="tools">
        <label>
          <Search />{" "}
          <input
            type="search"
            aria-label="Search integrations"
            placeholder="Search integrations"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {["All", "Email", "CRM", "Delivery"].map((x) => (
          <button
            key={x}
            aria-pressed={category === x}
            onClick={() => filter(x)}
          >
            {x}
          </button>
        ))}
      </div>
      <p>
        {signed
          ? "Choose recurring access or run a one-time report. Saving a workspace version includes displayed one-time reports."
          : "Sign in through Workspace settings for provider reports. You can try file imports, DNS checks and the Postmaster demo now."}
      </p>
      {signed && db && (
        <Connections
          db={db}
          team={team}
          title={title}
          category={category}
          q={q}
        />
      )}
      <h3>One-time reports and imports</h3>
      <div className="sources">
        {matches.map(([title, cat, mode, desc, label, i, k]) => {
          const provider = ["brevo", "hubspot", "google"].includes(k);
          const badge =
            provider && !signed && k !== "google"
              ? "Sign in required"
              : k === "brevo"
                ? brevo
                : k === "google" && !import.meta.env.VITE_GOOGLE_CLIENT_ID
                  ? signed
                    ? "Bring OAuth client"
                    : "Demo only"
                  : mode;
          const loaded =
            k === "dns"
              ? checked
              : k === "campaigns"
                ? !sample
                : k === "audience"
                  ? !fictional
                  : !!reports[k];
          const Icon =
            mode === "File import"
              ? FileSpreadsheet
              : cat === "Delivery"
                ? ShieldCheck
                : Plug;
          return (
            <article key={k}>
              <div className="sourceHead">
                <Icon />
                <span>{badge}</span>
              </div>
              <h3>{title}</h3>
              <p>{desc}</p>
              {loaded && (
                <b>
                  {provider
                    ? "Report in working copy"
                    : k === "dns"
                      ? "Checks in working copy"
                      : "Rows imported"}
                </b>
              )}
              <button onClick={() => nav(i, k)}>
                {provider && !signed && k !== "google"
                  ? "Go to sign-in"
                  : label}
                <ArrowRight />
              </button>
            </article>
          );
        })}
      </div>
      {!matches.length && (
        <article>
          <h3>No matching sources</h3>
          <button
            onClick={() => {
              search("");
              filter("All");
            }}
          >
            Clear filters
          </button>
        </article>
      )}
    </section>
  );
}
