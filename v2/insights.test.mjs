import { test } from "node:test";
import assert from "node:assert/strict";
import { targetGap, pipeline, revenueSummary } from "./insights.js";
test("click scenarios exclude unknowns and round up", () => {
  assert.equal(targetGap([{ clicks: null, delivered: 10 }], 3), null);
  assert.equal(targetGap([{ clicks: 1, delivered: 101 }], 3).gap, 3);
  assert.equal(targetGap([{ clicks: 3, delivered: 100 }], 3).gap, 0);
});
test("lost stages remain visible in refresh comparison", () => {
  assert.deepEqual(
    pipeline([{ stage: "lead" }], { customer: 2 }).map((x) => x.delta),
    [1, -2],
  );
});
test("order reconciliation includes unmatched revenue and handles no orders", () => {
  assert.equal(revenueSummary([]).aov, null);
  assert.deepEqual(
    revenueSummary([
      ["Unattributed", { cents: 50000, sales: 1 }],
      ["Campaign · Offer", { cents: 90000, sales: 1 }],
    ]),
    { total: 140000, orders: 2, attributed: 90000, credited: 1, aov: 70000 },
  );
});
