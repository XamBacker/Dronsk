'use strict';
// Run with node zenith-test.cjs [route-count]. Probe the active pickup
// chase at spawn, on each simulation step and at the final contact.
const fs=require('node:fs'),assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronWorld','DronTraffic','DronPursuit','DronChassis'])require('./'+n);
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const world=DronWorld.build(p,{box(){},tri(){},quad(){}}),traffic=DronTraffic.create(p,world);
const D=DronPursuit,{hypot,atan2,PI}=Math;
const count=+(process.argv[2]||180),hz=[30,45,60,72,90,120];
const stats={starts:0,first:0,contacts:0,afterCover:0,frames:0,highest:0,highestReturn:0};
let seed=8783;
const random=()=>((seed=seed*16807%2147483647)/2147483647);
for(let i=0;i<count;i++){
 const route=CityTrips.trips(p,i%13,i%10,(i+2)%13,Math.floor(i/7)%6)[i%2];
 const start=1.5+random()*(route.seconds-17),car=traffic.ride(route,start);
 if(world.roof(car.x,car.z)>car.y+2.55||world.pipeCover(car.x,car.y+2.55,car.z))continue;
 const dt=1/hz[i%hz.length],a={x:car.x,y:car.y+2.38,z:car.z,yaw:car.yaw,pitch:0,vr:i%3!==0};
 const r={route,traffic,car,encounters:i%4,cam:a,pack:{car:!!(i%3)},t:start,total:start};
 const first=!r.encounters,b=r.incoming=D.start(r,world,random);
 stats.starts++;if(first)stats.first++;
 let returned=false;
 function check(){
  const h=hypot(b.x-a.x,b.z-a.z),height=b.y-a.y,tilt=atan2(height,h)*180/PI;
  stats.frames++;
  assert(tilt<65,'inside zenith cone '+tilt+'° on route '+i);
  stats.highest=Math.max(stats.highest,tilt);
  if(returned){
   assert(tilt<=30.001,'return above 30° on route '+i);
   stats.highestReturn=Math.max(stats.highestReturn,tilt)
  }
  return hypot(h,height)
 }
 check();
 for(let j=1;j<=27/dt;j++){
  const prev=r.sheltered;
  r.t=r.total=start+j*dt;if(r.t>=route.seconds)break;
  const next=traffic.ride(route,r.t);
  D.cover(r,world,next);r.car=next;
  // Look away and back. The limit is relative to world vertical.
  a.yaw=next.yaw+Math.sin(j*dt);a.pitch=Math.cos(j*dt)*.72;
  DronChassis.step(r,dt,false,world,p);
  const x=b.x,y=b.y,z=b.z,f=D.advance(r,b,world,dt);
  if(b.scraped)break;
  assert(hypot(b.x-x,b.y-y,b.z-z)<=36*dt,'jump on route '+i);
  if(r.sheltered){assert.equal(f,0);continue}
  if(prev){returned=true;stats.afterCover++}
  const dist=check();
  if(f>=1){
   assert(dist<.8,'contact without reaching pickup on route '+i);
   stats.contacts++;break
  }
 }
}
assert(stats.first>0&&stats.afterCover>0&&stats.contacts>stats.starts*.8);
console.log(stats)
