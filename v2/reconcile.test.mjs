import test from "node:test";
import assert from "node:assert/strict";
import { example, reconcile } from "./reconcile.js";
const now = Date.parse("2026-01-01T12:00:00Z"),
  csv = example(now),
  [head, row] = csv.split("\n"),
  single = head + "\n" + row;
const run = (s) => reconcile(s, now).counts;
test("100 event funnel", () =>
  assert.deepEqual(run(csv), {
    accepted: 100,
    created: 75,
    updated: 20,
    eligible: 80,
    excluded: 15,
    enrolled: 70,
    pending: 0,
    missingCRM: 5,
    missingEligibility: 0,
    missingWorkflow: 10,
    conflict: 0,
    missingSource: 17,
    retries: 0,
  }));
test("retries", () => assert.equal(run(single + "\n" + row).retries, 1));
test("pending", () =>
  assert.equal(reconcile(csv, now, 1440).counts.pending, 15));
test("conflict", () =>
  assert.equal(run(single.replace("eligible", "excluded")).conflict, 1));
test("unknown eligibility", () =>
  assert.equal(
    run(single.replace("eligible", "unknown")).missingEligibility,
    1,
  ));
test("quoted source", () =>
  assert.equal(run(single + '"x,y"').missingSource, 0));
for (const [name, input] of Object.entries({
  aggregate: "total\n34",
  mixed: single + "\n" + row.replace("demo", "other"),
  collision: single + "\n" + row.replace("new", "updated"),
  future: single.replace("2026", "2099"),
  badDate: single.replace("01-01", "02-31"),
  noId: single.replace("evt1", ""),
  enum: single.replace("eligible", "maybe"),
}))
  test(name, () => assert.throws(() => run(input)));
