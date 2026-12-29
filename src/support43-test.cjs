'use strict';
// Time in the support system is the same absolute game minute as in the
// tablet clock, including saved games and midnight in the middle of a trip.
const assert=require('node:assert/strict');
require('./Campaign');
require('./DronAir');
require('./DronBattery');
const C=Campaign,{sin,cos}=Math;
const copy=o=>JSON.parse(JSON.stringify(o));
const fixture=()=>({open:['radio1'],objects:[],clock:0,reports:[],trips:7});
const minutes=1440+13*60+17;
const pack={credit:12000};
let s=fixture();
for(let i=0;i<2;i++){
 for(const key of ['art','avia']){
  assert.equal(C.supportLeft(s,key,minutes),2-i);
  assert(C.support(s,pack,key,1,1,()=>.9,minutes).miss);
  s=copy(s);
  assert.equal(C.supportLeft(s,key,minutes),1-i)
 }
 assert.equal(s.pending,'Вертолёт');
 assert(!s.artReply)
}
const paid=pack.credit;
assert.equal(paid,12000);
C.clearReply(s);
s.trips++;
for(const key of ['art','avia']){
 assert.equal(C.supportLeft(s,key,2879.99),0);
 assert.equal(C.support(s,pack,key,1,1,()=>assert.fail('third call'),2879.99),null);
 assert.equal(pack.credit,paid);assert(!s.pending);
 assert.equal(C.supportLeft(s,key,2880),2)
}
assert(C.support(s,pack,'art',1,1,()=>0,2880.25).fail);
assert.equal(C.supportLeft(s,'art',2880.25),1);
assert.equal(C.supportLeft(s,'avia',2880.25),2);
assert.equal(C.support(s,pack,'art',1,1,()=>assert.fail('not recovered'),4320),null);
assert(C.support(s,pack,'avia',1,1,()=>.99,4320).miss);
assert.deepEqual(C.recover(s,4320.25),['art']);
assert.equal(C.supportLeft(s,'art',4320.25),2);
assert.equal(C.supportLeft(s,'avia',4320.25),1);
const empty={credit:0};assert(C.support(s,empty,'art',1,1,()=>.99,4320.25).miss);assert.equal(empty.credit,0);
s.open=[];
assert.equal(C.support(s,pack,'art',1,1,()=>assert.fail(),4320.25),null);
assert.equal(C.supportLeft(s,'art',4320.25),1);
s.artReply=s.airborne=s.shelling=true;
C.clearReply(s);
assert(!s.pending&&!s.airborne&&!s.shelling&&!s.artReply);
const world={floor:()=>3,roof:()=>3};
const focus={x:200,z:340,y:3};
const near=(x,y)=>assert(Math.abs(x-y)<1e-6,x+' != '+y);
for(let i=0;i<16;i++){
 const a=i*Math.PI/8,pass=DronAir.rocketPass(t=>({
  x:focus.x+Math.sin(a)*(41-6*t),y:23-3*t,z:focus.z-Math.cos(a)*(41-6*t),roll:.2-t*.13
 }),()=>focus);
 for(const side of [-1,1]){
  const fire=.43,round=pass.round(fire,.77,side,world),q=pass.craft(fire),{from,to}=round;
  const X=from.x-q.x,Y=from.y-q.y,Z=from.z-q.z;
  const h=X*sin(q.yaw)-Z*cos(q.yaw),u=-X*cos(q.yaw)-Z*sin(q.yaw);
  const v=Y*cos(q.pitch)-h*sin(q.pitch);
  // Return to the helicopter mesh's original, pre-mirror vertex space.
  near(u*cos(q.roll)-v*sin(q.roll),side*2.4);
  near(v*cos(q.roll)+u*sin(q.roll),1.75);
  near(h*cos(q.pitch)+Y*sin(q.pitch),.698);
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
  const dist=Math.hypot(dx,dy,dz);
  near(dx/dist,sin(q.yaw)*cos(q.pitch));
  near(dy/dist,sin(q.pitch));
  near(dz/dist,-cos(q.yaw)*cos(q.pitch));
  assert(Math.abs(to.y-3)<.01);
  if(side===1)assert(Math.hypot(to.x-focus.x,to.z-focus.z)<.01)
 }
 const guns=DronBattery.create(focus,a,world).guns;
 for(const v of guns)near((v.x-focus.x)*sin(a)-(v.z-focus.z)*cos(a),0)
}
console.log('Daily limits, saves, midnight, cooldown, single response, 32 aligned launch/impact paths and battery row OK');
