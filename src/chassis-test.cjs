'use strict';
// Run separately via node chassis-test.cjs. Does not require a GPU or a DOM.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','DronChassis'])require('./'+f);
const flat={floor:()=>1,road:()=>1.21};
const empty={edges:[{i:0},{i:2}],rail:[[0,-50],[0,50]],rails:[[0,0]],cross:[0]};
const initial=(vr=false)=>({cam:{yaw:0,pitch:.16,vr},route:{},t:0});
function straight(road,under,rate,vr,stab,speed=11){
 const r=initial(vr),city={...empty,cross:under?[0]:[]};
 let max=0,roll=0,head=0,dust=0,squares=0,peaks=0;
 for(let i=0;i<4*rate;i++){
  const t=r.t=i/rate,yaw=Math.PI*.5+(t>2.9?(t-2.9)*.81:0);
  r.car={x:-19+t*speed,y:1.21,z:0,yaw,speed,edgeId:road};
  r.cam.yaw=yaw;
  DronChassis.step(r,i?1/rate:0,stab,flat,city);
  assert.equal(r.cam.pitch,.16);assert.equal(r.cam.yaw,yaw);
  const items=[];DronChassis.draw(items,r,[]);
  const q=items[0];
  const n=r.chassis.stamp;DronChassis.draw([],r,[]);assert.equal(r.chassis.stamp,n);
  assert(items.length<=53);
  if(stab)assert.equal(r.cam.roll,0);
  if(i<rate*2.7){
   max=Math.max(max,q.y-1.21);squares+=(q.y-1.21)**2;peaks++;
  }
  roll=Math.max(roll,q.roll);head=Math.max(head,Math.abs(r.cam.roll));
  for(const a of items.slice(1)){
   assert.equal(a.plume,'dust');assert(a.alpha>0&&a.alpha<1);dust+=a.alpha/rate;
  }
 }
 return {max,roll,head,dust,rms:Math.sqrt(squares/peaks)}
}
const main=straight(0,true,60,false,false);
const rough=straight(1,true,60,false,false);
const joint=straight(0,false,60,false,false);
const fixed=straight(1,true,60,false,true),vr=straight(1,true,60,true,false);
assert(rough.rms>main.rms*2&&rough.dust>main.dust*2);
assert(joint.max>.098&&joint.max>main.max*3);
assert(main.roll>.053&&main.head>.026);
assert(fixed.roll===rough.roll&&fixed.head===0);
assert(vr.head>0&&vr.head<.014&&vr.head<=rough.head*.21);
assert.equal(straight(0,true,60,false,true,0).dust,0);
for(const hz of [30,45,90,120]){
 const v=straight(1,true,hz,false,false);
 assert(Math.abs(v.roll-rough.roll)<.009);assert(Math.abs(v.rms-rough.rms)<.004)
}
let seed=5345;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const world=DronWorld.build(p,{tri(){},quad(){},box(){}}),net=DronTraffic.create(p,world);
let legs=0,ticks=0,peakDust=0;
for(let g=0;g<p.gids.length;g++){
 const r=initial(g%2===0);
 for(const route of CityTrips.trips(p,g,g%p.yids.length,(g+5)%p.gids.length)){
  r.route=route;legs++;
  for(let n=0;n<=route.seconds*45;n++){
   r.t=n/45;r.car=net.ride(route,r.t);r.cam.yaw=r.car.yaw+.7;
   const before={...r.car};DronChassis.step(r,n?1/45:0,g%3===0,world,p);
   assert.deepEqual(before,r.car);
   const items=[];DronChassis.draw(items,r,[]);
   if(!n)assert.equal(items.length,1);
   const b=items[0];assert(Math.abs(r.cam.y-r.car.y-2.38)<.2);
   assert(Math.abs(r.cam.roll)<.068&&Math.abs(b.roll)<=.19&&Math.abs(b.pitch)<=.3);
   for(const a of items)assert(Number.isFinite(a.x+a.y+a.z));
   peakDust=Math.max(peakDust,items.length-1);ticks++
  }
 }
}
assert(peakDust>10&&peakDust<=52);
console.log({legs,ticks,peakDust,main,rough,joint});
