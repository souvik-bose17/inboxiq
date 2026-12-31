import { inspectDNS } from "../dns-worker.js";
import DNS from "../domain.js";
import {
  createHmac,
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
  timingSafeEqual,
} from "node:crypto";
import { createClient } from "@supabase/supabase-js";
type Data = Record<string, any>;
const origin = "https://inboxiq-v2.vercel.app",
  callback = origin + "/api/sync",
  cookie = "__Host-iq-link";
const brevo = "https://oauth.brevo.com/realms/partner/oauth/";
const idPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const random = () => randomBytes(32).toString("base64url");
function cfg(provider: string, mode: string) {
  const e = process.env;
  if (
    provider === "hubspot" &&
    mode === "public" &&
    e.HUBSPOT_CLIENT_ID &&
    e.HUBSPOT_CLIENT_SECRET
  )
    return {
      client_id: e.HUBSPOT_CLIENT_ID,
      client_secret: e.HUBSPOT_CLIENT_SECRET,
      authorize: "https://app.hubspot.com/oauth/authorize",
      token: "https://api.hubspot.com/oauth/2026-09/token",
      scope: "oauth crm.objects.contacts.read",
      redirect_uri: callback,
    };
  if (provider === "brevo") {
    const base = {
      authorize: brevo + "authorize",
      token: brevo + "token",
      scope: "campaigns.email:read",
    };
    if (mode === "public" && e.BREVO_PUBLIC_CLIENT_ID)
      return {
        ...base,
        client_id: e.BREVO_PUBLIC_CLIENT_ID,
        client_secret: "",
        redirect_uri: callback,
      };
    if (mode === "private" && e.BREVO_CLIENT_ID && e.BREVO_CLIENT_SECRET)
      return {
        ...base,
        client_id: e.BREVO_CLIENT_ID,
        client_secret: e.BREVO_CLIENT_SECRET,
        redirect_uri: origin + "/api/brevo",
      };
  }
  return null;
}
const ready = () =>
  !!(
    process.env.SUPABASE_SECRET_KEY &&
    [process.env.IQ_SYNC_KEY, process.env.IQ_WORKER_KEY].every((x) =>
      /^[a-f0-9]{64}$/i.test(x || ""),
    ) &&
    process.env.CRON_SECRET
  );
