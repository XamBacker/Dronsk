'use strict';
// Check game-space geometry and the two tablet layers against one parcel layout.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./DronWorld');
const runs=[],draw=VitokGrid.drawPipe;
VitokGrid.drawPipe=(m,w,q)=>{runs.push(q);return draw(m,w,q)};
const w=DronWorld.build(p,{tri(){},quad(){},box(){},original(){}});
VitokGrid.drawPipe=draw;
const parcel=type=>p.sites.find(s=>s.type===type);
const works=parcel('works'),plant=parcel('plant');
const loc=(s,x,z)=>[s.x+x*Math.cos(s.angle)-z*Math.sin(s.angle),s.y+z*Math.cos(s.angle)+x*Math.sin(s.angle)];
const hit=([x,z],h)=>w.hit(x,w.floor(x,z)+h,z);
const shells=p.blockade.filter(v=>!v.station).map(v=>{
 const [W,D]=v.kind===3?[2.78,8.44]:v.kind===5?[2.95,7.73]:[2.02,5.32];
 return [v.kind,v.x-works.x,v.z-works.y,W,D,v.yaw]
});
assert.equal(shells.length,9);assert.equal(works.obstacles.length,12);
const pieces=[...shells,...works.obstacles];
function clearance([,x,z,w,d,a],[,X,Z,W,D,A]){
 const half=(yaw,u,v,t)=>.5*(Math.abs(Math.cos(t-yaw))*u+Math.abs(Math.sin(t-yaw))*v);
 return Math.max(...[a,A,a+Math.PI/2,A+Math.PI/2].map(t=>Math.abs((x-X)*Math.cos(t)+(z-Z)*Math.sin(t))-half(a,w,d,t)-half(A,W,D,t)))
}
for(const [i,piece] of pieces.entries()){
 const [,x,z]=piece,q=loc(works,x,z);
 assert(hit(q,.7)&&!w.roadNear(q,1.3),'empty obstacle or active lane '+i);
 for(let j=0;j<i;j++)assert(clearance(piece,pieces[j])>.05,'overlap '+[i,j]);
}
assert.equal(plant.circuits.length,2);
assert.equal(runs.length,4);
let length=0,probes=0,stands=0;
for(const circuit of plant.circuits){
 const {rise,axes,supports}=circuit;
 const y=w.floor(...loc(plant,...axes[0].at(-1)))+rise;
 for(const [x,z] of supports){
  const q=loc(plant,x,z);
  assert(hit(q,.09)&&w.hit(q[0],y-.6,q[1]),'unsupported '+[x,z]);
  stands++
 }
 for(const axis of axes){
  const pipe=runs.shift();
  assert.deepEqual(pipe.points,axis.map(([x,z])=>({x,y,z})));
  const [tx,tz]=axis[0],[hx,hz]=axis.at(-1);
  assert(hit(loc(plant,tx,tz+1.5),1),'open tower joint');
  assert(hit(loc(plant,hx,hz-.46),.9),'open boiler wall joint');
  for(const [a,b] of Geo.runs(axis)){
   const n=Geo.dist(a,b);
   length+=n;
   for(let t=1.3;t<n-1.3;t+=.2){
    const q=loc(plant,...Geo.mix(a,b,t/n));
    assert(w.hit(q[0],y,q[1])&&w.floor(...q)<y-.6&&!w.roadNear(q,1.15));
    probes++
   }
  }
 }
}
assert(length>160&&stands===16&&probes>600);
assert.equal(Atlas.historicalPlan(p).blockade.length,0);
console.log({shells:shells.length,other:works.obstacles.length,stands,metres:+length.toFixed(2),probes});
