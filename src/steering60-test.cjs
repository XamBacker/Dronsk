'use strict';
// Exercise the simulation (including clearance, reverse gear and wake) with a
// level surface. No new public hooks or changes to the game clock are needed.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance',
                'AssaultAtlas','AssaultLogistics','AssaultFlow'])require('./'+f);
eval(fs.readFileSync('AssaultRoads.js','utf8').replace('return {step,cars,draw,kill,bank,',
 'return {units,beginShunt,maneuver,tick(h){clock+=h},step,cars,draw,kill,bank,'));
const bare=DronWorld.build(p,{box(){},quad(){},tri(){}});
let wall=false;
const world={...bare,hit:()=>wall,road:()=>1,floor:()=>1,roof:()=>0,pipeCover:()=>false};
const tr=DronTraffic.create(p,world,null,true);
const r=AssaultRoads.create(p,world,null,tr,{bank:'north',rng:()=>.39});
const u=r.units.find(v=>v.c.kind===5),c=u.c;
for(const v of r.units)v.alive=v===u;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const close=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,a+' vs '+b);
function reset(kind){
 Object.assign(c,{x:400,y:1,z:400,edgeId:-1,yaw:3,lastHeading:3,kind,speed:0,
                  wheelTravel:0,wheelTurn:0,axleOdometer:0,steer:0,yawRate:0});
 u.shunt=null
}
reset(7);r.beginShunt(u,Math.PI);assert(!u.shunt);
reset(5);wall=true;r.beginShunt(u,Math.PI);assert(!u.shunt);wall=false;
tr.wrecks=[{x:400,y:1,z:400,kind:7}];r.beginShunt(u,Math.PI);assert(!u.shunt);tr.wrecks=[];
let count=0;
for(const hz of [24,60,120])for(const kind of [0,3,5])for(const angle of [Math.PI,-2.86]){
 const dt=1/hz;
 reset(kind);r.beginShunt(u,angle);assert(u.shunt);
 const gear=[],at=c.s;
 let span=0,t=0;
 while(u.shunt&&t<7){
  const {x,z,yaw,steer,wheelTravel}=c;
  r.tick(dt);r.maneuver(u,dt);t+=dt;
  const ds=c.wheelTravel-wheelTravel;
  if(Math.abs(ds)>1e-7){
   if(gear.at(-1)!==Math.sign(ds))gear.push(Math.sign(ds));
   const a=yaw+wrap(c.yaw-yaw)/2;
   close((c.x-x)*Math.cos(a)+(c.z-z)*Math.sin(a),0);
   close(Math.hypot(c.x-x,c.z-z),Math.abs(ds),.0001);
   assert.equal(ds<0,c.backing)
  }
  span=Math.max(span,Math.hypot(c.x-400,c.z-400));
  assert(Math.abs(c.steer-steer)<=3.21*dt);
  assert(Math.abs(wrap(c.yaw-yaw))<dt*1.14)
 }
 assert.deepEqual(gear,[1,-1,1]);
 assert(!u.shunt&&t<6&&span>3&&c.s-at>9);
 close(Math.hypot(c.x-400,c.z-400),0);close(wrap(c.yaw-3-angle),0);
 close(c.wheelTurn,angle);count++
}
const axle={kind:5,wheelTravel:-.3,axleOdometer:0,yaw:-Math.PI+.02,lastHeading:Math.PI-.02};
DronSteering.wheels(axle,.05);assert(axle.steer<0);close(axle.yawRate,.8);
const old=axle.steer;axle.lastHeading=axle.yaw;
DronSteering.wheels(axle,.05);assert(axle.steer>old&&axle.steer<0);
console.log('Three-point turns, signed travel, wrapped heading, blocked manoeuvres OK',count);
