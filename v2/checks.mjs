import test from "node:test";
import assert from "node:assert/strict";
import {
  segment,
  ratio,
  weekly,
  readCSV,
  audienceFields,
  campaignFields,
} from "./logic.ts";
import IQ from "./engine.js";
import DNS from "./domain.js";
import data from "./sample-campaigns.json" with { type: "json" };
import handler from "./api/generate.ts";
test("V1 ranking is preserved", () =>
  assert.equal(IQ.ranked(data.campaigns)[0].c.id, "c07"));
test("weighted denominator", () =>
  assert.equal(
    ratio(
      [
        { delivered: 10, clicks: 5 },
        { delivered: 90, clicks: 5 },
      ],
      "clicks",
    ),
    "10.00%",
  ));
test("unknown rates", () =>
  assert.equal(ratio([{ delivered: 99, opens: null }], "opens"), "—"));
test("week boundary", () =>
  assert.equal(
    weekly([1, 2, 8].map((i) => ({ sent_at: "2026-01-0" + i }))).length,
    2,
  ));
test("suppression wins", () => {
  for (const status of ["unsubscribed", "suppressed", "unknown"])
    assert.equal(
      segment({ status, age_days: 3, orders_90d: 90 }).group,
      "Excluded",
    );
});
test("cooling", () =>
  assert.equal(
    segment({
      status: "active",
      age_days: 100,
      last_click_days: 31,
      clicks_90d: 1,
      orders_90d: 0,
    }).group,
    "Cooling",
  ));
test("duplicate subscriber", () =>
  assert.throws(() =>
    readCSV(
      audienceFields + "\na,active,90,20,2,0\na,suppressed,90,20,2,0",
      true,
    ),
  ));
test("invalid date", () =>
  assert.throws(() =>
    readCSV(campaignFields + "\nA,2026-02-30,20,18,6,3,2,0,0,2,0,Other"),
  ));
test("no made-up complaints", () =>
  assert.equal(
    readCSV(campaignFields + "\nA,2026-02-20,20,18,6,3,2,0,,,,Other")[0]
      .complaints,
    null,
  ));
test("SPF duplicate", () =>
  assert.equal(DNS.spf(["v=spf1 -all", "v=spf1 ~all"], 0).s, "bad"));
