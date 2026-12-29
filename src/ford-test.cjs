'use strict';
// Run with node ford-test.cjs. Use the actual water mesh, road graph,
// vehicle models and pickup camera, without needing a graphics context.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','DronChassis'])require('./'+n);
const [cx,cz]=p.ford,water=[],tracks=[];
const w=DronWorld.build(p,{
 box(){},
 tri(a,b,c){
  if(this.material===206&&Math.abs(a[0]-cx)<39&&Math.abs(a[2]-cz)<39)water.push([a,b,c])
 },
 quad(a,b,c,d,color){
  this.tri(a,b,c);this.tri(a,c,d);
  if(this.material===234&&color==='#776955')tracks.push([a,b,c,d])
 }
});
function submerged(x,z){
 const s=(a,b)=>(b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0]);
 return water.some(([a,b,c])=>{
  const u=s(a,b),v=s(b,c),t=s(c,a);
  return Math.abs(u+v+t)>1e-8&&(Math.min(u,v,t)>=-1e-6||Math.max(u,v,t)<=1e-6)
 })
}
const arms=p.edges.flatMap(e=>{
 const tip=!Geo.dist(p.ford,e.a)?e.b:!Geo.dist(p.ford,e.b)?e.a:null;
 return tip?[{tip,len:e.w,id:e.id}]:[]
});
assert.equal(arms.length,3);
// The southeast road stays unpaved past the farm lane. Keep the wide
// approaches for passing vehicles and leave adjoining streets alone.
assert.deepEqual(p.edges.filter(e=>e.dirt).map(e=>e.id),[114,115,116,315,316]);
for(const e of p.edges.filter(e=>e.dirt)){
 assert.equal(e.i,1);
 for(let d=1;d<e.w;d+=2){
  const q=Geo.mix(e.a,e.b,d/e.w);
  assert(tracks.some(([a,b,c,f])=>{
   const mid=v=>[v[0],v[2]],lo=Geo.mix(mid(a),mid(f),.5),hi=Geo.mix(mid(b),mid(c),.5);
   return Geo.dist(q,Geo.project(q,lo,hi))<.01
  }),'Missing dirt surface '+e.id)
 }
}
let maxGrade=0,wetSamples=0;
for(const {tip,len,id} of arms){
 const dx=(tip[0]-cx)/len,dz=(tip[1]-cz)/len;
 for(const lane of [-1.25,0,1.25]){
  let last;
  for(let d=0;d<=31.5;d+=.25){
   const x=cx+d*dx-lane*dz,z=cz+d*dz+lane*dx,y=w.road(x,z,id);
   if(last!=null){
    assert(y>=last-.01,'Dip in the ford approach at '+[x,z]);
    maxGrade=Math.max(maxGrade,Math.abs(y-last)/.25)
   }
   for(const h of [.65,2.1,3.55])assert(!w.hit(x,y+h,z),'Blocked road at '+[x,y+h,z]);
   if(y<-.03){
    assert(submerged(x,z),'Missing water at '+[x,z]);
    assert(w.lakeDepth(x,z)>.21);wetSamples++
   }
   if(d<3.8)assert(y<-1.3);
   last=y
  }
  assert(last>1.3)
 }
}
assert(maxGrade<.25);
const north=p.rails[p.cross[0]];
assert(w.floor(...north)<0);
assert.equal(w.lakeDepth(...north),0,'Dry underpass flagged as water');
const traffic=DronTraffic.create(p,w,null,true);
let rides=0;
for(const a of arms)for(const b of arms)if(a!==b){
 const seconds=(a.len+b.len)/9;
 const route={points:[a.tip,p.ford,b.tip],ids:[a.id,b.id],times:[0,a.len/9,seconds],seconds};
 const r={route,cam:{yaw:0,pitch:0},t:0};
 let below=0,last;
 for(;r.t<=seconds;r.t+=1/60){
  const c=r.car=traffic.ride(route,r.t);
  DronChassis.step(r,1/60,true,w,p);
  assert(r.cam.y>.8,'Camera submerged');
  if(last!=null)assert(Math.abs(last-c.y)<.06);
  last=c.y;
  if(c.y<-1.3){
   below++;
   const items=[];DronChassis.draw(items,r,[]);
   assert(items.some(q=>q.plume==='trail'&&q.y>0),'Pickup wake below water')
  }
 }
 assert(below>45);assert(last>0);rides++
}
const y=w.road(cx,cz,arms[0].id);
traffic.cars.length=0;
traffic.cars.push({x:cx,y,z:cz,kind:3,yaw:0,speed:9,clock:1,
 trail:[{x:cx,z:cz,ground:y,speed:9,yaw:0,time:.89,grit:.6}]});
const items=[];
traffic.dust(items,{x:cx,y:3,z:cz+14,yaw:0});
assert(items.some(q=>q.plume==='trail'&&q.y>0));
assert(!items.some(q=>q.plume==='dust'));
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const fleet=DronFleet.create(require('./geo.json'));
let highest=-Infinity;
for(const kind of [0,1,2,3,4,5,7]){
 const meshes=[];
 fleet.draw(meshes,{kind,yaw:0,x:cx,y,z:cz},15,0);
 for(const q of meshes.slice(kind===5||kind===7?2:1)){
  for(let i=1;i<q.mesh.length;i+=6)highest=Math.max(highest,q.y+q.mesh[i])
 }
}
assert(Number.isFinite(highest)&&highest<0,'Wheels protrude above water');
// Pilot contact is against the visible water surface, not the roadbed.
const flight=DronFleet.flightBridge(w,{play(){}},fleet);
const r={cruise:65,home:{x:cx,y:1,z:cz},cam:{x:cx,y:1,z:cz,yaw:0,pitch:-1},
 hits:0,t:4,total:4,traffic:{cars:[]},pack:{load:2},wrecks:[]};
flight.begin(r);r.pilot.show=null;r.pilot.pitch=r.look.pitch=-1;r.pilot.speed=18;
let hit;
for(let i=0;i<60&&!hit;i++){r.t+=1/60;r.total+=1/60;hit=flight.step(r,1/60,()=>{},false)}
assert.equal(hit?.reason,'Вода');assert(r.cam.y>0&&r.cam.y<.3);
console.log({rides,wetSamples,maxGrade,waterTriangles:water.length,roadY:y,wheelTop:highest,contact:hit.reason});
