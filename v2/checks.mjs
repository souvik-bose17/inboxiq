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
