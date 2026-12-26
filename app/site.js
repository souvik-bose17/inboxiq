/* InboxIQ settings for the tour and chat in helper.js. Loaded before the page changes the address. */
const SITE=(()=>{const top=()=>IQ.ranked(APP.data().campaigns)[0]?.c||APP.data().campaigns[0];
return{id:'inboxiq',name:'InboxIQ',accent:'#ffcf33',accentText:'#24101e',head:'#4b1a43',land:location.hash.slice(1),front:['','campaigns'],
top:()=>document.querySelector('.top').getBoundingClientRect().bottom,
open:h=>{if(location.hash.slice(1)===h)APP.route();else location.hash=h},
hi:{title:'Welcome to InboxIQ',what:'It looks at your email campaigns, tells you which one to fix first and why, and helps you rewrite it.',why:'Email tools show plenty of numbers but rarely say what to do next. You’ll start with sample campaigns from a made-up tea shop.',own:'Use my own campaign file',go:()=>APP.importer()},
tour:[
 {at:'.kpis',h:'How things are going',p:'These totals are added up from the campaigns below. The small print shows how each one is worked out.',before:()=>APP.go('campaigns')},
 {at:'.pick',h:'Fix this first',p:'InboxIQ compares every campaign with your usual numbers and puts the biggest gap at the top.',before:()=>APP.go('campaigns')},
 {at:'#rows',h:'Your campaigns',p:'They’re listed like an inbox. The note on the right says what each one needs. Next opens the first one.',before:()=>APP.go('campaigns')},
 {at:'.steps',h:'Where people dropped off',p:'Each bar compares one step with your usual rate, marked by the line. A short bar is the weak step.',before:()=>APP.go('c/'+top().id)},
 {at:'.todo',h:'What to do about it',p:'You get the reason, the next steps and what the numbers can’t tell you.',before:()=>APP.go('c/'+top().id)},
 {at:'#brief',h:'Improve the email',p:'The form is filled in from the campaign. Change anything you like, then ask for suggestions. This part uses a real AI model.',before:()=>APP.go('improve/'+top().id)},
 {at:'#dform',h:'Check a domain',p:'Type a domain to read its public email records. This works for any real domain.',before:()=>APP.go('domain')},
 {at:'#ustats',h:'Real usage numbers',p:'This page counts what visitors actually do here. Nothing on it is made up, even when the numbers are small.',before:()=>APP.go('usage')},
 {at:'#hp-chat',dock:true,h:'Stuck? Ask here',p:'Ask which campaign to fix or what a number means.'}],
tourEnd:()=>{},
done:{title:'That’s the whole workflow',text:'You can take the tour again from the Tour button at the bottom of the page.',b:[['Try the first campaign',()=>APP.go('c/'+top().id)],['Use my own campaign file',()=>APP.importer()],['Read the case study',()=>APP.go('study')]]}}})();
