'use strict';
// All prices in cents. All timestamps are instants, displayed in Galway time.
const Homeward=(()=>{
const airports={
 DUB:{drive:155,coach:180,road:2950,bus:1700,park:1300,fee:0},
 NOC:{drive:90,coach:110,road:1450,bus:1400,park:800,fee:1000}
};
const defaults={bags:1,pet:3200,delay:0,leave:1,budget:90000,parking:100,policy:'any',early:false,protect:false};
const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Dublin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const day=86400000, minute=60000;
function local(ms){
 const p=Object.fromEntries(fmt.formatToParts(ms).map(x=>[x.type,x.value]));
 const date=p.year+'-'+p.month+'-'+p.day;
 return {date,day:Date.parse(date)/day,clock:60*Number(p.hour)+Number(p.minute),
  display:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(date).getUTCDay()]+' '+p.day+' '+p.hour+':'+p.minute};
}
function work(a,b){
 let days=0;
 for(let i=a.day;i<=b.day;i++){
  const d=new Date(i*day);
  if([0,6].includes(d.getUTCDay())||d.toISOString().slice(0,10)==='2027-10-25')continue;
  if((i>a.day||a.clock<1020)&&(i<b.day||b.clock>540))days++;
 }
 return days;
}
function check(v){if(!v)throw Error('Invalid fictional itinerary or preference')}
function integer(n,limit=1e7){check(Number.isSafeInteger(n)&&n>=0&&n<=limit)}
function valid(q){
 check(typeof q.id==='string'&&typeof q.place==='string'&&/^[a-z]{2,12}$/.test(q.id)&&/^[A-Za-z ]{2,24}$/.test(q.place));
 check(Object.hasOwn(airports,q.out)&&Object.hasOwn(airports,q.back));
 for(const k of ['takeoff','landing','last']){
  const t=q[k];check(typeof t==='string'&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString().replace(':00.000Z','Z')===t);
 }
 const span=Date.parse(q.landing)-Date.parse(q.takeoff);
 check(span>0&&span<=30*day);
 for(const k of ['fare','bag','stay','local','food'])integer(q[k]);
 if(q.gap!==undefined||q.minimum!==undefined){integer(q.gap);integer(q.minimum)}
}
function plan(q,p,mode){
 const a=airports[q.out],b=airports[q.back],car=mode==='drive',split=q.out!==q.back;
 const outbound=Date.parse(q.takeoff),land=Date.parse(q.landing)+p.delay*minute;
 const start=outbound-(120+a[mode])*minute,ready=land+40*minute;
 const last=Date.parse(q.last),slack=(last-ready)/minute;
 // A booked private transfer to the original car park is available in the synthetic world.
 const recover=car&&split,atCar=ready+(recover?165:0)*minute;
 const end=car?atCar+a.drive*minute:last+b.coach*minute;
 const depart=local(start),home=local(end),arrive=local(land);
 const missed=!car&&slack<0;
 const nights=home.day-depart.day,leave=missed?null:work(depart,home);
 const periods=Math.ceil((atCar-(outbound-120*minute))/day);
 const costs={'Flights for two':2*q.fare,'Bags':p.bags*q.bag,'Knock departure':2*a.fee,
  'Road or coaches':car?2*a.road:2*(a.bus+b.bus),'Car retrieval':recover?14800:0,
  'Parking':car?Math.round(periods*a.park*p.parking/100):0,'Airport transfers abroad':q.local,
  'Accommodation':q.stay,'Meals':q.food,'Pet care':nights*p.pet};
 const total=Object.values(costs).reduce((x,y)=>x+y,0);
 const reason=q.gap<q.minimum?'Connection '+q.gap+' min · needs '+q.minimum:
  missed?'Last coach missed by '+(-slack)+' min':
  p.early&&home.day>local(Date.parse(q.landing)).day?'Home after return day':
  leave>p.leave?'Needs '+leave+' leave day(s) per person':
  total>p.budget?money(total-p.budget)+' over budget':'';
 return {id:q.id,place:q.place,route:q.out+' → '+q.back,mode,reason,
  land:arrive.display,depart:depart.display,home:missed?null:home.display,
  overnight:!missed&&home.day>arrive.day,ready:local(ready).display,coach:local(last).display,slack,
  leave:missed?null:leave,nights:missed?null:nights,recover,periods:car?periods:0,
  end:missed?null:end,costs:missed?null:costs,total:missed?null:total,flights:q.fare*2};
}
function money(n){return '€'+(n/100).toFixed(n%100?2:0)}
function assess(quotes,options={}){
 const p={...defaults,...options};
 check(typeof p.early==='boolean');check(typeof p.protect==='boolean');integer(p.bags,4);integer(p.pet);integer(p.leave,30);integer(p.delay,1440);integer(p.budget);integer(p.parking,500);
 check(['any','coach','drive'].includes(p.policy));
 check(Array.isArray(quotes)&&quotes.length>0&&quotes.length<=40&&new Set(quotes.map(q=>q.id)).size===quotes.length);
 const routes=quotes.map(q=>{
  valid(q);
  const variants=['coach','drive'].filter(m=>p.policy==='any'||m===p.policy).map(m=>{
   const candidate=plan(q,p,m);
   if(p.protect&&!candidate.reason){
    // Keep the booked route and ground mode. A different flight cannot rescue a missed bus.
    const stress=plan(q,{...p,delay:p.delay+40},m);
    candidate.stress={home:stress.home,total:stress.total,reason:stress.reason,nights:stress.nights};
    if(stress.reason)candidate.reason='With 40 more minutes · '+stress.reason;
   }
   return candidate;
  });
  variants.sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||(a.total??Infinity)-(b.total??Infinity)||a.end-b.end);
  return {best:variants[0],other:variants[1]};
 }).sort((a,b)=>Number(!!a.best.reason)-Number(!!b.best.reason)||(a.best.total??Infinity)-(b.best.total??Infinity)||a.best.end-b.best.end);
 const viable=routes.filter(r=>!r.best.reason),winner=viable[0]?.best||null;
 const saving=viable.length>1?viable[1].best.total-winner.total:null;
 return {routes,winner,saving};
}
// Search a small space of counterfactuals without silently relaxing hard constraints.
function advise(quotes,options={}){
 const p={...defaults,...options};
 const {winner:w}=assess(quotes,p);
 if(!w){
  const switches=[
   ['Changing to the cheapest ground option',{policy:'any'}],
   ['Leaving one bag at home',{bags:p.bags-1}],
   ['Allowing a later return',{early:false}],
   ['Adding a leave day each',{leave:p.leave+1}],
   ['Raising the budget',{budget:10000000}]
  ];
  for(const [action,delta] of switches){
   if(delta.bags<0||delta.leave>30)continue;
   const candidate=assess(quotes,{...p,...delta}).winner;
   if(candidate)return action+' would make '+candidate.place+' ('+candidate.route+') possible at '+money(candidate.total)+'. No changes applied.';
  }
  return 'No single change works. Check the transfer times and look for another quote.';
 }
 if(p.protect){
  const s=w.stress;
  return 'Same flight and '+(w.mode==='drive'?'car':'coach')+' with 40 more minutes of delay · home '+s.home+' · '+s.nights+' nights of care · '+money(s.total)+' for two.';
 }
 if(p.delay>1400)return 'Delay beyond the 24-hour test range. Recheck the return journey.';
 const late=assess(quotes,{...p,delay:Math.min(1440,p.delay+40)}).winner;
 const shift='Another 40 min of delay';
 if(!late)return shift+' leaves no feasible trip. Arrange a backup before booking.';
 if(late.id!==w.id||late.mode!==w.mode)return shift+' changes the pre-booking pick to '+late.place+' ('+late.route+', '+late.mode+') at '+money(late.total)+'.';
 if(late.total!==w.total)return shift+' changes your total to '+money(late.total)+'. Check parking and sitter cover.';
 return 'With another 40 min of delay, the same plan still wins. Expect to get home '+late.home+'.';
}
return {assess,advise,local,money,defaults};
})();
if(typeof module!=='undefined')module.exports=Homeward;
