'use strict';
// Run separately with Node. The aerial scene creates one set of particles
// for both views. The tests refer only to the 3D assets and simulation API.
const assert=require('node:assert/strict');
require('./DronAir.js');
const geo=require('./geo.json'),fleet={};
for(const name of ['interceptor','aircraft','delta','cruise']){
 const bin=Buffer.from(geo[name],'base64'),mesh=fleet[name]=new Float32Array(bin.length/9*6);
 for(let i=0,k=0;i<bin.length;i+=9,k+=6)for(let j=0;j<3;j++){
  mesh[k+j]=bin.readInt16LE(i+j*2)/(name==='cruise'?2000:3600)*(j===1?1:-1);
  mesh[k+j+3]=bin[i+j+6]
 }
}
const rear=fleet.interceptor.filter((v,i)=>i%6===2).reduce((a,b)=>Math.max(a,b));
assert(Math.abs(rear-1.28)<.01,'check nozzle anchor after mesh change');
let seed=12345678,frames=0;
const originalRandom=Math.random;
function run(fps,active,x=260,z=290){
 const sound=[],actor=[],peak=[],pulses=[],power=[],counts=[];
 const world={floor:()=>1};
 const cam={x:450,y:17,z:570,yaw:0,vr:fps===72};
 const audio={play(k,pos,a){assert.equal(cam,a);assert(Number.isFinite(pos.y));sound.push(k)}};
 const air=DronAir.create({size:900},world,fleet,audio);
 const objects=[{type:'AA',x,z,active}];
 const dt=1/fps;
 let t=0,ended=null,atHit=null,early=0,late=0,previous=null,live=0;
 const reused=new Set();
 for(;t<24;t+=dt){
  const scene=[],fx=[];frames++;
  air.step(dt,objects,scene,fx,cam);
  const trail=scene.filter(s=>s.plume==='exhaust'),light=scene.filter(s=>s.plume==='glow');
  const missile=scene.find(s=>s.mesh===fleet.interceptor);
  for(const s of scene){
   assert([s.x,s.y,s.z,s.scale].every(Number.isFinite)&&s.scale>0);
   if(s.plume)assert(s.alpha<=1&&s.alpha>0)
  }
  assert(trail.length<=125);assert(light.length<=2);
  if(!active){
   assert(!trail.length&&!light.length&&!missile&&!fx.length);
   if(air.flyby)actor.push(air.flyby.tag);
   continue
  }
  if(air.flyby){
   actor.push(air.flyby.tag);
   const p=scene.find(q=>q.mesh===fleet[air.flyby.tag]);
   assert(p&&air.flyby.x===p.x&&air.flyby.y===p.y&&air.flyby.z===p.z)
  }
  if(missile){
   assert(air.flyby&&sound.includes('rocket'));live++;
   const d=Math.hypot(missile.x-cam.x,missile.y-cam.y,missile.z-cam.z);
   if(d<502&&d>36){
    assert.equal(light.length,2);
    const [halo,hot]=light;
    assert(Math.abs(Math.hypot(hot.x-missile.x,hot.y-missile.y,hot.z-missile.z)-rear*missile.scale)<.015);
    assert.equal(fx.length,1);
    pulses.push(halo.scale);power.push(fx[0].power)
   }
   for(const e of trail)reused.add(e);
   if(!previous&&trail.length>12)previous=trail[0]
  }else if(sound.includes('blast')){
   if(ended===null){
    ended=t;atHit=trail.length;
    assert(!air.flyby);
    assert(trail.includes(previous)||x>790);
    if(x<=790)assert(trail.length>=55)
   }
   assert(!light.length);
   const age=t-ended;
   if(age>1&&age<1+dt*1.1)early=trail.reduce((s,v)=>s+v.alpha,0);
   if(age>4&&age<4+dt*1.1)late=trail.reduce((s,v)=>s+v.alpha,0);
   if(age>=7.7)assert.equal(trail.length,0);
   counts.push(trail.length)
  }
  peak.push(trail.length)
 }
 assert(actor.length&&actor.every(x=>x==='cruise'));
 if(active){
  assert(live/fps>3.9&&live/fps<4.1);
  assert.deepEqual(sound,['rocket','blast','blast']);
  assert(Math.max(...pulses)-Math.min(...pulses)>4);
  assert(Math.max(...power)-Math.min(...power)>1.2);
  assert(reused.size<=125);
  assert(early>late&&late>0);assert.equal(counts.at(-1),0);
  assert(Math.max(...peak)<=125);
  return [fps,atHit,+early.toFixed(2),+late.toFixed(2),reused.size]
 }else assert(!sound.length)
}
try{
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const rows=[24,30,60,72,90,120].map(fps=>run(fps,true));
 run(60,true,811,880);run(60,false);
 console.log('fps, smoke billboards at impact, total alpha after 1s/4s, allocated billboards');
 console.table(rows);
 console.log({frames,anchor:rear,pulse:'ok',sound:'ok',disabled:'ok'})
}finally{Math.random=originalRandom}
