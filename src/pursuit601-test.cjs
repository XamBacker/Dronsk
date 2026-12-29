'use strict';
// Regression shots from both banks of the assault. Reuse the production
// street geometry and drone model with recorded pickup paths (one key/s).
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','DronPursuit'])require('./'+n);
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const world=DronWorld.build(p,{box(){},quad(){},tri(){}}),traffic=DronTraffic.create(p,world,null,true);
traffic.wrecks=(p.blockade||[]).map(o=>({...o,y:world.floor(o.x,o.z)}));
const D=DronPursuit,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const cases=[{
 name:'brake and reverse near open shell',id:143,
 phase:392.4620138114139,yaw:3.088072385130436,speed:6.616858530040284,
 ids:[610,200,570,570,570],times:[350.28459342035643,380.01673091499345,403.0533410949886,431.2669348260992,459.4805285572098,487.69412228832044],
 keys:[[374.03666,2.372848,119.461165],[374.61,2.35,127.20],[376.57,2.35,130.43],[376.6,2.35,130.44],
  [376.6,2.35,130.44],[375.2,2.35,129.31],[374.18,2.36,122.18],[373.7,2.41,113.14],[372.56,2.48,105.08],
  [369.61,2.59,96.59],[366.80,2.68,88.72],[365.01,2.74,83.69],[365.64,2.72,85.48]]
},{
 name:'turn and accelerate past stale endpoint',id:1187,
 phase:251.28353304683077,yaw:-1.0245384594039812,speed:7.400375217407283,
 ids:[367,366,294,507,342,341,55],times:[133.23770559582368,180.46301981652672,252.91300256324655,
  261.8187174405848,274.65377786830203,314.47550015153433,363.47631661273033,400.1727852568074],
 keys:[[247.051166,5.565764,749.743105],[242.33,5.75,745.16],[242.24,5.85,742.76],[250.67,6.07,741.65],
  [252.25,6.19,737.61],[250.13,6.41,726.93],[247.61,6.56,715.04],[244.88,7.11,702.15],
  [242.37,7.63,690.31],[240.12,8.03,679.68],[238.41,8.26,671.61],[236.84,8.43,664.2],[236.38,8.46,662.02]]
}];
function play({id,phase,speed,yaw,ids,times,keys},hz){
 const edges=ids.map(i=>p.edges[i]),points=[edges[0].a,edges[0].b];
 if(![edges[1].a,edges[1].b].some(a=>dist2(a,points[1])<.001))points.reverse();
 function dist2(a,b){return Math.hypot(a[0]-b[0],a[1]-b[1])}
 for(let i=1;i<edges.length;i++){
  const e=edges[i];points.push(dist2(e.a,points.at(-1))<.001?e.b:e.a)
 }
 const route={ids,points,seq:[],roadEnd:ids.length,times:times.map(t=>t-times[0]),seconds:times.at(-1)-times[0]};
 const [x,y,z]=keys[0],car={x,y,z,yaw,kind:0,speed,phase:phase-times[0],route};
 const r={cam:{x,y:y+2.38,z,yaw,pitch:.04},car:{...car},assault:{pickup:car},traffic,pack:{car:1},t:0,total:0,clearAt:0,route};
 let rng=id*617+37;
 const b=r.incoming=D.start(r,world,()=>((rng=rng*16807%2147483647)/2147483647));
 let f=0,turns=0,close=false;
 for(let i=1;i<hz*14&&f<1;i++){
  const dt=1/hz,old={...b};
  r.t=r.total=i/hz;
  const k=Math.min(keys.length-2,Math.floor(r.t)),u=Math.min(1,r.t-k);
  ['x','y','z'].forEach((n,j)=>car[n]=keys[k][j]+u*(keys[k+1][j]-keys[k][j]));
  D.cover(r,world,car);Object.assign(r.car,car);
  Object.assign(r.cam,{x:car.x,y:car.y+2.38,z:car.z});
  f=D.advance(r,b,world,dt);
  if(close)assert(dist(r.cam,b)<4,'passed through the camera and doubled back');
  if(dist(r.cam,b)<2)close=true;
  assert(!b.scraped&&!world.hit(b.x,b.y,b.z));
  assert(dist(b,old)<=35.01*dt);
  assert(Math.abs(b.bodyYaw-(old.bodyYaw??old.yaw))<4.31*dt);
  if(Math.cos(b.yaw-old.yaw)<-.7)turns++;
 }
 assert(turns<4,'quad jittered at an obstacle');
 assert(f===1&&dist(b,r.cam)<.01,'attack ended off screen or never completed');
 return r.t
}
for(const shot of cases){
 const times=[30,60,90].map(hz=>play(shot,hz));
 console.log(shot.name,times);
 assert(Math.max(...times)-Math.min(...times)<.35)
}
