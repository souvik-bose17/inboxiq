import {Vault,type usePulse} from "./Pulse";
import { useState, useMemo } from "react";
import { customerReport } from "./customer.js";
import { dated, linkedOrders, clickPlan } from "./connected.js";
import type { Row } from "./logic";
import { Brief } from "./Journey";
import { compare } from "./measure";
const money = (c: number) =>
  "₹" + (c / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });
const pct = (n: number | null) => (n == null ? "—" : n.toFixed(2) + "%");
export function Connected({pulse,
  page,
  rows,
  goal,
  preview,
}: {
  pulse:ReturnType<typeof usePulse>;
  page: number;
  rows: Row[];
  goal: string;
  preview: boolean;
}) {
  const { campaigns, rank, gap, crm, ctr } = customerReport(rows);
  const [choice, pick] = useState(""),
    [target, aim] = useState(""),
    [stage, select] = useState(""),
    [copy, write] = useState<Record<string, string>>({}),
    [results, record] = useState<Record<string, string[]>>({}),
    [raw, input] = useState(""),
    [days, windowDays] = useState(7),
    [first, model] = useState(false);
  const months = dated(campaigns);
  const key = (r: Row) =>
    String(r.id ?? "legacy-" + campaigns.indexOf(r) + "-" + r.name);
  const campaign =
    campaigns.find((x: Row) => key(x) === choice) ||
    campaigns.find((x: Row) => x.id && x.id === (gap || rank[0])?.id) ||
    campaigns[0];
  const group = stage || (goal === "Improve retention" ? "customer" : "lead");
  const size = crm?.[group];
  const k = campaign ? key(campaign) : "";
  const source=pulse.history.find(r=>r.provider==="brevo")?.source
  const draft=!campaign?"":copy[k] ??
                    "Subject — " +
                      campaign.name +
                      "\n\n[Lead with one benefit]\n[Add one supporting detail]\n\n" +
                      (goal === "Improve retention"
                        ? "Return to your account"
                        : "Explore the offer")
;
  const expected = target === "" ? ctr : Number(target);
  const needed = clickPlan(campaign, expected);
  const values = results[k] || ["", "", "", ""];
  const attribution = useMemo(() => {
    try {
      return raw ? linkedOrders(raw, campaigns, days, first) : null;
    } catch {
      return null;
    }
  }, [raw, campaigns, days, first]);
  if ([5, 7].includes(page)) return null;
  return (
    <>
      {campaign && [0, 1, 4, 10, 12, 13, 14].includes(page) && (
        <section className="iqCard iqWork">
          <small>
            {preview ? "PREVIEW" : "BREVO"} · {goal || "Campaign planning"}
          </small>
          <h2>
            {[1, 10].includes(page)
              ? "Draft a campaign variant"
              : page === 12
                ? "Campaign identifiers"
                : "Plan your next test"}
          </h2>
          <label>
            Reference campaign
            <select value={k} onChange={(e) => pick(e.target.value)}>
              {campaigns.map((x: Row) => (
                <option value={key(x)} key={key(x)}>
                  {x.name} · {x.id ? "#" + x.id : "Refresh for ID"}
                </option>
              ))}
            </select>
          </label>
          <p>
            {campaign.sentAt?.slice(0, 10) || "Send date unavailable"} ·{" "}
            {campaign.delivered ?? "—"} delivered ·{" "}
            {campaign.uniqueClicks ?? "—"} unique clicks
          </p>
          {page !== 12 && (
            <>
              <label>
                Click target (%)
                <input
                  type="number"
                  min="0.01"
                  max="100"
                  step="0.01"
                  placeholder={
                    ctr == null
                      ? "Enter a target"
                      : pct(ctr) + " weighted average"
                  }
                  value={target}
                  onChange={(e) => aim(e.target.value)}
                />
              </label>
              <p>
                {needed == null
                  ? "Enter a valid target with measured clicks and deliveries."
                  : needed === 0
                    ? "This campaign already meets the target."
                    : needed +
                      " more unique clicks would reach the target at the same delivery volume."}
              </p>
            </>
          )}
          {[1, 4, 10, 13, 14].includes(page) && needed != null && (
            <Brief
              key={JSON.stringify([
                k,
                expected,
                campaign.delivered,
                campaign.uniqueClicks,
                goal,
              ])}
              goal={goal || "Improve clicks"}
              metrics={{
                delivered: campaign.delivered,
                uniqueClicks: campaign.uniqueClicks,
                targetPercent: Number(expected!.toFixed(2)),
                additionalClicksNeeded: needed,
              }}
            />
          )}
          {[1, 10].includes(page) && (
            <>
              <label>
                Editable draft · save before leaving
                <textarea
                  rows={7}
                  value={
                    draft
                  }
                  onChange={(e) => write({ ...copy, [k]: e.target.value })}
                />
              </label>
              {!preview&&source&&campaign.id&&<Vault key={"draft-"+source+k} call={pulse.call} source={source} item={"draft-"+k} label="draft" value={{text:draft}} restore={b=>{if(typeof b.text==="string")write({...copy,[k]:b.text})}}/>}
              <button
                onClick={() =>
                  write({
                    ...copy,
                    [k]:
                      "Subject — A closer look at " +
                      campaign.name +
                      "\n\n[Answer a common question]\n[Show an example]\n\nSee how it works",
                  })
                }
                disabled={copy[k] != null}
              >
                Use educational template
              </button>
            </>
          )}
          {[4, 14].includes(page) && (
            <>
              <h3>Evaluate a randomized CTA test</h3>
              <p>
                Keep the audience split random and change only the link copy.
                Enter independent test results, excluding the reference
                campaign.
              </p>
              <div className="iqNumbers">
                {["A delivered", "A clicks", "B delivered", "B clicks"].map(
                  (label, i) => (
                    <label key={label}>
                      {label}
                      <input
                        type="number"
                        min="0"
                        value={values[i]}
                        onChange={(e) =>
                          record({
                            ...results,
                            [k]: values.map((v, j) =>
                              i === j ? e.target.value : v,
                            ),
                          })
                        }
                      />
                    </label>
                  ),
                )}
              </div>
              {!preview&&source&&campaign.id&&<Vault key={"test-"+source+k} call={pulse.call} source={source} item={"test-"+k} label="experiment" value={{values,target}} restore={b=>{if(Array.isArray(b.values)&&b.values.length===4&&b.values.every((v:unknown)=>typeof v==="string")){record({...results,[k]:b.values});aim(typeof b.target==="string"?b.target:"")}}}/>}
              {values.every(Boolean) && <p>{compare(values.map(Number))}</p>}
            </>
          )}
        </section>
      )}
      {crm && [3, 9, 11, 14].includes(page) && (
        <section className="iqCard iqWork">
          <small>HUBSPOT · PLANNING ONLY</small>
          <h2>Plan a lifecycle journey</h2>
          <label>
            Stage
            <select value={group} onChange={(e) => select(e.target.value)}>
              <option value="lead">Leads</option>
              <option value="customer">Customers</option>
            </select>
          </label>
          <p>
            {size ?? "—"} records in this stage. Permission to contact them is
            unknown.
          </p>
          {size > 0 && (
            <ol>
              {(group === "lead"
                ? [
                    "Day 0 · Welcome opted-in leads and offer a guide",
                    "Day 3 · Follow up with one use case",
                    "Day 7 · Review qualified conversions and exit converted leads",
                  ]
                : [
                    "Day 0 · Share a product tip with opted-in customers",
                    "Day 7 · Ask for feedback",
                    "Day 30 · Review repeat purchases against a holdout",
                  ]
              ).map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          )}
        </section>
      )}
      {[0, 6, 12, 14].includes(page) && campaigns.length > 0 && (
        <section className="iqCard">
          <h2>Performance by send month</h2>
          <p>
            UTC · Latest {campaigns.length} Brevo campaigns. Months may be
            partial. Rates use measured deliveries only.
          </p>
          {months.length === 0 && <p>Refresh Brevo to load send dates.</p>}
          {months.map((m, i) => (
            <div key={m.month} className="iqMonth">
              <strong>{m.month}</strong>
              <span>
                {m.measured}/{m.count} measured · {m.delivered ?? "—"} delivered
              </span>
              <span>
                {pct(m.ctr)} clicks{" "}
                {m.ctr != null && months[i + 1]?.ctr != null
                  ? " · " +
                    (m.ctr - months[i + 1].ctr!).toFixed(2) +
                    " pp vs " +
                    months[i + 1].month
                  : ""}
              </span>
            </div>
          ))}
          {campaigns.length > months.reduce((n, m) => n + m.count, 0) && (
            <p>Undated campaigns excluded.</p>
          )}
        </section>
      )}
      {!preview &&
        campaigns.some((c: Row) => c.id != null) &&
        [6, 12, 14].includes(page) && (
          <section className="iqCard iqWork">
            <h2>Revenue from matched orders</h2>
            {page === 12 && (
              <>
                <p>
                  Import a CSV with the header{" "}
                  <code>user,event,time,campaign,order,inr</code>. Use
                  pseudonymous user IDs, click or purchase events, ISO
                  timestamps with timezone, numeric Brevo IDs for clicks and
                  unique order IDs with INR amounts for purchases. Up to 10,000
                  rows, under 3 MB. Data stays in this tab and clears on
                  connection settings or reload.
                </p>
                <label>
                  Import events
                  <input
                    type="file"
                    accept=".csv"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        input(
                          f.size > 3000000
                            ? "invalid"
                            : (await f.text()) || "invalid",
                        );
                      } catch {
                        input("invalid");
                      }
                    }}
                  />
                </label>
                <label>
                  Attribution
                  <select
                    value={first ? "first" : "last"}
                    onChange={(e) => model(e.target.value === "first")}
                  >
                    <option value="last">Last click</option>
                    <option value="first">First click</option>
                  </select>
                </label>
                <label>
                  Lookback
                  <select
                    value={days}
                    onChange={(e) => windowDays(+e.target.value)}
                  >
                    {[1, 7, 30].map((n) => (
                      <option value={n} key={n}>
                        {n} days
                      </option>
                    ))}
                  </select>
                </label>
                {raw && <button onClick={() => input("")}>Clear events</button>}
              </>
            )}
            {attribution ? (
              <>
                <p>
                  {first ? "First" : "Last"} click · {days} days ·{" "}
                  {attribution.matched} of {attribution.orders} orders matched ·{" "}
                  {money(attribution.linked)} attributed ·{" "}
                  {money(attribution.total - attribution.linked)} unmatched
                </p>
                {attribution.rows.map((r) => (
                  <p key={r.id}>
                    {r.name} #{r.id} · {r.sales} orders · {money(r.cents)}
                  </p>
                ))}
              </>
            ) : (
              <p>
                {raw
                  ? "Invalid CSV. Check event fields, timestamps and duplicate orders."
                  : "Import orders in Measurement to calculate revenue."}
              </p>
            )}
          </section>
        )}
    </>
  );
}
