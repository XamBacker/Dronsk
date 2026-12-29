'use strict';
// Exercise the real map, vehicle integration and campaign timers together.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronWorld','DronTraffic','DronChassis','RideAvoidance','Campaign'])require('./'+n);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
let seed=43341;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const C=Campaign,aa=9,truck=10;
const mission=(roster,time)=>DronTraffic.create(p,world,null,true,k=>C.canSpawnSpecial(roster,k,time));
const targets=net=>net.cars.filter(c=>c.kind===aa||c.kind===truck);
function check(net,want=[aa,truck]){
 const cars=targets(net);
 assert.deepEqual(cars.map(c=>c.kind),want);
 for(const c of cars){
  assert(!c.friendly&&!c.cargo&&typeof c.jam==="boolean"&&!c.cage);
  assert(c.route.loop&&c.route.total>0);
  assert.deepEqual(c.route.points.at(-1),c.route.points[0]);
 }
 if(cars.length===2)assert(!cars[0].route.ids.some(id=>cars[1].route.ids.includes(id)));
 return cars
}
let minimum=Infinity,laps=0,poses=0;
function run(net,home,seconds){
 const initial=targets(net);
 const dt=1/25;
 for(let i=0;i<seconds/dt;i++){
  const prev=initial.map(c=>[c.x,c.z,c.s]);
  net.update(dt,home);
  for(const [j,c] of initial.entries()){
   assert(net.cars.includes(c));
   assert(Number.isFinite(c.x+c.z+c.y+c.roll+c.pitch+c.yaw+c.speed+c.wheelAngle+c.wheelTurn));
   const [w,,l]=net.vehicleSize[c.kind];
   minimum=Math.min(minimum,Math.hypot(home.x-c.x,home.z-c.z)-Math.hypot(w,l)/2);
   assert(minimum>=DronTraffic.START_RADIUS);
   const [x,z,s]=prev[j];
   assert(Math.hypot(c.x-x,c.z-z)<1.42,'visible jump in vehicle motion');
   if(s>c.route.total-1.42&&c.s<1.42)laps++;
   if(i%30===0&&c.speed){
    const {dy,pitch,roll}=DronChassis.suspension(c,p);
    assert(Number.isFinite(dy+pitch+roll));
   }
   poses++
  }
 }
}
const roster={},net=mission(roster,100);
const legs=CityTrips.trips(p,0,1,2,0);
net.beginRide(legs[0],0);check(net,[]);
assert(net.cars.every(c=>c.friendly));
assert(net.beginFlight(p.starts[0],0));
const [a,b]=check(net);
assert.deepEqual(net.vehicleSize[aa],[2.96,3.55,6.64]);
assert.deepEqual(net.vehicleSize[truck],[2.66,3.46,7.88]);
run(net,p.starts[0],120);
assert(!net.beginFlight(p.starts[0],0));
assert.deepEqual(check(net),[a,b]);
// A destroyed target must never be refilled by background traffic,
// even after a start change or when all the ordinary cars disappear.
assert(net.kill(a));assert(!net.kill(a));
C.specialDown(roster,aa,120);
for(const c of net.cars.slice())if(c!==b)net.kill(c);
assert(!net.beginFlight(p.starts[1],1));run(net,p.starts[1],12);
assert.equal(check(net,[truck])[0],b);
assert(net.kill(b));C.specialDown(roster,truck,150);
net.update(2,null);check(net,[]);
net.beginRide(legs[1],0);check(net,[]);assert(net.cars.every(c=>c.friendly));
for(const [time,expected] of [[1559.99,[]],[1560,[aa]],[1589.99,[aa]],[1590,[aa,truck]]]){
 const next=mission(JSON.parse(JSON.stringify(roster)),time);
 next.beginFlight(p.starts[0],0);check(next,expected)
}
// Free hunt has a separate roster. Rotating the yard may change the
// street but must keep both actors and honor each new exclusion disk.
const hunt=mission({},150);
const ids=[];
for(const [i,home] of p.starts.entries()){
 hunt.beginFlight(home,i);
 const cars=check(hunt);
 if(i===0)ids.push(...cars.map(c=>c.id));
 else assert.deepEqual(cars.map(c=>c.id),ids);
 run(hunt,home,12);
}
assert(laps>0);
console.log({yards:p.starts.length,poses,laps,minimum});
