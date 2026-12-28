import {useState,useEffect} from "react"
import type {Row} from "./logic"
import type {SupabaseClient} from "@supabase/supabase-js"
import {weekly} from "./pulse.js"

export type Call=(op:string,p:Row)=>Promise<any>
export function usePulse(db:SupabaseClient,owner:string,preview:boolean,rows:Row[]|null){
 const [history,set]=useState<Row[]>([]),[message,say]=useState(""),[tick,poll]=useState(0)
 const call:Call=async(op,p)=>{
 if(!owner||preview||(await db.auth.getSession()).data.session?.user.id!==owner)throw Error()
 const r=await db.rpc("iq_preferences",{op,p})
 if(r.error||r.data==null)throw Error()
 return r.data
 }
 useEffect(()=>{
 let active=true
 if(!preview&&owner&&rows)call("history",{}).then(x=>{if(active){set(x);say("")}}).catch(()=>{if(active)say("History unavailable. Refresh reports to retry.")})
 return ()=>{active=false}
 },[owner,preview,rows,tick])
 async function toggle(row:Row){
 if(row.enabled&&!confirm("Turn off hourly refresh and permanently erase this connection’s aggregate history? Daily reporting and saved work will continue."))return
 try{say("Updating…");await call(row.enabled?"disable":"enable",{source:row.source});poll(x=>x+1)}catch{say("Settings could not be updated.")}
 }
 return {history:rows?.length?history:[],call,toggle,message}
}
export function Vault({call,source,item,value,restore,label}:{call:Call,source:string,item:string,value:Row,restore:(b:Row)=>void,label:string}){
 const [saved,set]=useState<Row>(),[msg,tell]=useState(""),[busy,wait]=useState(false)
 useEffect(()=>{let ok=true;call("read",{source,item}).then(x=>{if(ok)set(x)}).catch(()=>{if(ok)tell("Could not load saved work.")});return ()=>{ok=false}},[source,item])
 async function save(){
 if(!saved||busy)return
 wait(true)
 const body={...value,saved:new Date().toISOString()}
 try{
 const r=await call("save",{source,item,revision:saved.revision,body})
 if(!r.revision){set(await call("read",{source,item}));tell("Another device saved a change. Review the latest copy before saving again.");return}
 set({revision:r.revision,body});tell("Saved across devices.")
 }catch{tell("Save failed. Check connection or shorten your entry.")}finally{wait(false)}
 }
 return <div className="iqVault">
 <button disabled={!saved||busy||value.text===""} onClick={save}>Save {label}</button>{" "}
 {saved?.body&&<><button onClick={()=>restore(saved.body)}>Load saved {label}</button><p>Last saved {new Date(saved.body.saved).toLocaleString()}</p></>}
 <span role="status">{msg}</span></div>
}
function SharedAI({source,provider,report,goal,call}:{source:string,provider:string,report:Row,goal:string,call:Call}){
 const [text,show]=useState(""),[busy,wait]=useState(false),[msg,tell]=useState("")
 const model=(window as any).LanguageModel
 const summary={provider,goal,asOf:report.day,...report.metrics}
 async function run(){
 let session
 wait(true);tell("Preparing analysis…")
 try{if(await model.availability()!=="available")throw Error()
 session=await model.create()
 const answer=await session.prompt("Give one observation and one measurable email experiment. This is a single snapshot, never claim trends or causation. Under 100 words. "+JSON.stringify(summary))
 show(report.day+" · "+answer);tell("")
 }catch{tell("Local model unavailable. Saved briefs are still readable.")}finally{session?.destroy();wait(false)}
 }
 return <details><summary>AI analysis across devices</summary>
 <p>Generate locally using only these values. Save the result separately to read it on other devices.</p>
 <p>{JSON.stringify(summary)}</p>
 {model?.availability?<button onClick={run} disabled={busy}>Analyze once on this device</button>:<p>This browser can read saved briefs but cannot generate locally.</p>}
 <p role="status">{msg}</p><p style={{whiteSpace:"pre-wrap"}}>{text}</p>
 <Vault source={source} call={call} item={"brief-"+report.monday} label="weekly brief" value={{text}} restore={b=>show(typeof b.text==="string"?b.text:"")}/>
 </details>
}
export function Pulse({pulse,goal,preview}:{pulse:ReturnType<typeof usePulse>,goal:string,preview:boolean}){
 const sample=["brevo","hubspot"].map((provider,i)=>({source:provider,provider,enabled:true,days:["2026-12-28","2026-12-21","2026-12-14"].map((day,j)=>({day,metrics:i?{contacts:12400-200*j,customers:2170,leads:3600}:{clicks:[461,590,512][j],delivered:10000}}))}))
 const sources:Row[]=preview?sample:pulse.history
 if(!sources.length&&!pulse.message)return null
 return <section className="iqCard"><small>{preview?"FICTIONAL EXAMPLE":"CONTINUOUS INTELLIGENCE"}</small><h2>Weekly growth report</h2>
 <p>Hourly sync keeps one aggregate snapshot per UTC day until disabled or disconnected. The latest snapshot each week is compared with exactly seven days earlier. These are rolling snapshots, not weekly totals.</p>
 <p role="status">{pulse.message}</p>
 {sources.map(r=>{
 const mail=r.provider==="brevo"
 const reports=weekly(r.provider,r.days),latest=reports[0]
 const format=(v:number|null)=>v==null?"Unavailable":v.toLocaleString("en-IN",{maximumFractionDigits:2})+(mail?"%":"")
 const advice=mail?"Test a single CTA change and compare clicks per delivery.":goal==="Improve retention"?"Review customer counts and confirm repeat orders before inferring retention.":"Check acquisition and lifecycle movements before changing your targeting."
 return <div className="iqSource" key={r.source}>
 <h3>{mail?"Brevo · Click rate":"HubSpot · Contacts"}</h3>
 {!preview&&<button onClick={()=>pulse.toggle(r)}>{r.enabled?"Disable hourly sync & erase history":"Enable hourly sync & history"}</button>}
 {r.enabled&&!latest&&<p>Waiting for the next successful sync. Use Sync now to start sooner.</p>}
 {latest&&<>
 <p><b>{latest.day} · {format(latest.value)}</b> · {latest.delta==null?"Waiting for a seven-day baseline":latest.delta.toFixed(mail?2:0)+(mail?" percentage points":" contacts")+" vs last week"}</p>
 {latest.alert&&<p role="status"><strong>Review this decline.</strong> {mail?"Click rate fell at least one percentage point with 100+ deliveries in both snapshots. Check the campaign mix.":"Contacts fell at least 10%. Check imports, exclusions and CRM changes."}</p>}
 <p>{advice}</p>
 <details><summary>Weekly history · {reports.length}</summary>{reports.map(x=><p key={x.day}>{x.day} · {format(x.value)} {x.alert?" · Decline flagged":""}</p>)}</details>
 {!preview&&<SharedAI key={latest.day+goal+JSON.stringify(latest.metrics)} call={pulse.call} source={r.source} provider={r.provider} report={latest} goal={goal}/>}
 </>}
 </div>
 })}
 </section>
}