test("DMARC absent", () => assert.equal(DNS.dmarc([]).s, "bad"));
test("API fails closed", async () => {
  let code;
  const res = {
    setHeader() {},
    status(n) {
      code = n;
      return this;
    },
    json() {},
  };
  await handler({ method: "GET" }, res);
  assert.equal(code, 405);
  await handler({ method: "POST", headers: {} }, res);
  assert.ok([401, 503].includes(code));
});
test("AI availability does not require a generation or expose a credential", async () => {
  let code, flag;
  await handler(
    { method: "HEAD" },
    {
      setHeader(k, v) {
        if (k === "X-InboxIQ-AI") flag = v;
      },
      status(n) {
        code = n;
        return this;
      },
      end() {},
    },
  );
  assert.equal(code, 204);
  assert.ok(["configured", "unavailable"].includes(flag));
});
import { enabled, generateText } from "./api/generate.ts";
function pilot(t) {
  const before = process.env;
  process.env = {
    ...before,
    VERCEL: "1",
    GEMINI_API_KEY: "test-google",
    VITE_SUPABASE_URL: "https://mock.invalid",
    VITE_SUPABASE_ANON_KEY: "test-only",
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
    CLOUDFLARE_AI_TOKEN: "test-worker",
    OPENAI_API_KEY: "test-openai",
  };
  t.after(() => {
    process.env = before;
  });
}
test("providers require configuration and Gemini pilot location", (t) => {
  pilot(t);
  assert.deepEqual(enabled("IN"), ["gemini", "cloudflare", "openai"]);
  assert.deepEqual(enabled("GB"), ["cloudflare", "openai"]);
  delete process.env.VITE_SUPABASE_URL;
  assert.deepEqual(enabled("IN"), []);
});
test("missing consent and unknown providers rejected before sending", async (t) => {
  pilot(t);
  let code;
  const res = {
    setHeader() {},
    status(c) {
      code = c;
      return this;
    },
    json() {},
  };
  for (const provider of ["gemini", "other", "constructor"]) {
    await handler(
      {
        method: "POST",
        headers: { authorization: "Bearer demo", "x-vercel-ip-country": "IN" },
        body: { provider, mode: "draft", brief: "Sample tea" },
      },
      res,
    );
    assert.equal(code, 400);
  }
});
test("Workers AI handles chat completion format", async (t) => {
  pilot(t);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new URL(url).hostname, "api.cloudflare.com");
    assert.equal(options.headers.Authorization, "Bearer test-worker");
    return Response.json({
      success: true,
      result: {
        choices: [
          { finish_reason: "stop", message: { content: "Try the guide" } },
        ],
      },
    });
  });
  assert.equal(
    (await generateText("cloudflare", "draft", "Sample tea")).text,
    "Try the guide",
  );
});
test("no cross-provider request on quota exhaustion", async (t) => {
  pilot(t);
  const f = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("", { status: 429 }),
  );
  await assert.rejects(generateText("cloudflare", "growth", "Sample tea"));
  assert.equal(f.mock.calls.length, 1);
});
test("Gemini SDK request and output with simulated transport", async (t) => {
  pilot(t);
  const f = t.mock.method(globalThis, "fetch", async (url, opts) => {
    const request = new Request(url, opts),
      body = await request.json();
    assert.equal(
      new URL(request.url).hostname,
      "generativelanguage.googleapis.com",
    );
    assert.equal(body.store, false);
    assert.equal(body.input, "Sample tea");
    return Response.json({
      id: "test",
      status: "completed",
      model: "gemini-3.5-flash-lite",
      steps: [
        {
          type: "model_output",
          content: [{ type: "text", text: "Tea sample" }],
        },
      ],
      output_text: "Tea sample",
    });
  });
  assert.equal(
    (await generateText("gemini", "draft", "Sample tea")).text,
    "Tea sample",
  );
  assert.equal(f.mock.calls.length, 1);
});
test("OpenAI simulated response", async (t) => {
  pilot(t);
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(
      new URL(new Request(url, opts).url).hostname,
      "api.openai.com",
    );
    return Response.json({
      status: "completed",
      object: "response",
      output: [
        {
          type: "message",
          role: "assistant",
          content: [{ type: "output_text", text: "One test" }],
        },
      ],
    });
  });
  assert.equal(
    (await generateText("openai", "growth", "Sample tea")).text,
    "One test",
  );
});

