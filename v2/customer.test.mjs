import { test } from "node:test";
import assert from "node:assert/strict";
import { customerReport, customerRoute } from "./customer.js";
test("client URL and recent redirect keep workspaces separate", () => {
  assert.ok(customerRoute("/client", "", 0, 1));
  assert.equal(customerRoute("/", "", 2000, 1000), false);
  assert.ok(customerRoute("/", "#access_token=example", 2000, 1000));
  assert.equal(customerRoute("/", "#access_token=example", 900, 1000), false);
});
test("empty accounts do not see demo metrics or invented zeroes", () => {
  const r = customerReport([]);
  assert.equal(r.delivered, null);
  assert.equal(r.ctr, null);
  assert.equal(r.gap, null);
  assert.equal(r.crm, undefined);
});
test("weighted rates use only known metrics and retain zeros", () => {
  const r = customerReport([
    {
      provider: "brevo",
      report: {
        campaigns: [
          { name: "A", delivered: 100, uniqueClicks: 20 },
          { name: "B", delivered: 900, uniqueClicks: 0 },
          { delivered: 400, uniqueClicks: null },
        ],
      },
    },
    { provider: "hubspot", report: { all: 0, lead: 0, customer: 0 } },
  ]);
  assert.equal(r.ctr, 2);
  assert.equal(r.delivered, 1400);
  assert.equal(r.crm.all, 0);
  assert.equal(r.gap.name, "B");
  assert.equal(r.gap.miss, 18);
});
test("CRM-only reports cannot imply campaign outcomes", () => {
  const r = customerReport([
    { provider: "hubspot", report: { all: 10, customer: 4 } },
  ]);
  assert.equal(r.rank.length, 0);
  assert.equal(r.ctr, null);
  assert.equal(r.crm.customer, 4);
});
import {briefMetrics,dueSources} from './customer.js'
test('only aggregate numeric fields reach local AI',()=>{
const x=briefMetrics([{provider:'brevo',report:{campaigns:[{name:'private',delivered:100,uniqueClicks:5}]}},{provider:'hubspot',report:{all:30,lead:0,customer:'private',email:'private'}}])
assert.deepEqual(x,{campaigns:1,delivered:100,campaignsWithClicksMeasured:1,clickPercent:5,contacts:30,leads:0})
})
test('refresh only due healthy sources',()=>{
const r={provider:'hubspot',updated:new Date(0).toISOString()}
assert.deepEqual(dueSources([r],299999),[])
assert.deepEqual(dueSources([r,{...r,running:true},{...r,issue:true},{provider:'other'}],300000),[r])
})
