'use strict';
// Run separately, from the project root. No graphics or sound device required.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
require('./Source/Rules');require('./DronTraffic');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8'))
 .replace('G.DronFleet={create,','G.DronFleet={Contact,buildVehicle,Mesh,create,'));
const pool=DronFleet.create(require('./geo.json')),world={hit:()=>false,roof:()=>2,floor:()=>2,road:()=>2};
const m=DronFleet.flightBridge(world,{play(){}},pool),{Contact,buildVehicle,Mesh}=DronFleet;
const {sin,cos,hypot,PI}=Math;
let checks=0,probes=0,bursts=0,replays=0;
function close(a,b,epsilon=1e-5){assert(Math.abs(a-b)<epsilon,a+' != '+b);checks++}
for(const detail of [false,true])for(const friendly of [false,true]){
 const d=detail?20:95,source=new Mesh();
 buildVehicle(source,5,friendly,detail);
 const {data,size}=source.buckets.get(0);
 const q={x:521,y:2,z:201,yaw:1.04,pitch:.16,roll:-.11,pan:0,kind:5,friendly,jam:true};
 const list=[];pool.draw(list,q,d,3);
 assert.equal(list.length,11);
 // Cupola and stripes are unchanged from the original mesh at rest.
 const top=list[1],v=top.mesh,tip=Contact.front(0,0);
 let j=0;
 for(let i=0;i<size;i+=21)if([1,8,15].every(k=>data[i+k]>1.86)){
  for(let k=i;k<i+21;k+=7){
   close(-v[j],data[k]);close(v[j+1],data[k+1]);close(-v[j+2]-1.019,data[k+2]);j+=6
  }
 }
 assert.equal(j,v.length);
 const actor={x:q.x,z:q.z,actor:q,worldY:q.y,yaw:PI-q.yaw,pan:-q.pan,type:q.kind,roll:q.roll,pitch:q.pitch};
 for(const turn of [-1.77,-.32,0,.49,1.52,2.1]){
  q.pan=turn;actor.pan=-turn;
  const items=[],lights=[];pool.draw(items,{...q,flare:.025},d,3,lights);
  const a=items[1].matrix;
  for(let i=0;i<3;i++)assert.equal(items[i].mesh,list[i].mesh);
  assert.equal(items[2].matrix,a);assert.equal(items[1].x,top.x);assert.equal(items[1].z,top.z);
  const local=(x,y,z)=>({x:top.x+x*a[0]+y*a[3]+z*a[6],y:top.y+x*a[1]+y*a[4]+z*a[7],z:top.z+x*a[2]+y*a[5]+z*a[8]});
  const from=local(0,2.55,-2.61),to=local(0,1.97,-2.61);
  for(const pt of [from,to]){pt.x-=tip.x;pt.y-=tip.y+2;pt.z-=tip.z}
  const cars=[actor],step=Contact.begin(from,cars,0,0),hit=Contact.finish(step,to,cars);
  assert(hit&&!hit.guard);probes++;
  const flash=local(0,2.231,-1.99-1.019-.21);
  for(const axis of ['x','y','z'])close(lights[0][axis],flash[axis]);
  assert.equal(lights.length,1);assert(items.some(t=>t.plume==='glow'));assert(items.some(t=>t.plume==='exhaust'));
  const puff=[];pool.draw(puff,{...q,flare:.25},d,3);assert(puff.some(t=>t.plume==='exhaust'));assert(!puff.some(t=>t.plume==='glow'))
 }
}
function sim(hz,kind){
 let seed=1276;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const hits=[],audio={play(tag,q,cam){if(q===car){hits.push(q.clock);assert.equal(tag,kind===5?'btr':'tank');assert(cam)}}};
 let t,car;
 for(let i=0;i<20&&!car;i++){
  t=DronTraffic.create(p,world,audio);
  assert.equal(t.cars.filter(c=>c.kind!==8).length,10);
  car=t.cars.find(c=>c.kind===kind&&!c.friendly);
 }
 assert(car);
 let maxPan=0;
 // Include the remainder of an active burst at the sample boundary.
 for(let i=0;i<26*hz||(i<27*hz&&kind===5&&hits.length&&car.clock-hits.at(-1)<.25);i++){
  const prev=car.pan||0;t.update(1/hz,{x:car.x,y:car.y+28,z:car.z,yaw:0});
  assert(t.cars.filter(c=>c.kind!==8).length<=11);
  if(kind===5)assert(Math.abs(car.pan-prev)<2/hz);
  maxPan=Math.max(maxPan,Math.abs(car.pan));
  if(i%(2*hz)===0)t.kill(t.cars.find(x=>x.kind!==8&&x!==car))
 }
 assert(maxPan>.4&&hits.length>0);
 let n=1;
 for(let i=1;i<=hits.length;i++){
  const delta=hits[i]-hits[i-1];
  if(delta<1){close(delta,.119,1/hz+.0001);n++;continue}
  if(kind===5){assert(n>=4&&n<=7);bursts++}
  else assert(n===1);
  n=1
 }
 return hits
}
for(const kind of [5,7]){
 const ref=sim(120,kind);
 for(const hz of [30,60,90]){
  const hits=sim(hz,kind);if(kind===7)continue;assert.equal(hits.length,ref.length);
  for(let i=0;i<hits.length;i++)close(hits[i],ref[i],1/hz+.002)
 }
}
// A paused or rewound clip reuses the recorded event. No live state is read.
const q={kind:5,yaw:PI,x:701,z:650,y:2,pan:.34,speed:5};
const r={cruise:65,home:{x:701,y:2.25,z:690},hits:0,t:0,total:0,traffic:{cars:[q]},cam:{x:701,y:2.25,z:690,yaw:0,pitch:0},pack:{load:2},wrecks:[]};
m.begin(r);r.pilot.show=null;
function step(){r.t+=1/60;r.total+=1/60;return m.step(r,1/60,()=>{q.pan=.41;q.flare=.024},false)}
for(let i=0;i<99;i++)step();
r.pilot.pos={x:q.x,y:1.55,z:q.z+16};r.look.yaw=0;r.pilot.yaw=PI;
let c;for(let i=0;i<95&&!c;i++)c=step();
assert.equal(c?.car,q);m.crash(r,q,false,false);q.pan=1.98;q.flare=4;
for(const angle of [0,1,0]){
 m.play(r,r.clip.contact-.15,angle);const items=[],lights=[];m.drawPlayback(items,r,lights);
 assert.equal(lights.length,1);
 close(r.playback.cars.find(a=>a.type===5).pan,-.41);
 replays++
}
m.settle(r);
console.log({checks,probes,bursts,replays})
