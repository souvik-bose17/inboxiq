import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const collection = JSON.parse(
  readFileSync("InboxIQ-Smoke.postman_collection.json"),
);
for (const item of collection.item.slice(1)) {
  test("Postman contract · " + item.name, async () => {
    const { method, url } = item.request;
    const route = url.split("/").pop();
    const { default: handler } = await import("./api/" + route + ".ts");
    const res = {
      headers: new Headers(),
      setHeader(k, v) {
        this.headers.set(k, v);
      },
      status(code) {
        this.code = code;
        return this;
      },
      end() {},
      json(body) {
        this.body = body;
      },
    };
    await handler({ method, query: {}, headers: {}, body: {} }, res);
    const statuses = JSON.parse(
      item.event[0].script.exec[0].match(/\[[\d, ]+\]/)[0],
    );
    assert.ok(statuses.includes(res.code), String(res.code));
    assert.match(res.headers.get("Cache-Control"), /no-store/);
    if (res.code >= 400) assert.deepEqual(Object.keys(res.body), ["error"]);
    if (method === "HEAD") assert.ok(res.headers.has("X-InboxIQ-Providers"));
  });
}
