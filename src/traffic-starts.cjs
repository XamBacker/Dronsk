'use strict';
// Run with node traffic-starts.cjs [seeds per point and frame]. No browser stubs
// replace the flight, vehicle collision, level geometry or traffic routines.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
for(let f of ['Source/Rules','Campaign','DronShock','DronWorld','DronTraffic'])require('./'+f);
const read=file=>fs.readFileSync(file,'utf8');
const env=read('DronFleet.js').replace('/*FLEETSRC*/',()=>read('FleetSource.js'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>read('FlightBridge.txt')
  // Only expose the ordinary contact sensor. It is not called by launch
  // animation itself, so the test probes it independently during lift-off.
  .replace('return {begin,step,crash,','return {probe(cars,m){localCars(cars);return Contact.begin(m.pos,moving,m.yaw,m.pitch)},check(cars,m,q){localCars(cars);return Contact.finish(q,m.pos,moving)},begin,step,crash,'));
eval(env);
const W=DronWorld.build(p,{box(){},tri(){},quad(){}}),fleet=DronFleet.create(require('./geo.json'));
const gameplay=read('DronGame.js');
function section(a,b){
 const start=gameplay.indexOf('function '+a+'('),end=gameplay.indexOf('function '+b+'(',start);
 assert(start>=0&&end>start);return gameplay.slice(start,end)
}
const tick=new Function('p','world','C','run','index',`
 const checkSupport=()=>{},audio={play(){}},input={sensor:()=>false},save=()=>{},resume=()=>{},idx=()=>index,night=()=>false,
 startPhase=()=>Object.assign(run,{mode:'flight',lag:0,shot:0,hitmark:0,reply:null,jam:0}),
 finish=reason=>run.reason=reason,destroy=q=>run.reason='car '+q.kind,
 clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v)),inv={};
 let nowMin=685;
 ${section('launch','score')}
 ${section('tickTraffic','paintGun')}
 launch();
 return simulate;
`);
const count=+(process.argv[2]||10),sizes=[[2.02,1.86,5.32],[2.10,2.06,4.84],[2.06,2.17,4.48],[2.78,3.11,8.44],[2.70,3.48,7.84],[3.04,2.53,7.04],[],[3.48,2.80,6.72]];
assert.equal(p.starts.length,10);
let trials=0,ticks=0,exact=[],pads=[],hits=[];
function gap(q,home){
 const dx=home.x-q.x,dz=home.z-q.z,c=Math.cos(q.yaw),s=Math.sin(q.yaw);
 const [w,h,l]=sizes[q.kind];
 return Math.hypot(Math.max(0,Math.abs(c*dx+s*dz)-w/2),Math.max(0,Math.abs(s*dx-c*dz)-l/2),Math.max(0,q.y-home.y,home.y-q.y-h))
}
const report=[];
for(let index=0;index<p.starts.length;index++){
 const stat={point:index+1,pad:999,pass:0,impact:0,early:0,world:0};
 for(let trial=0;trial<count;trial++)for(let frame of [0,1]){
  const seed=59871+trial*3001+index*2039+frame*121;
  let v=seed;Math.random=()=>((v=v*16807%2147483647)/2147483647);
  const traffic=DronTraffic.create(p,W,null,true),r={cam:{vr:false,hour:11},hunt:true,left:5,total:0,hits:0,pack:{cell:0,frame,video:0,load:0,cam:0},used:new Set(),traffic,wrecks:[]};
  r.motion=DronFleet.flightBridge(W,{play(){}},fleet,p.starts);
  traffic.wrecks=r.wrecks=r.motion.scatter(p,Math.floor(Math.random()*0xffffffff));
  assert.equal(traffic.wrecks.filter(w=>!w.blockade).length,24);
  assert.deepEqual(traffic.wrecks.filter(w=>w.blockade).map(w=>[w.x,w.z,w.kind,w.yaw]),
   p.blockade.map(w=>[w.x,w.z,w.kind,w.yaw]));
  // Keep the real picker, with only this seed's yard eligible.
  const pick=traffic.pickYard;
  traffic.pickYard=pool=>{assert(pool.includes(index));return pick([index])};
  const simulate=tick(p,W,Campaign,r,index);
  assert.equal(r.yard,index);assert.equal(r.t,-3);assert.equal(r.left,4);assert(r.used.has(index));
  const dt=trial%2===0?1/60:1/72;
  let touched=false,early=false,origin={...r.home};
  const moved=new Map(traffic.cars.map(q=>[q.id,q.x]));
  while(Math.hypot(r.cam.x-origin.x,r.cam.z-origin.z)<72&&!r.reason&&r.t<6){
   ticks++;
   const test=r.t+dt<=1.65;
   const before=test&&r.motion.probe(traffic.cars,r.pilot);
   simulate(dt);
   if(test){
    const contact=r.motion.check(traffic.cars,r.pilot,before);
    if(contact&&!early){
     exact.push({index:index+1,seed,t:r.t,frame,kind:contact.car.type});
     early=true;stat.early++;
    }
    if(W.hit(r.cam.x,r.cam.y,r.cam.z)){stat.world++;break}
   }
   for(const q of traffic.cars)if(q.kind!==8){
    const clearance=gap(q,origin);if(!q.friendly)assert(clearance>=80);stat.pad=Math.min(stat.pad,clearance);
    if(clearance<.001&&!touched){pads.push({index:index+1,seed,t:r.t,frame});touched=true}
   }
   assert(Number.isFinite(r.cam.x+r.cam.z+r.cam.y+r.speed))
  }
  assert(traffic.cars.some(q=>moved.has(q.id)&&Math.abs(q.x-moved.get(q.id))>2));
  if(r.reason){hits.push({index:index+1,seed,t:r.t,frame,reason:r.reason,x:r.cam.x,y:r.cam.y,z:r.cam.z,d:Math.hypot(r.cam.x-origin.x,r.cam.z-origin.z)});stat.impact++}
  else if(Math.hypot(r.cam.x-origin.x,r.cam.z-origin.z)>=72)stat.pass++;
  trials++
 }
 stat.pad=+stat.pad.toFixed(3);
 report.push(stat)
}
console.table(report);console.log({trials,ticks,padOverruns:pads.length,earlyContact:exact.length,hits:hits.length,examples:[...pads,...exact,...hits].slice(0,9)});
assert.equal(report.reduce((a,s)=>a+s.world,0),0);
assert(!pads.length&&!exact.length);
assert.equal(trials,report.reduce((a,s)=>a+s.pass+s.impact,0))
