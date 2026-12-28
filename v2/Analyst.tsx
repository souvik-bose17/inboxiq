import { useState, type ReactNode } from "react";
import { Sparkles, ArrowUpRight } from "lucide-react";
import { snapshot, tasks, takeaway } from "./analyst.js";
import type { Row } from "./logic";
import IQ from "./engine.js";
import "./analyst.css";
type Mode = keyof typeof tasks;
const titles: Record<string, string> = {
  A: "Campaign A",
  B: "Campaign B",
  otherCampaigns: "Other campaigns",
  latest7Days: "Latest 7 days",
  prior7Days: "Previous 7 days",
  activeProfiles: "Active profiles",
};
const label = (s: string) =>
  s
    .replace("PerDeliveryPct", " / delivered (%)")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
export function Analyst({
  rows,
  people,
  sample,
  picker,
  run,
  disabled,
  busy,
  reset,
  provider,
}: {
  rows: Row[];
  people: Row[];
  sample: boolean;
  picker: ReactNode;
  run: (mode: string, input: string) => Promise<string | undefined>;
  disabled: boolean;
  busy: boolean;
  reset: () => void;
  provider: string;
}) {
  const [mode, select] = useState<Mode>("diagnose");
  const sent = rows
    .filter((x) => IQ.ran(x) && Number.isFinite(Date.parse(x.sent_at)))
    .sort((a, b) => Date.parse(b.sent_at) - Date.parse(a.sent_at));
  const [ai, setA] = useState(0),
    [bi, setB] = useState(1),
    [line, setLine] = useState(sent[0]?.subject || ""),
    [question, ask] = useState(
      "Which campaign has a higher click rate, and what should I test next?",
    ),
    [out, write] = useState(""),
    [history, save] = useState<{ q: string; a: string }[]>([]);
  const a = sent[ai],
    b = sent[bi];
  const pair = mode === "compare" || mode === "ask";
  const data = snapshot(mode, sent, people, a, b, line.trim());
  const payload = JSON.stringify({
    source: sample ? "Fictional" : "Workspace",
    ...data,
    ...(mode === "ask"
      ? {
          previousQuestions: history.slice(-2).map((x) => x.q),
          question: question.trim(),
        }
      : {}),
  });
  const issue =
    mode === "subject"
      ? !line.trim()
      : mode === "audience"
        ? !people.length
        : !a ||
          (mode === "compare" && (!b || a === b)) ||
          (mode === "ask" && !question.trim());
  const blocked = /@|(?:\d[ .()-]?){10}/.test(payload) || payload.length > 3000;
  function clear() {
    reset();
    write("");
    save([]);
  }
  function pick(which: string, index: number, change: (i: number) => void) {
    return (
      <label>
        Campaign {which}
        <select
          value={index}
          disabled={busy}
          onChange={(e) => {
            clear();
            change(+e.target.value);
            if (which === "A") setLine(sent[+e.target.value]?.subject || "");
          }}
        >
          {sent.map((x, i) => (
            <option key={i} value={i}>
              {x.name} · {x.sent_at}
            </option>
          ))}
        </select>
      </label>
    );
  }
  async function submit() {
    write("");
    const answer = await run(mode, payload);
    if (!answer) {
      write(
        "Analysis unavailable. Check your session and provider quota, then retry. The figures below are still available.",
      );
      return;
    }
    if (mode === "ask") {
      save([...history, { q: question, a: answer }].slice(-5));
      ask("");
    } else write(answer);
  }
  return (
    <div className="lab">
      <div className="labTitle">
        <div>
          <small>INBOXIQ / INTELLIGENCE</small>
          <h1>AI analyst</h1>
          <p>
            Choose a question, review the evidence, then request a
            recommendation.
          </p>
        </div>
        <span>
          {mode === "audience" ? "Audience" : "Campaigns"} ·{" "}
          {sample ? "Sample" : "Workspace data"}
        </span>
      </div>
      <div className="labModes">
        {(Object.keys(tasks) as Mode[]).map((k) => (
          <button
            key={k}
            disabled={busy}
            aria-pressed={mode === k}
            onClick={() => {
              clear();
              select(k);
            }}
          >
            {tasks[k][0]}
          </button>
        ))}
      </div>
      <div className="labGrid">
        <section className="tile">
          <h2>{tasks[mode][0]}</h2>
          <p>{tasks[mode][1]}</p>
          {(pair || mode === "diagnose" || mode === "subject") &&
            sent.length > 0 &&
            pick("A", ai, setA)}
          {pair && sent.length > 1 && pick("B", bi, setB)}
          {mode === "subject" && (
            <label>
              Subject to review
              <input
                maxLength={180}
                disabled={busy}
                value={line}
                onChange={(e) => {
                  clear();
                  setLine(e.target.value);
                }}
              />
            </label>
          )}
          {mode === "ask" && (
            <>
              <p>
                Ask about the selected campaigns. Follow-ups include the two
                most recent questions. Changing campaigns clears the
                conversation.
              </p>
              {history.map((x, i) => (
                <div key={i}>
                  <b>{x.q}</b>
                  <pre>{x.a}</pre>
                </div>
              ))}
              <label>
                Question
                <textarea
                  maxLength={320}
                  value={question}
                  disabled={busy}
                  onChange={(e) => {
                    write("");
                    reset();
                    ask(e.target.value);
                  }}
                />
              </label>
            </>
          )}
          {picker}
          <details>
            <summary>Review exactly what goes to the provider</summary>
            <pre>{JSON.stringify(JSON.parse(payload), null, 2)}</pre>
          </details>
          <p>
            Keep private information out of questions and subject lines. Check
            AI suggestions before acting.
          </p>
          {blocked ? (
            <p role="alert">
              Remove personal identifiers or shorten the input.
            </p>
          ) : (
            issue && (
              <p>
                Supply the required data
                {mode === "compare"
                  ? " and choose two different campaigns"
                  : ""}
                .
              </p>
            )
          )}
          <button
            className="primary"
            disabled={disabled || busy || !!issue || blocked}
            onClick={submit}
          >
            <Sparkles size={16} />{" "}
            {busy
              ? "Analyzing…"
              : mode === "ask"
                ? "Ask analyst"
                : "Generate analysis"}
          </button>
          <div role="status">{out && <pre>{out}</pre>}</div>
          {out && out.includes(" · ") && (
            <button onClick={() => navigator.clipboard.writeText(out)}>
              Copy analysis <ArrowUpRight size={14} />
            </button>
          )}
        </section>
        <section className="tile">
          <small>CALCULATED LOCALLY</small>
          <h2>Evidence</h2>
          <p className="labCallout">{takeaway(data)}</p>
          {data.endingUTC && (
            <p>Seven-day windows ending {data.endingUTC} UTC</p>
          )}
          {mode === "subject" && (
            <p>
              {data.characters} characters ·{" "}
              {line.trim().split(/\s+/).filter(Boolean).length} words
            </p>
          )}
          {Object.entries(data).map(([key, v]) =>
            v && typeof v === "object" ? (
              <div key={key}>
                <h3>{titles[key] || key}</h3>
                {Object.entries(v).map(([k, n]) => (
                  <div key={k} className="labMetric">
                    <span>{label(k)}</span>
                    <b>
                      {n == null
                        ? "—"
                        : typeof n === "number"
                          ? n.toLocaleString("en-IN")
                          : String(n)}
                    </b>
                  </div>
                ))}
              </div>
            ) : null,
          )}
          <p>
            {data.definitions ||
              "Rates use deliveries. Revenue is in INR. A dash means the metric is unavailable."}
          </p>
          <p>
            Source data stays separate from connected provider reports. Use
            Campaigns or Audience to change imports.
          </p>
        </section>
      </div>
    </div>
  );
}