export function seal(
  value: string,
  context: string,
  key = process.env.IQ_SYNC_KEY!,
) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  c.setAAD(Buffer.from(context));
  return Buffer.concat([
    iv,
    c.update(value, "utf8"),
    c.final(),
    c.getAuthTag(),
  ]).toString("base64url");
}
export function unseal(
  value: string,
  context: string,
  key = process.env.IQ_SYNC_KEY!,
) {
  const b = Buffer.from(value, "base64url"),
    d = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(key, "hex"),
      b.subarray(0, 12),
    );
  d.setAAD(Buffer.from(context));
  d.setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString(
    "utf8",
  );
}
function binding(x: Data) {
  return JSON.stringify([x.owner, x.team || "", x.provider, x.mode]);
}
export function authorize(provider: string, mode: string) {
  const c = cfg(provider, mode);
  if (!c) throw Error("pending");
  const state = random(),
    verifier = random();
  const q = new URLSearchParams({
    response_type: "code",
    client_id: c.client_id,
    scope: c.scope,
    redirect_uri: c.redirect_uri,
    state,
  });
  if (!c.client_secret) {
    q.set("code_challenge_method", "S256");
    q.set(
      "code_challenge",
      createHash("sha256").update(verifier).digest("base64url"),
    );
  }
  return {
    url: c.authorize + "?" + q.toString().replaceAll("+", "%20"),
    state,
    verifier,
  };
}
export async function exchange(
  provider: string,
  mode: string,
  grant: { refresh_token: string } | { code: string; verifier: string },
) {
  const c = cfg(provider, mode);
  if (!c) throw Error("reauthorize");
  const body = new URLSearchParams({ client_id: c.client_id });
  if (c.client_secret) body.set("client_secret", c.client_secret);
  if ("code" in grant) {
    body.set("grant_type", "authorization_code");
    body.set("code", grant.code);
    body.set("redirect_uri", c.redirect_uri);
    if (!c.client_secret) body.set("code_verifier", grant.verifier);
  } else {
    body.set("grant_type", "refresh_token");
    body.set("refresh_token", grant.refresh_token);
  }
  const r = await fetch(c.token, {
    method: "POST",
    body,
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok)
    throw Error(
      r.status === 429 ? "limit" : r.status >= 500 ? "retry" : "reauthorize",
    );
  const g = await r.json();
  const scopes: string[] = Array.isArray(g.scopes)
    ? g.scopes
    : String(g.scope || "")
        .trim()
        .split(/\s+/);
  const required =
    provider === "brevo" ? "campaigns.email:read" : "crm.objects.contacts.read";
  if (
    !scopes.includes(required) ||
    scopes.some((s) => !c.scope.split(" ").includes(s)) ||
    typeof g.access_token !== "string" ||
    !g.access_token ||
    !/^bearer$/i.test(g.token_type)
  )
    throw Error("reauthorize");
  const refresh =
    g.refresh_token || ("refresh_token" in grant ? grant.refresh_token : null);
  if (typeof refresh !== "string" || !refresh) throw Error("reauthorize");
  return { access: g.access_token as string, refresh: refresh as string };
}
export async function report(
  provider: string,
  access: string,
  audience?: Data,
) {
  const signal = AbortSignal.timeout(16000);
  async function get(url: string, body?: Data) {
    const r = await fetch(url, {
      redirect: "error",
      signal,
      headers: {
        Authorization: "Bearer " + access,
        "Content-Type": "application/json",
      },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    });
    if (!r.ok)
      throw Error(
        [401, 403].includes(r.status)
          ? "reauthorize"
          : r.status === 429
            ? "limit"
            : "retry",
      );
    return r.json();
  }
  if (provider === "brevo") {
    const data = await get(
      "https://api.brevo.com/v3/emailCampaigns?status=sent&statistics=globalStats&limit=50&sort=desc&excludeHtmlContent=true",
    );
    if (!Array.isArray(data.campaigns)) throw Error("retry");
    return {
      campaigns: data.campaigns.slice(0, 50).map((x: Data) => {
        const stats = x.statistics?.globalStats;
        const row: Data = { name: String(x.name ?? x.id).slice(0, 160) };
        if (Number.isSafeInteger(x.id) && x.id > 0) row.id = String(x.id);
        if (
          typeof x.sentDate === "string" &&
          Number.isFinite(Date.parse(x.sentDate))
        )
          row.sentAt = new Date(x.sentDate).toISOString();
        for (const k of [
          "sent",
          "delivered",
          "uniqueViews",
          "uniqueClicks",
          "complaints",
          "hardBounces",
          "softBounces",
          "unsubscriptions",
        ])
          row[k] =
            Number.isSafeInteger(stats?.[k]) && stats[k] >= 0 ? stats[k] : null;
        return row;
      }),
    };
  }
  if (provider !== "hubspot") throw Error("reauthorize");
  const counts: Data = {};
  for (const stage of ["all", "lead", "customer"]) {
    const data = await get(
      "https://api.hubapi.com/crm/v3/objects/contacts/search",
      {
        limit: audience && stage === "all" ? 200 : 1,
        properties:
          audience && stage === "all"
            ? ["hs_object_id", "lifecyclestage"]
            : ["hs_object_id"],
        filterGroups:
          stage === "all"
            ? []
            : [
                {
                  filters: [
                    {
                      propertyName: "lifecyclestage",
                      operator: "EQ",
                      value: stage,
                    },
                  ],
                },
              ],
      },
    );
    if (!Number.isSafeInteger(data.total) || data.total < 0)
      throw Error("retry");
    if (audience && stage === "all") {
      audience.total = data.total;
      const key = randomBytes(32);
      audience.rows = data.results.slice(0, 200).map((r: Data) => ({
        id: createHmac("sha256", key)
          .update(String(r.id))
          .digest("hex")
          .slice(0, 16),
        stage: String(r.properties?.lifecyclestage || "Unknown").slice(0, 60),
      }));
    }
    counts[stage] = data.total;
  }
  return counts;
}
async function rpc(op: string, p: Data, endpoint = "iq_job") {
  const key = process.env.SUPABASE_SECRET_KEY!;
  const r = await fetch(
    process.env.VITE_SUPABASE_URL! + "/rest/v1/rpc/" + endpoint,
    {
      method: "POST",
      redirect: "error",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ op, p }),
      signal: AbortSignal.timeout(6000),
    },
  );
  if (!r.ok) throw Error("storage");
  return r.json();
}
async function sampleDNS(job: Data) {
  const result = await inspectDNS(job);
  return rpc("finish", { id: job.id, lease: job.lease, ...result }, "iq_dns");
}
async function dailyDNS() {
  const jobs: Data[] = await rpc("due", {}, "iq_dns");
  const outcomes = await Promise.allSettled(jobs.map(sampleDNS));
  return {
    attempted: jobs.length,
    stored: outcomes.filter((r) => r.status === "fulfilled" && r.value).length,
  };
}
export async function syncOne(
  x: Data,
  access?: string,
  run = rpc,
  audience?: Data,
) {
  const mark = { id: x.id, lease: x.lease };
  try {
    if (!access) {
      const context = binding(x);
      const old = unseal(x.sealed, context);
      const grant = await exchange(x.provider, x.mode, { refresh_token: old });
      if (
        !(await run("rotate", {
          ...mark,
          sealed: seal(grant.refresh, context),
        }))
      )
        return false;
      access = grant.access;
    }
    const data = await report(x.provider, access, audience);
    return await run("complete", { ...mark, report: data });
  } catch (e) {
    const issue =
      e instanceof Error && ["limit", "reauthorize"].includes(e.message)
        ? e.message
        : "retry";
    await run("complete", { ...mark, issue });
    return false;
  }
}
function popup(res: any) {
  const nonce = random();
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; script-src 'nonce-" +
      nonce +
      "'; frame-ancestors 'none'; base-uri 'none'",
  );
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res
    .status(200)
    .send(
      `<!doctype html><title>InboxIQ authorization</title>Return to InboxIQ. If this window stays open, close it and retry.<script nonce="${nonce}">const q=new URLSearchParams(location.search);history.replaceState(null,'','/api/sync');if(window.opener){window.opener.postMessage({type:'iq-sync',state:q.get('state'),code:q.has('error')?null:q.get('code')},'${origin}');window.close()}</script>`,
    );
}
export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (n: number) => res.status(n).json({ error: "Sync unavailable" });
  const json = (x: Data) => res.status(200).json(x);
  try {
    if (req.method === "GET") {
      if (req.query?.state && (req.query.error || req.query.code))
        return popup(res);
      const auth = Buffer.from(req.headers.authorization || ""),
        expected = Buffer.from("Bearer " + process.env.CRON_SECRET);
      if (
        !process.env.CRON_SECRET ||
        auth.length !== expected.length ||
        !timingSafeEqual(auth, expected)
      )
        return fail(401);
      if (!ready()) return json({ inactive: true });
      await rpc("started", {}, "iq_ops").catch(() => {});
      const hlRun=dailyHL().catch(()=>({unavailable:true}));
      const dnsRun = dailyDNS().catch(() => ({ unavailable: true }));
      let processed = 0,
        failed = 0;
      const deadline = Date.now() + 65000;
      while (processed < 50 && Date.now() < deadline) {
        const x = await rpc("due", {});
        if (!x) break;
        if (!(await syncOne(x))) failed++;
        processed++;
      }
      if (process.env.IQ_REVIEWS === "enabled")
        await rpc("tick", {}, "iq_review");
      const dns = await dnsRun;
      await rpc("finished", {}, "iq_ops");
      if ("unavailable" in dns || dns.stored !== dns.attempted)
        console.warn("DNS batch incomplete");
      const hl=await hlRun;if("unavailable" in hl||hl.failed)console.warn("HighLevel batch incomplete");return json({ processed, failed });
    }
    if (req.method !== "POST") return fail(405);
    if(req.body?.action==="pulse"){
      const ticket=req.body.ticket
      if(typeof ticket!=="string"||!idPattern.test(ticket)||!ready()||!(await rpc("redeem",{ticket},"iq_pulse")))return fail(401)
      let processed=0,failed=0
      const deadline=Date.now()+60000
      while(processed<25&&Date.now()<deadline){
        const job=await rpc("claim",{},"iq_pulse")
        if(!job)break
        if(!(await syncOne(job)))failed++
        processed++
      }
      return json({processed,failed})
    }
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return fail(401);
    if (
      req.headers.origin !== origin ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return fail(403);
    const { team = "", provider, action, code, state } = req.body || {};
    if (typeof team !== "string" || (team && !idPattern.test(team)))
      return fail(400);
    const client = createClient(
      process.env.VITE_SUPABASE_URL!,
      process.env.VITE_SUPABASE_ANON_KEY!,
      { global: { headers: { Authorization: "Bearer " + token } } },
    );
    const user = (await client.auth.getUser(token)).data.user;
    if (!user) return fail(401);
    if(action==="highlevel"&&!team)return await formsPilot(req,res,user.id)
    let owner = true;
    if (team) {
      const { data } = await client
        .from("iq_teams")
        .select("owner")
        .eq("id", team)
        .maybeSingle();
      if (!data) return fail(403);
      owner = data.owner === user.id;
    }
    const ctx = { actor: user.id, team, provider };
    if (action === "monitor") {
      const data = await rpc(action, ctx, "iq_ops");
      const desk =
        process.env.IQ_REVIEWS !== "enabled"
          ? false
          : await rpc("desk", ctx, "iq_review").catch(() => null);
      const watches = await rpc("list", ctx, "iq_dns").catch(() => null);
      return json({ ...data, desk, watches, ready: ready(), owner });
    }
    if (["dns:add", "dns:check", "dns:pause", "dns:resume"].includes(action)) {
      if (!owner) return fail(403);
      const { host, selector, id } = req.body;
      if (
        action === "dns:add"
          ? typeof host !== "string" ||
            !host ||
            DNS.clean(host) !== host ||
            typeof selector !== "string" ||
            !/^([\w-]{1,63})?$/.test(selector)
          : typeof id !== "string" || !idPattern.test(id)
      )
        return fail(400);
      const job = await rpc(
        action.slice(4),
        {
          actor: user.id,
          team,
          ...(action === "dns:add" ? { host, selector } : { id }),
        },
        "iq_dns",
      );
      if (typeof job === "string") return json({ status: job });
      if (job?.lease) await sampleDNS(job);
      return json({ status: "saved" });
    }
    if (["decision", "publish", "reviewed"].includes(action)) {
      if (process.env.IQ_REVIEWS !== "enabled") return fail(503);
      if (!owner) return fail(403);
      const { steps, profile, decision, evidence, id } = req.body;
      if (
        action === "publish" &&
        (!Array.isArray(steps) ||
          steps.length > 12 ||
          steps.some(
            (x) =>
              typeof x?.subject !== "string" ||
              x.subject.length > 240 ||
              !Number.isFinite(Date.parse(x.due)),
          ))
      )
        return fail(400);
      if (
        action === "decision" &&
        (!/^[\w-]{1,50}$/.test(profile || "") ||
          typeof evidence !== "string" ||
          !evidence.trim() ||
          evidence.length > 120 ||
          !["confirmed", "withdrawn", "suppressed"].includes(decision))
      )
        return fail(400);
      if (action === "reviewed" && !idPattern.test(id)) return fail(400);
      await rpc(
        action,
        { actor: user.id, team, steps, profile, decision, evidence, id },
        "iq_review",
      );
      return json({ ok: true });
    }
    if (["tickets", "ticket", "updateTicket"].includes(action)) {
      if (team) return fail(403);
      const { id, page = 0, status, revision } = req.body;
      if (
        action !== "tickets" &&
        (typeof id !== "string" || !idPattern.test(id))
      )
        return fail(400);
      if (!Number.isSafeInteger(page) || page < 0 || page > 1000000)
        return fail(400);
      if (
        action === "updateTicket" &&
        (!Number.isSafeInteger(revision) ||
          !["Open", "In progress", "Resolved"].includes(status))
      )
        return fail(400);
      const result = await rpc(
        action,
        { actor: user.id, page, id, status, revision },
        "iq_ops",
      );
      if (result == null) return fail(403);
      if (result === false) return fail(409);
      return json({ result });
    }
    const modes = {
      brevo: cfg("brevo", "public")
        ? "public"
        : cfg("brevo", "private")
          ? "private"
          : null,
      hubspot: cfg("hubspot", "public") ? "public" : null,
    };
    if (action === "list")
      return json({
        ready: ready(),
        modes,
        owner,
        items: ready() ? await rpc("list", { actor: user.id, team }) : [],
      });
    if (!owner) return fail(403);
    if (provider !== "brevo" && provider !== "hubspot") return fail(400);
    if (!ready()) return fail(503);
    if (action === "disconnect")
      return json({ removed: await rpc("disconnect", ctx) });
    let access: string | undefined, linked: string | undefined;
    if (action === "start" || action === "finish") {
      const mode = modes[provider as keyof typeof modes];
      if (!mode) return fail(503);
      const context = binding({ ...ctx, owner: user.id, mode });
      const set = (value: string, age: number) =>
        res.setHeader(
          "Set-Cookie",
          cookie +
            "=" +
            value +
            "; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=" +
            age,
        );
      if (action === "start") {
        const flow = authorize(provider, mode);
        set(
          seal(
            JSON.stringify({
              state: flow.state,
              verifier: flow.verifier,
              exp: Date.now() + 300000,
            }),
            context,
            process.env.IQ_WORKER_KEY,
          ),
          300,
        );
        return json({ url: flow.url });
      }
      set("", 0);
      let proof;
      try {
        proof = JSON.parse(
          unseal(
            req.cookies?.[cookie] || "",
            context,
            process.env.IQ_WORKER_KEY,
          ),
        );
      } catch {
        return fail(403);
      }
      if (
        proof.exp < Date.now() ||
        proof.state !== state ||
        typeof code !== "string" ||
        !code ||
        code.length > 4096
      )
        return fail(403);
      const grant = await exchange(provider, mode, {
        code,
        verifier: proof.verifier,
      });
      linked = seal(grant.refresh, context);
      if (
        !(await rpc("connect", {
          ...ctx,
          mode,
          sealed: linked,
        }))
      )
        return fail(409);
      access = grant.access;
    } else if (action === "audience") {
      if (provider !== "hubspot" || req.body.consent !== true) return fail(403);
    } else if (action !== "refresh") return fail(400);
    const job = await rpc("manual", ctx);
    if (!job) return fail(409);
    if (action === "audience") {
      const audience = {};
      return (await syncOne(job, undefined, rpc, audience))
        ? json({ ok: true, audience })
        : fail(502);
    }
    return json({
      ok: await syncOne(job, job.sealed === linked ? access : undefined),
    });
  } catch (e) {
    return fail(e instanceof Error && e.message === "reauthorize" ? 403 : 502);
  }
}

