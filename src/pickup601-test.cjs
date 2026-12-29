'use strict';
// Pickup camera is over the bed. The swept nose extends 4.18 m ahead of it.
const assert=require('node:assert/strict');
require('./RideAvoidance.js');
const {sample,penalty}=RideAvoidance;
const route=()=>({times:[0,12],seconds:12,points:[[0,120],[0,0]],ids:[0]});
const road=(r,t,lane)=>({x:lane,y:0,z:120-t*10,yaw:0,speed:10,edgeId:0});
const sizes=[[2.02,1.86,5.32],null,null,[2.78,3.11,8.44],null,null,null,[3.48,2.80,6.72]];
const flat={floor:()=>0,road:()=>0},bridge={floor:()=>-6,road:()=>0};
const p={edges:[{a:[0,120],b:[0,0],w:120,i:0}]};
const ride=(r,t,ws,w=flat)=>sample(r,t,0,ws,road,w,sizes,0,p);
const hull={kind:7,x:-16,y:0,z:60,yaw:0,detached:true};
const tower={fragment:true,x:-4.7,y:0,z:60,yaw:Math.PI/2};
const r=route(),wrecks=[{...hull}];
assert.equal(ride(r,0,wrecks).x,0);
wrecks[0].debris={...tower};
ride(r,0,wrecks);
assert(ride(r,6,wrecks).x>2.2,'gun projects onto road');
wrecks[0].debris.x=0;wrecks[0].debris.yaw=0;
ride(r,0,wrecks);
assert(ride(r,6,wrecks).x< -2.6||ride(r,6,wrecks).x>2.6,'detached turret');
wrecks[0].debris.x=16;
assert.equal(ride(r,6,wrecks).x,0,'clear again');
// A wreck on a bridge cannot be bypassed along an imaginary shoulder.
// The route chooser must reject this leg. A new obstruction during the
// ride instead leads to physical braking before either bumper overlaps.
for(const late of [false,true]){
 const path=route(),list=[];
 if(late)ride(path,3,list,bridge);
 list.push({x:0,z:60,y:0,kind:3,yaw:Math.PI/2});
 let last,slowing=false;
 for(let i=late?180:0;i<=720;i++){
  const q=ride(path,i/60,list,bridge);
  assert.equal(penalty(path),Infinity);
  assert(q.z-4.18>60+1.39);
  if(last)assert(q.z<=last.z&&last.z-q.z<.18);
  if(q.speed>0&&q.speed<10)slowing=true;
  last=q
 }
 assert(slowing&&last.blocked&&last.speed===0);
 list[0].y=-6;
 assert.equal(ride(path,6,list,bridge).z,60);
 assert.equal(penalty(path),0)
}
console.log('Pickup clears turret and gun, brakes for a blocked bridge, and ignores lower levels')
