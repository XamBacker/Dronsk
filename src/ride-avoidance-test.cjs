'use strict';
const assert=require('node:assert/strict');
require('./RideAvoidance.js');
const {sample,penalty}=globalThis.RideAvoidance;
const sizes=[[2.02,1.86,5.32],[2.10,2.06,4.84],[2.06,2.17,4.48],[2.78,3.11,8.44]];
const road=()=>({times:[0,12],seconds:12,points:[[0,120],[0,0]],ids:[0]});
const base=(r,t,l)=>({x:l,y:0,z:120-t*10,yaw:0,speed:10,edgeId:0});
const world={floor:()=>0,road:()=>0};
function scenario(wrecks,rules=world,lane=0,kind=0){
 const r=road(),raw=JSON.stringify(r);
 const at=t=>sample(r,t,lane,wrecks,base,rules,sizes,kind);
 return {r,at,check(){
  let prev=at(0);
  assert.deepEqual(prev,base(r,0,lane));
  for(let i=1;i<=720;i++){
   const q=at(i/60);
   assert(Math.abs(q.x-prev.x)<.17,'side jump '+i);
   assert(Math.abs(q.yaw-prev.yaw)<.06,'yaw jump '+i);
   prev=q
  }
  assert.deepEqual(at(12),base(r,12,lane));
  assert.equal(penalty(r,lane,kind),0);
  assert.equal(JSON.stringify(r),raw)
 }}
}
const body={x:0,y:0,z:60,yaw:0,kind:0};
for(const x of [-.6,.6]){
 const ride=scenario([{...body,x}]);ride.check();
 assert.equal(Math.sign(ride.at(6).x),-Math.sign(x));
 assert(Math.abs(ride.at(6).x-x)>2.24)
}
for(const side of [-1,1]){
 const obstacle={...world,hit:(x,y,z)=>side*x>1.2};
 const ride=scenario([body],obstacle);ride.check();
 assert(Math.abs(ride.at(6).x)>2.15&&Math.sign(ride.at(6).x)===-side)
}
for(const y of [-6,6]){
 const ride=scenario([{...body,y}]);ride.check();
 assert.deepEqual(ride.at(6),base(ride.r,6,0))
}
for(const [lane,kind] of [[0,0],[.76,1],[.68,3]]){
 const ride=scenario([{...body,kind:3,yaw:Math.PI*.5}],world,lane,kind);
 ride.check();assert(Math.abs(ride.at(6).x)>5.2)
}
{
 const ride=scenario([body,{...body,x:.5,z:51}]);ride.check();
 assert(Math.abs(ride.at(6.5).x)>2)
}
{
 const list=[],ride=scenario(list);
 const initial=ride.at(4.5);list.push({...body,x:.76});
 assert.deepEqual(ride.at(4.5),initial);
 assert(Math.abs(ride.at(4.51).x)<.02);
 assert(ride.at(6).x<-1.35);
 assert.deepEqual(ride.at(11),base(ride.r,11,0))
}
{
 const ride=scenario([body],{...world,hit:()=>true});
 ride.at(0);assert(penalty(ride.r)>0)
}
{
 // A thrown wreck can settle on the path without changing array identity.
 const b={...body,x:-10,origin:{}},truck=scenario([b],world,.68,3);
 assert.equal(truck.at(2).x,.68);
 b.x=.5;b.origin=null;
 assert.equal(truck.at(2.1).x,.68);
 assert(Math.abs(truck.at(6).x-b.x)>2.5);
 b.x=12;
 assert.equal(truck.at(6).x,.68)
}
console.log('Ride detours: both sides, wall, deck, trucks, groups, fresh wreck, blocked lane and clock OK');
