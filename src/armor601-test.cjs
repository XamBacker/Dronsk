'use strict';
// Use the motion planner and cached triangle meshes included in the offline build.
const fs=require('node:fs'),assert=require('node:assert/strict'),read=f=>fs.readFileSync(f,'utf8');
eval(read('DronFleet.js')
 .replace('/*FLEETSRC*/',()=>read('FleetSource.js'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>read('FlightBridge.txt'))
 .replace('G.DronFleet={create,','G.DronFleet={Wrecks,Salvage,create,'));
const {Wrecks,Salvage}=DronFleet,pool=DronFleet.create(require('./geo.json'));
const world={floor:()=>2,road:()=>2,roof:()=>2,hit:()=>false,lakeDepth:()=>0};
const bridge=DronFleet.flightBridge(world,{play(){}},pool);
for(const type of [0,1,2,3,4,5,7,9,10])for(const direction of [0,.9]){
 const c={type,x:440,z:440,yaw:.14,worldY:2,speed:14,boosted:true};
 const draws=[0,0,direction];
 const p=Wrecks.plan(c,null,[],()=>draws.shift()??direction);
 assert(p.travel>0,'impact should retain momentum');
 assert.equal(!!p.turn,type<3);
 if(type===5)assert(p.secondary);
 if(type===7)assert(p.detach);
 const w={kind:type,origin:c};
 for(const t of [.1,.18,.65,1.22,1.5,2.4,4]){
  bridge.wreckPose(w,t);
  assert([w.x,w.y,w.z,w.yaw,w.roll].every(Number.isFinite));
  if(type>=3)assert(w.roll===0&&w.y===2,'overturn on heavy chassis '+type)
 }
 if(type<3)assert(Math.abs(w.roll)===Math.PI);
 if(type===7)assert(w.detached&&w.debris.fragment&&w.debris.kind===7)
}
function muzzle(q){
 const mesh=pool.remnant(q),end=[];
 assert(mesh.every(Number.isFinite));
 for(let i=0;i<mesh.length;i+=6)if(mesh[i+2]<-5.8)end.push([mesh[i],mesh[i+1],mesh[i+2]]);
 return end
}
const hull=muzzle({kind:7,detached:true}),top=muzzle({kind:7,fragment:true}),whole=muzzle({kind:7});
assert(!hull.length&&top.length>0&&top.length===whole.length);
for(let i=0;i<top.length;i++){
 assert.equal(top[i][0],whole[i][0]);
 assert(top[i][1]>.05&&Math.abs(whole[i][1]-top[i][1]-Salvage.deck)<1e-5);
 assert.equal(top[i][2],whole[i][2])
}
console.log('Heavy chassis remain upright, light rollover and tank barrel on both turret meshes OK')
