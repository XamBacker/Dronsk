'use strict';
const p=require('./world-env.cjs'),assert=require('node:assert/strict');
let seed=730752;
const rng=()=>((seed=seed*16807%2147483647)/2147483647);
const starts=new Set(),ins=new Set(),outs=new Set(),variants=new Set();
let prev=null,shortest=100,longest=0;
for(let i=0;i<3200;i++){
 const t=CityTrips.random(p,prev,rng);
 assert(CityTrips.valid(p,t));
 assert(t.yard!==prev?.yard&&t.outlet!==prev?.outlet&&t.inlet!==prev?.inlet);
 const legs=CityTrips.trips(p,t.inlet,t.yard,t.outlet,t.variant);
 for(const l of legs){
  assert(l.seconds>=45&&l.seconds<=75);shortest=Math.min(shortest,l.seconds);longest=Math.max(longest,l.seconds)
 }
 assert.deepEqual(legs[0].points.at(-1),legs[1].points[0]);assert.deepEqual(legs[1].points[0],p.yards[t.yard]);
 assert.notDeepEqual(legs[1].points.at(-1),legs[0].points[0]);
 starts.add(t.yard);ins.add(t.inlet);outs.add(t.outlet);variants.add(t.variant);
 prev=t
}
assert.equal(starts.size,p.starts.length);assert.equal(ins.size,p.gates.length);assert.equal(outs.size,p.gates.length);
assert.equal(variants.size,6);
console.log({trips:3200,starts:starts.size,gates:ins.size,variants:variants.size,shortest,longest})
// Alternate roads must preserve the direction of travel and both endpoints.
let changed=0,tried=0;
for(let i=0;i<60;i++){
 const legs=CityTrips.trips(p,i%13,i%10,(i+2)%13,i%6);
 for(let leg=0;leg<2;leg++){
  const path=legs[leg],before=JSON.stringify(path);let checks=0;
  assert.equal(CityTrips.passable(p,path,!!leg,()=>{checks++;return 0}),path);
  assert.equal(checks,1);
  assert.equal(CityTrips.passable(p,path,!!leg,()=>1),path);
  const other=CityTrips.passable(p,path,!!leg,a=>+(a===path));
  assert.equal(JSON.stringify(path),before);
  assert.deepEqual(other.points[0],path.points[0]);assert.deepEqual(other.points.at(-1),path.points.at(-1));
  assert(other.seconds>=45&&other.seconds<=75);
  tried++;
  if(other!==path){assert.notDeepEqual(other.ids,path.ids);changed++}
 }
}
assert(changed>0);console.log({tried,changed});
