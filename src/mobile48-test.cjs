'use strict';
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronWorld','DronTraffic','DronChassis','RideAvoidance','DronAir','AssaultAtlas','AssaultRoads'])require('./'+n);
let geometry;
const build=VitokGrid.build;
VitokGrid.build=(city,m,c)=>build(city,m,{...c,inspect:r=>{geometry=r.world}});
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
VitokGrid.build=build;
let seed=43341;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const geo=require('./geo.json'),fleet={};
for(const name of ['interceptor','aircraft','delta','cruise']){
 const bin=Buffer.from(geo[name],'base64'),mesh=fleet[name]=new Float32Array(bin.length/9*6);
 for(let i=0,k=0;i<bin.length;i+=9,k+=6)for(let j=0;j<3;j++){
  mesh[k+j]=bin.readInt16LE(i+j*2)/(name==='cruise'?2000:3600)*(j===1?1:-1);
  mesh[k+j+3]=bin[i+j+6]
 }
}
const net=DronTraffic.create(p,world,null,true,()=>true);
net.beginRide(CityTrips.trips(p,0,1,2,0)[0],0);
net.beginFlight(p.starts[0],0);
const cars=net.cars.filter(v=>v.kind>=9),log=[],cam={x:390,y:18,z:460,yaw:0};
let now=0;
const air=DronAir.create(p,world,fleet,{play(tag,pt){
 if(tag!=='rocket')return;
 const c=cars.find(c=>Math.hypot(c.x-pt.x,c.z-pt.z)<6);
 assert(c&&DronTraffic.launchOpen(world,c));
 assert.equal(c.speed,0);assert.equal(c.rackLift,1);
 log.push([c.kind,now])
}});
const poses=new Map(),halts=[];
for(let i=1;i<=70*25;i++){
 now=i/25;
 net.update(.04,p.starts[0]);
 const items=[];
 air.step(.04,[],items,[],cam,cars);
 for(const q of items)assert(Number.isFinite(q.x+q.y+q.z));
 for(const c of cars){
  if(!c.salvoCycle){assert.equal(c.rackLift,0);poses.delete(c);continue}
  if(!poses.has(c)){
   assert.equal(poses.size,0);
   poses.set(c,[c.x,c.z]);halts.push(now)
  }
  const [x,z]=poses.get(c);
  assert.equal(c.speed,0);assert(Math.hypot(c.x-x,c.z-z)<.2);
  if(c.salvoTime>1.5&&c.salvoTime<3.5)assert.equal(c.rackLift,1)
 }
}
assert.equal(halts.length,4);
for(let i=0;i<4;i++)assert(Math.abs(halts[i]-15*(i+1))<.2);
assert.deepEqual(log.map(r=>r[0]),[9,10,10,10,10,9,10,10,10,10]);
for(let i=1;i<log.length;i++)if(log[i][0]!==log[i-1][0])assert(log[i][1]-log[i-1][1]>13);
console.log('mobile stops',halts,'first shots',log[0][1],log[1][1]);
// Actual bridge decks and heat arches share the helicopter spatial index.
for(const kind of [9,10]){
 for(const b of p.trusses){
  const [x,z]=b.underpass,y=world.floor(x,z);
  assert(!DronTraffic.launchOpen(world,{kind,x,y,z,yaw:b.angle}))
 }
 const portals=geometry.portals.filter(t=>t.kind==='heat');
 assert(portals.length);
 for(const t of portals){
  const [x,z]=Geo.mix(t.start,t.end,.5),y=world.floor(x,z);
  assert(!DronTraffic.launchOpen(world,{kind,x,y,z,yaw:0}))
 }
}
// Cancel the remainder under newly obstructed rails. A target that was
// never intercepted must leave the scene alive instead of exploding.
for(const kind of [9,10]){
 const c={kind,x:300,y:0,z:220,yaw:0,speed:0,salvoCycle:1};
 let covered=false;
 const sfx=[],land={floor:()=>0,roof:(x,z)=>covered&&x>301&&z>223?9:0};
 const pass=DronAir.create(p,land,fleet,{play:key=>sfx.push(key)});
 for(let frame=0;frame<140;frame++){
  c.salvoTime=frame/25;
  covered=kind===9?c.salvoTime>=1.2:c.salvoTime>=1.9;
  pass.step(.04,[],[],[],cam,[c])
 }
 assert.deepEqual(sfx,kind===9?[]:['rocket'])
}
// Avoid stopping under cover. Keep travelling and deploy in a clear
// opening, but never let a long blockage shift the next vehicle's turn.
{
 let clock=0;
 const land={...world,obstacleHeight:()=>-Infinity,roof:()=>0,
  pipeCover:()=>clock>=11&&clock<17||clock>=26&&clock<39};
 const moving=DronTraffic.create(p,land,null,true,()=>true);
 moving.beginFlight(p.starts[0],0);
 const targets=moving.cars.filter(c=>c.kind>=9),seen=[];
 for(let frame=1;frame<69*25;frame++){
  clock=frame/25;moving.update(.04,p.starts[0]);
  for(const c of targets){
   if(land.pipeCover())assert.equal(c.rackLift,0);
   if(c.salvoCycle&&!seen.some(v=>v[0]===c.kind&&v[1]===c.salvoCycle))
    seen.push([c.kind,c.salvoCycle,clock])
  }
 }
 assert.deepEqual(seen.map(([kind,cycle])=>[kind,cycle]),[[9,1],[9,2],[10,2]]);
 assert(seen[0][2]>=17&&seen[1][2]>=45&&seen[2][2]>=60)
}
for(const bank of ['north','south']){
 const traffic=DronTraffic.create(p,world,null,true);
 const roads=AssaultRoads.create(p,world,null,traffic,{bank});
 const history=new Map();
 for(let i=0;i<180;i++){
  roads.step(1);
  for(const v of roads.cars){
   if(!history.has(v))history.set(v,{t:0,d:0,side:+v.friendly});
   const h=history.get(v);
   if(i>40){h.t++;if(v.speed>1)h.d++}
  }
 }
 for(const side of [0,1]){
  const h=[...history.values()].filter(q=>q.side===side);
  const fraction=h.reduce((a,b)=>a+b.d,0)/h.reduce((a,b)=>a+b.t,0);
  console.log(bank,side,fraction);assert(fraction>.3);
 }
}
