'use strict';
// Replay takeoff from a moving bed with the real flight bridge.
// The truck can stop, roll back or change streets partway through lift.
const fs=require('node:fs'),assert=require('node:assert/strict');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const pool=DronFleet.create(require('./geo.json')),world={hit:()=>false,roof:()=>2,floor:()=>2,road:()=>2};
const m=DronFleet.flightBridge(world,{play(){}},pool);
const lift=1.65;
for(const hz of [30,60,90])for(const mode of ['steady','stop','reverse','bend']){
 const dt=1/hz,c={x:400,y:2,z:400,yaw:0,speed:14};
 const r={cruise:72,home:{x:400,y:4.12,z:400},hits:0,t:0,total:0,traffic:{cars:[]},
  cam:{x:400,y:4.12,z:400,yaw:0,pitch:0},pack:{load:2},wrecks:[],assault:{pickup:c},roofYaw:0};
 m.begin(r);r.pilot.show=null;
 let time=0,peak=0,vx=0,vz=0;
 function step(h){
  time+=h;
  if(mode==='stop'&&time>=1.4)c.speed=0;
  if(mode==='bend')c.yaw=Math.min(Math.PI*.5,time);
  c.z-=Math.cos(c.yaw)*h*c.speed*(mode==='reverse'?-1:1);
  c.x+=Math.sin(c.yaw)*h*c.speed;
  Object.assign(r.home,{x:c.x,y:c.y+2.12,z:c.z})
 }
 for(let i=1;i<=2*hz;i++){
  const prev={...r.cam};
  r.t=r.total=i*dt;
  m.step(r,dt,step,false);
  const a=r.cam,X=(a.x-prev.x)/dt,Z=(a.z-prev.z)/dt;
  peak=Math.max(peak,Math.hypot(X,Z));
  assert(peak<20.01,mode+' camera jump at '+r.t);
  if(i>1)assert(Math.hypot(X-vx,Z-vz)<5,mode+' discontinuity at '+r.t);
  if(mode==='steady'&&r.t<=lift){
   const expected=400-14*r.t-6*r.t**3/(3*lift**2);
   assert(Math.abs(a.z-expected)<1e-6,'constant-speed lift changed')
  }
  vx=X;vz=Z
 }
 assert(Math.abs(r.cam.y-11.92)<.01&&Math.abs(vz+20)<.08);
 console.log(hz,mode,'peak',peak.toFixed(2))
}
