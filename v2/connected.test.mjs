import { test } from "node:test";
import assert from "node:assert/strict";
import { dated, clickPlan, linkedOrders } from "./connected.js";
const rows = [
  {
    id: "1",
    name: "A",
    sentAt: "2026-01-01T00:00:00Z",
    uniqueClicks: 1,
    delivered: 10,
  },
  {
    id: "2",
    name: "A",
    sentAt: "2026-01-03T00:00:00Z",
    uniqueClicks: 0,
    delivered: 90,
  },
];
const file =
  "user,event,time,campaign,order,inr\nu,click,2026-01-02T00:00:00Z,1,,\nu,click,2026-01-04T00:00:00Z,2,,\nu,purchase,2026-01-05T00:00:00Z,,a,3.14";
test("same names use IDs and touch window", () => {
  assert.equal(linkedOrders(file, rows).rows[0].id, "2");
  assert.equal(linkedOrders(file, rows, 7, true).rows[0].id, "1");
  assert.equal(linkedOrders(file, rows, 1, true).linked, 314);
});
test("no reassignment of unknown last click", () =>
  assert.equal(linkedOrders(file, rows.slice(0, 1)).linked, 0));
test("duplicate orders rejected", () =>
  assert.throws(() =>
    linkedOrders(file + "\n" + file.split("\n").at(-1), rows),
  ));
test("ignore future and pre-send clicks", () =>
  assert.equal(linkedOrders(file.replace("01-05", "01-02"), rows).matched, 0));
test("ignore clicks before campaign sent", () =>
  assert.equal(linkedOrders(file.replace("01-04", "01-02"), rows).matched, 0));
test("undated excluded and rates weighted", () =>
  assert.deepEqual(dated([...rows, {}]), [
    { month: "2026-01", ctr: 1, delivered: 100, count: 2, measured: 2 },
  ]));
test("targets require complete measurements", () => {
  assert.equal(clickPlan(rows[0], 12), 1);
  assert.equal(clickPlan({}, 2), null);
});
