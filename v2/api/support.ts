import { createHmac } from "node:crypto";
export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  const fail = (code: number) =>
    res
      .status(code)
      .json({
        error:
          code === 429
            ? "Too many requests. Retry in an hour."
            : code === 400
              ? "Check your reply email, topic and message."
              : "Unable to save this request. Please try again later.",
      });
  if (req.method !== "POST") return fail(405);
  if (req.headers.origin !== "https://inboxiq-v2.vercel.app") return fail(403);
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
    return fail(415);
  const { email, message, topic, website } = req.body || {};
  if (
    website ||
    typeof email !== "string" ||
    typeof message !== "string" ||
    email.length > 254 ||
    !/^\S+@[^@\s]+\.[^@\s]+$/.test(email) ||
    email.split("@").length !== 2 ||
    message.trim().length < 10 ||
    message.length > 2000 ||
    !["Support", "Privacy", "Deletion", "Security"].includes(topic)
  )
    return fail(400);
  try {
    const ip = String(
      req.headers["x-vercel-forwarded-for"] ||
        req.headers["x-forwarded-for"] ||
        "unknown",
    )
      .split(",")[0]
      .trim();
    const rate_key = createHmac("sha256", process.env.IQ_WORKER_KEY!)
      .update("support-v1:" + ip)
      .digest("hex");
    const r = await fetch(
      process.env.VITE_SUPABASE_URL + "/rest/v1/rpc/iq_support_create",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: process.env.SUPABASE_SECRET_KEY!,
        },
        body: JSON.stringify({
          category: topic,
          reply: email.trim(),
          body_text: message.trim(),
          rate_key,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!r.ok) return fail(503);
    const id = await r.json();
    if (id === null) return fail(429);
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id))
      return fail(503);
    return res.status(201).json({ receipt: id });
  } catch {
    return fail(503);
  }
}