import { validateCopy } from "./api/generate.ts";
test("unsupported strainer claim gets rejected", () => {
  assert.throws(() =>
    validateCopy("draft", "Tea bottle", "A bottle with a built-in strainer"),
  );
  assert.equal(
    validateCopy(
      "draft",
      "Tea bottle with a strainer",
      "A bottle with a strainer",
    ),
    "A bottle with a strainer",
  );
});
test("delivery volume cannot be relabelled as a subscriber count", () => {
  assert.throws(() =>
    validateCopy(
      "growth",
      "24,690 delivered",
      "Send to 24690 unique subscribers",
    ),
  );
  assert.equal(
    validateCopy("growth", "24,690 delivered", "24,690 deliveries"),
    "24,690 deliveries",
  );
});
import { pack, unpack } from "./logic.ts";
import { query, formatStats, getStats } from "./postmaster.ts";
import brevo, { sanitize } from "./api/brevo.ts";
test("snapshot revalidates imported rows and preserves missing metrics", () => {
  const c = readCSV(
    'name,sent_at,sent,delivered,opens,clicks,conversions,revenue\n"Tea, Dec",2026-12-01,10,9,,2,1,99',
  );
  const a = readCSV(audienceFields + "\nuser_3,suppressed,89,,0,0", true);
  const x = {
    rows: pack(c),
    subs: pack(a, true),
    version: 1,
    fields: { draft: "hello" },
    form: {},
    reports: {},
    plan: { test: { status: "Completed", outcome: "2 clicks" } },
  };
  assert.deepEqual(unpack(x), { rows: c, subs: a });
  assert.throws(() => unpack({ ...x, subs: "bad" }));
  assert.throws(() => unpack({ ...x, plan: { a: { status: {} } } }));
});
const now = Date.UTC(2026, 0, 4);
test("Postmaster v2 window crosses year, excludes today", () => {
  const q = query(now);
  assert.deepEqual(q.timeQuery.dateRanges.dateRanges, [
    {
      start: { year: 2025, month: 12, day: 21 },
      end: { year: 2026, month: 1, day: 3 },
    },
  ]);
  assert.equal(q.metricDefinitions.length, 4);
});
test("Postmaster zero, threshold and missing days are distinct", () => {
  const date = { year: 2026, month: 1, day: 3 };
  const t = formatStats(
    [
      { date, metric: "spam", value: { doubleValue: 0.003 } },
      { date, metric: "spf", value: { floatValue: 0 } },
    ],
    now,
  );
  assert.match(t, /0.300% \/ 0.000% \/ — \/ — · Review spam urgently/);
  assert.match(formatStats([], now), /No reportable/);
});
test("Google query paginates and fails closed on denial", async (t) => {
  let n = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.match(url, /v2\/domains\/example.com\/domainStats:query$/);
    if (++n === 2) assert.equal(JSON.parse(init.body).pageToken, "more");
    return n === 3
      ? new Response(null, { status: 403 })
      : Response.json(n === 1 ? { nextPageToken: "more" } : {});
  });
  await getStats("example.com", "fake");
  assert.equal(n, 2);
  await assert.rejects(getStats("example.com", "fake"), /403/);
});
test("Brevo returns only aggregate fields, preserves zero", () => {
  const [x] = sanitize({
    campaigns: [
      {
        name: "tea",
        htmlContent: "private",
        recipients: {},
        statistics: { globalStats: { sent: 50, complaints: 0 } },
      },
    ],
  });
  assert.equal(x.sent, 50);
  assert.equal(x.complaints, 0);
  assert.equal(x.delivered, null);
  assert.ok(!("htmlContent" in x || "recipients" in x));
});
test("Brevo blocks anonymous and invalid method before contacting provider", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail());
  const res = {
    status(n) {
      this.code = n;
      return this;
    },
    setHeader() {},
    json() {
      return this.code;
    },
  };
  assert.equal(await brevo({ method: "POST", headers: {} }, res), 401);
  assert.equal(await brevo({ method: "GET" }, res), 405);
  assert.equal(
    await brevo(
      {
        method: "POST",
        headers: { authorization: "Bearer fake" },
        body: { key: "x" },
      },
      res,
    ),
    400,
  );
});
import { inspectExport, mapExport } from "./logic.ts";
test("ESP export maps custom headers and discards unmapped fields", () => {
  const raw =
    "Campaign Name,Send Date,Sent,Delivered,Unique Clicks,Conversions,Revenue INR,Excluded field\nSpring,2026-11-21,10,9,2,1,100,discard";
  const x = inspectExport(raw, false);
  const [r] = mapExport(x);
  assert.equal(r.name, "Spring");
  assert.equal(r.opens, null);
  assert.equal(r.revenue, 100);
  assert.ok(!JSON.stringify(r).includes("discard"));
  x.mapping[1] = 0;
  assert.throws(() => mapExport(x), /different source/);
});
test("CRM mapping excludes suppressed contacts and refuses ambiguous consent", () => {
  const raw =
    "Contact ID,Subscription status,Age days,Last click days,Clicks 90d,Orders 90d\nAA_01,suppressed,60,20,1,0";
  assert.equal(
    segment(mapExport(inspectExport(raw, true))[0]).group,
    "Excluded",
  );
  assert.throws(() =>
    mapExport(inspectExport(raw.replace("suppressed", "yes"), true)),
  );
});
test("missing revenue and duplicate columns cannot silently change a report", () => {
  assert.throws(
    () =>
      mapExport(
        inspectExport(
          "name,sent_at,sent,delivered,opens,clicks,conversions\nA,2026-12-01,2,2,2,1,1",
          false,
        ),
      ),
    /required/,
  );
  assert.throws(() => inspectExport("a,a\n1,2", false));
});
import hs, { counts } from "./api/hubspot.ts";
test("HubSpot exposes only counts from restricted searches", async (t) => {
  let i = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.hubapi.com/crm/v3/objects/contacts/search");
    const b = JSON.parse(init.body);
    assert.equal(b.limit, 1);
    assert.deepEqual(b.properties, ["hs_object_id"]);
    assert.equal(
      b.filterGroups[0]?.filters[0].value,
      [undefined, "lead", "customer"][i],
    );
    return Response.json({
      total: [15, 5, 0][i++],
      results: [{ id: "private" }],
    });
  });
  assert.deepEqual(await counts("test"), { all: 15, lead: 5, customer: 0 });
});
test("HubSpot blocks unsigned calls and rejects upstream errors", async (t) => {
  const res = {
    setHeader() {},
    status(n) {
      return {
        json() {
          return n;
        },
      };
    },
  };
  assert.equal(await hs({ method: "POST", headers: {} }, res), 401);
  assert.equal(await hs({ method: "GET" }, res), 405);
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 403 }),
  );
  await assert.rejects(counts("test"), /denied/);
});
import { begin, valid, readReport } from "./api/brevo.ts";
test("Brevo requests campaign read only and binds the flow to its owner and browser", () => {
  const { url, proof } = begin("A", "client", "server-secret");
  const p = new URL(url),
    s = p.searchParams.get("state");
  assert.equal(p.origin, "https://oauth.brevo.com");
  assert.equal(p.searchParams.get("scope"), "campaigns.email:read");
  assert.equal(
    p.searchParams.get("redirect_uri"),
    "https://inboxiq-v2.vercel.app/api/brevo",
  );
  assert.ok(!url.includes("server-secret"));
  assert.ok(valid("A", "server-secret", s, proof));
  assert.ok(!valid("B", "server-secret", s, proof));
  assert.ok(!valid("A", "server-secret", s, ""));
  assert.ok(!valid("A", "server-secret", s, proof, Date.now() + 301000));
});
test("Brevo rejects extra, missing and incorrect scopes before reporting", async (t) => {
  const scopes = [
    "campaigns.email:read contacts:read",
    undefined,
    "campaigns.email:write",
  ];
  t.mock.method(globalThis, "fetch", async (u) => {
    assert.ok(u.endsWith("/token"));
    return Response.json({
      token_type: "Bearer",
      access_token: "sample",
      scope: scopes.shift(),
    });
  });
  for (let i = 0; i < 3; i++)
    await assert.rejects(readReport("id", "secret", "code"), /scope/);
});
test("Brevo exchanges the code once and accepts a valid empty campaign list", async (t) => {
  let n = 0;
  t.mock.method(globalThis, "fetch", async (u, a) => {
    if (!n++) {
      assert.equal(a.body.get("code"), "demo");
      return Response.json({
        access_token: "sample",
        token_type: "Bearer",
        scope: "campaigns.email:read",
        refresh_token: "hidden",
      });
    }
    assert.equal(a.headers.Authorization, "Bearer sample");
    assert.match(u, /emailCampaigns\?status=sent/);
    return Response.json({ campaigns: [] });
  });
  assert.deepEqual(await readReport("id", "secret", "demo"), []);
  assert.equal(n, 2);
});
test("Brevo callback handles denial without interpolating untrusted query data", async () => {
  const headers = {};
  const response = {
    setHeader(k, v) {
      headers[k] = v;
    },
    status(n) {
      assert.equal(n, 200);
      return this;
    },
    send(v) {
      return v;
    },
  };
  const html = await brevo(
    { method: "GET", query: { state: "bad-value", error: "denied" } },
    response,
  );
  assert.ok(!html.includes("bad-value"));
  assert.match(html, /has\('error'\)/);
  assert.equal(headers["Referrer-Policy"], "no-referrer");
});
test("Brevo approval cannot transfer between workspaces of the same user", () => {
  const flow = begin("user.first", "client", "secret");
  const state = new URL(flow.url).searchParams.get("state");
  assert.equal(valid("user.other", "secret", state, flow.proof), false);
});
test("Provider handlers check membership before sending upstream requests", async (t) => {
  const saved = {
    url: process.env.VITE_SUPABASE_URL,
    key: process.env.VITE_SUPABASE_ANON_KEY,
    id: process.env.BREVO_CLIENT_ID,
    secret: process.env.BREVO_CLIENT_SECRET,
  };
  const names = [
    "VITE_SUPABASE_URL",
    "VITE_SUPABASE_ANON_KEY",
    "BREVO_CLIENT_ID",
    "BREVO_CLIENT_SECRET",
  ];
  t.after(() =>
    names.forEach((k, i) => {
      const v = Object.values(saved)[i];
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }),
  );
  Object.assign(process.env, {
    VITE_SUPABASE_URL: "https://example.supabase.co",
    VITE_SUPABASE_ANON_KEY: "sample",
    BREVO_CLIENT_ID: "client",
    BREVO_CLIENT_SECRET: "secret",
  });
  let checks = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).includes("/auth/v1/user"))
      return Response.json({ id: "demo", aud: "authenticated" });
    if (String(url).includes("/rest/v1/iq_teams")) {
      checks++;
      return Response.json([]);
    }
    throw Error("Unexpected external call");
  });
  const res = {
    setHeader() {},
    status(n) {
      return {
        json() {
          return n;
        },
      };
    },
  };
  const req = {
    method: "POST",
    headers: {
      authorization: "Bearer demo",
      "content-type": "application/json",
      origin: "https://inboxiq-v2.vercel.app",
    },
    body: {
      action: "start",
      team: "aaaabbbb-cccc-dddd-eeee-ffffffffffff",
      key: "fictional-test-service-key",
    },
  };
  assert.equal(await brevo(req, res), 403);
  assert.equal(await hs(req, res), 403);
  assert.equal(checks, 2);
});

