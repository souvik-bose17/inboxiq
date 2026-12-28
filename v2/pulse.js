export function weekly(provider,days){
 const reports=[]
 for(const d of days){
 const week=new Date(d.day+'T00:00:00Z')
 week.setUTCDate(week.getUTCDate()-(week.getUTCDay()+6)%7)
 const monday=week.toISOString().slice(0,10)
 if(reports.at(-1)?.monday===monday)continue
 const m=d.metrics
 const value=provider==='brevo'?m.delivered>0&&Number.isFinite(m.clicks)?100*m.clicks/m.delivered:null:m.contacts
 const prior=days.find(x=>x.day===new Date(Date.parse(d.day)-604800000).toISOString().slice(0,10))?.metrics
 const baseline=provider==='brevo'?prior?.delivered>0&&Number.isFinite(prior.clicks)?100*prior.clicks/prior.delivered:null:prior?.contacts
 const delta=Number.isFinite(value)&&Number.isFinite(baseline)?value-baseline:null
 const alert=delta!=null&&(provider==='brevo'?m.delivered>=100&&prior.delivered>=100&&delta<=-1:baseline>0&&delta<=-0.1*baseline)
 reports.push({monday,day:d.day,value,delta,alert,metrics:m})
 }
 return reports
}
