/* node traffic80-test.cjs  —  the moving camera never owns the exclusion disk. */
'use strict';
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','Campaign','RideAvoidance'])require('./'+f);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
const create=()=>DronTraffic.create(p,world,null,true),size=DronTraffic.START_RADIUS;
assert.equal(size,80);
let seed=79813;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const report={launches:0,passes:0,tanks:0,protected:0,deliveries:0,reroutes:0,closest:Infinity,unrestricted:0};
const radius=[2.85,2.64,2.47,4.45,4.15,3.84,3.8,3.79];
const point=c=>[c.x,c.z],hostile=c=>!c.friendly&&c.kind!==8;
const distance=(a,b,h)=>Geo.dist(point(h),Geo.project(point(h),a,b));
function check(net,home,previous=new Map()){
 for(const c of net.cars){
  const pt=point(c);
  if(!hostile(c)){if(Geo.dist(pt,point(home))<size)report.unrestricted++;continue}
  const a=previous.get(c)||pt;
  const clearance=(a[0]===c.x&&a[1]===c.z?Geo.dist(pt,point(home)):distance(a,pt,home))-radius[c.kind];
  assert(clearance>=size,JSON.stringify({clearance,kind:c.kind,mode:c.mode,home,from:a,to:pt}));
  if(c.kind===7)report.tanks++;
  if(c.mode==='pass')report.passes++;
  report.closest=Math.min(report.closest,clearance);report.protected++;
 }
}
function begin(net,home){
 net.beginFlight(home);
 const before=net.cars.map(c=>c.id);
 assert(!net.beginFlight({...home}));assert.deepEqual(before,net.cars.map(c=>c.id));
 assert(net.cars.some(hostile));
 check(net,home);
 for(const c of net.cars.filter(hostile)){
  const a=c.route.points;
  for(let i=1;i<a.length;i++)assert(distance(a[i-1],a[i],home)>=size+radius[c.kind])
 }
 report.launches++
}
function simulate(net,home,seconds){
 // Include changes to the wreck list and force the follow-camera cars
 // to boost, slide, divert around a wreck or turn in place.
 const dt=1/25;
 for(let i=0;i<seconds/dt;i++){
  const prev=new Map(net.cars.map(c=>[c,point(c)]));
  const q=net.cars.find(c=>hostile(c)&&!c.cargo);
  if(q&&i%370===125)net.wrecks.push({x:q.x+Math.sin(q.yaw)*24,z:q.z-Math.cos(q.yaw)*24,y:q.y,kind:0,yaw:q.yaw});
  const player=i%400<200||!q?home:{x:q.x+Math.sin(q.yaw)*10,z:q.z-Math.cos(q.yaw)*10,y:q.y+1,yaw:q.yaw+Math.PI};
  net.update(dt,player);check(net,home,prev)
 }
}
const hunt=create(),pool=p.starts.map((_,i)=>i);
while(pool.length){
 const i=hunt.pickYard(pool);assert(pool.includes(i));pool.splice(pool.indexOf(i),1);
 const friends=hunt.cars.filter(c=>!hostile(c));
 const home=p.starts[i];begin(hunt,home);
 // Allies keep driving unless the new pickup stop itself is occupied.
 for(const f of friends)if(Geo.dist(point(f),p.yards[i])>12)assert(hunt.cars.includes(f));
 for(const c of hunt.cars)if(c.kind!==8)assert(Geo.dist(point(c),p.yards[i])>4.5);
 simulate(hunt,home,25)
}
const other=create();other.beginFlight();
for(const [i,home] of p.starts.entries()){
 const net=create(),legs=CityTrips.trips(p,i,i,(i+2)%p.gids.length,0);
 net.beginRide(legs[0]);assert(net.cars.every(c=>c.friendly));
 begin(net,home);
 const dest=p.groups.find(g=>Geo.dist(g.v,point(home))>280).targets[0],target={x:dest[0],z:dest[1]};
 assert.equal(net.cargo(home,'EW','refuse'),null);
 // Load old saves and check the new path for the remaining truck journey.
 for(let gate=0;gate<p.gids.length;gate++){
  const old=other.cargo(target,'AA','old',gate);
  const oldSave={age:31,route:old.route,gate};
  const truck=net.cargo(target,'AA','saved',gate,oldSave);
  assert(truck&&truck.age===31&&truck.route.seconds>=200);
  if(truck.route!==old.route)report.reroutes++;
  const r=truck.route;
  for(let j=1;j<r.points.length;j++)if(r.times[j]>=truck.age)assert(distance(r.points[j-1],r.points[j],home)>=size+radius[3]);
  net.kill(truck);other.kill(old)
 }
 const delivery=net.cargo(target,'AA','delivery',i);
 const {route}=delivery;
 assert(route.seconds>=200);
 const v=net.ride(route,route.seconds*.48,.68,3);
 net.wrecks.push({...v,kind:3});
 for(let j=0;j<route.seconds*20;j++){
  const a=net.ride(route,j/20,.68,3);
  assert(Geo.dist(point(a),point(home))>=size+radius[3])
 }
 simulate(net,home,18);
 const age=delivery.age;
 const stub={objects:[{id:delivery.objectId,delivery:{}}]};
 Campaign.snapshot(stub,net);
 const saved=stub.objects[0].delivery;
 const loc=point(delivery);
 net.beginRide(legs[1]);assert(net.cars.every(c=>c.friendly));
 assert(net.beginFlight(home));
 const restored=net.cargo(target,'AA','delivery',saved.gate,saved);
 assert(restored.route===route&&restored.age===age);
 assert(Geo.dist(loc,point(restored))<.001);
 const done=net.update(route.seconds-age+.01,null);
 assert(done.includes(restored)&&restored.age>=200);
 report.deliveries++
}
assert(report.passes>0&&report.tanks>0&&report.reroutes>0&&report.unrestricted>0);
console.log(report);
