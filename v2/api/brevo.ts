import { createClient } from "@supabase/supabase-js";
export function sanitize(data: any) {
  if (!Array.isArray(data?.campaigns)) throw Error();
  return data.campaigns.slice(0, 50).map((c: any) => {
    const s = c.statistics?.globalStats;
    const result: Record<string, number | null> = {};
    for (const k of [
      "sent",
      "delivered",
      "uniqueViews",
      "uniqueClicks",
      "complaints",
      "hardBounces",
      "softBounces",
      "unsubscriptions",
    ]) {
      result[k] = Number.isSafeInteger(s?.[k]) && s[k] >= 0 ? s[k] : null;
    }
    return { name: String(c.name ?? c.id).slice(0, 160), ...result };
  });
}
export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (n: number) =>
    res.status(n).json({ error: "Report unavailable" });
  if (req.method !== "POST") return fail(405);
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return fail(401);
  const key = req.body?.key;
  if (typeof key !== "string" || !/^[-A-Za-z0-9_.]{20,512}$/.test(key))
    return fail(400);
  try {
    const db = createClient(
      process.env.VITE_SUPABASE_URL!,
      process.env.VITE_SUPABASE_ANON_KEY!,
    );
    if (!(await db.auth.getUser(token)).data.user) return fail(401);
    const r = await fetch(
      "https://api.brevo.com/v3/emailCampaigns?status=sent&statistics=globalStats&limit=50&sort=desc&excludeHtmlContent=true",
      {
        headers: { "api-key": key, accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!r.ok)
      return fail(
        r.status === 429 ? 429 : [401, 403].includes(r.status) ? 403 : 502,
      );
    return res.status(200).json({ campaigns: sanitize(await r.json()) });
  } catch {
    return fail(502);
  }
}
