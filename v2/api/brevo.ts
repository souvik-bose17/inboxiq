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
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
const origin = "https://inboxiq-v2.vercel.app";
const redirect = origin + "/api/brevo";
const base = "https://oauth.brevo.com/realms/partner/oauth/";
const scope = "campaigns.email:read";
const cookie = "__Host-iq-brevo";
function settings() {
  const id = process.env.BREVO_CLIENT_ID?.trim(),
    secret = process.env.BREVO_CLIENT_SECRET?.trim();
  return id && secret ? { id, secret } : null;
}
function signature(secret: string, owner: string, state: string) {
  return createHmac("sha256", secret)
    .update(JSON.stringify(["inboxiq-brevo-v1", owner, state]))
    .digest("base64url");
}
export function begin(
  owner: string,
  id: string,
  secret: string,
  now = Date.now(),
) {
  const state = now + "." + randomBytes(32).toString("base64url");
  const params = new URLSearchParams({
    client_id: id,
    redirect_uri: redirect,
    response_type: "code",
    scope,
    state,
  });
  return {
    url: base + "authorize?" + params,
    proof: signature(secret, owner, state),
  };
}
export function valid(
  owner: string,
  secret: string,
  state: string,
  proof: string,
  now = Date.now(),
) {
  if (!/^\d{13}\.[\w-]{43}$/.test(state) || !/^[-\w]{43}$/.test(proof))
    return false;
  const age = now - Number(state.split(".")[0]);
  return (
    age >= 0 &&
    age <= 300000 &&
    timingSafeEqual(
      Buffer.from(signature(secret, owner, state)),
      Buffer.from(proof),
    )
  );
}
export async function readReport(id: string, secret: string, code: string) {
  const signal = AbortSignal.timeout(18000);
  const token = await fetch(base + "token", {
    method: "POST",
    redirect: "error",
    signal,
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: id,
      client_secret: secret,
      code,
      redirect_uri: redirect,
    }),
  });
  if (!token.ok) throw Error("exchange");
  const grant = await token.json();
  if (
    typeof grant.access_token !== "string" ||
    !grant.access_token ||
    grant.scope?.trim() !== scope ||
    !/^bearer$/i.test(grant.token_type)
  )
    throw Error("scope");
  const r = await fetch(
    "https://api.brevo.com/v3/emailCampaigns?status=sent&statistics=globalStats&limit=50&sort=desc&excludeHtmlContent=true",
    {
      headers: {
        Authorization: "Bearer " + grant.access_token,
        accept: "application/json",
      },
      redirect: "error",
      signal,
    },
  );
  if (!r.ok) throw Error(r.status === 429 ? "limit" : "report");
  return sanitize(await r.json());
}
function callback(res: any) {
  const nonce = randomBytes(18).toString("base64");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; script-src 'nonce-" +
      nonce +
      "'",
  );
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200)
    .send(`<!doctype html><title>InboxIQ · Brevo</title><p>Return to InboxIQ. If the window stays open, close it and retry.</p><script nonce="${nonce}">
 const q=new URLSearchParams(location.search);
 history.replaceState(null,'','/api/brevo');
 if(window.opener){window.opener.postMessage({type:'iq-brevo',state:q.get('state'),code:q.has('error')?null:q.get('code')},'${origin}');window.close()}
 </script>`);
}
export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (n: number) =>
    res.status(n).json({ error: "Report unavailable" });
  if (
    req.method === "GET" &&
    req.query?.state &&
    (req.query.code || req.query.error)
  )
    return callback(res);
  const config = settings();
  if (req.method === "HEAD") {
    res.setHeader("X-InboxIQ-Brevo", config ? "configured" : "pending");
    return res.status(204).end();
  }
  if (req.method !== "POST") return fail(405);
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return fail(401);
  const { action, state, code } = req.body || {};
  if (
    req.headers.origin !== origin ||
    !req.headers["content-type"]?.startsWith("application/json") ||
    !["start", "finish"].includes(action)
  )
    return fail(400);
  if (!config) return fail(503);
  try {
    const db = createClient(
      process.env.VITE_SUPABASE_URL!,
      process.env.VITE_SUPABASE_ANON_KEY!,
      { global: { headers: { Authorization: "Bearer " + token } } },
    );
    const user = (await db.auth.getUser(token)).data.user;
    if (!user) return fail(401);
    const team = req.body.team ?? "";
    if (team !== "") {
      if (typeof team !== "string" || !/^[0-9a-f-]{36}$/i.test(team))
        return fail(400);
      const access = await db
        .from("iq_teams")
        .select("id")
        .eq("id", team)
        .maybeSingle();
      if (access.error || !access.data) return fail(403);
    }

    const { id, secret } = config;
    const set = (v: string, age: number) =>
      res.setHeader(
        "Set-Cookie",
        cookie +
          "=" +
          v +
          "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" +
          age,
      );
    if (action === "start") {
      const flow = begin(user.id + "." + team, id, secret);
      set(flow.proof, 300);
      return res.status(200).json({ url: flow.url });
    }
    const proof = req.cookies?.[cookie] || "";
    if (
      typeof state !== "string" ||
      !valid(user.id + "." + team, secret, state, proof)
    )
      return fail(403);
    set("", 0);
    if (typeof code !== "string" || !code || code.length > 4096)
      return fail(400);
    return res
      .status(200)
      .json({ campaigns: await readReport(id, secret, code) });
  } catch (e) {
    return fail(
      e instanceof Error && e.message === "limit"
        ? 429
        : e instanceof Error && ["scope", "exchange"].includes(e.message)
          ? 403
          : 502,
    );
  }
}
