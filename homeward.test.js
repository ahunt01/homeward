'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {assess,local}=require('./engine');
const {preview}=require('./agent');
const {fromBox,patch}=require('./box');
const q=require('./quotes.json'),e=require('./box-update.json');
const one=(i,p)=>assess([q[i]],p).routes[0].best;
test('two adults including parking, transfers and four midnights',()=>{
 const {winner:w,saving}=assess(q);
 assert.equal(w.total,2*8800+3800+5900+5200+3400+22500+10800+4*3200);
 assert.equal(w.home,'Tue 26 02:10');assert.equal(w.overnight,true);
 assert.equal(w.leave,0);assert.equal(saving,1100);
});
test('earlier return changes winner, fee charged twice on departure',()=>{
 const w=assess(q,{early:true}).winner;
 assert.equal(w.id,'hill');assert.equal(w.costs['Knock departure'],2000);
 assert.equal(w.total,83100);assert.equal(w.nights,3);
 assert.equal((one(0).end-w.end)/60000,350);
});
test('Knock on arrival incurs no departure fee',()=>{
 const [x]=q;const w=assess([{...x,back:'NOC'}],{policy:'drive',budget:150000}).winner;
 assert.equal(w.costs['Knock departure'],0);assert.equal(w.recover,true);
});
test('mixed airports, drive requires recovery and coach avoids it',()=>{
 const {best,other}=assess([q[2]]).routes[0];
 assert.equal(best.mode,'coach');assert.equal(best.costs['Car retrieval'],0);
 assert.equal(other.costs['Car retrieval'],14800);assert.equal(other.total,99100);
 assert.equal(other.home,'Mon 25 23:55');
});
test('last coach missed after clearance, no false cheap total',()=>{
 const b=one(0,{policy:'coach'});assert.equal(b.slack,-15);assert.equal(b.total,null);
 assert.equal(b.home,null);assert.equal(b.nights,null);
});
test('25 minutes spare, one more minute misses',()=>{
 assert.equal(one(1,{policy:'coach',delay:25}).reason,'');
 assert.match(one(1,{policy:'coach',delay:26}).reason,/missed by 1 min/);
 assert.equal(assess(q,{policy:'coach',delay:40}).winner.place,'Paris');
});
test('excludes impossible connection even when cheapest',()=>{
 const b=one(3);assert.equal(b.total,67800);assert.match(b.reason,/35 min/);
 assert.equal(assess([q[3]]).winner,null);
});
test('weekday absence and bank holiday',()=>{
 const fixed={...q[3],gap:75};
 assert.equal(assess([fixed]).winner.leave,1);
 assert.equal(assess([fixed],{leave:0}).winner,null);
 assert.equal(assess(q,{leave:0}).winner.leave,0);
});
test('after-midnight delay still fails scheduled-day limit',()=>{
 assert.equal(assess([q[0]],{delay:90,early:true}).winner,null);
});
test('parking rounded up after 72h boundary',()=>{
 assert.equal(one(1,{policy:'drive',delay:25}).periods,3);
 assert.equal(one(1,{policy:'drive',delay:26}).periods,4);
});
test('variable bag and care prices re-rank trips',()=>{
 assert.equal(one(0,{bags:0}).total,78200);
 assert.equal(assess(q,{pet:4800}).winner.id,'hill');
 assert.equal(assess(q,{budget:81999}).winner,null);
 assert.equal(assess(q,{budget:82000}).winner.id,'bay');
});
test('negative, malformed and fractional cents rejected',()=>{
 for(const bad of [{bags:-1},{delay:NaN},{budget:1.5}])assert.throws(()=>assess(q,bad));
 for(const bad of [{fare:-1},{out:'AAA'},{last:'2027-02-31T12:15Z'},{place:'<script>'}])
 assert.throws(()=>assess([{...q[0],...bad}]));
});
test('Dublin clocks repeat at DST change, instants are distinct',()=>{
 assert.equal(local(Date.parse('2027-10-31T00:05Z')).display,local(Date.parse('2027-10-31T01:05Z')).display);
});
const file='67890',mock=()=>({match:'connected',connector:{gateway_base_url:'http://sprite.internal/v1/gateway/sample/box'}});
test('simulated Box GET is read only, updates winner and preserves original',async()=>{
 const rows=await fromBox(q,file,mock,async(url,options)=>{
 assert.equal(url,'http://sprite.internal/v1/gateway/sample/box/2.0/files/67890?fields=id,description');
 assert.equal(options.method,'GET');assert.equal(options.headers,undefined);assert.equal(options.redirect,'error');
 return Response.json({id:file,description:JSON.stringify(e)});
 });
 assert.equal(assess(rows).winner.total,78700);assert.equal(assess(rows).saving,3300);
 assert.equal(q[1].fare,13400);
});
test('no account approval, gateway override, or bad file ID',async()=>{
 let touched=false;const never=()=>{touched=true};
 await assert.rejects(fromBox(q,file,()=>({match:'restricted'}),never));
 await assert.rejects(fromBox(q,'../other',mock,never));
 await assert.rejects(fromBox(q,file,()=>({match:'connected',connector:{gateway_base_url:'https://example.org/'}}),never));
 assert.equal(touched,false);
});
test('Box failures and bad quotes fail closed',async()=>{
 for(const fares of [{hill:-1},{hill:'2000'},{wrong:1},{hill:1.2},{}])assert.throws(()=>patch(q,{...e,fares}));
 for(const f of [new Response(null,{status:403}),Response.json({id:'8',description:JSON.stringify(e)}),
 Response.json({id:file,description:'not JSON'})])await assert.rejects(fromBox(q,file,mock,async()=>f));
});
test('interactive report logic, including a budget with no feasible result',()=>{
 const html=preview(q,'Offline sample'),fields={};
 const el=id=>fields[id]??={value:'',validity:{valid:true},getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v}};
 const document={getElementById:el,querySelectorAll:()=>[]};
 require('node:vm').runInNewContext(html.split('<script>')[1].split('</script>')[0],{document});
 el('reset').onclick();assert.match(el('decision').textContent,/Dublin.*820/);
 el('early').onclick();assert.match(el('decision').textContent,/Knock.*831/);
 el('update').onclick();assert.match(el('decision').textContent,/787/);
 el('budget').value='100';el('early').onclick();assert.match(el('decision').textContent,/Hold off/);
});
test('agent proposes a change and leaves preferences untouched',()=>{
 const {advise}=require('./engine'),p={budget:80000};
 assert.match(advise(q,p),/Leaving one bag/);assert.equal(assess(q,p).winner,null);
 assert.match(advise(q,{policy:'coach'}),/Paris/);
 assert.match(advise([q[3]]),/No single change/);
});
test('delay protection keeps the selected route and transport feasible in both cases',()=>{
 const p={policy:'coach',protect:true};
 const {winner,routes}=assess(q,p);
 assert.equal(winner.id,'loop');
 assert.equal(winner.stress.total,87600);
 assert.match(routes.find(r=>r.best.id==='hill').best.reason,/missed by 15/);
 assert.equal(assess([q[1]],p).winner,null);
 assert.equal(assess(q,{...p,early:true}).winner,null);
 assert.equal(assess(q,{...p,delay:121}).winner,null);
 assert.equal(assess(q,{...p,delay:120}).winner.id,'loop');
 assert.throws(()=>assess(q,{protect:'yes'}));
});
test('a late parking charge can break a budget without missing the flight',()=>{
 const p={protect:true,policy:'drive',early:true};
 assert.equal(assess(q,{...p,budget:83899}).winner,null);
 const w=assess(q,{...p,budget:83900}).winner;
 assert.equal(w.total,83100);assert.equal(w.stress.total,83900);
 assert.match(require('./engine').advise(q,p),/21:00.*839/);
});
test('protection detects extra sitter night and scheduled midnight cutoff',()=>{
 const p={policy:'drive',protect:true,budget:110000};
 const w=assess([q[2]],p).winner;
 assert.equal(w.nights,3);assert.equal(w.stress.nights,4);
 assert.equal(w.stress.total-w.total,3200);
 assert.equal(assess([q[2]],{...p,early:true}).winner,null);
});
function controls(rows,source){
 const fields={};
 const el=id=>fields[id]??={value:'',validity:{valid:true},getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v}};
 const html=preview(rows,source);
 require('node:vm').runInNewContext(html.split('<script>')[1].split('</script>')[0],
  {document:{getElementById:el,querySelectorAll:()=>[]}});
 el('reset').onclick();return el;
}
test('fare comparison uses identical constraints, including newly attainable trips',()=>{
 const el=controls(q,'Offline sample');
 assert.equal(el('changed').hidden,true);
 el('update').onclick();assert.match(el('changed').textContent,/134.*112.*820.*787.*33 less/);
 el('early').onclick();assert.match(el('changed').textContent,/831.*787.*44 less/);
 el('budget').value='800';el('protect').onclick();
 assert.match(el('changed').textContent,/no trip fits.*787/);
 el('budget').value='';el('protect').onclick();assert.equal(el('changed').hidden,true);
 el('reset').onclick();assert.equal(el('changed').hidden,true);
 el('policy').value='coach';el('protect').onclick();
 assert.match(el('decision').textContent,/Paris.*876/);
 el('reset').onclick();assert.match(el('decision').textContent,/Dublin.*820/);
});
test('imported quote cannot silently be overridden by the example',()=>{
 const el=controls(patch(q,{...e,fares:{hill:14700}}),'Simulated update');
 assert.equal(el('update').hidden,true);el('update').onclick();
 assert.match(el('changed').textContent,/147.*Same best total/);
 el('early').onclick();assert.match(el('changed').textContent,/831.*857.*26 more/);
 assert.match(controls(q,'Simulated update')('changed').textContent,/no fare changes/);
});
test('ambiguous accounts stop before fetch and excessive metadata is refused',async()=>{
 let calls=0;
 const get=async()=>{calls++;return Response.json({id:file,description:JSON.stringify(e),other:'x'.repeat(17000)})};
 await assert.rejects(fromBox(q,file,()=>({...mock(),candidates:[{},{}]}),get),/Ambiguous/);
 assert.equal(calls,0);
 await assert.rejects(fromBox(q,file,mock,get),/size/);
 assert.equal(calls,1);
});
test('GitHub connector reads only the known quote file via the internal gateway',async()=>{
 const {fromGitHub}=require('./box');
 const value=Buffer.from(JSON.stringify(e));
 const data={path:'box-update.json',type:'file',content:value.toString('base64')+'\n',size:value.length,encoding:'base64'};
 const find=provider=>{assert.equal(provider,'api.github.com');return {match:'connected',connector:{gateway_base_url:'http://sprite.internal/v1/gateway/demo/github'}}};
 let calls=0;
 const changed=await fromGitHub(q,'sample/homeward',find,async(url,options)=>{
  calls++;assert.equal(url,'http://sprite.internal/v1/gateway/demo/github/repos/sample/homeward/contents/box-update.json');
  assert.equal(options.redirect,'error');assert.equal(options.method,'GET');assert.equal(options.headers,undefined);
  return Response.json(data);
 });
 assert.equal(calls,1);assert.equal(assess(changed).winner.total,78700);
 for(const wrong of [{type:'symlink'},{path:'other.json'},{encoding:'plain'},{size:2},{content:'%'}]){
  await assert.rejects(fromGitHub(q,'sample/homeward',find,async()=>Response.json({...data,...wrong})));
 }
 for(const bad of ['sample/other','example/homeward?bad','../homeward',undefined]){
  await assert.rejects(fromGitHub(q,bad,()=>{calls++}));
 }
 assert.equal(calls,1);
});
