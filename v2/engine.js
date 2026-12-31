/* InboxIQ's calculations: rates, diagnosis, CSV import, subject checks and written-rule suggestions.
   No screen code here, so it can be tested alone. Every rate and its denominator is defined once, in RATES. */
const IQ = (() => {
  const div = (a, b) => (a == null || !b ? null : a / b); // A missing or zero denominator gives "no rate", never 0% or an error.
  const RATES = {
    delivery: {
      l: "Delivery rate",
      how: "delivered ÷ sent",
      f: (c) => div(c.delivered, c.sent),
    },
    open: {
      l: "Open rate",
      how: "opens ÷ delivered",
      f: (c) => (c.opens ? div(c.opens, c.delivered) : null),
    },
    ctr: {
      l: "Click rate",
      how: "clicks ÷ delivered",
      f: (c) => div(c.clicks, c.delivered),
    },
    ctor: {
      l: "Clicks per open",
      how: "clicks ÷ opens",
      f: (c) => div(c.clicks, c.opens),
    },
    cvr: {
      l: "Orders per click",
      how: "orders ÷ clicks",
      f: (c) => div(c.conversions, c.clicks),
    },
    conv: {
      l: "Order rate",
      how: "orders ÷ delivered",
      f: (c) => div(c.conversions, c.delivered),
    },
    rpe: {
      l: "Revenue per delivered email",
      how: "revenue ÷ delivered",
      f: (c) => div(c.revenue, c.delivered),
    },
    unsub: {
      l: "Unsubscribe rate",
      how: "unsubscribes ÷ delivered",
      f: (c) => div(c.unsubscribes, c.delivered),
    },
  };
  const rates = (c) =>
    Object.fromEntries(Object.entries(RATES).map(([k, r]) => [k, r.f(c)]));
  const median = (a) => {
    a = a.filter((x) => x != null).sort((x, y) => x - y);
    const m = a.length >> 1;
    return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : null;
  };
  const ran = (c) => c.status !== "Draft" && c.delivered > 0;
  /* "Usual" is the median of the OTHER campaigns, so a campaign is never compared with itself. */
  const usual = (c, all) => {
    const o = all.filter((x) => x !== c && ran(x)).map(rates);
    return Object.fromEntries(
      Object.keys(RATES).map((k) => [k, median(o.map((r) => r[k]))]),
    );
  };
  const totals = (list) => {
    const s = list.filter(ran),
      sum = (k, l = s) => l.reduce((t, c) => t + (c[k] || 0), 0),
      op = s.filter((c) => c.opens);
    const t = { n: s.length };
    for (const k of [
      "sent",
      "delivered",
      "opens",
      "clicks",
      "conversions",
      "revenue",
      "unsubscribes",
    ])
      t[k] = sum(k);
    t.r = {
      delivery: div(
        sum(
          "delivered",
          s.filter((c) => c.sent),
        ),
        t.sent,
      ),
      open: div(t.opens, sum("delivered", op)),
      ctr: div(t.clicks, t.delivered),
      conv: div(t.conversions, t.delivered),
      rpe: div(t.revenue, t.delivered),
    };
    t.noOpens = s.length - op.length;
    return t;
  };
  const LOW = 0.8,
    BOUNCE = 0.03,
    UNSUB = 0.005; // A rate counts as low below 80% of usual. Bounce and unsubscribe lines are rules of thumb.
  const PLAN = {
    list: {
      h: "Clean this list before you email it again",
      a: [
        "Remove the addresses that bounced.",
        "Leave out people who haven’t opened or clicked for a year, or ask them once if they want to stay.",
        "Send the next one to a small, recent group first.",
      ],
      no: "These numbers can’t tell you whether emails reached the inbox or the spam folder.",
    },
    opens: {
      h: "Rewrite the subject line",
      a: [
        "Say what’s inside the email, not which email it is.",
        "Write preview text that adds a second reason to open.",
        "Test one new subject line against the current one on part of the list.",
      ],
      no: "Send time, sender name or the audience could also be the cause. Open counts aren’t exact, because some mail apps open images automatically.",
    },
    content: {
      h: "Make the next step easier to find",
      a: [
        "Move the main link or button near the top.",
        "Keep one main action and remove links that compete with it.",
        "Say what the reader gets when they click.",
      ],
      no: "The numbers don’t show which part people read or skipped.",
    },
    page: {
      h: "Check the page behind the button",
      a: [
        "Open the link on a phone and follow it to the end.",
        "Send people straight to the item the email talks about.",
        "Use the same words and price on the page as in the email.",
      ],
      no: "The email did its job. The cause could be the page, price, stock or delivery cost, which InboxIQ can’t see.",
    },
    good: {
      h: "Use this one as your model",
      a: [
        "Reuse its structure for the next similar email.",
        "Note the audience, because part of the result may come from who received it.",
        "Change one thing next time, so you can see what matters.",
      ],
      no: "One good result can be chance. Look for it again before making it a rule.",
    },
    fine: {
      h: "Nothing stands out here",
      a: [
        "Leave it as it is and work on a weaker campaign first.",
        "If you send it again, test one change to learn something.",
      ],
      no: "Being close to your usual numbers doesn’t mean the email can’t do better.",
    },
    draft: {
      h: "Check it before you send",
      a: [
        "Compare three subject lines before you choose one.",
        "Read the subject and preview text on a phone-width screen.",
        "Click every link.",
      ],
      no: "A draft has no results yet, so there’s nothing to diagnose.",
    },
    none: {
      h: "Not enough to compare",
      a: ["Add at least three sent campaigns to see what’s usual for you."],
      no: "With so few campaigns there is no “usual” to compare with.",
    },
  };
  const pc = (x, d = 1) =>
    x == null ? "–" : (x * 100).toFixed(x && Math.abs(x) < 0.01 ? 2 : d) + "%";
  const num = (x) => (x == null ? "–" : Math.round(x).toLocaleString("en-IN"));
  /* Find the weakest step, then size it: how many more orders (or clicks) if that one step had matched your usual rate.
   This sizes the gap so campaigns can be ranked. It is not a forecast. */
  function diagnose(c, all) {
    if (!ran(c))
      return {
        key: "draft",
        ...PLAN.draft,
        gap: 0,
        why: "This campaign hasn’t been sent.",
        size: null,
      };
    const r = rates(c),
      u = usual(c, all),
      peers = all.filter((x) => x !== c && ran(x)).length;
    if (peers < 3)
      return {
        key: "none",
        ...PLAN.none,
        gap: 0,
        why:
          "Only " +
          (peers + 1) +
          " sent campaign" +
          (peers ? "s" : "") +
          " so far.",
        size: null,
        r,
        u,
      };
    const orders = all.some((x) => x.conversions > 0),
      cv = u.cvr || 0,
      low = (a, b) => a != null && b != null && a < b * LOW,
      val = (clicks) => (orders ? clicks * (r.cvr ?? cv) : clicks),
      unit = orders ? "orders" : "clicks",
      F = [];
    const bounce = c.sent ? 1 - r.delivery : null;
    if ((bounce != null && bounce > BOUNCE) || r.unsub > UNSUB) {
      const parts = [];
      if (bounce > BOUNCE)
        parts.push(
          `${pc(bounce)} of emails bounced. Above ${pc(BOUNCE, 0)} usually points to old or wrong addresses.`,
        );
      if (r.unsub > UNSUB)
        parts.push(
          `${pc(r.unsub)} unsubscribed. Your usual is ${pc(u.unsub)}.`,
        );
      F.push({
        key: "list",
        why: parts.join(" "),
        gap: val(
          Math.max(
            0,
            bounce > BOUNCE ? c.sent * (u.delivery - r.delivery) : 0,
          ) * (r.ctr || 0),
        ),
        first: 1,
      });
    }
    if (low(r.open, u.open))
      F.push({
        key: "opens",
        why: `${pc(r.open)} opened it. Your usual is ${pc(u.open)}.`,
        gap: val(c.delivered * (u.open - r.open) * (r.ctor || 0)),
      });
    if (r.ctor != null ? low(r.ctor, u.ctor) : low(r.ctr, u.ctr))
      F.push({
        key: "content",
        why:
          r.ctor != null
            ? `${pc(r.ctor)} of people who opened it clicked. Your usual is ${pc(u.ctor)}.`
            : `${pc(r.ctr)} clicked. Your usual is ${pc(u.ctr)}. Opens weren’t tracked.`,
        gap: val(
          r.ctor != null
            ? c.opens * (u.ctor - r.ctor)
            : c.delivered * (u.ctr - r.ctr),
        ),
      });
    if (orders && low(r.cvr, u.cvr))
      F.push({
        key: "page",
        why: `${pc(r.cvr)} of clicks became orders. Your usual is ${pc(u.cvr)}.`,
        gap: c.clicks * (u.cvr - r.cvr),
      });
    const few =
      c.delivered < 1000 || c.clicks < 50
        ? "Small numbers: this could be chance."
        : "";
    if (F.length) {
      F.sort((a, b) => (b.first || 0) - (a.first || 0) || b.gap - a.gap);
      const f = F[0],
        p = PLAN[f.key];
      return {
        ...p,
        ...f,
        also: F.slice(1).map((x) => x.why),
        size:
          f.gap >= 1
            ? `About ${num(f.gap)} more ${unit} if this one step had matched your usual rate.`
            : null,
        few,
        r,
        u,
      };
    }
    const k =
      r.conv && u.conv && orders
        ? ["conv", "order rate"]
        : ["ctr", "click rate"];
    if (r[k[0]] > u[k[0]] * 1.25)
      return {
        key: "good",
        ...PLAN.good,
        gap: 0,
        why: `Its ${k[1]} is ${pc(r[k[0]])}. Your usual is ${pc(u[k[0]])}.`,
        size: null,
        few,
        r,
        u,
      };
    return {
      key: "fine",
      ...PLAN.fine,
      gap: 0,
      why: "Every step is close to your usual rate.",
      size: null,
      few,
      r,
      u,
    };
  }
  const ranked = (all) =>
    all
      .map((c) => ({ c, d: diagnose(c, all) }))
      .filter((x) => x.d.gap > 0 || x.d.key === "list")
      .sort((a, b) => b.d.gap - a.d.gap);
  /* ---------- CSV import ---------- */
  function parseCSV(text) {
    text = String(text).replace(/^\uFEFF/, "");
    const line = text.slice(0, (text + "\n").indexOf("\n")),
      sep = [",", ";", "\t"].sort(
        (a, b) => line.split(b).length - line.split(a).length,
      )[0];
    const rows = [];
    let row = [],
      cell = "",
      q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i++;
          } else q = false;
        } else cell += ch;
      } else if (ch === '"' && !cell) q = true;
      else if (ch === sep) {
        row.push(cell);
        cell = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else cell += ch;
    }
    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows
      .map((r) => r.map((x) => x.trim()))
      .filter((r) => r.some(Boolean));
  }
  const COLS = [
    {
      k: "name",
      l: "Campaign name",
      need: 1,
      m: [
        "campaign name",
        "title",
        "name",
        "campaign",
        "campaign title",
        "email name",
      ],
    },
    {
      k: "subject",
      l: "Subject line",
      m: ["subject", "subject line", "email subject"],
    },
    {
      k: "audience",
      l: "Audience",
      m: [
        "audience",
        "list",
        "segment",
        "lists",
        "recipients list",
        "audience name",
      ],
    },
    {
      k: "sent_at",
      l: "Send date",
      m: [
        "send date",
        "sent date",
        "sent at",
        "date",
        "send time",
        "sent",
        "date sent",
        "sent on",
        "publish date",
      ],
    },
    {
      k: "sent",
      l: "Emails sent",
      m: [
        "total recipients",
        "recipients",
        "emails sent",
        "sent",
        "sends",
        "total sent",
        "sent count",
      ],
    },
    {
      k: "delivered",
      l: "Delivered",
      m: [
        "successful deliveries",
        "delivered",
        "deliveries",
        "total delivered",
        "delivered count",
      ],
    },
    {
      k: "bounces",
      l: "Bounces",
      m: ["total bounces", "bounces", "bounced", "bounce count"],
    },
    {
      k: "opens",
      l: "Unique opens",
      m: [
        "unique opens",
        "unique opened",
        "openers",
        "opens",
        "opened",
        "total opens",
      ],
    },
    {
      k: "clicks",
      l: "Unique clicks",
      need: 1,
      m: [
        "unique clicks",
        "unique clicked",
        "clickers",
        "clicks",
        "clicked",
        "total clicks",
      ],
    },
    {
      k: "conversions",
      l: "Orders",
      m: [
        "unique placed order",
        "placed order",
        "orders",
        "conversions",
        "total orders",
        "purchases",
      ],
    },
    {
      k: "revenue",
      l: "Revenue",
      m: [
        "revenue",
        "gross sales",
        "total revenue",
        "placed order value",
        "sales",
      ],
    },
    {
      k: "unsubscribes",
      l: "Unsubscribes",
      m: [
        "unsubscribes",
        "unsubscribed",
        "total unsubscribes",
        "unsubs",
        "unique unsubscribes",
      ],
    },
  ];
  const norm = (s) =>
    s
      .toLowerCase()
      .replace(/[_\-.()#]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  /* Guess which column is which. The visitor checks the guess before anything is loaded. */
  function guess(head, sample = []) {
    const h = head.map(norm),
      used = new Set(),
      out = {};
    for (const pass of [0, 1])
      for (const c of COLS) {
        if (out[c.k] != null) continue;
        for (const m of c.m) {
          const i = h.findIndex(
            (x, j) =>
              !used.has(j) &&
              x === m &&
              ((m !== "sent" && m !== "date") ||
                (c.k === "sent_at") === !/^[\d,. ]+$/.test(sample[j] ?? "")),
          );
          if (i >= 0) {
            out[c.k] = i;
            used.add(i);
            break;
          }
        }
      }
    return out;
  }
  /* Reads 12,345 and 12.345,67. Percentages are refused, because a rate in a count column would give nonsense. */
  function count(s) {
    s = String(s ?? "").trim();
    if (!s || /^(n\/?a|-|–|null)$/i.test(s)) return null;
    if (s.includes("%")) return NaN;
    s = s.replace(/[^\d.,-]/g, "");
    if (/^-/.test(s)) return NaN;
    const c = s.lastIndexOf(","),
      d = s.lastIndexOf(".");
    if (c > -1 && d > -1)
      s = c > d ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    else if (c > -1)
      s =
        /,\d{2,3}(,|$)/.test(s) && !/^\d+,\d{2}$/.test(s)
          ? s.replace(/,/g, "")
          : s.replace(",", ".");
    else if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, "");
    return s === "" ? NaN : Number(s);
  }
  const day = (s) => {
    if (!s) return null;
    let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s);
    if (m) return m[0];
    const d = new Date(s);
    if (isNaN(d)) return null;
    return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  };
  function load(rows, map) {
    const ok = [],
      bad = [];
    rows.slice(0, 500).forEach((r, i) => {
      const g = (k) => (map[k] == null ? "" : (r[map[k]] ?? "")),
        c = {
          id: "u" + i,
          name: g("name").slice(0, 120) || "Untitled",
          subject: g("subject").slice(0, 200),
          audience: g("audience").slice(0, 120),
          goal: "",
          brief: "",
          sent_at: day(g("sent_at")),
          status: "Sent",
        },
        P = [];
      for (const k of [
        "sent",
        "delivered",
        "bounces",
        "opens",
        "clicks",
        "conversions",
        "revenue",
        "unsubscribes",
      ]) {
        c[k] = count(g(k));
        if (Number.isNaN(c[k])) {
          P.push(`${COLS.find((x) => x.k === k).l} isn’t a plain number`);
          c[k] = null;
        }
      }
      if (c.delivered == null && c.sent != null)
        ((c.delivered = c.bounces != null ? c.sent - c.bounces : c.sent),
          (c.assumed = c.bounces == null));
      if (c.sent == null && c.delivered != null && c.bounces != null)
        c.sent = c.delivered + c.bounces;
      if (!(c.delivered > 0)) P.push("no delivered count");
      if (c.clicks == null) P.push("no click count");
      if (c.sent && c.delivered > c.sent) P.push("more delivered than sent");
      if (c.opens > c.delivered)
        P.push("more opens than delivered: use unique opens");
      if (c.clicks > c.delivered)
        P.push("more clicks than delivered: use unique clicks");
      P.length ? bad.push({ row: i + 2, name: c.name, why: P[0] }) : ok.push(c);
    });
    return { ok, bad };
  }
  /* ---------- subject line checks and suggestions without AI ---------- */
  function checkSubject(s) {
    s = String(s || "").trim();
    const n = [...s].length,
      o = [];
    if (!s) return o;
    o.push(
      n > 45
        ? [0, `${n} characters: phones may cut it off`]
        : [1, `${n} characters: short enough for most phones`],
    );
    if (/\b[A-Z]{4,}\b/.test(s)) o.push([0, "Has words in capitals"]);
    if ((s.match(/!/g) || []).length) o.push([0, "Has an exclamation mark"]);
    if (/\b(update|newsletter|news|issue|edition)\b/i.test(s))
      o.push([0, "Names the email, not what’s inside"]);
    if (/^(re|fwd?):/i.test(s)) o.push([0, "Looks like a fake reply"]);
    return o;
  }
  /* Used when the AI isn't available. Sample campaigns have saved examples written in advance. Anything else gets
   templates with blanks, because fixed rules can't understand a brief and shouldn't pretend to. */
  const FIX = {
    opens: [
      "Replace the subject line first. It’s the only part people saw before deciding.",
      "Use the preview text to add a second reason to open, not to repeat the subject.",
    ],
    content: [
      "Move the main button into the first screen, before any long explanation.",
      "Keep one main action and turn the other links into plain text, or remove them.",
    ],
    page: [
      "Link the button straight to the item the email describes, not to a home page.",
      "Use the same words and price in the email and on the page.",
    ],
    list: [
      "Say in the first line why the person is receiving this email.",
      "Offer a clear choice: stay on the list or leave it.",
    ],
  };
  function fallback(b, focus, saved) {
    const f = FIX[focus] || [
      "Open with what the reader gets, then describe the product.",
      "Keep one main button and write it as an action, such as “See the hampers”.",
    ];
    return {
      kind: saved ? "saved" : "template",
      subjectLines: saved
        ? saved.subjectLines
        : [
            "[What the reader gets], in [time or effort]",
            "[The question your reader is asking]?",
            "New: [the thing], for [who it helps]",
          ],
      previewText: saved
        ? saved.previewText
        : "[One detail the subject line leaves out]. [What to do next].",
      contentSuggestions: f,
      experiment:
        "Send your current subject line to half of a test group and one new line to the other half. Keep everything else the same, and compare clicks per delivered email.",
      rationale: saved
        ? "This example was written in advance for this sample campaign."
        : "These are fixed patterns. Replace the words in brackets with your own. They don’t read or understand your brief.",
    };
  }
  const hide = (s) =>
    String(s)
      .replace(/[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+/g, "[email removed]")
      .replace(
        /(?<![\d₹$€£])\+?\d(?:[ ()-]?\d){8,14}(?!\d)/g,
        "[number removed]",
      );
  return {
    RATES,
    rates,
    usual,
    totals,
    median,
    diagnose,
    ranked,
    ran,
    pc,
    num,
    parseCSV,
    COLS,
    guess,
    count,
    day,
    load,
    checkSubject,
    fallback,
    hide,
    PLAN,
  };
})();
export default IQ;
