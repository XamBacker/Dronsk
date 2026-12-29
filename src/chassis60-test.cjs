'use strict';
// Exercise the production pose, not an interpolated camera trajectory.
const assert=require('node:assert/strict'),fs=require('node:fs');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8'))
 .replace('return {vehicle,fixture,','return {parts,vehicle,fixture,'));
const pool=DronFleet.create(require('./geo.json'));
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b);
function scene(q,dist=12){
 const items=[];pool.draw(items,q,dist,3);return items
}
function hub(item,x){return ['x','y','z'].map((k,i)=>item[k]+x*item.matrix[i])}
const rows=[];
for(const kind of [0,1,2,3,4,5,7,9,10]){
 const tracked=kind===7||kind===9;
 const car={x:390,y:6,z:465,kind,yaw:.79,roll:.087,pitch:-.119,wheelTurn:0,wheelTravel:0,speed:9};
 const parts=pool.parts(car,12),N=parts.wheels.length;
 const base=scene(car);
 assert(N>0);
 const idle=base.slice(-N);
 for(const sign of [-1,1]){
  const steer=.44*sign;
  const turned=Object.freeze({...car,steer,wheelTurn:.15*sign,wheelTravel:1.75});
  const bend=scene(turned),wheels=bend.slice(-N);
  const lean=bend[0].roll-car.roll;
  if(tracked)near(lean,0);
  else assert(lean*sign>0&&Math.abs(lean)<.031);
  near(scene({...turned,speed:0})[0].roll,car.roll);
  near(scene({...turned,backing:true})[0].roll,bend[0].roll);
  near(scene(turned,85)[0].roll,bend[0].roll);
  assert.equal(base.length,bend.length);
  const repeat=scene(turned);
  for(let i=0;i<N;i++){
   const old=idle[i],w=wheels[i],axle=parts.axles[i>>1];
   const offset=(i%2?-1:1)*axle.track;
   const point=hub(w,offset),before=hub(old,offset);
   for(let j=0;j<3;j++){
    near(point[j],before[j]);
    for(let k=0;k<3;k++){
     let sum=0;
     for(let l=0;l<3;l++)sum+=w.matrix[j*3+l]*w.matrix[k*3+l];
     near(sum,k===j?1:0)
    }
   }
   assert.equal(old.mesh,w.mesh);
   assert.deepEqual(w.matrix,repeat[repeat.length-N+i].matrix);
   if(tracked||i<N-(kind===5?4:2))near(w.yaw,car.yaw);
   else assert((w.yaw-car.yaw)*sign>0)
  }
  if(!tracked){
   const inside=wheels[N-(sign>0?2:1)].yaw-car.yaw;
   const outside=wheels[N-(sign>0?1:2)].yaw-car.yaw;
   assert(Math.abs(inside)>Math.abs(steer)&&Math.abs(outside)<Math.abs(steer));
   if(kind===5)assert(Math.abs(wheels[N-4].yaw-car.yaw)<Math.abs(wheels[N-2].yaw-car.yaw));
  }
 }
 const flat={...car,yaw:0,roll:0,pitch:0};
 // At a quarter roll the bottom tread travels backwards in local +Z.
 const quarter=parts.axles[0].r*Math.PI/2;
 for(const direction of [1,-1]){
  const wheel=scene({...flat,wheelTravel:direction*quarter}).slice(-N)[0];
  near(wheel.matrix[5],-direction);
  if(tracked){
   const pivot=scene({...flat,wheelTurn:direction*quarter/parts.axles[0].track}).slice(-N);
   near(pivot[0].matrix[5],direction);near(pivot[1].matrix[5],-direction)
  }
 }
 rows.push([kind,N])
}
// Freeze a steering value in a real replay. Neither later edits to the
// live car nor switching spectator cameras may alter the wheel pose.
const world={hit:()=>false,roof:()=>2,floor:()=>2,road:()=>2};
const m=DronFleet.flightBridge(world,{play(){}},pool);
const q={kind:0,yaw:0,x:701,z:650,y:2,speed:11,edgeId:2,backing:true,steer:-.36};
const r={cruise:65,home:{x:701,y:2.25,z:690},hits:0,t:0,total:0,traffic:{cars:[q]},cam:{x:701,y:2.25,z:690,yaw:0,pitch:0},pack:{load:2},wrecks:[]};
m.begin(r);r.pilot.show=null;
function step(){r.t+=1/60;r.total+=1/60;return m.step(r,1/60,()=>{},false)}
for(let i=0;i<99;i++)step();
r.pilot.pos={x:q.x,y:1.55,z:q.z+16};r.look.yaw=0;r.pilot.yaw=Math.PI;
let c;for(let i=0;i<95&&!c;i++)c=step();
assert.equal(c?.car,q);m.crash(r,q);
const angle=scene(q).at(-1).yaw;q.steer=.29;
for(const eye of [0,1,0]){
 m.play(r,r.clip.contact-.15,eye);const items=[];m.drawPlayback(items,r,[]);
 near(r.playback.cars[0].steer,-.36);
 near(items.at(-1).yaw,angle)
}
console.log('Steering, fixed hubs, suspension, track pivot and replay OK',rows);
