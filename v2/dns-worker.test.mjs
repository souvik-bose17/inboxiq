import test from "node:test";
import assert from "node:assert/strict";
import { inspectDNS } from "./dns-worker.js";
test("daily report fingerprints change even at identical scores; no raw records", async (t) => {
  let key = "AAAA",
    status = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    const data = url.includes("_domainkey")
      ? "v=DKIM1; p=" + key.repeat(50)
      : url.includes("_dmarc")
        ? "v=DMARC1; p=reject"
        : "v=spf1 -all";
    return {
      ok: true,
      json: async () => ({ Status: status, Answer: [{ type: 16, data }] }),
    };
  });
  const job = { host: "demo.example", selector: "pilot" };
  const one = await inspectDNS(job);
  assert.equal(one.score, 100);
  assert.ok(!JSON.stringify(one).includes("AAAA"));
  key = "BBBB";
  const two = await inspectDNS(job);
  assert.equal(two.score, 100);
  assert.notEqual(one.marks.DKIM, two.marks.DKIM);
  assert.equal(one.marks.SPF, two.marks.SPF);
  status = 3;
  assert.equal((await inspectDNS(job)).state, "NXDOMAIN");
  status = 2;
  assert.deepEqual((await inspectDNS(job)).marks, {});
  await assert.rejects(inspectDNS({ ...job, host: "https://bad.example" }));
});
