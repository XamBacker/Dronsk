const fs=require('fs'),assert=require('node:assert/strict');
eval(fs.readFileSync('DronFleet.js','utf8').replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8')).replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')()).replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const pool=DronFleet.create(require('./geo.json')),world={hit:()=>false,roof:()=>2,floor:()=>2,road:()=>2};
const m=DronFleet.flightBridge(world,{play(){}},pool);
let hits=0,drifts=0,parts=0;
for(const kind of [0,1,2,3,4,5,7,8])for(let pass=0;pass<6;pass++){
 const high=kind===8,y=high?12:2,turn=pass%2===0;
 let q={kind,yaw:0,x:701,z:650,y,speed:13,boosted:true,cargo:kind===3?'AA':null,cage:kind===7&&turn};
 const r={cruise:turn?65:72,home:{x:701,y:2.25,z:690},hits:0,t:0,total:0,traffic:{cars:[q]},cam:{x:701,y:2.25,z:690,yaw:0,pitch:0},pack:{load:2},wrecks:[]};
 m.begin(r);r.pilot.show=null;
 function step(){r.t+=1/60;r.total+=1/60;return m.step(r,1/60,()=>{},false)}
 for(let i=0;i<99;i++)step();assert(Math.abs(r.cam.y-5.65)<1e-4);
 assert(Math.abs(r.speed-r.cruise)<1e-4);
 r.look.yaw=Math.PI/3;step();assert(r.speed<r.cruise&&r.speed>=r.cruise-(turn?8:10)-.001);
 r.pilot.pos={x:q.x,y:high?11.8:1.55,z:q.z+16};r.look.yaw=0;r.pilot.yaw=Math.PI;
 let c;for(let i=0;i<95&&!c;i++)c=step();
 assert.equal(c?.car,q,'miss '+kind);
 let w=m.crash(r,q);hits++;
 for(let i=0;i<r.clip.total;i+=.06){
  m.play(r,i,pass%2);
  const items=[];m.drawPlayback(items,r);
  for(const a of items){
   assert(a.mesh.length>0&&[a.x,a.y,a.z,a.yaw,...(a.matrix||[])].every(Number.isFinite))
  }
  if(r.playback.age>0)m.wreckPose(w,r.total-w.birth);
  assert([w.x,w.y,w.z,w.yaw,r.cam.x,r.cam.y,r.cam.z,r.cam.yaw].every(Number.isFinite));
 }
 m.settle(r);assert(!r.clip&&!r.playback&&!r.cam.blast);
 if(kind<=5&&Math.abs(q.z-w.z)>2)drifts++;
 assert(pool.remnant(w).every(Number.isFinite));
 if(w.debris){assert(pool.remnant(w.debris).every(Number.isFinite));parts++}
 if(high){assert(!w.falling);assert(w.fragments?.length===3);for(const b of w.fragments)assert(pool.remnant(b).every(Number.isFinite))}
}
assert.equal(drifts,36);console.log('Contact & playback',hits,'skid',drifts,'detached',parts);
