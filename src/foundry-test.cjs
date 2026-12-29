'use strict';
// Exercise the real snapped graph, collider hash and roof heights together.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./DronWorld');
const w=DronWorld.build(p,{tri(){},quad(){},box(){},original(){}});
const passages={
 works:[[-33,21.5],[-4,21.5],[-25,-22],[21,-22]],
 plant:[[-25,-22],[4,-22,true],[-15,27],[21,27]],
 hangars:[[-32,-21],[-32,21],[0,11],[32,-21]]
};
let lanes=0,probes=0,breaches=0;
for(const [type,points] of Object.entries(passages)){
 const site=p.sites.find(s=>s.type===type),group=p.high.find(h=>h.type===type);
 const c=Math.cos(site.angle),t=Math.sin(site.angle);
 const at=(u,v)=>[site.x+c*u-t*v,site.y+t*u+c*v];
 const distance=(q,e)=>Geo.dist(q,Geo.project(q,e.a,e.b));
 const segments=p.roads.filter(r=>r.serviceSite===type).flatMap(r=>Geo.runs(r.pts));
 const edges=p.edges.filter(e=>segments.some(([a,b])=>
  distance(e.a,{a,b})<.4&&distance(e.b,{a,b})<.4));
 const onRoute=q=>edges.some(e=>distance(q,e)<.3);
 for(const [u,v,open] of points){
  const q=at(u,v);
  assert(onRoute(q),type+' did not pass through '+[u,v]);
  if(!open)assert(w.roof(...q)>w.floor(...q)+7,type+' missing overhead span');
 }
 for(const hole of site.breaches){
  assert(onRoute(at(...hole)),type+' detached breach '+hole);
  breaches++;
 }
 // Check the entire route including the approaches outside each fence.
 for(const e of edges){
  lanes++;
  assert(p.nodesList[e.u].e.length>1&&p.nodesList[e.v].e.length>1,'dead end '+e.id);
  const count=Math.ceil(e.w/.3),u=(e.b[1]-e.a[1])/e.w,v=(e.a[0]-e.b[0])/e.w;
  for(let i=0;i<=count;i++){
   const [x,z]=Geo.mix(e.a,e.b,i/count),y=w.road(x,z,e.id);
   for(let j=-8;j<=8;j++)for(const h of [.3,.55,1,1.8,2.7,3.8,4.25]){
    probes++;
    if(w.hit(x+u*j*.3,y+h,z+v*j*.3))assert.fail(type+' obstruction at '+[x,z,h]+' on '+e.id);
   }
  }
 }
 // The first cooling tower carries a raised inspection platform. Check that
 // the base is supported above the road and both ground pads remain open.
 const [x,z]=group.v,y=w.roof(x,z);
 assert(y>w.floor(x,z)+12);
 for(const a of [-.8,0,.8])for(const b of [-.8,0,.8])assert(Math.abs(w.roof(x+a,z+b)-y)<.12,type);
 for(const [x,z] of group.targets){
  assert(!w.roadNear([x,z],.5));
  for(let i=0;i<24;i++){
   const u=x+2*Math.cos(i*Math.PI/12),v=z+2*Math.sin(i*Math.PI/12);
   assert(w.roof(u,v)<w.floor(u,v)+.2,type+' ground pad obstructed');
  }
 }
}
assert.equal(breaches,7);
console.log({lanes,breaches,probes});
