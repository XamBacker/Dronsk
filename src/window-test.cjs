'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
require('./DronWind');require('./DronShock');
eval(fs.readFileSync('DronFleet.js','utf8').replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8')).replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')()).replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const city={floor(){return 2}},calls=[],audio={play:t=>calls.push(t)},pool=DronFleet.create(require('./geo.json'));
DronFleet.flightBridge(city,audio,pool);
const r={cam:{x:510,y:6,z:580,yaw:0,pitch:.1,fov:1.04,roll:0,optic:0},car:{speed:15,yaw:0},speed:54,t:0,route:{}};
DronShock.order(r,{x:510,z:490},city);
const sample=DronShock.sampler(),v={F:[0,0,-1],R:[1,0,0],U:[0,1,0]};
let n=0,hot=0;
for(let i=0;i<18*60;i++){
 DronShock.step(r,1/60,audio);
 const lights=[];DronShock.select(r,lights);
 if(lights.length)hot++;
 if(i%3)continue;
 const a={};sample(a,v,r.cam,[],false,i%2);
 if(a.shock){
  assert.equal(a.shock.data.length,a.shock.n*16);assert.equal(a.shock.n%6,0);
  assert(a.shock.n<=480*6);
  const c=sample({},v,r.cam,[],true,true);
  assert(c.every(q=>Number.isFinite(q.x+q.y+q.z+q.scale)));
  n++
 }
}
assert.deepEqual(calls,['rush','umpk']);assert(hot>75&&n>230&&!r.cam.shock);
const measurements=[];
let marks=0;
const g={beginPath(){},closePath(){},save(){},restore(){},moveTo(){},lineTo(){},fillRect(){marks++},stroke(){},fill(){marks++}};
for(const vr of [false,true]){
 r.cam.vr=vr;r.route={};DronWind.step(r,0);const list=r.wind.pool,initial=list.map(p=>p.z);
 r.cam.z-=.225;DronWind.step(r,.015);
 assert(list.filter((q,j)=>q.z-initial[j]>.225).length>=59);
 for(let i=0;i<720;i++){
  const last=marks;
  r.cam.z-=.25;r.t+=1/60;r.cam.yaw=Math.sin(i/120)*3;
  DronWind.step(r,1/60);
  DronWind.draw(g,r,640,360,0);
  measurements.push(marks-last);
  assert.equal(list.length,94);assert(list.every(o=>Number.isFinite(o.x+o.y+o.z)));
 }
}
assert(marks>1300);const before=marks;r.speed=0;DronWind.draw(g,r,640,360,0);assert.equal(before,marks);
console.log({n,hot,sounds:calls,marks,max:Math.max(...measurements)})
