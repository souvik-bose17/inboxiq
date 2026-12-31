import test from "node:test";
import assert from "node:assert/strict";
import { summary, segments, snapshot, tasks, takeaway } from "./analyst.js";
import { generateText } from "./api/generate.ts";
const rows = [
  "2026-12-28",
  "2026-12-22",
  "2026-12-21",
  "2026-12-15",
  "2026-12-14",
].map((sent_at, i) => ({
  sent_at,
  delivered: i ? 100 : 900,
  clicks: i ? 10 : 9,
  subject: "hidden",
  id: "private",
}));
test("weekly windows use send dates, weighted rates and missing metric flags", () => {
  const r = snapshot("weekly", rows, [], rows[0]);
  assert.equal(r.latest7Days.clicksPerDeliveryPct, 1.9);
  assert.equal(r.latest7Days.opens, null);
  assert.equal(r.prior7Days.campaigns, 2);
  assert.match(takeaway(r), /-8.1 percentage/);
});
test("analyst excludes focal send from baseline and omits identifiers", () => {
  const r = snapshot("diagnose", rows, [], rows[0]);
  assert.equal(r.otherCampaigns.campaigns, 4);
  assert.doesNotMatch(JSON.stringify(r), /hidden|private/);
  assert.deepEqual(summary([]), { campaigns: 0 });
});
test("audience snapshot contains only aggregate active profiles", () => {
  const r = segments([
    { status: "active", last_click_days: 30, orders_90d: 0 },
    { status: "active", id: "hidden" },
    { status: "suppressed" },
  ]);
  assert.equal(r.active, 2);
  assert.equal(r.recentNonBuyers, 1);
  assert.equal(r.unknown, 1);
  assert.doesNotMatch(JSON.stringify(r), /hidden/);
});
test("each analyst mode selects its own trusted instructions with a mocked provider", async (t) => {
  let current;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const body = JSON.parse(opts.body);
    assert.ok(body.messages[0].content.includes(tasks[current][1]));
    assert.equal(body.messages[1].content, "fictional evidence");
    return Response.json({
      result: {
        choices: [
          {
            finish_reason: "stop",
            message: { content: "Review the evidence." },
          },
        ],
      },
    });
  });
  for (current of Object.keys(tasks))
    assert.equal(
      (await generateText("cloudflare", current, "fictional evidence")).text,
      "Review the evidence.",
    );
});
