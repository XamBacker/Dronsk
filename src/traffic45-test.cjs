'use strict';
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronTraffic','DronWorld','RideAvoidance'])require('./'+n);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
let seed=20261225;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const net=()=>DronTraffic.create(p,world,null,true,()=>true);
const specials=t=>t.cars.filter(c=>c.kind===9||c.kind===10);
assert.equal(DronTraffic.MIN_HAUL,200);
assert.equal(DronTraffic.PATROL_GAP,200);

// Check every segment, including the seam of both closed routes. A test
// limited to the initial spawn positions would miss intersecting patrols.
const combinations=[0,0,0,0];
let minimum=Infinity,frames=0;
function check(t){
 const [a,b]=specials(t);
 assert(a&&b&&a.kind!==b.kind);
 const distance=Math.hypot(a.x-b.x,a.z-b.z);
 assert(distance>=200);
 minimum=Math.min(minimum,distance);
 for(const x of [a,b])assert.equal(typeof x.jam,'boolean');
 return [a,b]
}
for(let n=0;n<400;n++){
 const t=net(),i=n%p.starts.length;
 t.beginFlight(p.starts[i],i);
 const [a,b]=check(t);
 for(const [u,v] of [[a,b],[b,a]])for(const point of u.route.points){
  const pts=v.route.points;
  for(let j=1;j<pts.length;j++)
   assert(Geo.dist(point,Geo.project(point,pts[j-1],pts[j]))>=200)
 }
 combinations[+a.jam+2*b.jam]++;
 if(n>=p.starts.length)continue;
 // Exercise both controllers, including the new pad reservation after a
 // cut. Rerouting an existing vehicle may never reroll its jammer.
 const drivers=[a,b],before=drivers.map(c=>c.jam);
 for(let j=0;j<90*20;j++){
  if(j===45*20)t.beginFlight(p.starts[(i+3)%p.starts.length],(i+3)%p.starts.length);
  const c=drivers[(j>>7)%2];
  const prev=drivers.map(v=>[v.x,v.z]);
  t.update(.05,{x:c.x+3*Math.sin(c.yaw),z:c.z-3*Math.cos(c.yaw),y:c.y+2,yaw:c.yaw+Math.PI});
  const after=check(t);
  for(let k=0;k<2;k++){
   assert.equal(after[k],drivers[k]);
   assert.equal(after[k].jam,before[k]);
   assert(Geo.dist(prev[k],[after[k].x,after[k].z])<1.6,'patrol jumped between frames');
  }
  frames++
 }
}
for(const count of combinations)assert(count>65&&count<135,'Unexpected EW distribution '+combinations);

// Old cargo may be shorter than the new minimum or move to another
// district during a save upgrade. Neither should reset its earned time.
const t=net();
let shortest=Infinity,earliest=Infinity;
for(const [i,g] of p.groups.entries()){
 const [x,z]=g.v,gate=i%p.gids.length;
 const legacy={age:80,phase:89,gate,route:{seconds:120,roadRevision:-1}};
 const c=t.cargo({x,z},'EW','x',gate,legacy);
 assert(c&&c.age===80&&c.route!==legacy.route);
 const r=c.route;
 const span=k=>Math.max(...r.points.map(a=>a[k]))-Math.min(...r.points.map(a=>a[k]));
 assert(r.total>1200&&span(0)>300&&span(1)>300);
 shortest=Math.min(shortest,r.total);
 earliest=Math.min(earliest,r.seconds);
 assert.deepEqual(t.update(119.99,null),[]);
 assert.deepEqual(t.update(r.seconds-c.age+.001,null),[c]);
 assert(c.age>=200)
}
console.log({combinations,minimum,frames,shortest,earliest});

// Both the swept contact adapter and the draw pass consume the roof kit.
// Exercise the same path as an in-game launch, including an equipped
// target on the far LOD that can later appear in a replay.
const read=f=>require('node:fs').readFileSync(f,'utf8');
eval(read('DronFleet.js')
 .replace('/*FLEETSRC*/',()=>read('FleetSource.js'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>read('FlightBridge.txt')));
const fleet=DronFleet.create(require('./geo.json'));
// A pickup, mobile AA and a BTR meet on road 89 at a blind bend.
// The old straight-line approach check deadlocked this turn.
{
 seed=470484130;
 const t=net(),home=p.starts[9];
 const m=DronFleet.flightBridge(world,{play(){},update(){}},fleet,p.starts);
 t.wrecks=m.scatter(p,Math.floor(Math.random()*0xffffffff));
 t.beginFlight(home);
 const [aa]=check(t);
 for(let i=0;i<24*12;i++){
  const near={x:aa.x+3*Math.sin(aa.yaw),z:aa.z-3*Math.cos(aa.yaw),y:aa.y+2,yaw:aa.yaw+Math.PI};
  t.update(1/24,(i>>7)%4===1?near:home)
 }
 assert(aa.travelled>75&&aa.z>210&&t.cars.includes(aa))
}
const flat={floor:()=>2,roof:()=>7,hit:()=>false,road:()=>2};
const m=DronFleet.flightBridge(flat,{play(){},update(){}},fleet);
for(const kind of [9,10]){
 const q={x:701,y:2,z:650,kind,yaw:0,speed:13,wheelTurn:0,wheelTravel:0};
 assert.equal(fleet.fixture(q),undefined);
 q.jam=true;
 const kit=fleet.fixture(q),roof=kind===9?2.779:3.157;
 assert(kit.length>0&&kit.every(Number.isFinite));
 assert.equal(kit,fleet.fixture(q,true));
 let base=Infinity,top=-Infinity;
 for(let j=1;j<kit.length;j+=6){base=Math.min(base,kit[j]);top=Math.max(top,kit[j])}
 assert(Math.abs(base-roof)<.02&&top>roof+.2&&top<=t.vehicleSize[kind][1]);
 for(const d of [5,80]){
  const items=[];fleet.draw(items,q,d,0);
  assert(items.some(o=>o.mesh===kit))
 }
 const r={cruise:65,home:{x:701,y:2.25,z:690},hits:0,t:0,total:0,
  traffic:{cars:[q]},cam:{x:701,y:2.25,z:690,yaw:0,pitch:0},pack:{load:0},wrecks:[]};
 m.begin(r);r.pilot.show=null;
 function step(){r.t+=1/60;r.total+=1/60;return m.step(r,1/60,()=>{},false)}
 for(let i=0;i<99;i++)step();
 r.pilot.pos={x:q.x,y:1.55,z:q.z+16};r.look.yaw=0;r.pilot.yaw=Math.PI;
 let c;for(let i=0;i<95&&!c;i++)c=step();
 assert.equal(c?.car,q);
 m.crash(r,q);
 for(const offset of [-.25,.84]){
  m.play(r,r.clip.contact+offset,0);
  const items=[];m.drawPlayback(items,r);
  assert.equal(items.some(i=>i.mesh===kit),offset<0)
 }
 m.settle(r)
}
console.log('Mobile jammers, roof clearances, LODs, collisions and playback OK');
