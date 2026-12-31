// First-party, consent-gated event buffer. No cookies, network or automatic collection.
export function createTracker() {
  let enabled = false,
    rows = [],
    orders = new Set();
  const valid = (x) =>
    typeof x === "string" && /^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/.test(x);
  function record(user, campaign, order, inr) {
    if (!enabled) return false;
    if (
      !valid(user) ||
      !(campaign !== "" ? valid(campaign) : valid(order)) ||
      rows.length >= 10000
    )
      throw new Error("Check IDs or export the full buffer");
    if (order) {
      if (orders.has(order)) return false;
      if (typeof inr !== "number" || !/^\d{1,9}(\.\d{1,2})?$/.test(String(inr)))
        throw new Error("Invalid INR");
      orders.add(order);
    }
    rows.push(
      [
        user,
        order ? "purchase" : "click",
        new Date().toISOString(),
        campaign,
        order,
        inr,
      ].join(","),
    );
    return true;
  }
  return {
    consent(value) {
      enabled = value === true;
      if (!enabled) {
        rows = [];
        orders.clear();
      }
    },
    click(user, campaign) {
      if (!campaign) return false;
      return record(user, campaign, "", "");
    },
    purchase(user, order, inr) {
      if (!order) return false;
      return record(user, "", order, inr);
    },
    csv() {
      return ["user,event,time,campaign,order,inr", ...rows].join("\n");
    },
  };
}
