'use strict';
// Exercise the actual patrol driver in isolation from routing and combat.
// Assault uses metres as the route clock, in contrast with normal traffic.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./Source/Rules');require('./DronTraffic');
const flat={floor:()=>0,road:()=>0,hit:()=>false,roof:()=>0};
const names=['pickup','suv','van','truck','lorry','apc',null,'tank'];
const close=(a,b)=>assert(Math.abs(a-b)<.0001,a+' ≠ '+b);
const camera=(c,d,heading=c.yaw,h=2)=>({x:c.x+d*Math.sin(c.yaw),z:c.z-d*Math.cos(c.yaw),y:h,yaw:heading});
function run(kind,roadClass=0,world=flat){
 const net=DronTraffic.create(p,world,null,true);
 const id=p.edges.find(e=>e.i===roadClass&&!e.site).id;
 const r={ids:[id],total:650,seconds:650,times:[0,650],points:[[120,170],[770,170]]};
 const c=net.formation.vehicle(kind,false,r);
 Object.assign(c,net.ride(r,35,1,kind),{s:35,phase:35,speed:VitokRules.speed[names[kind]][0]/3.6});
 let time=0;
 function step(cam,dt=1/60,opts={}){
  time+=dt;
  const before=[c.x,c.z,c.yaw,c.s,c.speed,c.phase];
  const m=net.formation.motion(c,dt,time,cam,{s:c.phase,roadClass,width:3,free:60,evade:true,canTurn:true,...opts});
  assert.deepEqual(before,[c.x,c.z,c.yaw,c.s,c.speed,c.phase],'controller must not advance route cursor');
  assert(Number.isFinite(m.accel+m.brake+m.speed+m.offset+m.slip+m.pivotDelta));
  assert(Math.abs(m.offset)<=3&&Math.abs(m.pivotDelta)<=1.72*dt);
  c.speed=Math.max(0,c.speed+Math.min(m.accel*dt,Math.max(-m.brake*dt,m.speed-c.speed)));
  c.s+=c.speed*dt;c.phase+=c.speed*dt;c.x+=c.speed*dt;c.slip=m.slip;
  if(m.pivot)c.yaw+=m.pivotDelta;
  return m
 }
 return {net,c,step}
}
let checks=0;
for(const kind of [0,1,2,3,4,5,7]){
 const rates=VitokRules.speed[names[kind]];
 for(const [tier,f] of [1,.89,.76,.59].entries()){
  const {step,c}=run(kind,tier);
  close(step(null).speed,rates[0]*f/3.6);
  assert(!step(camera(c,2,0,95)).pursuit);
  assert(!step({...c,kind:0}).pursuit);
  assert(!step({...c,kind:null,y:NaN}).pursuit);
  assert(!step(camera(c,-3),1/60,{evade:false}).pursuit);
  c.friendly=true;
  assert(!step(camera(c,-2)).pursuit);
  checks++;
 }
 if(kind===7)continue;
 for(const hz of [25,60,120]){
  const {c,step}=run(kind);
  const seen=[];
  for(let i=0;i<6*hz;i++){
   const m=step(camera(c,-4),1/hz);
   assert(m.pursuit&&!m.turn&&!m.pivot);
   seen.push(m);
   if(i===hz)close(c.speed,rates[1]/3.6);
  }
  for(const [t,pulse,idx] of [[1,1,1],[2.45,0,3],[3.5,2,2],[5,0,3],[5.8,1,2]]){
   const q=seen[Math.floor(t*hz)];
   assert.equal(q.pulse,pulse);close(q.speed,rates[idx]/3.6)
  }
  const gone=step(camera(c,-90));
  assert(!gone.pursuit&&!gone.pulse);
  if(kind===5)assert(c.puffs.length);
  checks++
 }
}
for(const kind of [0,5]){
 const {c,step}=run(kind);
 const m=step(camera(c,22));
 assert(m.turn);
 assert(!step(camera(c,22)).turn,'one route reversal per encounter');
 const q=run(kind);
 let drift=0;
 for(let i=0;i<90;i++){
  const m=q.step(camera(q.c,20,q.c.yaw+Math.PI));
  drift=Math.max(drift,Math.abs(m.offset));
 }
 assert(drift>.5);
 const blocked=run(kind,0,{...flat,hit:()=>true});
 for(let i=0;i<20;i++){
  const m=blocked.step(camera(blocked.c,20,blocked.c.yaw+Math.PI));
  assert(!m.offset&&!m.turn)
 }
}
{
 const {step,c}=run(7);
 let turned=0;
 for(let i=0;i<80;i++){
  const m=step(camera(c,-3));
  if(m.pivotDelta){
   assert(c.puffs?.some(p=>p.pivot));
   close(c.speed,0);turned+=m.pivotDelta
  }
 }
 close(Math.abs(turned),70*Math.PI/180);
 assert(c.speed>0);
 const closed=run(7,0,{...flat,hit:()=>true});
 assert(!closed.step(camera(closed.c,-3)).pivot)
}
console.log('Assault motion',checks,'profiles, pulse timing, skid, blocked shoulder, track pivot and smoke OK');
