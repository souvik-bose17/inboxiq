import { createHash } from "node:crypto";
import DNS from "./domain.js";
import { health } from "./health.js";
export async function inspectDNS(job) {
  const { host, selector } = job;
  if (
    !host ||
    DNS.clean(host) !== host ||
    typeof selector !== "string" ||
    !/^([\w-]{1,63})?$/.test(selector)
  )
    throw Error("invalid target");
  const marks = {},
    checks = {};
  try {
    const result = await DNS.check(host, selector, AbortSignal.timeout(9500));
    if (result.missing)
      return { state: "NXDOMAIN", score: null, marks, checks };
    const score = health(result.items).total;
    for (const item of result.items) {
      if (item.k === "MX") continue;
      checks[item.k] = item.s;
      const records = result.records[item.k];
      if (records)
        marks[item.k] = createHash("sha256")
          .update(JSON.stringify(records))
          .digest("hex");
    }
    return {
      state: score === null ? "Incomplete" : "Checked",
      score,
      marks,
      checks,
    };
  } catch {
    return { state: "DNS unavailable", score: null, marks: {}, checks: {} };
  }
}
