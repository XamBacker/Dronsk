'use strict';
// Same camera, vehicle track and random stream for the two pickup modes.
// Work counts use collision samples rather than machine-dependent timings.
const fs=require('node:fs'),assert=require('node:assert/strict');
require('./DronPursuit');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const D=DronPursuit,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
let samples=0,pairs=0,worst=0;
function make(assault,speed){
 let seed=500;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const route={seconds:200},pickup={x:0,y:0,z:0,yaw:0,phase:0,route,speed};
 const traffic={ride:(branch,t)=>({x:0,y:0,z:-t*(assault?1:speed)})};
 const cam={x:0,y:2.38,z:0,yaw:0,pitch:.04};
 const r={route,traffic,car:{...pickup},cam,pack:{car:1},t:0,total:0,readyAt:8,clearAt:0,falls:[]};
 if(assault)r.assault={pickup};
 let checks=0,wall=false;
 const w={floor:()=>0,roof:()=>0,hit(x,y,z){checks++;return y<.05||(wall&&z< -17&&z> -18.8&&y<15)}};
 const b=r.incoming=D.start(r,w,rand);
 const pose=()=>{
  let model;
  D.draw([],r,{drawQuad(_,q){model=q}});
  return model
 };
 assert(!b.hidden&&Math.abs(b.a)<.5);
 return {r,b,wall(){wall=true},step(dt){
  const before=pose();
  checks=0;r.t+=dt;r.total+=dt;pickup.phase+=speed*dt;
  pickup.z=cam.z=-pickup.phase;
  D.cover(r,w,pickup);r.car={...pickup};
  const f=D.advance(r,b,w,dt),after=pose();
  assert(!b.scraped&&!w.hit(b.x,b.y,b.z));
  if(assault){
   assert(Math.abs(after.yaw-before.yaw)<=dt*4.31);
   assert(Math.abs(after.lean-before.lean)<=dt*3.21);
   assert(dist(before,after)<33*dt);
   worst=Math.max(checks,worst);
   assert(checks<1900,'Excessive ray tests for one tick');
  }
  return f
 }}
}
for(const hz of [30,60,90]){
 const dt=1/hz;
 for(const speed of [0,14]){
  const operation=make(false,speed),battle=make(true,speed);
  assert.equal(operation.b.limit,battle.b.limit);
  assert(battle.b.limit>battle.r.readyAt);
  while(battle.r.t<8.3){
   operation.step(dt);battle.step(dt);
   assert(dist(operation.b,battle.b)<1e-6,'Different open-street approach');
   assert(!battle.b.direct&&!battle.b.avoid);
   samples++
  }
  pairs++
 }
 const test=make(true,0);
 test.wall();
 let f=0,passedWall=false;
 while(f<1&&test.r.t<18){
  f=test.step(dt);
  if(test.b.avoid||test.b.direct)passedWall=true
 }
 assert(passedWall,'Expected a wall on the original arc');
 assert.equal(f,1);
 assert(dist(test.b,test.r.cam)<.01)
}
console.log({pairs,samples,worst});