import syncHandler, { seal, unseal, exchange, syncOne } from "./api/sync.ts";
import { createHash as hashProof } from "node:crypto";

test("Sync token belongs to one workspace and provider", () => {
  const key = "ab".repeat(32),
    token = seal("example", "studio", key);
  assert.equal(unseal(token, "studio", key), "example");
  assert.throws(() => unseal(token, "another", key));
  assert.throws(() => unseal(token, "studio", "cc".repeat(32)));
});
function syncEnv(t) {
  const old = process.env;
  process.env = {
    ...old,
    VITE_SUPABASE_URL: "https://fixture.supabase.co",
    VITE_SUPABASE_ANON_KEY: "fixture",
    SUPABASE_SECRET_KEY: "fixture",
    IQ_SYNC_KEY: "aa".repeat(32),
    IQ_WORKER_KEY: "bb".repeat(32),
    CRON_SECRET: "job",
    BREVO_PUBLIC_CLIENT_ID: "public-example",
    HUBSPOT_CLIENT_ID: "example",
    HUBSPOT_CLIENT_SECRET: "example",
  };
  t.after(() => (process.env = old));
}
for (const provider of ["brevo", "hubspot"])
  test(
    provider + " consent, initial report and scheduled rotation",
    async (t) => {
      syncEnv(t);
      let job,
        proof,
        done = 0,
        rotations = 0,
        requested = 0;
      t.mock.method(globalThis, "fetch", async (u, opts) => {
        const path = new URL(u).pathname,
          reply = Response.json.bind(Response);
        if (path === "/auth/v1/user") return reply({ id: "user" });
        if (path === "/rest/v1/rpc/iq_review") return reply(JSON.parse(opts.body).op==="tick"?0:{reviews:[],permissions:[]});
        if (path === "/rest/v1/rpc/iq_ops") {
          const {op,p}=JSON.parse(opts.body)
          if(op==='started'||op==='finished')return reply(true)
          assert.equal(p.actor,"user")
          if(op==='monitor')return reply({operator:false,sources:[],events:[]})
          return reply(null)
        }
        if (path === "/rest/v1/rpc/iq_job") {
          const { op, p } = JSON.parse(opts.body);
          if (op === "connect") {
            job = { ...p, owner: "user", id: "test", lease: "one" };
            return reply(true);
          }
          if (op === "manual" || op === "due")
            return reply(done >= 2 ? null : job);
          if (op === "rotate") {
            rotations++;
            job.sealed = p.sealed;
            return reply(true);
          }
          if (op === "complete") {
            if (provider === "hubspot")
              assert.deepEqual(p.report, { all: 8, lead: 3, customer: 1 });
            else assert.equal(p.report.campaigns[0].name, "Example");
            assert.ok(!JSON.stringify(p).includes("excluded"));
            done++;
            return reply(true);
          }
        }
        if (path.endsWith("/token")) {
          requested++;
          if (provider === "hubspot") {
            assert.equal(u, "https://api.hubspot.com/oauth/2026-09/token");
            assert.equal(opts.body.get("client_secret"), "example");
            if (requested === 1)
              assert.equal(
                opts.body.get("redirect_uri"),
                "https://inboxiq-v2.vercel.app/api/sync",
              );
            else assert.equal(opts.body.get("refresh_token"), "token1");
            return reply({
              access_token: "synthetic",
              token_type: "bearer",
              scopes: ["oauth", "crm.objects.contacts.read"],
              refresh_token: "token" + requested,
            });
          }
          if (requested === 1)
            assert.equal(
              hashProof("sha256")
                .update(opts.body.get("code_verifier"))
                .digest("base64url"),
              proof,
            );
          else assert.equal(opts.body.get("refresh_token"), "token1");
          return reply({
            access_token: "access",
            token_type: "Bearer",
            scope: "campaigns.email:read",
            refresh_token: "token" + requested,
          });
        }
        if (path === "/crm/v3/objects/contacts/search") {
          const body = JSON.parse(opts.body);
          assert.equal(body.limit, 1);
          assert.deepEqual(body.properties, ["hs_object_id"]);
          assert.equal(opts.headers.Authorization, "Bearer synthetic");
          const stage = body.filterGroups[0]?.filters[0].value || "all";
          return reply({
            total: { all: 8, lead: 3, customer: 1 }[stage],
            results: [{ id: "excluded" }],
          });
        }
        if (path === "/v3/emailCampaigns") {
          assert.equal(rotations, done);
          return reply({
            campaigns: [{ name: "Example", htmlContent: "excluded" }],
          });
        }
        throw Error(path);
      });
      async function call(action, extra = {}, cookies = {}, auth = "fixture") {
        const res = {
          headers: {},
          setHeader(k, v) {
            this.headers[k] = v;
          },
          status(n) {
            this.code = n;
            return this;
          },
          json(data) {
            this.data = data;
          },
        };
        await syncHandler(
          {
            method: action ? "POST" : "GET",
            headers: {
              origin: "https://inboxiq-v2.vercel.app",
              "content-type": "application/json",
              authorization: "Bearer " + auth,
            },
            body: { action, provider, ...extra },
            cookies,
          },
          res,
        );
        return res;
      }
      assert.equal((await call()).code, 401);
      assert.equal((await call("monitor",{actor:"spoof"})).data.operator,false)
      assert.equal((await call("tickets",{actor:"spoof"})).code,403)
      const start = await call("start");
      assert.equal(start.code, 200);
      const q = new URL(start.data.url).searchParams;
      proof = q.get("code_challenge");
      if (provider === "hubspot") {
        assert.equal(q.get("scope"), "oauth crm.objects.contacts.read");
        assert.ok(!q.has("client_secret"));
      } else assert.equal(q.get("code_challenge_method"), "S256");
      const cookie = start.headers["Set-Cookie"];
      assert.match(cookie, /HttpOnly; Secure/);
      const cookies = { "__Host-iq-link": cookie.split(";")[0].split("=")[1] };
      assert.equal(
        (await call("finish", { code: "fake", state: "wrong" }, cookies)).code,
        403,
      );
      assert.equal(requested, 0);
      assert.deepEqual(
        (await call("finish", { code: "fake", state: q.get("state") }, cookies))
          .data,
        { ok: true },
      );
      assert.deepEqual((await call(null, {}, {}, "job")).data, {
        processed: 1,
        failed: 0,
      });
      assert.equal(done, 2);
      assert.equal(
        unseal(job.sealed, JSON.stringify(["user", "", provider, "public"])),
        "token2",
      );
    },
  );
