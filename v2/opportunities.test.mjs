import test from "node:test";
import assert from "node:assert/strict";
import { opportunities, brief } from "./opportunities.js";
import { generateText } from "./api/generate.ts";
const samples = [0, 1, 5, 10].map((v, i) => ({
  id: "secret-" + i,
  name: "private",
  sent: 100,
  delivered: 100,
  revenue: v * 100,
  clicks: 10 - i,
  conversions: i,
}));
test("median excludes focal row and retains zero revenue", () => {
  const list = opportunities(
    [
      ...samples,
      { delivered: 100, revenue: null },
      { status: "Draft", delivered: 100, revenue: 1234 },
      { delivered: 0, revenue: 5 },
    ],
    "revenue",
  );
  assert.equal(list.length, 4);
  assert.deepEqual(
    list.map((x) => x.gap),
    [500, 400, 0, 0],
  );
  assert.equal(opportunities(samples.slice(0, 3), "revenue")[0].peer, 3);
  assert.equal(opportunities(samples.slice(0, 1), "revenue")[0].gap, null);
  assert.equal(opportunities(samples, "clicks")[0].x.id, "secret-3");
});
test("prioritize volume, flag risk, keep campaign identity out of prompts", () => {
  const rows = [
    ...samples,
    { id: "risk", revenue: 1000, delivered: 1000, unsubscribes: 5 },
  ];
  const first = opportunities(rows, "revenue")[0];
  assert.equal(first.gap, 2000);
  assert.equal(first.risk, true);
  assert.doesNotMatch(
    brief(opportunities(samples, "clicks")[0], "clicks"),
    /private|secret-/,
  );
});
test("command prompt directs provider to avoid forecasting", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const body = JSON.parse(opts.body);
    assert.match(body.messages[0].content, /never a forecast/);
    return Response.json({
      result: {
        choices: [
          {
            finish_reason: "stop",
            message: { content: "Plan a controlled test." },
          },
        ],
      },
    });
  });
  assert.match(
    (
      await generateText(
        "cloudflare",
        "command",
        brief(opportunities(samples, "revenue")[0], "revenue"),
      )
    ).text,
    /controlled/,
  );
});
