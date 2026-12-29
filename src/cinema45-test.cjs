'use strict';
// Exercise the visuals on a shared scene clock, without starting a campaign.
const fs=require('node:fs'),assert=require('node:assert/strict');
for(const n of ['DronPursuit','DronCinema','DronAir','DronBattery','DronShock'])require('./'+n);
eval(fs.readFileSync('DronRender.js','utf8').replace('G.DronRender={create','G.DronRender={view,orient,billboards,observerClouds,create'));
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const R=DronRender,fleet=DronFleet.create(require('./geo.json')),world={floor:()=>2,roof:()=>2,hit:()=>false};
const p={size:900},near=(x,y)=>assert(Math.abs(x-y)<1e-6,x+' != '+y);
const clouds=cam=>{
 const list=[];R.observerClouds(list,R.view(cam,cam.vr?.94:1.88),cam);
 assert(list.length>0&&list.length<=9&&list.every(q=>q.alpha>=0&&q.alpha<.4&&q.d>0&&q.d<100));return list
};
function jet(shot){
 const q=shot.plane,b=R.orient(q),v=shot.items.filter(o=>o.plume==='vortex');
 const m=shot.items.filter(o=>o.plume==='motor');
 assert.equal(v.length,24);assert.equal(m.length,2);
 for(const [j,s] of [-1,1].entries()){
  for(const [i,key] of ['x','y','z'].entries()){
   near(m[j][key]-q[key],s*.65*b[i]+5.65*b[6+i]);
   near(v[j*12][key]-q[key],s*6*b[i]+.07*b[3+i]+3.39*b[6+i]);
   for(let h=j*12+1;h<(j+1)*12;h++)near(v[h][key],v[h-1][key]+v[h-1]['d'+key])
  }
 }
}
const audio={play(){}};
for(const vr of [true,false]){
 const source={hour:vr?23:12,vr};
 for(const [x,z] of [[43,450],[805,350],[540,710],[430,106]]){
  const origin={x,z,yaw:3.71};
  const across=Math.abs(x-450)>Math.abs(z-450);
  const far=q=>(across?x:z)<450?(across?q.x:q.z)>900:(across?q.x:q.z)<0;
  const shot=DronCinema.escort(p,world,fleet,audio,source,origin,vr,{x,z,y:91});
  assert(far(shot.site)&&far(shot.plane));
  jet(shot);const cloud=clouds(shot.cam);assert.deepEqual(clouds(shot.cam),cloud);
  shot.step(.93);jet(shot);assert.notDeepEqual(clouds(shot.cam),cloud);
  assert(shot.panEnd-shot.panStart<2.1);
  shot.step(shot.impact-shot.t+.01);
  assert(!shot.plane&&!shot.heli&&shot.items.some(q=>q.main));
  const order=DronCinema.create(p,world,fleet,audio,source,'avia',{hit:{x,z}},[x,z],vr);
  jet(order);order.step(2.84);jet(order);clouds(order.cam);
  assert(order.panEnd-order.panStart<2.2);
  const sounds=[];
  const smoke=DronCinema.smoke(p,world,fleet,{play:k=>sounds.push(k)},source,origin,vr);
  assert(smoke.smoke&&!smoke.result.hit&&!smoke.result.fail&&!smoke.jet);
  assert(smoke.duration<3&&smoke.battery.guns.every(far));
  assert.equal(smoke.point.x,x);assert.equal(smoke.point.z,z);
  const leaves=smoke.items.find(o=>o.stride===7).mesh;
  let tall=0,left=0,right=0;const a=smoke.battery.guns[1].yaw;
  for(let i=0;i<leaves.length;i+=7){
   const u=leaves[i]*Math.cos(a)+leaves[i+2]*Math.sin(a);
   left=Math.min(u,left);right=Math.max(u,right);
   if(leaves[i+1]>14)tall++
  }
  assert(left< -150&&right>150&&tall>100);
  clouds(smoke.cam);
  while(!smoke.step(1/48)){
   assert.equal(smoke.strikes.length,0);
   assert(!smoke.cam.shock&&!smoke.plane);
   assert(!smoke.items.some(o=>o.soot<0||o.plume==='fire'))
  }
  assert.deepEqual(sounds,['tank','tank','tank','tank','tank'])
 }
}
const lamp=t=>{
 const items=[],cam={x:0,y:0,z:30};
 DronPursuit.draw(items,{incoming:{x:0,y:0,z:0,yaw:2,roll:.32,lean:.1},falls:[],total:t,cam},fleet);
 const dot=items.find(v=>v.plume==='led'),b=items[0].matrix;
 assert(dot);for(const [i,key] of ['x','y','z'].entries())near(dot[key],-.036*b[3+i]-.181*b[6+i]);
 for(const sw of [false,true])assert.equal(R.billboards(items,R.view(cam,1.8),sw)[0].t,2.25);
 return dot.alpha
};
assert(lamp(0)>lamp(.4)+.6);
const falling=[];
DronPursuit.draw(falling,{falls:[{x:0,y:0,z:0,yaw:1,lean:.3,roll:.13,time:.1,at:1}],total:1.1,cam:{}},fleet);
assert(!falling.some(o=>o.plume==='led'));
console.log('Far-edge interception, twin jet trails, stereo clouds, smoke-only volley, tree cover and pursuit diode OK')