test("HubSpot rejects excessive scopes and handles revoked credentials", async (t) => {
  syncEnv(t);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      token_type: "bearer",
      access_token: "test",
      scopes: [
        "oauth",
        "crm.objects.contacts.read",
        "crm.objects.contacts.write",
      ],
    }),
  );
  await assert.rejects(
    exchange("hubspot", "public", { refresh_token: "example" }),
    /reauthorize/,
  );
  const calls = [];
  const job = {
    id: "x",
    lease: "y",
    owner: "a",
    provider: "hubspot",
    mode: "public",
    sealed: seal("old", JSON.stringify(["a", "", "hubspot", "public"])),
  };
  assert.equal(
    await syncOne(job, undefined, async (op, p) => calls.push([op, p])),
    false,
  );
  assert.deepEqual(calls, [
    ["complete", { id: "x", lease: "y", issue: "reauthorize" }],
  ]);
});

import supportIntake from "./api/support.ts";
test("support accepts validated requests, keeps message private and limits abuse", async (t) => {
  syncEnv(t);
  const headers = {
    origin: "https://inboxiq-v2.vercel.app",
    "content-type": "application/json",
    "x-forwarded-for": "192.0.2.1",
  };
  const body = {
    email: "test@example.invalid",
    topic: "Privacy",
    message: "testing request",
  };
  const res = {
    setHeader() {},
    status(n) {
      this.n = n;
      return this;
    },
    json(x) {
      this.x = x;
    },
  };
  let count = 0;
  t.mock.method(globalThis, "fetch", async (u, o) => {
    const p = JSON.parse(o.body);
    assert.equal(p.rate_key.length, 64);
    assert.equal(p.reply, body.email);
    return Response.json(
      count++ ? null : "b0000000-1111-2222-3333-444444444444",
    );
  });
  const call = async (extra = {}) => {
    await supportIntake({ method: "POST", headers, body, ...extra }, res);
    return res.n;
  };
  assert.equal(await call({ method: "GET" }), 405);
  assert.equal(
    await call({ headers: { ...headers, origin: "https://example.org" } }),
    403,
  );
  assert.equal(await call({ body: { ...body, message: " " } }), 400);
  assert.equal(await call({ body: { ...body, website: "bot" } }), 400);
  assert.equal(await call(), 201);
  assert.deepEqual(Object.keys(res.x), ["receipt"]);
  assert.equal(await call(), 429);
});

