'use strict';
// node assault56-test.cjs — exercise the actual final sortie and its draw list.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
const bridges=AssaultRoads.crossingSites(p);
assert.deepEqual(bridges.map(e=>[e.x,e.z]),[p.dam,...p.bridges,p.ford]);
const tested=new Set(),crossed=new Set(),rising=new Set();
const distance=(a,e)=>Math.hypot(a.x-e.x,a.z-e.z);
for(const bank of ['north','south']){
 let seed=bank==='north'?1751:3502;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const tr=DronTraffic.create(p,world,null,true);
 tr.wrecks=(p.blockade||[]).map(w=>({...w,y:world.floor(w.x,w.z)}));
 const shots=[],signals=[],kills=[],green=new Set(),passes=new Set(),last=new Map(),rolls=[],requested=new Map();
 let t=0,lastFX=-Infinity,expired=false;
 const r=AssaultRoads.create(p,world,null,tr,{bank,
  rng(){
   const roll=Math.random();
   rolls.push(roll);if(rolls.length>3)rolls.shift();
   return roll
  },
  onFire(a,b,hit){
   assert(a.friendly!==b.friendly&&[5,7].includes(a.kind));
   assert(a.age-(last.get(a)??-Infinity)>1,'cosmetic round triggered a second shot');
   // A miss consumes two additional draws for direction and displacement.
   assert.equal(hit,rolls.at(hit?-1:-3)<.1,'burst changed the ten percent damage roll');
   last.set(a,a.age);
   shots.push({a,b,hit,at:a.age,rounds:new Map(),bounces:new Set()})
  },
  onKill(c,shooter){
   const hit=shots.find(q=>q.a===shooter&&q.b===c&&q.hit&&!q.killed&&t-q.at<.55);
   assert(hit,'a ricochet or miss caused damage');
   hit.killed=true;kills.push(c);
   tr.wrecks.push({x:c.x,y:c.y,z:c.z,yaw:c.yaw,kind:c.kind,edgeId:c.edgeId})
  },
  onMove(type,c,at,d){
   if(type==='repeat'||type==='signalQueued')lastFX=at;
   if(type==='signalQueued'&&d.color==='green'){
    const deck=bridges.find(e=>e.id===d.bridge);
    assert(c.friendly&&deck&&distance(c,deck)<9);
    requested.set(c.id+'/'+d.bridge,at)
   }
   if(type!=='signal')return;
   lastFX=at;
   if(d.color==='green'){
    const edge=bridges.find(e=>e.id===d.bridge),key=c.id+'/'+d.bridge;
    assert(c.friendly&&edge&&distance(d,edge)<.01,'green outside an allied crossing');
    assert(!green.has(key),'repeated green flare during crossing '+key);
    assert(Math.abs(at-d.delay-requested.get(key)-1)<1e-6);green.add(key);crossed.add(d.bridge)
   }else{
    assert.equal(d.color,c.friendly?'white':'red');
    assert.equal(d.bridge,-1);
    signals.push([c.id,at-d.delay])
   }
  }
 });
 while(t<240&&!r.failed&&!r.done){
  // Sample the burst at 50 Hz. Once both classes have fought, clear the
  // first defence as a player would, so the real columns can cross early.
  const dt=t<110?.02:.08;
  if(t>120&&r.phase===0)for(const c of r.cars.slice())if(!c.friendly)r.kill(c);
  r.step(dt);t+=dt;
  if(r.phase>0)for(const c of [...r.cars,r.pickup])if(c.friendly){
   const e=bridges.find(e=>e.id===c.edgeId);
   if(e&&distance(c,e)<7)passes.add(c.id+'/'+e.id)
  }
  const items=[],lights=[];
  r.draw(items,lights,null,null);
  if(lastFX>0&&t-lastFX>9.6){
   assert.equal(items.length+lights.length,0,'stale effect after a quiet interval');
   expired=true
  }
  const shot=shots.at(-1);
  for(const q of items){
   if(/^signal(Red|White|Green)$/.test(q.plume)&&!q.tail&&q.y>world.floor(q.x,q.z)+5)rising.add(q.plume);
   if(q.plume!=='motor'||q.repeat)continue;
   assert(Number.isInteger(q.round)&&q.round>=0&&q.round<4);
   if(q.ricochet){
    assert(q.scale>0&&q.scale<1.02);
    shot.bounces.add(q.round)
   }else{
    assert(Math.abs(q.scale-1.02)<1e-6);
    const length=Math.hypot(q.dx,q.dz);
    assert(length>0&&length<=7.001);
    if(!shot.rounds.has(q.round))shot.rounds.set(q.round,t-shot.at)
   }
  }
 }
 assert(!r.failed&&expired);
 const due=shots.filter(q=>q.at+1<=t+1e-7);
 assert.equal(signals.length,due.length,'one delayed flare per fire event');
 for(const [id,at] of signals)assert(due.some(q=>q.a.id===id&&Math.abs(q.at+1-at)<1e-6),'delay must be one second');
 assert.deepEqual(new Set(requested.keys()),passes,'expected one green flare per allied crossing, including the pickup');
 assert.deepEqual(green,new Set([...requested].filter(([,at])=>at+1<=t+1e-7).map(([k])=>k)));
 // Only compare exact visual counts when no other volley shares the frame.
 for(const [i,q] of shots.entries()){
  if(q.at>109||q.at-(shots[i-1]?.at??-Infinity)<1.25||(shots[i+1]?.at??Infinity)-q.at<1)continue;
  const order=q.a.kind===5?[0,1,2,3]:[0];
  assert.deepEqual([...q.rounds.keys()],order);
  assert.deepEqual(q.bounces,new Set(order),'every tracer should visibly ricochet');
  for(const [round,delay] of q.rounds)assert(Math.abs(delay-round*.1)<.021,'incorrect burst timing');
  tested.add(q.a.kind)
 }
 console.log(bank,{shots:shots.length,kills:kills.length,green:green.size,passes:passes.size})
}
assert.deepEqual(tested,new Set([5,7]));
assert.deepEqual(rising,new Set(['signalRed','signalWhite','signalGreen']));
assert.deepEqual(crossed,new Set(bridges.map(e=>e.id)));
