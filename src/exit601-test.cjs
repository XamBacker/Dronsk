'use strict';
// Run the city with its actual graph. Vary when the player destroys the
// last armored defender, including the transfer and a partial withdrawal.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
const armor=c=>!c.friendly&&(c.kind===5||c.kind===7);
const light=c=>!c.friendly&&!armor(c);
for(const [bank,when] of [['south','transfer'],['north','ready'],['south','partial']]){
 let seed=(bank==='north'?1751:3502)+566;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const tr=DronTraffic.create(p,world,null,true);
 tr.wrecks=(p.blockade||[]).map(w=>({...w,y:world.floor(w.x,w.z)}));
 let ready=false,scene=false,t=0;
 const orders=new Map(),departures=new Map(),events=[];
 const r=AssaultRoads.create(p,world,null,tr,{bank,onEvent(k){events.push(k)},
  onMove(k,c,clock,d){
   if(k==='ready'&&d.line===2)ready=true;
   if(k==='withdraw'){
    assert(r.phase===2&&light(c)&&!orders.has(c));
    orders.set(c,clock)
   }
   if(k==='gone'){
    assert(orders.has(c)&&!departures.has(c));
    assert(c.action==='exit'&&c.phase>=c.route.total-.01);
    assert(Math.min(c.x,c.z,p.size-c.x,p.size-c.z)<0);
    departures.set(c,clock)
   }
  }});
 function wait(until){
  while(!until()&&!r.done&&!r.failed&&t<1300){
   r.step(.08);t+=.08;
   if(!scene&&r.phase===1)scene=r.secureBank()
  }
  assert(until()&&!r.failed,when+' stalled at '+t)
 }
 wait(()=>r.phase===2);
 const initial=r.cars.filter(light);
 assert(initial.length>2&&!orders.size);
 if(when==='transfer')assert(!ready);
 else wait(()=>ready);
 if(when==='partial'){
  wait(()=>orders.size===2);
  const [a,b]=orders.values();assert(Math.abs(b-a-12)<.001)
 }
 const heavy=r.cars.filter(armor),last=heavy.find(c=>c.kind===(when==='ready'?5:7));
 assert(last);
 for(const c of heavy)if(c!==last)assert(r.kill(c));
 const issued=orders.size;
 r.step(0);assert.equal(orders.size,issued,'surviving armor must preserve cadence');
 const positions=new Map(r.cars.filter(light).map(c=>[c,[c.x,c.z,c.route]]));
 assert(r.kill(last));r.step(0);
 assert.equal(orders.size,initial.length);
 assert.equal(new Set([...orders.values()].slice(issued)).size,1);
 assert(Math.abs([...orders.values()].at(-1)-t)<1e-5);
 for(const [c,[x,z,route]] of positions){
  assert(tr.cars.includes(c)&&c.action==='exit'&&c.x===x&&c.z===z);
  if(orders.get(c)<t-.01)assert.equal(c.route,route)
 }
 assert(!r.done&&!tr.cars.some(armor));
 wait(()=>r.done);
 assert.equal(departures.size,initial.length);
 assert.equal(events.filter(k=>k==='retreat').length,1);assert(!events.includes('guard'));
 assert(!r.cars.some(c=>!c.friendly));
 assert(r.escapeRoad().departures.every(c=>light(c)));
 console.log(bank,when,'exited',departures.size,'last exit',t.toFixed(2))
}
