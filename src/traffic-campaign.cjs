'use strict';
// Run separately via node traffic-campaign.cjs. Uses live campaign code and real road graph.
const assert=require('node:assert/strict');
for(const f of ['Geo','Industry','Courts','Layouts','Sites','Residential','Atlas','Overlay','Trips','Bridges','Source/Rules','DronTraffic','Campaign'])require('./'+f);
const p=Geo.prepare(plans[0]),C=Campaign;
let seed=338032; Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const make=()=>DronTraffic.create(p,{floor:()=>0,road:()=>0});
const copy=x=>JSON.parse(JSON.stringify(x));
const report={gates:new Set(),types:new Set(),changed:0,planned:0,minSeconds:Infinity,maxSeconds:0,coverage:0,offlineOverlaps:0,postLoss:0,checkpoints:0,interceptions:0};
const minDistance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const cars=(tr,o)=>tr.cars.filter(c=>c.cargo&&c.objectId===o.id);
const yes=()=>0,no=()=>1;
function cover(s){
 for(let q of s.objects){
  if(q.type==='EW')continue;
  const own=s.objects.find(o=>o.sector===q.sector&&o.type==='EW');
  const r=minDistance(own,q);
  assert(r<60,'A target outside its own coverage: '+JSON.stringify([own,q]));
  report.coverage=Math.max(report.coverage,r)
 }
}
function checkRoute(o,c){
 const r=c.route;
 assert.equal(o.delivery.gate,c.gate);assert.equal(c.objectId,o.id);assert.equal(c.cargo,o.type);
 assert(r.seconds>=200);assert(r.seconds===r.times.at(-1));assert(r.ids.every((id,i)=>r.times[i+1]>r.times[i]));
 const dest=[o.x,o.z],d=Geo.dist(dest,r.points.at(-1));
 const nearest=Math.min(...p.edges.map(e=>Geo.dist(dest,Geo.project(dest,p.nodesList[e.u].a,p.nodesList[e.v].a))));
 assert(Math.abs(d-nearest)<.001,'Cargo did not unload at the nearest road');
 report.planned++;report.gates.add(c.gate);report.types.add(c.cargo);
 report.minSeconds=Math.min(report.minSeconds,r.seconds);report.maxSeconds=Math.max(report.maxSeconds,r.seconds)
}
for(const g of p.groups)for(const t of g.targets)assert(Geo.dist(t,g.v)<60);
for(let sample=0;sample<72;sample++){
 let s=C.fresh(p),tr=make(),idx=sample%8,o=s.objects[idx];
 cover(s);
 const source=copy(o);
 C.damage(s,o);
 C.advance(p,s,tr,839.997,null,yes);
 assert(!o.delivery&&!o.active);
 C.advance(p,s,tr,.0031,null,no);
 assert(!o.delivery&&!o.active);
 C.advance(p,s,tr,24,null,yes);
 assert(o.delivery&&!o.active);
 let c=cars(tr,o)[0];
 checkRoute(o,c);cover(s);
 if(minDistance(source,o)>1)report.changed++;
 const age=sample%3===0?0:sample%3===1?73.215:199.998;
 C.advance(p,s,tr,age,null,yes);
 assert(!o.active&&o.delivery);assert.equal(cars(tr,o).length,1);assert.equal(c.age,age);
 C.snapshot(s,tr);s=copy(s);o=s.objects[idx];assert.equal(o.delivery.age,age);
 // Offline simulation must not complete a delivery that was saved in transit.
 C.offline(s,s.left+5*86400,yes);assert(!o.active&&o.delivery);
 tr=make();C.resume(s,tr);
 assert.equal(cars(tr,o).length,1);
 let restored=cars(tr,o)[0];
 assert.equal(restored.age,c.age);assert.deepEqual(restored.route,c.route);
 assert(minDistance(restored,c)<.00001);
 report.checkpoints++;
 if(sample%2===0){
  C.advance(p,s,tr,c.route.seconds-restored.age-.01,null,yes);
  assert(!o.active&&o.delivery);
  C.advance(p,s,tr,.011,null,yes);
  assert(o.active&&!o.delivery);
  assert.equal(cars(tr,o).length,0);
  C.advance(p,s,tr,50,null,yes);
  assert.equal(cars(tr,o).length,0);cover(s);
 }else{
  assert(tr.kill(restored));C.intercept(s,restored);
  const t=s.clock; assert.equal(o.allowed,t+840);assert(!o.active&&!o.delivery);
  C.snapshot(s,tr);s=copy(s);o=s.objects[idx];tr=make();C.resume(s,tr);
  assert.equal(cars(tr,o).length,0);
  // A stale event from an aborted route cannot produce a free repair.
  C.advance(p,s,{update:()=>[{...restored,age:c.route.seconds}]},0,null,no);
  assert(!o.active&&!o.delivery);
  // 34 scheduled attempts + the last moment before one full day.
  for(let i=0;i<34;i++){
   C.advance(p,s,tr,24,null,yes);assert(!o.active&&!o.delivery)
  }
  C.advance(p,s,tr,23.999,null,yes);assert(!o.active&&!o.delivery);
  C.advance(p,s,tr,24,null,yes);assert(o.delivery&&!o.active&&s.clock>=t+840);
  checkRoute(o,cars(tr,o)[0]);cover(s);
  report.interceptions++
 }
}
// Both stations missing in the same sector. An overnight restoration must not
// occupy the destination of cargo that is already on its way.
for(let i=0;i<32;i++){
 const s=C.fresh(p),tr=make();
 const sector=i%2,items=s.objects.filter(v=>v.sector===sector);
 items.forEach(o=>C.damage(s,o));C.advance(p,s,tr,840,null,yes);cover(s);
 assert.equal(items.filter(o=>o.delivery).length,1);
 C.offline(s,s.left+86400,yes);
 assert.equal(items.filter(o=>o.active).length,1);
 assert.equal(items.filter(o=>o.delivery).length,1);
 C.advance(p,s,tr,tr.cars.find(c=>c.cargo).route.seconds+1,null,no);
 assert(items.every(o=>o.active&&!o.delivery));cover(s);
 if(minDistance(...items)<3)report.offlineOverlaps++
}
// Repeat placement on actual geometry, including groups not used as first spawns.
require('./DronWorld');
const W=p.liveWorld=DronWorld.build(p,{box(){},tri(){},quad(){}});
report.worldMoves=0;
const distances=[],times=[],exits=[],roof=[],ground=[];
function stats(a){a.sort((x,y)=>x-y);return [a[0],a[Math.ceil(.9*a.length)-1],a.at(-1)].map(v=>+v.toFixed(3))}
const height=o=>W.roof(o.x,o.z)-W.floor(o.x,o.z);
for(const [group,g]of p.groups.entries()){
 const s=C.fresh(p),tr=DronTraffic.create(p,W);
 let slots=s.objects=s.objects.slice(0,2);
 if(group%2)slots[1].type="Radar-A";
 for(let [j,o] of slots.entries()){
  o.group=group;[o.x,o.z]=j===0?g.v:g.targets[o.type==='AA'?0:1]
 }
 // The other sites carry no AA in this synthetic test. Preserve the
 // campaign victory invariant by keeping only this one protected pair.
 for(let n=0;n<36;n++){
  let o=slots[n%2],before=copy(o);
  C.damage(s,o);C.advance(p,s,tr,840,null,yes);cover(s);
  assert(o.delivery&&minDistance(before,o)>3.6,'No new position for group '+group+' '+o.type);
  assert(slots.every(u=>o===u||minDistance(o,u)>=5));
  assert(o.type==='EW'?height(o)>=7:height(o)<.51);
  const c=cars(tr,o)[0];assert(c&&c.route.seconds>=200);
  const r=c.route,gap=Geo.dist([o.x,o.z],r.points.at(-1));
  distances.push(gap);times.push(r.seconds);(o.type==='EW'?roof:ground).push(gap);
  if(r.roadEnd!=null){
   for(let time=r.times[r.roadEnd];time<r.seconds;time+=.1){
    const f=tr.ride(r,time,.68);
    if(W.hit(f.x,f.y+.7,f.z)||W.hit(f.x,f.y+2.4,f.z))exits.push({group,n,time});
   }
  }
  C.advance(p,s,tr,c.route.seconds+.001,null,no);
  assert(o.active&&!o.delivery);
  report.worldMoves++;
 }
}
// No completion after a terminal state, nor before movement if the timer is stale.
for(let key of ['won','lost']){
 const s=C.fresh(p),tr=make(),o=s.objects[0];C.damage(s,o);
 C.advance(p,s,tr,840,null,yes);assert(o.delivery);
 s[key]=true;
 C.advance(p,s,tr,o.delivery.route.seconds+1,null,yes);
 if(o.active)report.postLoss++
}
report.gates=Array.from(report.gates).sort((a,b)=>a-b);
report.types=Array.from(report.types).sort();
console.log({errors:stats(distances),times:stats(times),ground:stats(ground),roof:stats(roof),obstacles:exits.length,first:exits.slice(0,4)});
assert(!exits.length);
console.log(report);assert.equal(report.offlineOverlaps,0,'Overlapping installations after offline return');
assert.equal(report.postLoss,0,'Restoration after a terminal state');
assert.equal(report.changed,72,'New delivery should relocate the object');
