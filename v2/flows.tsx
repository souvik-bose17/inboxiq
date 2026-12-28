import React, { useState } from "react";
import type { Row } from "./logic";
export const templates = [
  [
    "Welcome",
    "Activate a new subscriber",
    "Meet [brand]",
    "Thanks for joining us. Start with [product] to [benefit]. Here’s your first step.",
    "Get started",
    "Activation rate",
  ],
  [
    "First purchase",
    "Convert engaged readers",
    "Ready to try [product]?",
    "Looking for [benefit]? See how [product] solves [problem]. Use [offer] on your first order.",
    "Claim my offer",
    "First orders per delivery",
  ],
  [
    "Replenishment",
    "Encourage a repeat order",
    "Time for a refill?",
    "Keep [product] on hand for [occasion]. Review quantities and delivery dates before ordering.",
    "Order again",
    "Repeat orders per delivery",
  ],
  [
    "Win-back",
    "Re-engage quiet subscribers",
    "Still interested in [topic]?",
    "We’ve added [improvement] since your last visit. Take a look or update your preferences below.",
    "See what’s new",
    "Unique click rate",
  ],
  [
    "Product launch",
    "Drive discovery",
    "Introducing [product]",
    "You asked for [feature]. Now you can [benefit] with [product]. See the details and decide if it fits.",
    "Explore the launch",
    "Product page visits",
  ],
  [
    "Trial conversion",
    "Convert trial users",
    "Keep using [feature] after your trial",
    "Your trial ends on [date]. Compare plans to keep [benefit] and see exactly what changes.",
    "Compare plans",
    "Paid upgrades",
  ],
];
const fields: Record<string, string> = {
  age_days: "Days subscribed",
  last_click_days: "Days since click",
  clicks_90d: "Clicks in 90 days",
  orders_90d: "Orders in 90 days",
};
const ops = ["≥", "≤", "=", "Missing"];
type Rule = { key: string; op: string; n: number };
type Flow = {
  name: string;
  any: boolean;
  rules: Rule[];
  template: number;
  auto: boolean;
};
const initial: Flow = {
  name: "New subscribers",
  any: false,
  rules: [{ key: "age_days", op: "≤", n: 14 }],
  template: 0,
  auto: false,
};
export function parseFlows(raw: string): Flow[] {
  const list = JSON.parse(raw || "[]");
  if (
    !Array.isArray(list) ||
    list.length > 30 ||
    !list.every(
      (f) =>
        typeof f?.name === "string" &&
        f.name.length <= 60 &&
        typeof f.any === "boolean" &&
        typeof f.auto === "boolean" &&
        Number.isInteger(f.template) &&
        templates[f.template] &&
        Array.isArray(f.rules) &&
        f.rules.length &&
        f.rules.length <= 8 &&
        f.rules.every(
          (r: Rule) =>
            r &&
            Object.hasOwn(fields, r.key) &&
            ops.includes(r.op) &&
            Number.isSafeInteger(r.n) &&
            r.n >= 0,
        ),
    )
  )
    throw Error("Invalid workflows");
  return list;
}
function matches(f: Flow, rows: Row[]) {
  return rows.filter(
    (x) =>
      x.status === "active" &&
      f.rules[f.any ? "some" : "every"]((r) => {
        const v = x[r.key];
        return r.op === "Missing"
          ? v == null
          : v != null &&
              (r.op === "≥" ? v >= r.n : r.op === "≤" ? v <= r.n : v === r.n);
      }),
  );
}
function copy(i: number) {
  const t = templates[i];
  return (
    "Subject: " +
    t[2] +
    "\n\n" +
    t[3] +
    "\n\n" +
    t[4] +
    " → [link]\n\n[Preferences] · [Unsubscribe]"
  );
}
export function useFlows() {
  const [list, set] = useState<Flow[]>([]),
    [queue, update] = useState<
      { f: Flow; count: number; time: string; sample: boolean }[]
    >([]);
  function run(flows: Flow[], rows: Row[], sample: boolean) {
    const jobs = flows
      .map((f) => ({
        f,
        count: matches(f, rows).length,
        time: new Date().toLocaleString(),
        sample,
      }))
      .filter((j) => j.count);
    update(jobs);
    return jobs.length;
  }
  return {
    list,
    set,
    queue,
    update,
    run,
    restore: (x: Flow[]) => {
      set(x);
      update([]);
    },
  };
}
export function Build({
  model,
  rows,
  sample,
  library,
  studio,
}: {
  model: ReturnType<typeof useFlows>;
  rows: Row[];
  sample: boolean;
  library: boolean;
  studio: (text: string, brief: Row) => void;
}) {
  const { list, set, queue, update, run } = model;
  const [f, edit] = useState<Flow>(initial),
    [idx, pick] = useState(-1),
    [note, say] = useState("");
  const result = matches(f, rows);
  const pool = new Set(result);
  const overlap = list
    .filter((x) => x.name !== f.name)
    .map((x) => ({
      name: x.name,
      count: matches(x, rows).filter((r) => pool.has(r)).length,
    }))
    .sort((a, b) => b.count - a.count);
  function useDraft(i: number, name: string) {
    const [title, Goal, Subject, Brief, CTA] = templates[i];
    studio(copy(i), {
      Goal,
      Subject,
      Brief,
      CTA,
      Audience: name,
      Brand: "",
      Offer: "",
      Tone: "Friendly",
      Instruction: "Template · " + title,
    });
  }
  if (library)
    return (
      <>
        <h1>Template library</h1>
        <p>
          Choose a goal, personalize the bracketed text and verify links in
          Studio. No messages are sent.
        </p>
        <div className="library">
          {templates.map(([title, goal, , , , metric], i) => (
            <section key={title} className="tile">
              <small>{goal}</small>
              <h2>{title}</h2>
              <p style={{ whiteSpace: "pre-wrap" }}>{copy(i)}</p>
              <p>Measure · {metric}</p>
              <button className="primary" onClick={() => useDraft(i, "")}>
                Use {title}
              </button>
            </section>
          ))}
        </div>
      </>
    );
  function rule(i: number, v: Partial<Rule>) {
    edit({
      ...f,
      rules: f.rules.map((r, j) => (i === j ? { ...r, ...v } : r)),
    });
  }
  return (
    <>
      <h1>Automations</h1>
      <p>
        {sample ? "Sample audience" : "Imported audience"} · Only active
        profiles qualify. A matching segment creates one draft for review. No
        emails are sent.
      </p>
      <div className="split">
        <section className="tile">
          <h3>1. Build a segment</h3>
          <label>
            Workflow name
            <input
              value={f.name}
              maxLength={60}
              onChange={(e) => edit({ ...f, name: e.target.value })}
            />
          </label>
          <label>
            Match
            <select
              value={f.any ? "Any" : "All"}
              onChange={(e) => edit({ ...f, any: e.target.value === "Any" })}
            >
              <option>All</option>
              <option>Any</option>
            </select>
          </label>
          {f.rules.map((r, i) => (
            <div className="rule" key={i}>
              <select
                aria-label={"Field " + (i + 1)}
                value={r.key}
                onChange={(e) => rule(i, { key: e.target.value })}
              >
                {Object.entries(fields).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                aria-label={"Comparison " + (i + 1)}
                value={r.op}
                onChange={(e) => rule(i, { op: e.target.value })}
              >
                {ops.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <input
                aria-label={"Threshold " + (i + 1)}
                disabled={r.op === "Missing"}
                type="number"
                min="0"
                value={r.n}
                onChange={(e) =>
                  rule(i, {
                    n: Math.max(0, Math.min(1e10, Math.floor(+e.target.value))),
                  })
                }
              />
              <button
                aria-label={"Remove rule " + (i + 1)}
                disabled={f.rules.length === 1}
                onClick={() =>
                  edit({ ...f, rules: f.rules.filter((_, j) => j !== i) })
                }
              >
                ×
              </button>
            </div>
          ))}
          <button
            disabled={f.rules.length >= 8}
            onClick={() =>
              edit({
                ...f,
                rules: [...f.rules, { key: "clicks_90d", op: "≥", n: 1 }],
              })
            }
          >
            Add rule
          </button>
          <strong>
            {result.length} eligible of {rows.length}
          </strong>
          <details>
            <summary>Review segment overlap</summary>
            <p>
              Compare this preview with other saved rules on the same audience.
              Shared profiles count once per comparison.
            </p>
            {overlap.length ? (
              overlap.map((x) => (
                <p key={x.name}>
                  {x.name} · {x.count} shared · {result.length - x.count}{" "}
                  exclusive to this preview in this pair
                </p>
              ))
            ) : (
              <p>Save another named workflow to compare segments.</p>
            )}
          </details>
          <details>
            <summary>Preview matching IDs</summary>
            {result
              .slice(0, 50)
              .map((x) => x.id)
              .join(", ")}
            {result.length > 50 ? " …" : ""}
          </details>
          <h3>2. Choose the trigger and draft</h3>
          <label>
            Trigger
            <select
              value={+f.auto}
              onChange={(e) => edit({ ...f, auto: !!+e.target.value })}
            >
              <option value="0">Manual</option>
              <option value="1">On audience CSV import</option>
            </select>
          </label>
          <label>
            Template
            <select
              value={f.template}
              onChange={(e) => edit({ ...f, template: +e.target.value })}
            >
              {templates.map(([t], i) => (
                <option key={t} value={i}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <p>{templates[f.template][2]}</p>
          <button
            className="primary"
            disabled={
              !f.name.trim() ||
              list.some((x, i) => i !== idx && x.name === f.name) ||
              (idx < 0 && list.length >= 30)
            }
            onClick={() => {
              set(
                idx < 0
                  ? [...list, f]
                  : list.map((x, i) => (idx === i ? f : x)),
              );
              pick(-1);
              edit(initial);
              say("Workflow saved in this session.");
            }}
          >
            {idx < 0 ? "Save workflow" : "Update workflow"}
          </button>
          {idx >= 0 && (
            <button
              onClick={() => {
                pick(-1);
                edit(initial);
              }}
            >
              Cancel
            </button>
          )}
        </section>
        <section className="tile">
          <h3>Workflows · {list.length}/30</h3>
          <p>
            Save a workspace version to keep these rules. Each run or import
            replaces the temporary review queue.
          </p>
          {list.map((x, i) => (
            <div className="ticket" key={i}>
              <strong>{x.name}</strong>
              <p>
                {x.auto ? "On import" : "Manual"} · {templates[x.template][0]} ·{" "}
                {matches(x, rows).length} eligible
              </p>
              <button
                onClick={() => {
                  say(
                    run([x], rows, sample)
                      ? "Draft ready for review."
                      : "No matching profiles.",
                  );
                }}
              >
                Run now
              </button>
              <button
                onClick={() => {
                  pick(i);
                  edit(x);
                }}
              >
                Edit
              </button>
              <button
                onClick={() => {
                  if (confirm("Remove workflow?")) {
                    set(list.filter((y) => y !== x));
                    update(queue.filter((j) => j.f !== x));
                    pick(-1);
                    edit(initial);
                  }
                }}
              >
                Remove
              </button>
            </div>
          ))}
          <p role="status">{note}</p>
          <h3>Review queue · {queue.length}</h3>
          {queue.map(({ f: x, count, time, sample }, i) => (
            <div key={i} className="ticket">
              <strong>
                {x.name} · {count} eligible
              </strong>
              <p>
                {sample ? "Sample" : "Imported"} · {time}
              </p>
              <p style={{ whiteSpace: "pre-wrap" }}>{copy(x.template)}</p>
              <button onClick={() => useDraft(x.template, x.name)}>
                Review in Studio
              </button>
              <button onClick={() => update(queue.filter((_, k) => k !== i))}>
                Dismiss
              </button>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
