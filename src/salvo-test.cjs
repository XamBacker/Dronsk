'use strict';
// Exercise the same compact cards and clocks that are sent to both eyes.
const fs=require('node:fs'),assert=require('node:assert/strict');
require('./DronShock');
eval(fs.readFileSync('DronFleet.js','utf8').replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8')).replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')()).replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const city={floor:()=>2,roof:(x,z)=>x>448&&z<453?18:2},center={x:450,z:450};
const cam={x:450,y:292,z:450,yaw:0},v={F:[0,-1,0],R:[1,0,0],U:[0,0,-1]};
const batch=DronFleet.aftershock.batch(),sample=DronShock.sampler();
const sh=DronShock.fragment(DronFleet.aftershock.fragment);
assert(sh.includes('float seconds=age;')&&sh.includes('if(seconds<0.)'));
DronFleet.flightBridge(city,{play(){}},DronFleet.create(require('./geo.json')));
let peak=0,stereo=0,total=0;
for(const fps of [20,30,60,90]){
 const sounds=[],r={cam},audio={play(tag,p){sounds.push([tag,p.slot,p.age])}};
 DronShock.salvo(r,center,city);
 const cluster=r.strikes[0],hits=cluster.salvo;
 assert.equal(hits.length,7);assert.equal(hits[0].start,.30);assert.equal(hits.at(-1).start,2.30);
 assert.equal(hits[0].y,18);assert(hits.some(p=>p.y===2));
 assert(hits.every(x=>x.size===1/6));
 for(const state of ['playback','frozen']){
  r[state]=true;DronShock.step(r,.8,audio);assert.equal(cluster.age,0);r[state]=false
 }
 for(let frame=0;frame<19*fps;frame++){
  DronShock.step(r,1/fps,audio);
  const lights=[];DronShock.select(r,lights);
  const t=cluster.age;
  if(t<.30){assert(!cam.shock);assert.equal(lights.length,0);continue}
  if(!cam.shock){assert(t>=18.3);continue}
  assert(lights.every(q=>q.power>0&&Number.isFinite(q.x+q.y+q.z)));
  const lite=frame%2===0;
  const a={};sample(a,v,cam,[],false,lite);total++;
  if(!a.shock){assert(t>14);continue}
  const {n,data}=a.shock;
  assert.equal(data.byteLength,n*16);assert.equal(n%6,0);
  assert(n<=480*6);assert.equal(a.shock.t,-10-t);
  if(lite)stereo=Math.max(stereo,n/6);else peak=Math.max(peak,n/6);
  if(t<5){
   const slots=new Set();
   for(let j=14;j<data.length;j+=96)slots.add((data[j]&31)>>2);
   assert.deepEqual([...slots].sort(),hits.filter(p=>p.age>=0).map(p=>p.slot));
   if(frame%17===0){
    const cards=sample({},v,cam,[],true,true);
    assert(cards.length&&cards.every(q=>q.alpha>0&&Number.isFinite(q.x+q.y+q.z+q.scale)));
   }
  }
 }
 assert(!cam.shock&&!r.strikes.length);
 assert.deepEqual(sounds.map(([k,i])=>[k,i]),hits.map(({slot})=>['blast',slot]));
 assert(sounds.every(([k,i,t])=>t>=.13&&t<.13+1/fps+.00001))
}
// The actual width of the leading bloom must be one sixth of the original.
const r={cam};DronShock.salvo(r,center,city);
function width(shot,t){
 const n=batch.sample(shot,t,cam,{front:v.F,right:v.R,up:v.U},false);
 const f=new Float32Array(batch.bytes.buffer);let max=0;
 for(let i=0;i<n;i+=6)if(batch.bytes[i*16+14]>>5===5)max=Math.max(max,Math.abs(f[i*4]-f[i*4+4]));
 return max
}
for(const t of [.06,.21,.53]){
 const p=r.strikes[0].salvo[0],scaled=width(p,t),base=width({...p,size:0},t);
 assert(scaled>0&&Math.abs(base/scaled-6)<.0001)
}
console.log({total,peak,stereo,blasts:7,scale:'1/6',ratio:'ok'})
