'use strict';
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./DronWorld');
const lanes=p.edges.filter(e=>e.i===0&&(Geo.dist(e.a,p.dam)<.1||Geo.dist(e.b,p.dam)<.1));
assert.equal(lanes.length,2,'Dam must join two sections of the highway');
const angle=lanes.reduce((sum,e)=>sum+Math.atan2(e.b[1]-e.a[1],e.b[0]-e.a[0]),0)/2;
const X=(s,v)=>[p.dam[0]+Math.cos(angle)*s+Math.sin(angle)*v,
                p.dam[1]+Math.sin(angle)*s-Math.cos(angle)*v];
for(const bake of [false,true]){
 const falls=[],racks=[];
 const world=DronWorld.build(p,{
  bake,tri(){},
  quad(a,b,c,d){
   if(this.material===206&&a[3]>2.9)falls.push([a,b,c,d]);
  },
  box(x,y,z,w,h,d){
   if(w>2&&w<3&&h<.2&&y>6.7&&Math.hypot(x-p.dam[0],z-p.dam[1])<14)racks.push([x,y,z])
  }
 });
 const hit=(s,v,y)=>{const [x,z]=X(s,v);return world.hit(x,y,z)};
 assert.equal(racks.length,3,'Missing gate hoist');
 for(const [x,y,z] of racks)assert(world.hit(x,y-.3,z),'Hoist must be solid');
 assert(hit(-11.4,-5.75,5),'Control room must have collision');
 assert(hit(0,0,3.4),'Hole in the crest');
 assert.equal(world.floor(...X(0,-12)),0,'Unexpected reservoir elevation');
 assert(world.floor(...X(6,14))<-.8,'No drop across the weir');
 assert.equal(world.floor(550,525),0,'Basin must not change the ford downstream');
 const spillways=falls.filter(([a])=>a[1]>.08);
 assert.equal(spillways.length,3,'Missing or disconnected spillway');
 for(const [l,r] of spillways){
  const x=(l[0]+r[0])*.5,z=(l[2]+r[2])*.5;
  assert(world.hit(x,1.4,z),'Missing shutter');
 }
 for(const [a,b,c,d] of falls){
  assert([a,b,c,d].flat().every(Number.isFinite));
  assert(a[1]>d[1]&&b[1]>c[1],'Water must fall towards the tailwater');
 }
 let checks=0,grade=0;
 for(const e of lanes){
  const dx=(e.b[1]-e.a[1])/e.w,dz=(e.a[0]-e.b[0])/e.w,n=Math.ceil(e.w*5);
  let prev=world.road(...e.a,e.id);
  for(let i=0;i<=n;i++){
   const [x,z]=Geo.mix(e.a,e.b,i/n),y=world.road(x,z,e.id);
   grade=Math.max(grade,Math.abs(y-prev)*n/e.w);prev=y;
   for(const side of [-4,-2,-1.25,0,1.25,2,4])for(const h of [.31,.73,1.9,3.8]){
    assert(!world.hit(x+dx*side,y+h,z+dz*side),'Lane blocked on dam '+e.id+' at '+i+' offset '+side);
    checks++
   }
  }
 }
 assert(grade<.2,'Discontinuity in the ramp');
 console.log({bake,spillways:spillways.length,hoists:racks.length,checks,grade});
}
