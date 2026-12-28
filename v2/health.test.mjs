import { test } from "node:test";
import assert from "node:assert/strict";
import DNS from "./domain.js";
import { health } from "./health.js";
test("configuration scores and partial checks", async (t) => {
  let key = ["v=DKIM1; p=" + "ABCD".repeat(32)],
    policy = "reject",
    spf = "v=spf1 -all",
    status = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    const name = new URL(url).searchParams.get("name");
    const values = name.includes("_domainkey")
      ? key
      : name.startsWith("_dmarc")
        ? ["v=DMARC1; p=" + policy]
        : [spf];
    return {
      ok: true,
      json: async () => ({
        Status: status,
        Answer: values.map((data) => ({ type: 16, data })),
      }),
    };
  });
  const score = async (selector = "pilot") =>
    health((await DNS.check("demo.example", selector)).items);
  assert.equal((await score()).total, 100);
  policy = "none";
  assert.equal((await score()).total, 82);
  key = [key[0], key[0]];
  assert.equal((await score()).total, 47);
  key = ["v=DKIM1; p="];
  assert.equal((await score()).next.k, "DKIM");
  key = [];
  assert.equal((await score("")).total, null);
  assert.equal((await score()).total, 47);
  spf = "v=spf1 +all";
  assert.equal((await score()).total, 17);
  status = 3;
  assert.equal((await DNS.check("demo.example", "pilot")).missing, true);
  status = 2;
  await assert.rejects(DNS.check("demo.example", "pilot"));
});
