import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
type State = {
  connected: boolean;
  locationId?: string;
  report?: { total: number; linked: number; distinct: number; checked: string };
};
export function HighLevel({ db }: { db: SupabaseClient }) {
  const [data, set] = useState<State>(),
    [error, warn] = useState(""),
    [busy, lock] = useState(true);
  async function run(operation: string, form?: HTMLFormElement) {
    lock(true);
    warn("");
    const fields = form ? Object.fromEntries(new FormData(form)) : {};
    if (form) form.reset();
    try {
      const token = (await db.auth.getSession()).data.session?.access_token;
      if (!token) throw Error();
      const response = await fetch("/api/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ action: "highlevel", operation, ...fields }),
      });
      const result = await response.json();
      if (response.ok && typeof result.connected === "boolean") set(result);
      else warn(result.error || "Check your connection and retry.");
    } catch {
      warn("Unable to check HighLevel. Sign in again or retry.");
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    void run("status");
  }, []);
  const r = data?.report;
  return (
    <div className="recon" style={{ marginBottom: 18 }}>
      <section>
        <small>HIGHLEVEL · READ ONLY · PERSONAL</small>
        <h2>
          {data?.connected
            ? "HighLevel connected on this browser"
            : "HighLevel form submissions"}
        </h2>
        {data?.connected ? (
          <>
            <p>
              Location {data.locationId} · First page, up to 100 submissions per
              manual refresh. Disconnect removes the local connection. Revoke
              the token separately in HighLevel.
            </p>
            {r && (
              <>
                <div className="rcGrid">
                  <div>
                    Submissions<b>{r.total}</b>
                  </div>
                  <div>
                    With contact ID<b>{r.linked}</b>
                  </div>
                  <div>
                    Distinct contact IDs<b>{r.distinct}</b>
                  </div>
                  <div>
                    No contact ID<b>{r.total - r.linked}</b>
                  </div>
                </div>
                <p>
                  Checked {new Date(r.checked).toLocaleString()}.{" "}
                  {r.total === 0
                    ? "HighLevel returned no submissions for this query. "
                    : ""}
                  A contact ID alone cannot verify workflow enrollment or
                  consent.
                </p>
              </>
            )}
            <div className="rcActions">
              <button disabled={busy} onClick={() => run("refresh")}>
                Refresh HighLevel
              </button>
              <button disabled={busy} onClick={() => run("disconnect")}>
                Disconnect HighLevel
              </button>
            </div>
          </>
        ) : data ? (
          <form
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              void run("connect", e.currentTarget);
            }}
          >
            <p>
              Use a dedicated private integration with forms.readonly only.
              InboxIQ processes up to 100 submissions per request and returns
              counts. The encrypted credential stays in this browser for up to
              30 days. Connect only on a trusted device.
            </p>
            <label>
              HighLevel location ID
              <input
                style={{
                  display: "block",
                  width: "100%",
                  padding: 12,
                  marginBottom: 12,
                }}
                required
                name="locationId"
              />
            </label>
            <label>
              Private integration token
              <input
                style={{
                  display: "block",
                  width: "100%",
                  padding: 12,
                  marginBottom: 12,
                }}
                type="password"
                autoComplete="new-password"
                required
                name="secret"
              />
            </label>
            <button disabled={busy}>Connect HighLevel</button>
          </form>
        ) : (
          !busy && (
            <button onClick={() => run("status")}>Retry HighLevel</button>
          )
        )}
        {busy && <p role="status">Checking HighLevel…</p>}
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
