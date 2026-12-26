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
 await handler({method:"HEAD"}, {setHeader(k,v){if(k==="X-InboxIQ-AI")flag=v},status(n){code=n;return this},end(){}});
 assert.equal(code,204);
 assert.ok(["configured","unavailable"].includes(flag));
});
