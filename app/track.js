/* Counts how the site is used. Sends an event name, a random visitor ID and, for one event, the time taken. Nothing else.
   Off for people who ask not to be tracked, for automated browsers, and for anyone who switches it off on the Usage page. */
const TRACK=(()=>{
const get=k=>{try{return localStorage.getItem(k)}catch{return null}},set=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}};
let id=get('iq-visitor'),queue=[],timer,once=new Set();
if(!id){id=(crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join(''));}
const blocked=()=>!API||get('iq-off')==='1'||navigator.webdriver||navigator.globalPrivacyControl||navigator.doNotTrack==='1';
function flush(){clearTimeout(timer);timer=null;if(!queue.length)return;const events=queue.splice(0,20);fetch(API+'/events',{method:'POST',keepalive:true,headers:{'Content-Type':'text/plain'},body:JSON.stringify({visitor:id,events})}).catch(()=>{})}
function log(name,o={}){if(blocked())return;if(o.once){if(once.has(name))return;once.add(name)}set('iq-visitor',id);queue.push({name,...(o.ms?{ms:Math.round(o.ms)}:{})});timer||=setTimeout(flush,1500)}
addEventListener('pagehide',flush);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});
return{log,off:()=>get('iq-off')==='1',setOff:v=>{set('iq-off',v?'1':null);if(v){queue=[];set('iq-visitor',null)}},blocked}})();
