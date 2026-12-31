import React, { useState, useEffect } from "react";
import { templates } from "./flows";
import type { Row } from "./logic";
type Block = { kind: "Heading" | "Paragraph" | "Divider"; text: string };
type Step = {
  blocks?: Block[];
  subject: string;
  body: string;
  cta: string;
  url: string;
  color: string;
  delay: number;
};
function step(i: number): Step {
  const t = templates[i];
  return {
    subject: t[2],
    body: t[3],
    cta: t[4],
    url: "",
    color: "#6249ee",
    delay: 1,
  };
}
const initial = {
  name: "Welcome series",
  start: "",
  steps: [step(0), step(1)],
  active: false,
};
export function parseSeries(raw: string) {
  if (!raw) return initial;
  const s = JSON.parse(raw);
  if (
    typeof s?.name !== "string" ||
    typeof s.start !== "string" ||
    typeof s.active !== "boolean" ||
    (s.active && !s.start) ||
    (s.start && !Number.isFinite(Date.parse(s.start))) ||
    !Array.isArray(s.steps) ||
    !s.steps.length ||
    s.steps.length > 12 ||
    !s.steps.every(
      (x: Step) =>
        x &&
        ["subject", "body", "cta", "url", "color"].every(
          (k) => typeof (x as Row)[k] === "string",
        ) &&
        /^#[0-9a-f]{6}$/i.test(x.color) &&
        (x.blocks === undefined ||
          (Array.isArray(x.blocks) &&
            x.blocks.length <= 16 &&
            x.blocks.every(
              (b) =>
                b &&
                ["Heading", "Paragraph", "Divider"].includes(b.kind) &&
                typeof b.text === "string",
            ))) &&
        Number.isInteger(x.delay) &&
        x.delay >= 0 &&
        x.delay <= 365,
    )
  )
    throw Error("Invalid journey");
  return s as typeof initial;
}
export function useSeries() {
  const [series, set] = useState(initial);
  const [now, tick] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  let due = Date.parse(series.start);
  const dates = series.steps.map(
    (x, i) => (due += (i ? x.delay : 0) * 86400000),
  );
  return {
    series,
    set,
    dates,
    now,
    ready: series.active ? dates.filter((x) => x <= now).length : 0,
  };
}
function html(x: Step) {
  const escape = (v: string) =>
    v
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const link = new URL(x.url);
  if (link.protocol !== "https:" || link.username || link.password)
    throw Error();
  return (
    '<!doctype html><meta charset="utf-8"><div style="max-width:560px;margin:auto;font:16px/1.6 Arial;padding:24px"><h2>' +
    escape(x.subject) +
    "</h2><p>" +
    escape(x.body).replaceAll("\n", "<br>") +
    "</p>" +
    (x.blocks || [])
      .map((b) =>
        b.kind === "Divider"
          ? "<hr>"
          : b.kind === "Heading"
            ? "<h3>" + escape(b.text) + "</h3>"
            : "<p>" + escape(b.text).replaceAll("\n", "<br>") + "</p>",
      )
      .join("") +
    '<a style="display:inline-block;padding:12px 24px;color:white;background:' +
    x.color +
    '" href="' +
    escape(link.href) +
    '">' +
    escape(x.cta) +
    "</a><p>[Preferences] · [Unsubscribe]</p></div>"
  );
}
export function Journey({
  model,
  open,
}: {
  model: ReturnType<typeof useSeries>;
  open: (text: string) => void;
}) {
  const { series: s, set, dates, now, ready } = model;
  const [selected, pick] = useState(0),
    [preset, choose] = useState(0),
    [mobile, resize] = useState(false),
    [drag, hold] = useState(-1);
  const i = Math.min(selected, s.steps.length - 1),
    x = s.steps[i];
  const blocks = x.blocks || [];
  const [grab, setGrab] = useState(-1);
  function reorder(from: number, to: number) {
    if (
      s.active ||
      from < 0 ||
      from >= blocks.length ||
      to < 0 ||
      to >= blocks.length
    )
      return;
    const b = [...blocks];
    b.splice(to, 0, b.splice(from, 1)[0]);
    patch({ blocks: b });
    setGrab(-1);
  }
  function patch(v: Partial<Step>) {
    set({ ...s, steps: s.steps.map((a, j) => (i === j ? { ...a, ...v } : a)) });
  }
  function move(a: number, b: number) {
    if (
      s.active ||
      a < 0 ||
      a >= s.steps.length ||
      b < 0 ||
      b >= s.steps.length
    )
      return;
    const steps = [...s.steps];
    steps.splice(b, 0, steps.splice(a, 1)[0]);
    set({ ...s, steps });
    pick(b);
    hold(-1);
  }
  function download() {
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([html(x)], { type: "text/html" }));
      a.download = "draft-" + (i + 1) + ".html";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {
      alert("Enter a valid HTTPS destination.");
    }
  }
  return (
    <>
      <h1>Journey builder</h1>
      <p>
        Schedule draft reviews only. Save a workspace version to retain this
        journey. Due steps are calculated from the start time when open or
        restored. No background sends.
      </p>
      <div className="split">
        <section className="tile">
          <h3>Sequence · {ready} due</h3>
          <label>
            Journey name
            <input
              disabled={s.active}
              value={s.name}
              onChange={(e) => set({ ...s, name: e.target.value })}
            />
          </label>
          <label>
            Start in local time
            <input
              type="datetime-local"
              disabled={s.active}
              value={
                s.start
                  ? new Date(
                      Date.parse(s.start) -
                        new Date(s.start).getTimezoneOffset() * 60000,
                    )
                      .toISOString()
                      .slice(0, 16)
                  : ""
              }
              onChange={(e) =>
                set({
                  ...s,
                  start: e.target.value
                    ? new Date(e.target.value).toISOString()
                    : "",
                })
              }
            />
          </label>
          <div className="row">
            <button
              className="primary"
              disabled={!s.start || !s.name.trim()}
              onClick={() => set({ ...s, active: !s.active })}
            >
              {s.active ? "Pause and edit" : "Schedule reviews"}
            </button>
          </div>
          <p>
            Drag steps or use arrows. Delays move with each step. The first step
            always starts immediately at the chosen time.
          </p>
          {s.steps.map((a, j) => (
            <div
              key={j}
              className={"node " + (j === i ? "current" : "")}
              draggable={!s.active}
              onDragStart={(e) => {
                hold(j);
                e.dataTransfer.setData("text/plain", String(j));
              }}
              onDragEnd={() => hold(-1)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                move(drag, j);
              }}
            >
              <button onClick={() => pick(j)}>
                {j + 1}. {a.subject || "Untitled"}
              </button>
              <button
                aria-label={"Move up " + (j + 1)}
                disabled={s.active || !j}
                onClick={() => move(j, j - 1)}
              >
                ↑
              </button>
              <button
                aria-label={"Move down " + (j + 1)}
                disabled={s.active || j === s.steps.length - 1}
                onClick={() => move(j, j + 1)}
              >
                ↓
              </button>
              <small>
                {s.active ? (dates[j] <= now ? "Ready" : "Scheduled") : "Draft"}{" "}
                ·{" "}
                {s.start
                  ? new Date(dates[j]).toLocaleString()
                  : j
                    ? "+" + a.delay + " days"
                    : "Start"}
              </small>
            </div>
          ))}
          <div className="row">
            <select
              aria-label="Step template"
              onChange={(e) => choose(+e.target.value)}
            >
              {templates.map(([t], j) => (
                <option key={t} value={j}>
                  {t}
                </option>
              ))}
            </select>
            <button
              disabled={s.active || s.steps.length >= 12}
              onClick={() => {
                pick(s.steps.length);
                set({ ...s, steps: [...s.steps, step(preset)] });
              }}
            >
              Add step
            </button>
            <button
              disabled={s.active || s.steps.length === 1}
              onClick={() => {
                set({ ...s, steps: s.steps.filter((_, j) => i !== j) });
                pick(0);
              }}
            >
              Remove step
            </button>
          </div>
        </section>
        <section className="tile">
          <h3>Design step {i + 1}</h3>
          <fieldset disabled={s.active}>
            {i > 0 && (
              <label>
                Days after previous step
                <input
                  type="number"
                  min="0"
                  max="365"
                  value={x.delay}
                  onChange={(e) =>
                    patch({
                      delay: Math.min(
                        365,
                        Math.max(0, Math.floor(+e.target.value)),
                      ),
                    })
                  }
                />
              </label>
            )}
            <label>
              Subject
              <input
                value={x.subject}
                onChange={(e) => patch({ subject: e.target.value })}
              />
            </label>
            <label>
              Message
              <textarea
                rows={4}
                value={x.body}
                onChange={(e) => patch({ body: e.target.value })}
              />
            </label>
            <h3>Content blocks</h3>
            {blocks.map((b, j) => (
              <div
                className="ticket"
                key={j}
                draggable={!s.active}
                onDragStart={(e) => {
                  setGrab(j);
                  e.dataTransfer.setData("text/plain", String(j));
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  reorder(grab, j);
                }}
                onDragEnd={() => setGrab(-1)}
              >
                <label>
                  ⠿ {b.kind} {j + 1}
                  {b.kind !== "Divider" && (
                    <textarea
                      value={b.text}
                      onChange={(e) =>
                        patch({
                          blocks: blocks.map((v, k) =>
                            j === k ? { ...v, text: e.target.value } : v,
                          ),
                        })
                      }
                    />
                  )}
                </label>
                <button disabled={!j} onClick={() => reorder(j, j - 1)}>
                  ↑
                </button>
                <button
                  disabled={j === blocks.length - 1}
                  onClick={() => reorder(j, j + 1)}
                >
                  ↓
                </button>
                <button
                  onClick={() =>
                    patch({ blocks: blocks.filter((_, k) => k !== j) })
                  }
                >
                  Remove block
                </button>
              </div>
            ))}
            {(["Heading", "Paragraph", "Divider"] as const).map((kind) => (
              <button
                key={kind}
                disabled={blocks.length >= 16}
                onClick={() =>
                  patch({ blocks: [...blocks, { kind, text: "" }] })
                }
              >
                Add {kind}
              </button>
            ))}
            <label>
              Button label
              <input
                value={x.cta}
                onChange={(e) => patch({ cta: e.target.value })}
              />
            </label>
            <label>
              HTTPS destination
              <input
                value={x.url}
                onChange={(e) => patch({ url: e.target.value })}
              />
            </label>
            <label>
              Button color
              <input
                type="color"
                value={x.color}
                onChange={(e) => patch({ color: e.target.value })}
              />
            </label>
          </fieldset>
          <button onClick={() => resize(!mobile)}>
            {mobile ? "Wide preview" : "Mobile preview"}
          </button>
          <div className="mailPreview" style={{ maxWidth: mobile ? 280 : 560 }}>
            <h3>{x.subject}</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{x.body}</p>
            {blocks.map((b, j) =>
              b.kind === "Divider" ? (
                <hr key={j} />
              ) : b.kind === "Heading" ? (
                <h3 key={j}>{b.text}</h3>
              ) : (
                <p key={j} style={{ whiteSpace: "pre-wrap" }}>
                  {b.text}
                </p>
              ),
            )}
            <span
              style={{
                background: x.color,
                color: "white",
                padding: 10,
                display: "inline-block",
              }}
            >
              {x.cta}
            </span>
            <p>[Preferences] · [Unsubscribe]</p>
          </div>
          <p>
            Replace placeholders and add your provider’s unsubscribe link before
            use.
          </p>
          <button onClick={download}>Export HTML draft</button>
          <button
            onClick={() =>
              open(
                [
                  "Subject: " + x.subject,
                  x.body,
                  ...blocks.map((b) => (b.kind === "Divider" ? "---" : b.text)),
                  x.cta + " → " + x.url,
                  "[Preferences] · [Unsubscribe]",
                ].join("\n\n"),
              )
            }
          >
            Open in Studio
          </button>
        </section>
      </div>
    </>
  );
}
