'use strict';
// Probe the same gallery segments that are passed to the renderer. The
// crossing metadata alone cannot detect an extra bend in one of the pipes.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./DronWorld');
let net,ctx;
const original=VitokGrid.build;
VitokGrid.build=(city,m,c)=>original(city,m,{...c,inspect:r=>{net=r.world;ctx=r.ctx}});
const world=DronWorld.build(p,{tri(){},quad(){},box(){},original(){}});
const portals=net.portals.filter(t=>t.kind==='heat');
const {dist,mix,sub,intersect}=Geo,xy=v=>[v.x,v.z];
let checks=0;
const close=(a,b)=>assert(Math.abs(a-b)<1e-5,a+' != '+b);
for(const t of portals){
 const span=dist(t.start,t.end),e=t.road,u=sub(t.end,t.start);
 const idx=p.raw.indexOf(e);
 if(e){
  const v=sub(e.b,e.a);
  close((u[0]*v[0]+u[1]*v[1])/(span*dist(e.a,e.b)),0);
  assert(intersect([t.start,t.end],[e.a,e.b]));
  // The shared mouth at the plant and the take-off path are wider.
  close(span,ctx.widths[e.i]+3.6+(idx===178?1.15:idx===250?5.2:0));
 }else assert(t.industrial);
 for(const q of t.feet){
  assert(!ctx.roadNear(q,.51),'pier in lane '+idx);
  assert(VitokStarts.clear(p,...q,1.27),'pier in launch path '+idx);
  assert(world.hit(q[0],world.floor(...q)+1,q[1])||t.industrial||t.deck,'no physical pier '+idx)
 }
 const pair=net.pipes.filter(r=>r.kind==='heat'&&r.branch===t.lineID);
 assert.equal(pair.length,2);
 for(const line of pair){
  const pts=line.sections[0].points;
  const first=pts.findIndex((a,i)=>i+1<pts.length&&a.y===t.high&&pts[i+1].y===a.y&&
   Math.abs(dist(xy(a),t.start)-.78)<1e-5&&Math.abs(dist(xy(pts[i+1]),t.end)-.78)<1e-5);
  assert(first>0,'Missing straight span '+idx);
  const a=xy(pts[first]),b=xy(pts[first+1]);
  close(dist(a,b),span);
  if(!t.deck){
   close(dist(xy(pts[first-1]),a),0);
   close(dist(xy(pts[first+2]),b),0);
   assert(t.high-pts[first-1].y>3&&t.high-pts[first+2].y>3)
  }
  for(const f of [.22,.5,.78]){
   const [x,z]=mix(a,b,f),y=world.floor(x,z);
   assert(world.pipeCover(x,y+2,z));
   assert(world.hit(x,t.high,z));
   checks++
  }
 }
}
for(const [i,length] of [[78,10.2],[226,8.2],[27,12.6]]){
 const t=portals.find(g=>g.road===p.raw[i]);
 assert(t);close(dist(t.start,t.end),length)
}
assert.equal(portals.length,16);
for(const i of [314,82,140])assert(!portals.some(q=>q.road===p.raw[i]),'arch across station street');
for(const line of net.pipes.filter(r=>r.kind==='heat'&&r.branch===3)){
 const run=line.sections[0].points;
 assert(run.every(q=>q.x>416),'the station branch resurfaced too soon');
 assert(run[0].y<world.floor(run[0].x,run[0].z)-line.radius)
}
console.log({heatPortals:portals.length,checks});
