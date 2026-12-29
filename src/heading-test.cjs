'use strict';
// Exercise the real cut, camera pan, observer projection and Vitok sprite.
const fs=require('node:fs'),assert=require('node:assert/strict');
for(const n of ['DronRender','DronAir','DronCinema','DronShock'])require('./'+n+'.js');
eval(fs.readFileSync('DronFleet.js','utf8').replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8')).replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')()).replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const fleet=DronFleet.create(require('./geo.json')),world={floor:()=>2,roof:()=>4,hit:()=>false};
DronFleet.flightBridge(world,{play(){}},fleet);
let cases=0;
for(const x of [65,825])for(const z of [40,860])for(const vr of [true,false])
for(const hz of [30,72])for(const outcome of ['hit','miss','loss']){
 const q={x,z},fail=outcome==='loss',hit=outcome==='hit'?q:null,sounds=[];
 const shot=DronCinema.create({size:900},world,fleet,{play(k){sounds.push(k)}},
  {vr,hour:vr?23:12},'avia',{fail,subject:hit,hit,msg:outcome},[x,z],vr);
 const start=shot.plane,fx=Math.sin(start.yaw),fz=-Math.cos(start.yaw);
 const project=p=>DronRender.project(shot.cam,vr?.92:1.88,p.x,p.y,p.z);
 const direction=(a,b)=>{
  const dx=b.x-a.x,dz=b.z-a.z;
  assert(Math.abs(dx*fz-dz*fx)<1e-6&&dx*fx+dz*fz>0,'approach direction');
 };
 const screenDir=Math.sign(project(shot.point).u-project(start).u);
 let visible=0,pan=false;
 while(shot.t<shot.duration){
  shot.step(1/hz);
  if(shot.t<2)direction(start,shot.plane);
  if(shot.stage==='pan')pan=true;
  if(fail)assert.equal(shot.strikes.length,0);
  const event=shot.cam.shock;
  if(!event||event.t>=-1e-8)continue;
  assert(pan);
  const p=DronFleet.aftershock.sprite(event.cloud,event.t);
  direction(p,shot.point);
  const loc=project(p);
  if(loc&&loc.u>0&&loc.u<1&&loc.v>0&&loc.v<1){
   assert.equal(Math.sign(project(shot.point).u-loc.u),screenDir);
   visible++;
  }
 }
 assert(pan);
 if(fail)assert(!shot.plane&&!visible);
 else assert(visible>0,'approach visible after pan');
 for(const k of ['rush','umpk'])assert.equal(sounds.filter(s=>s===k).length,fail?0:1);
 cases++;
}
console.log('Approach continuity verified for '+cases+' observer sequences');
