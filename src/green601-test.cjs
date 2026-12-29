'use strict';
// Run full assaults including the removal of reserve defenders, live traffic,
// and the last tank being the final target before the observer shot.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
const armor=c=>c.kind===5||c.kind===7;
const enemy=c=>!c.friendly&&armor(c),ally=c=>c.friendly&&armor(c);
for(const scenario of ['final','transfer','evacuation']){
 const bank=scenario==='transfer'?'south':'north';
 let seed=(bank==='south'?3502:1751)+566;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const tr=DronTraffic.create(p,world,null,true);
 tr.wrecks=(p.blockade||[]).map(w=>({...w,y:world.floor(w.x,w.z)}));
 const queued=[],fired=[],escaped=[],deck=[];
 const r=AssaultRoads.create(p,world,null,tr,{bank,
  onMove(k,c,t,d){
   if(k==='gone'&&enemy(c))escaped.push(c);
   if(k==='signal'&&d.color==='green'&&!d.salute){assert(d.bridge>=0);deck.push(d)}
   if(!d.salute)return;
   assert(ally(c)&&d.color==='green'&&d.bridge===-1);
   if(k==='signalQueued')queued.push({c,t,...d});
   if(k==='signal'){
    assert(c.x===d.x&&c.z===d.z,'must launch from the live hull');
    fired.push({c,t:t-d.delay,id:d.salute})
   }
  }});
 function wait(until){
  for(let n=0;n<1500&&!r.done&&!r.failed&&!until();n++)r.step(1);
  assert(until()&&!r.failed,scenario+' stalled at '+r.phase)
 }
 function clear(){
  for(const c of r.cars.slice())if(!c.friendly)assert(r.kill(c));
  r.step(0)
 }
 if(scenario==='final'){
  for(let line=0;line<2;line++){
   clear();wait(()=>r.phase===line+1);
   assert.deepEqual(r.cars.filter(enemy).map(c=>c.kind).sort(),[5,7]);
   assert(!queued.length,'reserves still available')
  }
  wait(()=>r.secured&&r.cars.filter(ally).some(c=>c.wave===3))
 }else{
  wait(()=>r.phase===1);r.secureBank();wait(()=>r.phase===2);
  assert(!queued.length)
 }
 if(scenario==='evacuation'){
  wait(()=>escaped.length>0);
  assert(r.cars.some(enemy));
  clear();wait(()=>r.done);
  r.endingSignals(11,[]);
  assert(!fired.length&&!queued.length,'escape must not count as a kill');
  console.log('No false salute after evacuation');continue
 }
 const defenders=r.cars.filter(enemy),last=defenders.pop();
 for(const c of defenders)assert(r.kill(c));
 r.step(0);assert(!queued.length);
 const roster=r.cars.filter(ally);
 assert(roster.length>2);
 assert(r.kill(last));assert(!r.kill(last));r.step(0);
 assert.deepEqual(new Set(queued.map(q=>q.c)),new Set(roster));
 assert.equal(queued.length,roster.length);
 const start=queued[0].t;
 if(scenario==='final'){
  assert(r.done&&!fired.length);
  const frame=t=>{const out=[];r.endingSignals(t,out);return out};
  assert(!frame(.99).length);
  assert.equal(frame(1.05).filter(v=>v.plume==='signalGreen').length,1);
  assert.deepEqual(frame(1.05),frame(1.05),'stereo rendering must not advance the sequence');
  assert.equal(frame(9.2).filter(v=>v.plume==='signalGreen').length,roster.length);
  assert(!frame(19).length)
 }else{
  assert(!r.done&&r.cars.some(c=>!c.friendly));
  for(let n=0;n<65;n++)r.step(.173);
  assert(deck.length,'crossing effects remain independent');
  wait(()=>r.done)
 }
 assert.equal(fired.length,roster.length);
 for(let i=0;i<roster.length;i++){
  const q=fired[i];
  assert(q.c===roster[i]&&q.id===i+1);
  assert(Math.abs(q.t-start-i-1)<1e-6,'one second from previous launch')
 }
 console.log(scenario,roster.length,'allied launches at 1 s intervals')
}