const hlCookie = "__Host-iq-forms"
export async function formTotals(locationId:string, token:string, request=fetch,verify=false){
 const url=new URL('https://services.leadconnectorhq.com/forms/submissions')
 url.search=new URLSearchParams({locationId,page:"1",limit:"100"}).toString()
 const response=await request(url,{headers:{Authorization:"Bearer "+token,Version:"v4",Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(12000)})
 if(!response.ok) return {failure:response.status}
 const rows=(await response.json())?.submissions
 if(!Array.isArray(rows)||rows.length>100||rows.some(x=>!x||typeof x.id!=="string"||!x.id))throw Error("invalid report")
 const linked=rows.filter(x=>typeof x.contactId==="string"&&x.contactId.trim())
 const ids=Array.from(new Set<string>(linked.map(x=>x.contactId)))
 const sources={newsletter:0,search:0,social:0,other:0,unknown:0}
 for(const x of rows){
 const ev=x.others?.eventData
 let tag=x.utm_source||x.others?.utm_source||ev?.utmSource||ev?.utm_source
 if(!tag&&typeof ev?.page?.url==="string"){try{tag=new URL(ev.page.url).searchParams.get("utm_source")}catch{}}
 if(tag==='iq_newsletter')sources.newsletter++
 else if(tag==='iq_search')sources.search++
 else if(tag==='iq_social')sources.social++
 else if(tag)sources.other++
 else sources.unknown++
 }
 let verified=0,missing=0,unavailable=0
 if(verify){
 await Promise.all(ids.slice(0,5).map(async id=>{
 if(!/^[A-Za-z0-9_-]+$/.test(id)){unavailable++;return}
 try{
 const res=await request(new URL("https://services.leadconnectorhq.com/contacts/"+id),{headers:{Authorization:"Bearer "+token,Version:"v4",Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(6000)})
 if(res.status===404){missing++;return}
 if(res.ok){const {contact}=await res.json();if(contact?.id===id&&contact.locationId===locationId){verified++;return}}
 }catch{}
 unavailable++
 }))
 }
 return {total:rows.length,linked:linked.length,distinct:ids.length,checked:new Date().toISOString(),sources,...(verify?{verified,missing,unavailable,unchecked:Math.max(0,ids.length-5)}:{})}
}
const hlStore=(op:string,p:Data)=>rpc(op,p,"iq_highlevel")
export async function dailyHL(store=hlStore,request=fetch){
 const jobs:Data[]=await store("due",{})
 const outcomes=await Promise.allSettled(jobs.map(async job=>{
 const uid=job.owner_id
 const {locationId,secret}=JSON.parse(unseal(job.sealed,'hl-daily:'+uid))
 const report=await formTotals(locationId,secret,request,true)
 if("failure" in report)throw Error("request")
 await store("save",{uid,generation:job.generation,report})
 }))
 return {attempted:jobs.length,failed:outcomes.filter(x=>x.status==='rejected').length}
}
export async function formsPilot(req:any,res:any,uid:string,store=hlStore){
 const {operation,locationId,secret}=req.body
 const send=(status:number,x:Data)=>res.status(status).json(x)
 const cookie=(value:string,age:number)=>res.setHeader("Set-Cookie",hlCookie+"="+value+"; Path=/; Max-Age="+age+"; HttpOnly; SameSite=Strict; Secure")
 if(operation==="disconnect"){await store("disconnect",{uid});cookie("",0);return send(200,{connected:false})}
 const context="forms-v1:"+uid
 let credentials:Data|undefined
 try{
 const encrypted=(req.headers.cookie||'').split(/;\s*/).find((v:string)=>v.startsWith(hlCookie+"="))?.slice(hlCookie.length+1)
 if(encrypted) credentials=JSON.parse(unseal(encrypted,context))
 }catch{}
 const account=await store("get",{uid})
 const daily=(row:Data)=>send(200,{connected:true,daily:true,failed:row.failed,history:row.history,report:row.history?.[0],locationId:credentials?.locationId})
 if(account){
 credentials=JSON.parse(unseal(account.sealed,"hl-daily:"+uid))
 if(operation==="status"||operation==="enable")return daily(account)
 }
 if(operation==="status")return send(200,{connected:!!credentials,locationId:credentials?.locationId})
 if(operation==="connect"){
 if(credentials)return send(409,{error:"Disconnect this browser first."})
 if(typeof secret!=="string"||!/^pit-[a-zA-Z0-9_-]{16,256}$/.test(secret)||typeof locationId!=="string"||!/^[A-Za-z0-9]{10,40}$/.test(locationId))return send(400,{error:"Check your location ID and private integration token."})
 credentials={locationId,secret}
 }else if(!["enable","refresh"].includes(operation)||!credentials)return send(400,{error:"Connect HighLevel first."})
 try{
 const report=await formTotals(credentials.locationId,credentials.secret,fetch,!!account||operation==="enable")
 if("failure" in report)return send(422,{error:"HighLevel returned "+report.failure+". Check location, forms read access and token validity."})
 if(operation==="enable"){
 const row=await store("enable",{uid,sealed:seal(JSON.stringify(credentials),"hl-daily:"+uid),report})
 cookie("",0)
 return daily(row)
 }
 if(account)return daily(await store("save",{uid,generation:account.generation,report}))
 if(operation==="connect")cookie(seal(JSON.stringify(credentials),context),2592000)
 return send(200,{connected:true,locationId:credentials.locationId,report})
 }catch{return send(502,{error:"No valid HighLevel report received. Retry later."})}
}
