/* Reads a domain's public email records with DNS over HTTPS. It can't see spam folders, reputation or whether mail arrives. */
const DOMAIN = (() => {
  const HOSTS = [
    "https://cloudflare-dns.com/dns-query",
    "https://dns.google/resolve",
  ];
  async function resolveDns(name, type, signal) {
    signal?.throwIfAborted();
    let last;
    for (const h of HOSTS) {
      try {
        const c = new AbortController(),
          t = setTimeout(() => c.abort(), 7000);
        const r = await fetch(
          `${h}?name=${encodeURIComponent(name)}&type=${type}`,
          {
            headers: { accept: "application/dns-json" },
            redirect: "error",
            signal: signal ? AbortSignal.any([signal, c.signal]) : c.signal,
          },
        );
        clearTimeout(t);
        if (!r.ok) throw Error("dns");
        const j = await r.json();
        if (j.Status !== 0 && j.Status !== 3) throw Error("dns");
        const want = { TXT: 16, MX: 15 }[type];
        return {
          missing: j.Status === 3,
          list: (j.Answer || [])
            .filter((a) => a.type === want)
            .map((a) =>
              type === "TXT"
                ? a.data.replace(/^"|"$/g, "").replace(/"\s*"/g, "")
                : a.data,
            ),
        };
      } catch (e) {
        last = e;
      }
    }
    throw last;
  }
  const clean = (s) => {
    s = String(s)
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^.*@/, "")
      .replace(/[/?#:].*$/, "")
      .replace(/^www\./, "")
      .replace(/\.$/, "");
    return s.length <= 253 &&
      /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/.test(
        s,
      )
      ? s
      : null;
  };
  const SEL = [
    "google",
    "selector1",
    "selector2",
    "k1",
    "k2",
    "k3",
    "s1",
    "s2",
    "default",
    "mail",
    "dkim",
    "brevo1",
    "brevo2",
    "kl",
    "kl2",
    "hs1",
    "hs2",
    "zoho",
    "mandrill",
    "pm",
    "resend",
    "scph0",
  ];
  /* SPF allows ten lookups in total, including those inside each include. */
  async function lookups(rec, dns, seen = new Set()) {
    let n = 0;
    for (const t of rec.split(/\s+/).slice(1)) {
      const m =
        /^[+?~-]?(include:|redirect=|exists:|a(?=[:/]|$)|mx(?=[:/]|$)|ptr(?=:|$))(.*)$/i.exec(
          t,
        );
      if (!m) continue;
      n++;
      if (n > 15 || seen.size > 20) return n;
      if (
        /^(include:|redirect=)/i.test(m[1]) &&
        !m[2].includes("%") &&
        !seen.has(m[2])
      ) {
        seen.add(m[2]);
        const r = (await dns(m[2], "TXT")).list.find((x) =>
          /^v=spf1(\s|$)/i.test(x),
        );
        if (!r) throw Error("Missing SPF dependency");
        n += await lookups(r, dns, seen);
      }
    }
    return n;
  }
  function spf(list, n) {
    const r = list.filter((x) => /^v=spf1(\s|$)/i.test(x));
    if (!r.length)
      return {
        s: "bad",
        t: "No SPF record",
        p: "Nothing says which services may send email for this domain.",
        a: "Publish one SPF record that lists every service you send from.",
      };
    if (r.length > 1)
      return {
        s: "bad",
        t: `${r.length} SPF records`,
        p: "A domain may have only one. With more, the check fails.",
        a: "Merge them into one record.",
        r,
      };
    if (n === -1)
      return {
        s: "unknown",
        t: "SPF dependency unavailable",
        a: "Check included domains and retry the lookup.",
        r,
      };
    if (n > 10)
      return {
        s: "bad",
        t: `SPF needs ${n > 15 ? "more than 15" : n} lookups`,
        p: "The limit is 10. Above that, receiving servers can treat the check as failed.",
        a: "Remove services you no longer use.",
        r,
      };
    const all = /(?:^|\s)([+?~-]?)all(?=\s|$)/i.exec(r[0]);
    if (all && (all[1] === "" || all[1] === "+"))
      return {
        s: "bad",
        t: "SPF allows anyone to send",
        p: "“+all” lets any server pass the check.",
        a: "Change the ending to “~all” or “-all”.",
        r,
      };
    if ((!all && !/redirect=/i.test(r[0])) || all?.[1] === "?")
      return {
        s: "warn",
        t: "SPF gives no clear answer",
        p: "It doesn’t say what to do with servers that aren’t listed.",
        a: "End the record with “~all” or “-all”.",
        r,
      };
    return {
      s: "ok",
      t: "SPF is set up",
      p: `It lists the services allowed to send${n != null ? `, using ${n} of 10 lookups` : ""}.`,
      r,
    };
  }
  function dmarc(list, from) {
    const r = list.filter((x) => /^v=DMARC1\s*(;|$)/i.test(x));
    if (!r.length)
      return {
        s: "bad",
        t: "No DMARC record",
        p: "Receiving servers aren’t told what to do with email that fails the checks. Gmail and Yahoo ask bulk senders to have one.",
        a: "Start with “v=DMARC1; p=none; rua=mailto:you@yourdomain” and read the reports.",
      };
    if (r.length > 1)
      return {
        s: "bad",
        t: `${r.length} DMARC records`,
        p: "With more than one, receiving servers ignore them all.",
        a: "Keep one.",
        r,
      };
    const g = (k) =>
        (new RegExp(`(?:^|;)\\s*${k}\\s*=\\s*([^;\\s]+)`, "i").exec(r[0]) ||
          [])[1]?.toLowerCase(),
      p = (from && g("sp")) || g("p"),
      src = from ? ` It comes from ${from}.` : "";
    if (p === "none")
      return {
        s: "warn",
        t: "DMARC only watches",
        p:
          "The policy is “none”, no rejection is requested by this policy." +
          src,
        a: "Read the reports first. Move to “quarantine” once your own email passes.",
        r,
      };
    if (p === "quarantine" || p === "reject")
      return {
        s: "ok",
        t: `DMARC is set to ${p}`,
        p:
          (p === "reject"
            ? "Email that fails the checks should be refused."
            : "Email that fails the checks should go to spam.") + src,
        r,
      };
    return {
      s: "bad",
      t: "DMARC has no valid policy",
      p: "The record has no “p=” value that receiving servers understand.",
      a: "Add “p=none”, “p=quarantine” or “p=reject”.",
      r,
    };
  }
  async function check(
    name,
    extra,
    signal = /** @type {AbortSignal|undefined} */ (undefined),
  ) {
    const dns = (q, type) => resolveDns(q, type, signal);
    const sels = extra ? [extra] : SEL;
    const [mx, txt, dm, ...dk] = await Promise.all([
      dns(name, "MX"),
      dns(name, "TXT"),
      dns("_dmarc." + name, "TXT"),
      ...sels.map((s) =>
        dns(`${s}._domainkey.${name}`, "TXT").then(
          (r) => ({ s, keys: r.list.filter((x) => /(^|;)\s*p\s*=/i.test(x)) }),
          () => ({ s, err: 1 }),
        ),
      ),
    ]);
    if (txt.missing) return { missing: true };
    const rec = txt.list.filter((x) => /^v=spf1(\s|$)/i.test(x));
    let n = null;
    if (rec.length === 1)
      try {
        n = await lookups(rec[0], dns);
      } catch {
        n = -1;
      }
    let d = dm.list,
      from = "";
    const parts = name.split(".");
    for (
      let i = 1;
      !d.some((x) => /^v=DMARC1/i.test(x)) && parts.length - i >= 2;
      i++
    ) {
      const up = parts.slice(i).join("."),
        x = (await dns("_dmarc." + up, "TXT")).list;
      if (x.some((y) => /^v=DMARC1/i.test(y))) {
        d = x;
        from = up;
      }
    }
    const keys = dk.map((x) => ({ ...x, r: x.keys?.[0] }));
    const hit = keys.filter(
        (x) =>
          x.keys?.length === 1 &&
          (!/^v=/i.test(x.r) || /^v=DKIM1\s*;/i.test(x.r)) &&
          /(?:^|;)\s*p\s*=\s*(?:[A-Za-z0-9+\/]{4}){4,}(?:[A-Za-z0-9+\/]{2}==|[A-Za-z0-9+\/]{3}=)?\s*(?:;|$)/.test(
            x.r,
          ),
      ),
      off = keys.filter((x) => x.r && !hit.includes(x)),
      err = dk.some((x) => x.err);
    const dkim = hit.length
      ? {
          s: "ok",
          t: "DKIM key found",
          p: `Found under ${hit.map((x) => `“${x.s}”`).join(", ")}. This shows a key is published, not that every email is signed with it.`,
          r: hit.slice(0, 2).map((x) => x.r),
        }
      : err
        ? {
            s: "unknown",
            t: "DKIM lookup incomplete",
            a: "Retry with your provider’s exact selector.",
          }
        : extra && off.length
          ? {
              s: "bad",
              t: "Unusable DKIM record",
              p: `The key under “${off[0].s}” is empty, malformed or ambiguous.`,
              a: "Check that your sending service uses a different key.",
            }
          : {
              s: extra ? "bad" : "unknown",
              t: extra
                ? `No DKIM key under “${extra}”`
                : "DKIM not found, but it may exist",
              p: extra
                ? "Check the selector name in your sending service."
                : `We tried ${SEL.length} common names. DKIM keys can have any name, so this isn’t a failure.` +
                  (err ? " Some lookups didn’t finish." : ""),
              a: "Find “s=” in the DKIM-Signature line of an email you sent, and enter it as the selector.",
            };
    const real = mx.list.filter((x) => !/^0\s+\.$/.test(x));
    return {
      records: {
        SPF: [...rec].sort(),
        DMARC: [from, ...d.filter((x) => /^v=DMARC1/i.test(x)).sort()],
        DKIM: err ? null : dk.map((x) => [x.s, (x.keys || []).slice().sort()]),
      },
      items: [
        { k: "SPF", ...spf(txt.list, n) },
        { k: "DKIM", ...dkim },
        { k: "DMARC", ...dmarc(d, from) },
        {
          k: "MX",
          ...(real.length
            ? {
                s: "ok",
                t: "MX records published",
                p: `${real.length} mail server${real.length > 1 ? "s" : ""} listed, so replies have somewhere to go.`,
                r: real.slice(0, 3),
              }
            : {
                s: "warn",
                t: "No regular MX found",
                p: "Check whether the domain accepts mail before using it for replies.",
                a: "Add one, or use a reply address on another domain.",
              }),
        },
      ],
    };
  }
  return { check, clean, spf, dmarc };
})();
export default DOMAIN;