test("website buffer requires consent, deduplicates orders and clears on withdrawal",async()=>{
 const {createTracker}=await import('./public/inboxiq-events.js')
 const t=createTracker()
 assert.equal(t.click("u1","intro"),false)
 t.consent(true)
 assert.equal(t.click("u1","intro"),true)
 assert.equal(t.purchase("u1","o1",100),true)
 assert.equal(t.purchase("u1","o1",100),false)
 assert.throws(()=>t.click("u1","=unsafe"))
 assert.equal(t.csv().split("\n").length,3)
 t.consent(false)
 assert.equal(t.csv().split("\n").length,1)
})

import {formTotals,formsPilot} from './api/sync.ts'
test("HighLevel returns only totals, even for repeat contacts",async()=>{
 const result=await formTotals("demo","fixture",async(url,opts)=>{
 assert.equal(new URL(url.toString()).searchParams.get('limit'),'100')
 assert.equal(opts.redirect,'error')
 return Response.json({submissions:[{id:'a',contactId:'private',email:'private'},{id:'b',contactId:'private'},{id:'c'}]})
 })
 assert.equal(result.linked,2);assert.equal(result.distinct,1);assert.equal(result.total,3)
 assert.ok(!JSON.stringify(result).includes("private"))
})
test("HighLevel rejects malformed pages and distinguishes empty results",async()=>{
 await assert.rejects(formTotals('demo','test',async()=>Response.json({})))
 assert.equal((await formTotals('demo','test',async()=>Response.json({submissions:[]}))).total,0)
})
test("HighLevel private connection binds to account and clears",async()=>{
 const old=process.env.IQ_SYNC_KEY,orig=globalThis.fetch
 try{
 process.env.IQ_SYNC_KEY='aa'.repeat(32)
 globalThis.fetch=async()=>Response.json({submissions:[]})
 let cookie=''
 const res={setHeader:(k,v)=>cookie=v,status:n=>({json:x=>x})}
 const run=(operation,id='one')=>formsPilot({headers:{cookie},body:{operation,secret:'pit-'+'x'.repeat(36),locationId:'a'.repeat(20)}},res,id,async()=>null)
 assert.equal((await run('connect')).connected,true)
 assert.match(cookie,/HttpOnly/);assert.ok(!cookie.includes('pit-'))
 assert.equal((await run('status','two')).connected,false)
 assert.equal((await run('refresh')).connected,true)
 await run('disconnect');assert.equal((await run('status')).connected,false)
 }finally{globalThis.fetch=orig;if(old===undefined)delete process.env.IQ_SYNC_KEY;else process.env.IQ_SYNC_KEY=old}
})

