'use strict';
// Exercise the same ride clock, suspension and moving eye as the VR game.
const fs=require('node:fs'),assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronWorld','DronTraffic','DronPursuit','DronChassis'])require('./'+n);
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const world=DronWorld.build(p,{box(){},tri(){},quad(){}}),traffic=DronTraffic.create(p,world);
const D=DronPursuit,{hypot,atan2,PI}=Math;
const maxTilt=PI/6,stats={resumed:0,repeat:0,delayed:0,hits:0,peak:0,first:0};
function run(i,leg,entry,hz,seed,two,delayed=false){
 const route=CityTrips.trips(p,i%13,i%10,(i+2)%13,i%3)[leg];
 const start=entry-5,car=traffic.ride(route,start),dt=1/hz;
 const a={x:car.x,y:car.y+2.38,z:car.z,yaw:car.yaw,pitch:0,vr:true};
 const r={route,traffic,car,encounters:1,cam:a,pack:{car:false},t:start,total:start};
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 const begin=()=>r.incoming=D.start(r,world,random);
 let b=delayed?null:begin(),spans=0,exit=0,resumed=0;
 const distance=()=>hypot(b.x-a.x,b.y-a.y,b.z-a.z);
 for(let j=1;j<=hz*34;j++){
  const prev=r.underRoof,safe=r.sheltered,old=b&&distance();
  r.t=r.total=start+j*dt;
  const next=traffic.ride(route,r.t);
  D.cover(r,world,next);r.car=next;
  a.yaw=next.yaw;
  DronChassis.step(r,dt,false,world,p);
  if(!prev&&r.underRoof)spans++;
  if(prev&&!r.underRoof)exit=r.t;
  let spawn=false;
  if(safe&&!r.sheltered){
   assert(r.t>=exit+2&&r.t<=exit+2+dt+1e-6);
   if(!resumed)assert.equal(spans,two?2:1);
   if(spans>1)stats.repeat++;
   if(!b){b=begin();spawn=true;stats.delayed++}
   resumed++;stats.resumed++
  }
  if(!b)continue;
  const x=b.x,y=b.y,z=b.z;
  const f=D.advance(r,b,world,spawn?0:dt);
  assert(!b.scraped&&!world.hit(b.x,b.y,b.z),'crossed scenery on '+i);
  assert.equal(r.incoming,b);
  assert(hypot(b.x-x,b.y-y,b.z-z)<=36*dt,'teleport on '+i);
  if(r.sheltered){
   assert.equal(f,0);
   assert(distance()+1e-5>=old,'approached during protection');
   continue
  }
  if(!resumed)continue;
  const range=hypot(b.x-a.x,b.z-a.z);
  const tilt=atan2(b.y-a.y,range);
  if(safe){
   assert(range>=20,'rejoined directly overhead');
   stats.first=Math.max(stats.first,tilt)
  }
  if(distance()>.01){
   stats.peak=Math.max(stats.peak,tilt);
   assert(tilt<=maxTilt+.001,'steep attack '+tilt*180/PI+' on '+i);
   assert(tilt<.85,'pause gesture');
   if(!spawn)assert(Math.abs(Math.cos(b.pitch)*Math.sin(b.yaw)*b.speed-b.dx)<1e-6)
  }
  if(f>=1){
   assert(distance()<.01,'contact before drone reached pickup');
   stats.hits++;return
  }
 }
 assert.fail('pickup never reached on '+i)
}
for(const hz of [30,45,60,72,90,120]){
 run(87,0,19.18,hz,1553,false);
 run(143,1,28.46,hz,1553,true);
 run(87,0,19.18,hz,1553,false,true)
}
assert(stats.repeat>=6&&stats.delayed===6&&stats.hits===18);
console.log({...stats,first:stats.first*180/PI,peak:stats.peak*180/PI})
