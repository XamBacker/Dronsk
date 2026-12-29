'use strict';
// Replay level-flight chases with actual vehicle bodies, the flight bridge,
// collision sweep and the production traffic clock. No artificial catch event.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
require('./Source/Rules');require('./DronTraffic');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
let seed=913;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const flat={floor:()=>0,road:()=>0,hit:()=>false,roof:()=>0};
const pool=DronFleet.create(require('./geo.json')),bridge=DronFleet.flightBridge(flat,{play(){}},pool);
const types=['pickup','suv','van','truck','lorry','apc'];
const lengths=[5.32,4.84,4.48,8.44,7.84,7.04];
const speeds=VitokRules.speed;
function street(k,tier=0,world=flat,start=110,end=790){
 const net=DronTraffic.create(p,world,null,true);
 const id=p.edges.find(e=>e.i===tier&&!e.site).id;
 const total=end-start,t=total/14,route={ids:[id],total,seconds:t,times:[0,t],points:[[start,125],[end,125]]};
 const c={kind:k,friendly:false,age:0,speed:speeds[types[k]][0]/3.6,yaw:Math.PI/2,x:start,z:125,y:0,
          route,phase:0,wheelTravel:0,wheelTurn:0,roll:0,pitch:0,jam:false,cage:k===5};
 net.cars.push(c);
 return {c,net}
}
function chase(k,fast,hz,tier=0){
 const {c,net}=street(k,tier);
 const d=1/hz;
 // Run in the open until the lateral lane offset has fully settled.
 for(let i=0;i<2*hz;i++)net.update(d,null);
 const x=c.x-2*lengths[k]+.2,z=c.z,y=1.45,yaw=c.yaw;
 const cruise=(fast?speeds.racing:speeds.player)[1];
 const r={home:{x,y,z},cam:{x,y,z,yaw,pitch:0},t:3,total:3,hits:0,traffic:net,pack:{load:2},cruise,wrecks:[]};
 bridge.begin(r);r.pilot.show=null;r.pilot.speed=cruise/3.6;
 const start=c.x-x;
 let result,phase=0,peak=0,repeat=0,dips=0,elapsed=0,gain=null,slow=Infinity;
 function tick(dt){
  net.update(dt,r.cam);elapsed+=dt;
  if(c.pulse===0&&phase)dips++;
  phase=c.pulse;
  if(!dips)peak=Math.max(peak,c.speed*3.6);
  else if(phase)repeat=Math.max(repeat,c.speed*3.6);
  else slow=Math.min(slow,c.speed*3.6)
 }
 for(let i=0;i<21*hz&&!result;i++){
  r.t+=d;r.total+=d;result=bridge.step(r,d,tick,false);
  if(gain===null&&elapsed>=2.2-1e-8)gain=c.x-r.cam.x-start
 }
 assert.equal(result?.car,c,'No intersection for '+types[k]);
 return [types[k],hz,fast,dips,+elapsed.toFixed(2),+gain.toFixed(2),+peak.toFixed(1),+repeat.toFixed(1),+slow.toFixed(1)]
}
function backTest(k,wall=false,blocked=false,hz=60){
 const w={...flat,hit:(x,y,z)=>blocked&&Math.abs(z-126.35)>1.9};
 const {c,net}=street(k,0,w);
 const dt=1/hz;
 // Head-on approach on the next lane. Do not trigger a shoulder skid.
 for(let i=0;i<5*hz;i++)net.update(dt,null);
 if(wall)net.wrecks=[{x:c.x+22,z:c.z,kind:4,y:0,yaw:c.yaw}];
 const point={x:c.x+4.5*lengths[k],y:1.75,z:c.z+1,yaw:c.yaw};
 let retreat=-1,swing=-1,forward=-1,maxSpeed=0,steps=0,change=0,free=100;
 for(let i=0;i<8*hz;i++){
  const x=c.x,z=c.z,a=c.yaw;
  net.update(dt,wall?null:point);
  if(!net.cars.includes(c))break;
  if(c.backing&&retreat<0)retreat=i*dt;
  if(c.backing&&c.mode!=='turn')maxSpeed=Math.max(c.speed,maxSpeed);
  if(c.mode==='turn'&&swing<0)swing=i*dt;
  if(net.wrecks.length)free=Math.min(free,Math.hypot(c.x-net.wrecks[0].x,c.z-net.wrecks[0].z));
  steps=Math.max(steps,Math.hypot(c.x-x,c.z-z));change=Math.max(change,Math.acos(Math.cos(c.yaw-a)));
  if(swing>0&&c.mode==='road'&&Math.sin(c.yaw)<-.99&&c.x<x){forward=i*dt;break}
 }
 return [k,retreat,swing,forward,maxSpeed,steps,change,free].map(a=>+a.toFixed(3))
}
function corner(k,boost,side,hz,wall=false){
 const {c,net}=street(k,0,wall?{...flat,hit:()=>true}:flat);
 const r=c.route;
 r.points=[[120,380],[180,380],[180,380+side*220]];
 r.ids=[0,0];r.times=[0,60/14,280/14];r.total=280;r.seconds=20;
 const dt=1/hz;
 let entry=0,apex=0,angle=0,exit=0,wrongSide=0;
 for(let j=0;j<hz*25&&net.cars.includes(c);j++){
  const view=boost&&c.s>36?{x:c.x-4*Math.sin(c.yaw),y:1.75,z:c.z+4*Math.cos(c.yaw),yaw:c.yaw}:null;
  net.update(dt,view);
  if(c.s<=60)entry=c.speed*3.6;
  if(Math.abs(c.s-60)<1)apex=Math.max(apex,c.speed*3.6);
  angle=Math.max(Math.abs(c.slip),angle);
  if(c.slip*side>.001)wrongSide++;
  if(c.s>92){exit=c.slip;break}
 }
 return [entry,apex,angle*180/Math.PI,exit,wrongSide].map(a=>+a.toFixed(3))
}
const dipsByType=[6,5,4,3,4,5];
let races=0,turns=0,reverse=0;
for(let k=0;k<6;k++){
 const [cruise,launch,peak,low]=speeds[types[k]];
 assert(launch>speeds.racing[1]&&peak>speeds.player[1]&&peak<speeds.racing[1]&&low<speeds.player[1]&&cruise<peak);
 const ranges=[[],[]];
 for(const hz of [24,30,45,60,72,90,120]){
  for(const tier of [0,1,2])for(const fast of [false,true]){
   const q=chase(k,fast,hz,tier);
   assert(q[5]>0&&q[6]===launch&&q[7]===peak&&q[8]===low,q.join(' '));
   assert(fast?q[3]>=1&&q[3]<=2:q[3]===dipsByType[k],q.join(' '));
   ranges[+fast].push(q[4]);races++
  }
  for(const side of [1,-1]){
   const normal=corner(k,false,side,hz),hot=corner(k,true,side,hz);
   assert(hot[0]>normal[0]+4&&hot[1]>normal[1]+4,[k,hz,normal,hot].join());
   assert.equal(normal[2],0);
   assert(hot[2]>3&&hot[2]<9&&hot[3]===0&&hot[4]===0,[k,hz,hot].join());
   assert.equal(corner(k,true,side,hz,true)[2],0);turns++
  }
  const b=backTest(k,false,false,hz);
  assert(b[1]>0&&b[2]>b[1]&&b[3]>b[2]&&b[3]-b[1]<3.2&&b[4]>8,b.join());
  assert(b[5]*hz<22&&b[6]*hz<4,b.join());
  const tight=backTest(k,false,true,hz);assert(tight[1]>0&&tight[2]<0&&tight[3]<0);
  reverse++
 }
 console.log(types[k],dipsByType[k],'dips, normal / fast (seconds)',ranges.map(z=>[Math.min(...z),Math.max(...z)]))
}
// First acceleration belongs to a chase, not every second pulse.
{
 const {c,net}=street(1);
 const close=()=>({x:c.x-6,z:c.z,y:1.55,yaw:c.yaw});
 for(let j=0;j<485;j++)net.update(1/60,close());
 assert(c.pursuit);
 net.update(1/60,{x:c.x-80,z:c.z,y:3,yaw:c.yaw});
 assert(!c.pursuit);
 for(let j=0;j<75;j++)net.update(1/60,close());
 assert.equal(c.speed,speeds.suv[1]/3.6)
}
// A loaded truck must keep moving for at least 200s, even after gaining
// time in a chase. Snapshot and restore the actual cursor on a map route.
require('./Campaign');
{
 const net=DronTraffic.create(p,flat,null,true);
 const slot={x:57,z:250},truck=net.cargo(slot,'EW','x',6);
 assert(truck);
 const state={objects:[{id:'x',delivery:{}}]};
 for(let j=0;j<28*60&&truck.phase-truck.age<.45;j++){
  net.update(1/60,{x:truck.x-6*Math.sin(truck.yaw),z:truck.z+6*Math.cos(truck.yaw),y:1.8,yaw:truck.yaw})
 }
 assert(truck.phase>truck.age+.1);
 Campaign.snapshot(state,net);
 const saved=structuredClone(state.objects[0].delivery);
 assert.equal(saved.phase,truck.phase);
 net.kill(truck);const back=net.cargo(slot,'EW','x',6,saved);
 assert.equal(back.phase,truck.phase);
 assert(Math.hypot(truck.x-back.x,truck.z-back.z)<.001);
 let arrived,previous=back.phase;
 for(let j=0;j<60*260&&!arrived;j++){
  const [delivery]=net.update(1/60,{x:back.x-8*Math.sin(back.yaw),z:back.z+8*Math.cos(back.yaw),y:1.8,yaw:back.yaw});
  assert(back.phase>previous,'truck waited for minimum journey time');
  previous=back.phase;arrived=delivery
 }
 assert.equal(arrived,back);assert(back.age>=200);
 console.log('Cargo restored, delivery after',back.age.toFixed(2),'s')
}
console.log({races,turns,reverse});
