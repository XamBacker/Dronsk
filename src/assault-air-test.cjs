'use strict';
// Real Dronsk terrain, models and traffic, with the same event clocks as DronGame.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads','DronRender','DronAir','DronShock'])require('./'+n);
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const fleet=DronFleet.create(require('./geo.json')),world=DronWorld.build(p,{box(){},tri(){},quad(){}});
const motion=DronFleet.flightBridge(world,null,fleet,p.starts);
const random=Math.random;
for(const bank of ['north','south']){
 let seed=1234567;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const bursts=[],sounds=[],audio={play:(k,q)=>sounds.push({k,q})};
 let routeSeed=654321;
 const rng=()=>((routeSeed=routeSeed*16807%2147483647)/2147483647);
 const traffic=DronTraffic.create(p,world,audio,true),roads=AssaultRoads.create(p,world,audio,traffic,{bank,rng});
 const cam={...roads.pickup,y:22},r={cam,traffic,t:-3,wrecks:motion.scatter(p,667)};
 const air=DronAir.create(p,world,fleet,audio);
 const wing=AssaultAir.create(p,world,fleet,audio,{burst(q,...rest){
  bursts.push(q);air.burst(q,...rest)
 }},roads,r);
 const events=new Set(),crossings=new Set();
 const dt=1/50;
 const launches=[];
 let previous,peakRounds=0,turning=0,glide=0,climb=0;
 let landed=false,departed=false;
 let inboundY,bankPeak=0,turnRise=0,turnPitch=0,brakingPitch=0,departurePitch=0;
 for(let i=1;i<=500/dt;i++){
  const t=i*dt;
  r.t+=dt;
  if(t<50)roads.step(dt,cam);
  DronShock.step(r,dt,audio);
  const count=roads.cars.length;
  const cursor=sounds.length;
  wing.step(dt);
  assert.equal(roads.cars.length,count);
  const items=[],lights=[];
  wing.draw(items,lights,cam);
  if(!wing.helicopter&&items.some(q=>q.plume==='exhaust'))events.add('smoke');
  DronShock.select(r,lights);
  if(cam.shock)events.add(cam.shock.cloud.salvo?'art':'umpk');
  air.step(dt,[],items,lights,cam);
  if(air.flyby)crossings.add(air.flyby.tag);
  const h=wing.helicopter;
  if(t>54&&events.size===3&&crossings.size===2)break;
  if(!h){assert(t>=47);continue}
  assert.equal(h.kind,8);assert(h.friendly&&roads.friendlySide(h.x,h.z));
  assert([h.x,h.y,h.z,h.yaw,h.pitch,h.roll].every(Number.isFinite));
  assert(h.y>world.obstacleHeight(h.x,h.z,14));
  assert(h.y>world.floor(h.x,h.z));
  if(t<=13)inboundY=h.y;
  if(t>13&&t<18){
   turnRise=Math.max(turnRise,h.y-inboundY);
   turnPitch=Math.max(turnPitch,h.pitch);
   bankPeak=Math.max(bankPeak,Math.abs(h.roll))
  }
  if(t>22&&!landed)brakingPitch=Math.max(brakingPitch,h.pitch);
  if(landed)departurePitch=Math.min(departurePitch,h.pitch);
  if(previous){
   const dx=h.x-previous.x,dz=h.z-previous.z;
   const move=Math.hypot(dx,dz),v=move/dt;
   assert(v<26&&Math.abs(h.y-previous.y)<.5,'jump in approach or departure');
   if(t<30&&t>1)assert(v>.2,'stationary firing platform');
   if(t>=14){
    assert(Math.abs(previous.pitch-h.pitch)<dt*.5,'pitch snapped during turn or landing');
    assert(Math.abs(previous.roll-h.roll)<dt*.6,'roll snapped during turn or landing')
   }
   if(t>=14&&t<=17){
    const yawStep=h.yaw-previous.yaw;
    assert(yawStep*h.roll<0&&Math.abs(yawStep)<dt*.8,'turn banked away from the arc')
   }
   if(Math.abs(h.roll)>.12){
    turning++;
    assert(dx*Math.sin(h.yaw)-dz*Math.cos(h.yaw)>.99*move,'sliding sideways in turn')
   }
   if(h.y<previous.y-.02&&move>.01)glide++;
   if(h.y>previous.y+.02&&move>.01)climb++
  }
  previous={...h};
  peakRounds=Math.max(peakRounds,items.filter(q=>q.mesh===fleet.interceptor).length);
  for(const {k,q} of sounds.slice(cursor))if(k==='rocket'){
   // Resolve the release point in the live helicopter's local axes.
   // Both the simulation step and the 160 ms spacing are exact at 50 Hz.
   const {sin,cos}=Math,dx=q.x-h.x,dy=q.y-h.y,dz=q.z-h.z;
   const forward=dx*sin(h.yaw)-dz*cos(h.yaw),u=-dx*cos(h.yaw)-dz*sin(h.yaw);
   const v=dy*cos(h.pitch)-forward*sin(h.pitch),side=launches.length%2?-1:1;
   assert(Math.abs(u*cos(h.roll)-v*sin(h.roll)-side*2.4)<1e-5,'wrong pod');
   assert(Math.abs(u*sin(h.roll)+v*cos(h.roll)-1.75)<1e-5,'wrong rail height');
   assert(Math.abs(forward*cos(h.pitch)+dy*sin(h.pitch)-.698)<1e-5,'wrong rail tip');
   const last=launches.at(-1);
   if(launches.length%4){
    assert(Math.abs(t-last.t-.16)<1e-6,'single rocket or repeated event');
    assert(Math.hypot(h.x-last.h.x,h.z-last.h.z)>1,'fired from hover')
   }else if(last)assert(t-last.t>1,'missing gap between bursts');
   launches.push({q,h:{...h},t})
  }
  if(h.landed){
   assert(h.pitch===0&&h.roll===0,'landed helicopter still tilted');
   if(landed)assert(h.x===previous.x&&h.y===previous.y&&h.z===previous.z,'drift on pad');
   landed=true;assert(!world.roadNear([h.x,h.z],18));
   assert(h.y-world.floor(h.x,h.z)<.19)
  }else if(landed&&h.y-world.floor(h.x,h.z)>10)departed=true;
 }
 assert(landed&&departed&&!wing.helicopter);
 assert(glide>50&&climb>50&&turning>50);
 assert(bankPeak>.4&&bankPeak<.6&&turnRise>3&&turnPitch>.09,'flat turn');
 assert(brakingPitch>.12&&departurePitch<-.1,'missing pitch change at pad');
 assert(launches.length>=4&&launches.length%4===0&&peakRounds===4);
 for(const [i,{q,h}] of launches.entries()){
  const b=bursts[i],dx=b.x-q.x,dy=b.y-q.y,dz=b.z-q.z,d=Math.hypot(dx,dy,dz);
  assert(Math.abs(dx/d-Math.sin(h.yaw)*Math.cos(h.pitch))<1e-6);
  assert(Math.abs(dy/d-Math.sin(h.pitch))<1e-6);
  assert(Math.abs(dz/d+Math.cos(h.yaw)*Math.cos(h.pitch))<1e-6)
 }
 assert.deepEqual(crossings,new Set(['cruise','delta']));
 assert.deepEqual(events,new Set(['smoke','umpk','art']));
 assert(sounds.some(q=>q.k==='rocket'));
 assert(sounds.filter(q=>q.k==='rocket').every(o=>roads.friendlySide(o.q.x,o.q.z)));
 assert.equal(bursts.length,sounds.filter(q=>q.k==='rocket').length);
 assert(bursts.every(q=>roads.friendlySide(q.x,q.z)));
 console.log(bank,bursts.length,'visual rocket bursts, all nonlethal',events)
}
// An incoming UMPK can outlive a drone. Pass the same object back to
// the common scene for the countdown, without a second launch or blast.
for(const mode of ['flight','relaunch','ride']){
 const sounds=[],audio={play:k=>sounds.push(k)};
 const motion=DronFleet.flightBridge(world,audio,fleet,p.starts);
 const cam={x:417,y:26,z:250,yaw:0,pitch:0},home={...cam};
 const roads={cars:[],pickup:home,bank:'north',friendlySide:(x,z)=>AssaultRoads.side(p,x,z)==='north'};
 const air=DronAir.create(p,world,fleet,audio);
 const r={cam,home,t:4,cruise:65,hits:0,pack:{load:0},traffic:roads};
 const shock=DronFleet.aftershock;
 Math.random=()=>.10;
 motion.begin(r);r.pilot.show=null;
 const wing=AssaultAir.create(p,world,fleet,audio,air,roads,r);
 for(let i=0;i<165;i++)wing.step(1/24);
 const initial=r.pilot.cloud;
 assert(initial?.ambient&&initial.age===-shock.lead);
 // Force this flash directly below the FPV. No outward impulse in the
 // final sortie, even if the actor is in the normal shock radius.
 initial.x=r.pilot.pos.x;initial.z=r.pilot.pos.z;initial.y=cam.y;
 if(mode==='relaunch'){
  motion.begin(r);r.pilot.show=null;r.t=-1.5
 }else if(mode==='ride'){
  r.mode='ride';r.pilot=null;r.t=0
 }
 for(let i=0;i<51;i++){
  DronShock.step(r,1/24,audio);
  wing.step(1/24);
  if(r.pilot)shock.advance(r.pilot,5,1/24);
  DronShock.select(r,[]);
  assert.equal(cam.shock.cloud,initial)
 }
 assert.equal(sounds.filter(x=>x==='umpk').length,1);
 assert.equal(sounds.filter(x=>x==='rush').length,1);
 assert(!initial.kick);
 assert(initial.age>1.2&&initial.age<1.3);
}
Math.random=random;
console.log('UMPK animation and audio survive pickup and FPV relaunch without impulse.');
// Keep both random clocks, but direct most explosive events to a crossing.
// Sample real orders, including the first shell of each artillery salvo.
{
 let seed=812923;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const sites=[p.ford,p.dam,...p.bridges];
 const home={x:175,y:21,z:130,yaw:Math.PI};
 const roads={cars:[],pickup:home,bank:'north',friendlySide:(x,z)=>AssaultRoads.side(p,x,z)==='north'};
 const r={cam:home,mode:'ride',strikes:[],t:0};
 const wing=AssaultAir.create(p,world,fleet,{play(){}},{},roads,r);
 const sample={art:[0,0,0,0],umpk:[0,0,0,0]};
 for(let n=0;n<2500;n++){
  wing.step(25);
  for(const cloud of r.strikes){
   const b=cloud.salvo?.[0]??cloud;
   assert(Number.isFinite(b.x+b.z+b.y));
   if(!cloud.salvo)assert(cloud.ambient);
   const id=sites.findIndex(([x,z])=>Math.hypot(x-b.x,z-b.z)<31);
   sample[cloud.salvo?'art':'umpk'][id<0?3:id]++
  }
  r.strikes.length=0
 }
 Math.random=random;
 for(const hits of Object.values(sample)){
  const total=hits.reduce((x,y)=>x+y),share=1-hits[3]/total;
  assert(total>120&&share>.65&&share<.86);
  assert(hits.slice(0,3).every(n=>n>total*.1))
 }
 console.log('Ambient impacts near ford, dam, bridge and elsewhere',sample)
}
