'use strict';
// Run with node grid-test.cjs. All points below are from the actual game builder.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./DronWorld');
let result,meshCount=0,lod=0,inside=false;
const original=VitokGrid.build;
VitokGrid.build=(city,mesh,ctx)=>{
 inside=true;
 const hit=original(city,mesh,{...ctx,inspect:r=>{result=r}});
 inside=false;return hit
};
function record(n,pts,near){
 if(!inside)return;
 for(const v of pts.flat())if(typeof v!=='string')assert(Number.isFinite(v));
 meshCount+=n;if(near)lod+=n
}
const world=DronWorld.build(p,{
 tri(...v){record(1,v,this.near)},quad(...v){record(2,v,this.near)},box(...v){record(12,v,this.near)}
});
const {world:network,hit}=result;
const {power,pipes,portals}=network;
assert(power.sites.length>=9);
assert.equal(power.spans.length,power.sites.length-1);
for(const s of power.spans){
 assert.equal(s.wires.length,7);
 for(const line of s.wires){
  for(const a of line){
   assert(hit(a.x,a.y,a.z));
   assert(world.roof(a.x,a.z)<a.y-.25,'wire enters object');
  }
  const i=Math.floor(line.length/2),a=line[i],b=line[i+1];
  assert(hit((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2));
  assert(line[i].y<(line[0].y+line.at(-1).y)/2+.14)
 }
}
const streets=VitokNature.wireHits(p);
assert(streets.length>180&&streets.length%4===0);
for(const [a,b] of streets)assert(hit(...a)&&hit(...b));
for(const [i,s] of p.starts.entries())for(let d=0;d<76;d+=.22)for(const v of [-1,0,1]){
 const x=s.x+Math.sin(s.yaw)*d+v*Math.cos(s.yaw),z=s.z-Math.cos(s.yaw)*d+v*Math.sin(s.yaw);
 for(let h=.3;h<4.2;h+=.28)assert(!hit(x,world.floor(x,z)+h,z),'start '+i+' at '+d)
}
let checks=0;
for(const e of p.edges)for(let t=0;t<=e.w;t+=1.3)for(const d of [-2,-1,0,1,2]){
 let [x,z]=Geo.mix(e.a,e.b,t/e.w);x+=d*(e.a[1]-e.b[1])/e.w;z+=d*(e.b[0]-e.a[0])/e.w;
 for(let h=.5;h<=4.2;h+=.5){assert(!hit(x,world.road(x,z,e.id)+h,z),'road '+e.id);checks++}
}
assert.equal(pipes.length,p.heat.length*2+p.gas.length);
assert.equal(pipes.filter(q=>q.pieces?.length===3).length,2);
for(const [n,line]of pipes.entries()){
 assert(line.radius===(line.kind==='gas'?.135:n%2?.35:.48));
 if(n===0||n===1||n===2*p.heat.length)continue;
 const a=line.points[0];
 let best=Infinity;
 for(const other of pipes.slice(0,n).filter(q=>q.kind===line.kind&&q.radius===line.radius)){
  for(let i=1;i<other.points.length;i++){
   const q=other.points[i-1],r=other.points[i],x=r.x-q.x,y=r.y-q.y,z=r.z-q.z;
   const t=Math.max(0,Math.min(1,((a.x-q.x)*x+(a.y-q.y)*y+(a.z-q.z)*z)/(x*x+y*y+z*z||1)));
   best=Math.min(best,Math.hypot(a.x-q.x-x*t,a.y-q.y-y*t,a.z-q.z-z*t))
  }
 }
 assert(best<.04,'open tee '+n+' '+best)
}
for(const g of p.industrialGates.filter(g=>g.kind!=='gate')){
 const portal=portals.find(t=>t.industrial===g);
 assert(portal&&portal.right-portal.left>=12);
 const ux=portal.end[0]-portal.start[0],uz=portal.end[1]-portal.start[1];
 assert(Math.abs(ux*Math.cos(g.angle)+uz*Math.sin(g.angle))<.02,'skewed entrance at '+g.site);
 assert(portal.high-world.floor(...g.q)>6)
}
console.log({towers:power.sites.length,conductors:power.spans.length*7,streetWires:streets.length/4,pipes:pipes.length,portalGroups:portals.length,checks,meshCount,lod});
