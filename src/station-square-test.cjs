'use strict';
// These probes use the final scene's physical contact grid. A second check
// compares all three burnt vehicles to the turns in the actual road graph.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./DronWorld');
const square=global.StationSquare,f=square.frame(p),wrecks=p.blockade.filter(w=>w.station);
assert.equal(wrecks.length,3);
assert.deepEqual(wrecks.map(v=>v.kind),[5,2,3]);
square.place(p);
assert.equal(p.blockade.filter(w=>w.station).length,3);
let concrete=0;
const w=DronWorld.build(p,{tri(){},box(){},quad(a,b,c,d,k){
 if(k==='#534f46'&&f.contains(a[0],a[2],.2))concrete++
}});
assert.equal(concrete,square.loop(8.72).length);
let count=0;
const pass=q=>{
 const [x,z]=q,h=w.road(x,z);
 assert(w.hit(x,h-.04,z),'missing paved contact at '+q);
 for(let dy=.24;dy<4.4;dy+=.19){
  assert(!w.hit(x,h+dy,z),'Station lane blocked at '+[x,z,h+dy]);
  count++
 }
};
for(let r=3.63;r<=8;r+=.31){
 const loop=square.loop(r);
 for(const [a,b] of Geo.runs([...loop,loop[0]])){
  for(let i=0;i<8;i++)pass(f.at(...Geo.mix(a,b,i/8)))
 }
}
for(const k of [-1,1]){
 for(let i=0;i<=45;i++){
  const t=i/45;
  for(let u=-1;u<=1.01;u+=.12)pass(f.at(...square.entry(f,k,t,u)));
 }
 const q=f.at(...square.entry(f,k,1,0)),road=p.edges.find(e=>e.i===1&&Geo.dist(q,Geo.project(q,e.a,e.b))<3.32);
 assert(road,'side entrance does not reach asphalt');
 assert(Math.abs(w.road(...q,road.id)-w.road(...q))<.04,'vertical step at entry')
}
for(const shell of wrecks){
 const {x,z,yaw,kind}=shell;
 assert(w.hit(x,w.floor(x,z)+.8,z),'missing shell collider');
 const [width,length]=kind===5?[2.98,7.8]:kind===3?[2.76,8.35]:[2,5.25];
 for(const a of [-1,1])for(const b of [-1,1]){
  const X=x+a*width*.5*Math.cos(yaw)-b*length*.5*Math.sin(yaw);
  const Z=z+a*width*.5*Math.sin(yaw)+b*length*.5*Math.cos(yaw);
  assert(!w.roadNear([X,Z],.65),'burnt vehicle on active lane')
 }
}
const plan=Atlas.historicalPlan(p);
square.place(plan);
assert.equal(plan.blockade.length,0);
assert.deepEqual(square.frame(plan).at(0,0),f.at(0,0));
console.log({slabSectors:concrete,entrances:2,derelicts:wrecks.length,clearanceProbes:count})
