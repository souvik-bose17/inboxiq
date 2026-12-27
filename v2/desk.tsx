import React, { useState } from "react";
import type { useMonitor } from "./operations";
import type { useSeries } from "./journeys";
import type { Row } from "./logic";
export function eligible(rows: Row[], m: ReturnType<typeof useMonitor>) {
  if (!m.signed || m.info?.desk === false) return rows;
  const allowed = new Set(
    (m.info?.desk?.permissions || [])
      .filter((r: Row) => r.decision === "confirmed")
      .map((r: Row) => r.profile),
  );
  return rows.map((r) =>
    r.status === "active" && !allowed.has(r.id)
      ? { ...r, status: "unknown" }
      : r,
  );
}
export function Desk({
  m,
  model,
  consent,
  clear,
}: {
  m: ReturnType<typeof useMonitor>;
  model: ReturnType<typeof useSeries>;
  consent: boolean;
  clear: () => void;
}) {
  const [id, select] = useState(""),
    [decision, set] = useState("suppressed"),
    [evidence, note] = useState(""),
    [busy, lock] = useState(false),
    [message, say] = useState("");
  if (!m.signed || m.info?.desk === false) return null;
  const d = m.info?.desk;
  if (!d)
    return (
      <p>
        Review queue and consent records unavailable. Imported profiles are
        excluded from signed-in workflows until verified.
      </p>
    );
  async function save(action: string, args: Row) {
    lock(true);
    say("");
    try {
      await m.request(action, args);
      if (action === "decision") {
        clear();
        note("");
      }
      m.reload();
      say("Saved. Refreshing status…");
    } catch {
      say("Could not save. Check access and retry.");
    } finally {
      lock(false);
    }
  }
  const { series: s, dates } = model;
  return (
    <section className="tile">
      {consent ? (
        <>
          <h3>Subscription decisions</h3>
          <p>
            Signed-in workflows require an active imported profile and a
            confirmed decision. Use stable pseudonymous IDs. Withdrawal or
            suppression excludes that ID. This register does not update your
            ESP.
          </p>
          {m.info?.owner && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save("decision", { profile: id, decision, evidence });
              }}
            >
              <label>
                Profile ID
                <input
                  required
                  value={id}
                  onChange={(e) => select(e.target.value)}
                />
              </label>
              <label>
                Decision
                <select value={decision} onChange={(e) => set(e.target.value)}>
                  <option value="suppressed">Suppress</option>
                  <option value="withdrawn">Withdrawn</option>
                  <option value="confirmed">Confirmed opt-in</option>
                </select>
              </label>
              <label>
                Evidence reference · no personal details
                <input
                  required
                  maxLength={120}
                  value={evidence}
                  onChange={(e) => note(e.target.value)}
                />
              </label>
              <button
                disabled={busy || !evidence.trim() || !/^[\w-]{1,50}$/.test(id)}
              >
                Record decision
              </button>
            </form>
          )}
          <div className="scroll">
            {d.permissions.map((r: Row) => (
              <div className="log" key={r.profile}>
                <b>{r.profile}</b>
                <span>{r.decision}</span>
                <span>
                  {new Date(r.recorded).toLocaleString()} {r.evidence}
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <h3>Background review queue</h3>
          <p>
            The daily worker at 02:00 UTC marks due subjects ready for review.
            Publishing copies subjects and dates for this workspace. Editing or
            pausing the local draft leaves that copy unchanged.
          </p>
          {m.info?.owner && (
            <div className="row">
              <button
                disabled={busy || !s.active}
                onClick={() => {
                  if (
                    confirm(
                      "Replace the workspace queue with this schedule? Members can see the subjects.",
                    )
                  )
                    save("publish", {
                      steps: s.steps.map((x, i) => ({
                        subject: x.subject,
                        due: new Date(dates[i]).toISOString(),
                      })),
                    });
                }}
              >
                Publish review schedule
              </button>
              <button
                disabled={busy || !d.reviews.length}
                onClick={() => {
                  if (confirm("Clear the published queue?"))
                    save("publish", { steps: [] });
                }}
              >
                Clear queue
              </button>
            </div>
          )}
          {d.reviews.map((r: Row) => (
            <div key={r.id} className="log">
              <b>{r.subject}</b>
              <span>{new Date(r.due).toLocaleString()}</span>
              <span>
                {r.reviewed ? "Reviewed" : r.ready ? "Ready" : "Scheduled"}
                {r.ready && !r.reviewed && m.info?.owner && (
                  <button
                    disabled={busy}
                    onClick={() => save("reviewed", { id: r.id })}
                  >
                    Mark reviewed
                  </button>
                )}
              </span>
            </div>
          ))}
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
