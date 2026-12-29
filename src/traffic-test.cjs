const assert=require('node:assert/strict');
for(const n of ['Geo','Industry','Courts','Layouts','Sites','Residential','Atlas','Overlay','Trips','Bridges','Source/Rules','DronTraffic','DronWorld'])require('./'+n);
let seed=2133;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const p=Geo.prepare(plans[0]);
const world=DronWorld.build(p,{box(){},tri(){},quad(){}});
const errors=[],driveTimes=[],ground=[],roof=[],exitGaps=[],speedLoss=[];
function percentiles(a){a.sort((x,y)=>x-y);return [a[0],a[Math.ceil(.9*a.length)-1],a.at(-1)].map(v=>+v.toFixed(3))}
// Exercise every requested gate in isolation. Occupied gates now trigger
// dispatch from a different entrance and have their own spacing test.
const net=DronTraffic.create(p,world,null,true);
const items=p.groups.flatMap(g=>[g.v,...g.targets]);
const types=['AA','EW','Radar-A','Radar-B'];
const stats={gates:p.gids.length,points:items.length,arrivals:0,turns:0,overlaps:0,shortest:Infinity,longest:0,minTime:Infinity,maxTime:0,slow:Infinity,fast:0,closest:0};
console.time('run');
for(let [n,[x,z]] of items.entries())for(let j=0;j<p.gids.length;j++){
 const c=net.cargo({x,z},types[(n+j)%4],n,j),r=c.route;
 assert.equal(c.kind,3);
 assert.equal(c.gate,j);
 assert.equal(c.age,0);
 assert.equal(c.cargo,types[(n+j)%4]);
 assert.ok(Geo.dist(p.gates[j],[c.x,c.z])<.001);
 const dest=Geo.dist([x,z],r.points.at(-1)),nearest=Math.min(...p.edges.map(e=>Geo.dist([x,z],Geo.project([x,z],p.nodesList[e.u].a,p.nodesList[e.v].a))));
 assert(dest<=nearest+.001);
 errors.push(dest);driveTimes.push(r.seconds);(n%3===0?roof:ground).push(dest);
 if(r.roadEnd!=null){
  for(let time=r.times[r.roadEnd];time<r.seconds;time+=.1){
   const f=net.ride(r,time,.68);
   if(world.hit(f.x,f.y+.7,f.z)||world.hit(f.x,f.y+2.4,f.z))exitGaps.push({n,j,time});
  }
 }
 assert(r.seconds>=200);
 assert(r.times.at(-1)===r.seconds);
 assert(r.times.length===r.ids.length+1&&r.points.length===r.times.length);
 stats.turns+=+(r.penalty>0);
 stats.overlaps+=+(new Set(r.ids).size<r.ids.length);
 stats.shortest=Math.min(stats.shortest,r.total);
 stats.longest=Math.max(stats.longest,r.total);
 stats.minTime=Math.min(stats.minTime,r.seconds);
 stats.maxTime=Math.max(stats.maxTime,r.seconds);
 stats.closest=Math.max(stats.closest,dest);
 for(let i=0;i<r.ids.length;i++){
  const e=p.edges[r.ids[i]];
  if(e)assert.notEqual(r.ids[i],r.ids[i-1]);
  assert(r.times[i+1]>r.times[i]);
  if(e)for(let k=i;k<=i+1;k++)assert(Geo.dist(r.points[k],Geo.project(r.points[k],e.a,e.b))<.36);
  const a=net.ride(r,r.times[i]),b=net.ride(r,r.times[i]+1e-6);
  assert(Geo.dist([a.x,a.z],[b.x,b.z])<.01);
 }
 let prev=c;
 for(let t=.5;t<r.seconds;t+=.5){
  const u=net.ride(r,t,.68),velocity=Math.hypot(u.x-prev.x,u.z-prev.z)/.5;
  assert.ok(Number.isFinite(u.y+u.speed+u.yaw));
  stats.slow=Math.min(stats.slow,velocity);stats.fast=Math.max(stats.fast,velocity);
  assert.ok(velocity>.05&&velocity<19);
  prev=u
 }
 assert.deepEqual(net.update(199.99,null),[]);
 assert(net.cars.includes(c));
 assert.deepEqual(net.update(.009,null),[]);
 assert(net.cars.includes(c));
 assert.deepEqual(net.update(r.seconds-199.999+.0001,null),[c]);
 assert(Math.hypot(c.x-r.points.at(-1)[0],c.z-r.points.at(-1)[1])<.001);
 assert(!net.cars.includes(c));
 assert.deepEqual(net.update(1,null),[]);
 stats.arrivals++;
}
const cargo=net.cargo({x:57,z:250},'EW','x',6);
net.update(42,null);
const saved=JSON.parse(JSON.stringify({age:cargo.age,route:cargo.route}));
assert(net.kill(cargo));assert(!net.kill(cargo));
assert.deepEqual(net.update(1000,null),[]);
const keep=net.cargo({x:57,z:250},'EW','x',6,saved);
assert.deepEqual([keep.x,keep.y,keep.z,keep.age],[cargo.x,cargo.y,cargo.z,cargo.age]);
assert.deepEqual(net.update(keep.route.seconds-42,null),[keep]);
for(let g=0;g<p.gids.length;g++)for(let y=0;y<p.yids.length;y++){
 const tr=CityTrips.trips(p,g,y,(g+3)%p.gids.length,y%6);
 for(let r of tr){
  const a=net.ride(r,-2),b=net.ride(r,r.seconds+2);
  assert(Geo.dist(r.points[0],[a.x,a.z])<.001);
  assert(Geo.dist(r.points.at(-1),[b.x,b.z])<.001);
  let prev=a;
  for(let t=.05;t<r.seconds;t+=.05){
   const f=net.ride(r,t);
   assert(Number.isFinite(f.y+f.yaw));
   assert(Geo.dist([prev.x,prev.z],[f.x,f.z])<1.6);
   prev=f
  }
 }
}
const live=DronTraffic.create(p,world);
let seen=0;
for(let t=0;t<500;t+=.1){
 const player={x:450+360*Math.sin(t*.05),z:450+360*Math.sin(t*.035)};
 live.update(.1,player);
 for(let v of live.cars){
  seen++;
  assert(Number.isFinite(v.x+v.z+v.y+v.yaw+v.age+v.speed));
  if(v.kind!==8)assert(v.x>=-1&&v.z>=-1&&v.x<=901&&v.z<=901)
 }
}
assert(seen>0);
console.timeEnd('run');console.log(stats)
console.log({errors:percentiles(errors),driveTimes:percentiles(driveTimes),ground:percentiles(ground),roof:percentiles(roof),exitGaps:exitGaps.length,first:exitGaps.slice(0,4)});
assert(!exitGaps.length)
