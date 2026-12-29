'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronWorld','DronTraffic','DronPursuit','DronVolley','Campaign'])require('./'+n);
eval(fs.readFileSync('DronFleet.js','utf8').replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8')).replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')()).replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const world=DronWorld.build(p,{box(){},tri(){},quad(){}}),C=Campaign;
let seed=741;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const net=DronTraffic.create(p,world,null,true);
const s=C.fresh(p),obj=s.objects[0];C.damage(s,obj);
const haul=DronTraffic.create(p,world);
C.advance(p,s,haul,840,null,()=>0);assert(obj.delivery);C.advance(p,s,haul,49,null,()=>1);C.snapshot(s,haul);
const saved=structuredClone(obj.delivery);
const route=CityTrips.trips(p,2,1,7,0);
for(const leg of route){
 net.beginRide(leg);assert(net.travelling);
 for(let i=0;i<60*leg.seconds;i++){
  const cam=net.ride(leg,i/60);net.update(1/60,cam);
  assert(net.cars.every(c=>c.friendly&&!c.cargo&&c.kind<5));
 }
 C.snapshot(s,net);assert.deepEqual(obj.delivery,saved);
 assert(net.beginFlight());C.resume(s,net);assert(!net.travelling);
 assert(net.cars.some(c=>c.cargo&&c.age===49));assert(net.cars.some(c=>!c.cargo&&!c.friendly));
 const ids=net.cars.map(c=>c.id);assert(!net.beginFlight());assert.deepEqual(net.cars.map(c=>c.id),ids);
}
C.advance(p,s,net,saved.route.seconds-49+.02,null,()=>1);assert(obj.active&&!obj.delivery);
let leads=0,diversions=0,wrecks=0,hidden=0,collision=0;
const tries=+(process.argv[2]||120);
for(let i=0;i<tries;i++){
 const route=CityTrips.trips(p,i%13,i%10,(i+2)%13,i%6)[i%2];
 net.beginRide(route);
 const mate=net.cars.find(c=>c.lead);
 if(!mate)continue;
 leads++;
 const r={route,traffic:net,encounters:i%3,pack:{car:!!(i%2)},t:0,total:0,falls:[],wrecks:[]};
 const hz=[30,60,90,72][i%4];
 for(let j=0;j<4;j++){
  const dt=1/hz;
  function tick(step){
   r.t+=step;r.total+=step;
   const car=net.ride(route,r.t);
   r.cam={x:car.x,y:car.y+2.38,z:car.z,yaw:car.yaw,pitch:0};
   net.update(step,r.cam)
  }
  tick(1);
  const b=r.incoming=DronPursuit.start(r,world);
  while(b.t<b.limit&&!b.scraped){
   tick(dt);DronPursuit.advance(r,b,world,dt);
   assert(Number.isFinite(b.x+b.y+b.z+b.yaw));
  }
  if(!b.ally)continue;
  diversions++;
  if(b.scraped){collision++;continue}
  if(b.hidden)hidden++;
  assert.equal(b.ally,mate);assert.equal(r.wrecks.length,0);
  assert(DronPursuit.allyImpact(r,b));assert(!DronPursuit.allyImpact(r,b));
  assert.equal(r.wrecks.length,1);assert(!net.cars.includes(mate));
  assert.equal(r.pop.x,mate.x);assert.equal(r.pop.z,mate.z);
  wrecks++;break
 }
}
console.log({tries,leads,diversions,collision,hidden,wrecks});
assert(leads>tries*.35&&leads<tries*.86);assert(wrecks>0);