import {dailyHL} from './api/sync.ts'
test("CRM checks stay bounded, validate location and suppress personal fields",async()=>{
 const data=await formTotals("loc","token",async url=>{
 if(url.pathname.includes("submissions"))return Response.json({submissions:Array.from({length:6},(_,i)=>({id:"x"+i,contactId:"private"+i,others:{eventData:{page:{url:"https://example.com/?utm_source=iq_search"}}}}))})
 const id=url.pathname.split('/').pop()
 if(id.endsWith('2'))return new Response(null,{status:404})
 return Response.json({contact:{id,locationId:id.endsWith('1')?'other':'loc'}})
 },true)
 assert.equal(data.verified,3);assert.equal(data.unchecked,1);assert.equal(data.unavailable,1);assert.equal(data.missing,1)
 assert.equal(data.sources.search,6);assert.ok(!JSON.stringify(data).includes("private"))
})
test("daily runner isolates failures and saves only valid snapshots",async()=>{
 const old=process.env.IQ_SYNC_KEY
 try{process.env.IQ_SYNC_KEY='33'.repeat(32)
 const sealed=seal(JSON.stringify({locationId:'abc',secret:'fixture'}),'hl-daily:a')
 const saved=[]
 const result=await dailyHL(async(op,p)=>op==='due'?[{owner_id:'a',sealed},{owner_id:'b',sealed}]:saved.push(p),async()=>Response.json({submissions:[]}))
 assert.deepEqual(result,{attempted:2,failed:1});assert.equal(saved[0].uid,'a');assert.equal(saved[0].report.total,0)
 }finally{if(old===undefined)delete process.env.IQ_SYNC_KEY;else process.env.IQ_SYNC_KEY=old}
})
