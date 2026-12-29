'use strict';
// Verify the published game meshes and both camera angles of the real recorder.
const assert=require('node:assert/strict'),fs=require('node:fs');
eval(fs.readFileSync('DronFleet.js','utf8').replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8')).replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')()).replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const pool=DronFleet.create(require('./geo.json')),world={hit:()=>false,roof:()=>2,floor:()=>2,road:()=>2};
const m=DronFleet.flightBridge(world,{play(){}},pool);
const body=load=>{
 const items=[];
 pool.drawQuad(items,{x:10,y:15,z:12,lean:0,yaw:0,roll:0},.5,1,load);
 assert.equal(items.length,5,'single body and four rotor groups');
 return items[0].mesh
};
const variants=[0,1,2].map(body);
assert.equal(new Set(variants).size,3);
assert.equal(body(undefined),variants[0]);
let baseSize=0,clips=0;
for(let load=0;load<3;load++){
 const model=pool.object('item'+load),size=variants[load].length-model.length;
 if(!load)baseSize=size;
 assert.equal(baseSize,size);
 const mesh=variants[load];assert.equal(mesh,body(load));
 assert.deepEqual(mesh.subarray(0,size),variants[0].subarray(0,size));
 assert(mesh.every(Number.isFinite));
 // The displayed item preserves every face, RGB value and proportion.
 const offset=[0,1,2].map(k=>mesh[size+k]-.48*model[k]);
 for(let i=0;i<model.length;i++){
  const k=i%6;
  if(k<3)assert(Math.abs(mesh[size+i]-model[i]*.48-offset[k])<1e-6);
  else assert.equal(mesh[size+i],model[i])
 }
 for(const hunt of [true,false]){
  const car={kind:0,yaw:0,x:701,z:650,y:2,speed:13};
  const r={hunt,cruise:65,home:{x:701,y:2.25,z:690},hits:0,t:0,total:0,traffic:{cars:[car]},cam:{x:701,y:2.25,z:690,yaw:0,pitch:0},pack:{load},wrecks:[]};
  m.begin(r);r.pilot.show=null;
  function step(){r.t+=1/60;r.total+=1/60;return m.step(r,1/60,()=>{},false)}
  for(let i=0;i<99;i++)step();
  r.pilot.pos={x:car.x,y:1.55,z:car.z+16};r.look.yaw=0;r.pilot.yaw=Math.PI;
  let c;for(let i=0;i<95&&!c;i++)c=step();
  assert.equal(c?.car,car);
  m.crash(r,car);
  r.pack.load=(load+1)%3; // A saved take must retain the recorded model.
  for(const angle of [0,1]){
   m.play(r,r.clip.contact-.15,angle);const items=[];m.drawPlayback(items,r);
   assert.equal(items[0].mesh,mesh);clips++
  }
  m.settle(r)
 }
}
console.log({catalogueVariants:variants.length,replayViews:clips});
