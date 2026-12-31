import { useState, useRef, useEffect } from "react";
import { example, reconcile, checks } from "./reconcile.js";
import "./diagnostics.css";
type Report = ReturnType<typeof reconcile>;
const pct = (x: number, y: number) =>
  y ? ((100 * x) / y).toFixed(1) + "%" : "No denominator";
function Explain({ counts }: { counts: Report["counts"] }) {
  const [brief, set] = useState(""),
    [busy, lock] = useState(false);
  async function explain() {
    lock(true);
    let session;
    try {
      const model = (window as any).LanguageModel;
      if ((await model?.availability?.()) !== "available") throw Error();
      session = await model.create();
      const answer = await session.prompt(
        "Write two plain sentences suggesting checks for this lead funnel. Use only observed counts. Unknown outcomes are not losses. Pending events are inside the grace period. Never infer consent, revenue, or cause. No numbers in your response. " +
          JSON.stringify(counts),
      );
      if (!answer?.trim()) throw Error();
      set(answer);
    } catch {
      set(
        "Local AI unavailable. Use the evidence and checks above. No data was sent.",
      );
    } finally {
      session?.destroy();
      lock(false);
    }
  }
  return (
    <section>
      <h2>AI second opinion</h2>
      <p>
        Uses only the totals above with an installed browser model. Verify
        suggestions against the source records.
      </p>
      <button disabled={busy} onClick={explain}>
        {busy ? "Analyzing…" : "Analyze once on this device"}
      </button>
      <p role="status">{brief}</p>
    </section>
  );
}
export function Diagnostics({
  quality,
  change,
}: {
  quality: boolean;
  change: () => void;
}) {
  const [data, save] = useState<{
      csv: string;
      report: Report;
      sample: boolean;
    } | null>(null),
    [error, warn] = useState(""),
    [wait, delay] = useState(60),
    [busy, lock] = useState(false);
  const stamp = useRef(0);
  useEffect(
    () => () => {
      stamp.current++;
    },
    [],
  );
  function load(csv: string, sample: boolean, w = wait) {
    try {
      save({ csv, report: reconcile(csv, Date.now(), w), sample });
      warn("");
    } catch (e) {
      save(null);
      warn((e as Error).message);
    }
  }
  const report = data?.report,
    c = report?.counts;
  const gaps = c ? c.missingCRM + c.missingEligibility + c.missingWorkflow : 0;
  return (
    <div className="recon">
      <section>
        <small>LOCAL ANALYSIS · ONE FORM AND WORKFLOW</small>
        <h2>
          {quality
            ? "Can you trust this report?"
            : "From form submission to enrollment"}
        </h2>
        <p>
          Use a joined event export with opaque IDs. Keep names, emails and
          phone numbers out. Files stay in this tab and clear when you leave
          diagnostics.
        </p>
        <div className="rcActions">
          <label>
            Import CSV
            <input
              type="file"
              accept=".csv"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                const token = ++stamp.current;
                save(null);
                lock(true);
                warn("");
                try {
                  if (file.size > 2000000) throw Error();
                  const csv = await file.text();
                  if (token === stamp.current) load(csv, false);
                } catch {
                  warn("Could not read file. Use a CSV under 2 MB.");
                } finally {
                  lock(false);
                }
              }}
            />
          </label>
          <button disabled={busy} onClick={() => load(example(), true)}>
            Try 100 sample events
          </button>
          <a
            href={
              "data:text/csv;charset=utf-8," + encodeURIComponent(example())
            }
            download="InboxIQ-example.csv"
          >
            Download example
          </a>
          {data && <button onClick={() => save(null)}>Clear</button>}
        </div>
        <details>
          <summary>CSV format and matching rules</summary>
          <p>
            Use the example header in order. One row per accepted submission,
            with a stable event_id shared across systems. Use letters, digits,
            dots, dashes or underscores for IDs. Repeated identical rows count
            once. Conflicting copies block the import.
          </p>
          <p>
            accepted_at uses UTC such as 2026-01-01T12:00:00Z. crm accepts new,
            updated or unknown. eligibility accepts eligible, excluded or
            unknown. enrollment accepts yes, no or unknown. Leave utm_source
            empty if absent. Use unknown for missing evidence.
          </p>
          <p>
            One expected enrollment per eligible event. The first unresolved
            step determines the check. An excluded enrollment is flagged
            independently. The waiting period starts at acceptance and is
            evaluated when imported or changed.
          </p>
        </details>
        <p role="alert">{error}</p>
        {busy && <p>Reading CSV…</p>}
      </section>
      {report && c && data && (
        <>
          <section>
            <div className="rcActions">
              <strong>
                {data.sample ? "Fictional sample" : "Local CSV"} ·{" "}
                {report.scope.join(" / ")}
              </strong>
              <label>
                Wait{" "}
                <select
                  value={wait}
                  onChange={(e) => {
                    const w = Number(e.target.value);
                    delay(w);
                    load(data.csv, data.sample, w);
                  }}
                >
                  <option value={15}>15 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={1440}>24 hours</option>
                </select>
              </label>
              <button onClick={change}>
                {quality ? "Lead capture" : "Data quality"} →
              </button>
            </div>
            <p>
              Accepted {new Date(report.first).toISOString()} –{" "}
              {new Date(report.last).toISOString()} · Checked{" "}
              {new Date(report.now).toUTCString()}
            </p>
            <div className="rcGrid">
              {(quality
                ? [
                    ["CRM coverage", pct(c.created + c.updated, c.accepted)],
                    [
                      "Source recorded",
                      pct(c.accepted - c.missingSource, c.accepted),
                    ],
                    ["Retries ignored", c.retries],
                    ["Rule conflicts", c.conflict],
                  ]
                : [
                    ["Accepted", c.accepted],
                    ["Unresolved", gaps],
                    ["Pending", c.pending],
                    ["Eligible → enrolled", pct(c.enrolled, c.eligible)],
                  ]
              ).map(([name, n]) => (
                <div key={name}>
                  <span>{name}</span>
                  <b>{n}</b>
                </div>
              ))}
            </div>
            {quality ? (
              <p>
                {c.missingSource} events lack a source tag. This may overlap
                other checks. {c.retries} exact repeats were removed. Coverage
                measures supplied fields, not source accuracy.
              </p>
            ) : (
              <>
                <h2>Journey · share of accepted events</h2>
                {(
                  [
                    ["Accepted", c.accepted],
                    ["CRM matched", c.created + c.updated],
                    ["Eligible", c.eligible],
                    ["Enrolled", c.enrolled],
                  ] as const
                ).map(([name, n]) => (
                  <div className="rcBar" key={name}>
                    <span>{name}</span>
                    <meter min={0} max={c.accepted} value={n} />
                    <b>{n}</b>
                  </div>
                ))}
                <p>
                  {c.created} new · {c.updated} existing updates · {c.excluded}{" "}
                  excluded. Enrollment counts only matched, eligible events.
                </p>
              </>
            )}
          </section>
          <section>
            <small>INVESTIGATION QUEUE</small>
            <h2>
              {gaps} unresolved · {c.conflict} rule conflicts
            </h2>
            <p>
              Unresolved events need evidence. They do not establish lost
              customers or revenue.
            </p>
            {Object.entries(checks).map(([type, [name, tip]]) => {
              const rows = report.issues.filter((r) => r.type === type);
              return rows.length ? (
                <details key={type}>
                  <summary>
                    {name} · {rows.length}
                  </summary>
                  <p>{tip}</p>
                  <code>
                    {rows
                      .slice(0, 50)
                      .map((r) => r.id)
                      .join(", ")}
                    {rows.length > 50 ? " … first 50 shown" : ""}
                  </code>
                </details>
              ) : null;
            })}
            {!report.issues.length && (
              <p>No handoff checks flagged in these rows.</p>
            )}
          </section>
          <Explain key={report.now} counts={c} />
        </>
      )}
    </div>
  );
}
