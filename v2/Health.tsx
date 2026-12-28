import { health } from "./health.js";
import type { Row } from "./logic";
import "./health.css";

export function Health({ report, previous }: { report: Row; previous?: Row }) {
  const { rows, total, next } = health(report.items);
  const prior = previous ? health(previous.items).total : null;
  const delta = prior != null && total != null ? total - prior : null;
  return (
    <section
      className="dnsHealth"
      aria-label="Domain health"
      aria-live="polite"
    >
      <div className="dnsHead">
        <div>
          <small>DOMAIN HEALTH · DNS CONFIGURATION</small>
          <h3>{report.host}</h3>
          {report.selector
            ? "Selector " + report.selector
            : "Common selectors"}{" "}
          · {report.time}
        </div>
        <div>
          <strong>{total == null ? "Incomplete" : total + " / 100"}</strong>
          {delta != null && (
            <div>
              {delta > 0 ? "+" : ""}
              {delta} points vs previous check
            </div>
          )}
        </div>
      </div>
      <div className="dnsTiles">
        {rows.map((x) => (
          <div key={x.k} data-state={x.s}>
            <b>{x.k}</b> ·{" "}
            {x.points == null ? "Unconfirmed" : x.points + " / " + x.max}
            <div className="dnsBar">
              <span style={{ width: ((x.points ?? 0) / x.max) * 100 + "%" }} />
            </div>
            {x.t}
          </div>
        ))}
      </div>
      <p>
        <b>{next ? "Next step · " + next.k : "Next step"}</b>{" "}
        {next?.a ||
          "Inspect the authentication results in a delivered message to confirm signing and alignment."}
      </p>
      <details>
        <summary>How the score works</summary>
        <p>
          InboxIQ awards 30 points for SPF, 35 for a published DKIM key and 35
          for an enforcing DMARC policy. Warnings earn half, rounded down. A
          failed check earns zero. Unknown results pause scoring. MX is shown
          separately for replies.
        </p>
        <p>
          This estimates DNS configuration only. It cannot prove message
          authentication, sender reputation or inbox placement. A monitoring
          policy can be appropriate during rollout.
        </p>
      </details>
    </section>
  );
}
