'use strict';
// Exercise the exported fleet so collision guards, lane easing and the
// game-to-render coordinate conversion are all in the loop.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronTraffic','DronWorld'])require('./'+n);
let seed=1302;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const flat={road:()=>0,floor:()=>0,hit:()=>false};
function make(kind,friendly,x,dir,lane){
 const edge=p.edges.find(a=>a.i===lane&&!a.site).id;
 return {id:friendly?2:1,kind,friendly,age:0,speed:14,yaw:dir*Math.PI/2,
  x,y:0,z:125,route:{points:[[x,125],[x+dir*148,125]],ids:[edge],times:[0,14.8],seconds:14.8,total:148},
  phase:0,wheelTravel:0,wheelTurn:0,roll:0,pitch:0,jam:false,cage:kind===5}
}
let encounters=0;
for(const kind of [0,3,5,7])for(const kind2 of [0,3,5,7])for(const lane of [0,1,2,3])
for(const d of [10,14,18,24,28,44,60])for(const hit of [()=>false,(x,y,z)=>z>128.3,(x,y,z)=>Math.abs(z-125)>4.8]){
 const traffic=DronTraffic.create(p,{...flat,hit},null,true);
 const enemy=make(kind,false,160,1,lane),ally=make(kind2,true,160+d,-1,lane);
 traffic.cars.push(enemy,ally);
 let moved=false;
 for(let i=0;i<60*9;i++){
  traffic.update(1/60,null);
  assert(!ally.backing&&!enemy.backing,'reversed during pass');
  if(ally.mode==='yield'||enemy.mode==='yield')moved=true;
  if(enemy.x-ally.x>=12)break
 }
 assert(moved&&enemy.x-ally.x>=12,'failed to pass '+[kind,kind2,lane,d]);
 encounters++
}
let waits=0;
for(const kind of [0,1,2,3,4,5,7])for(const width of [1,2.52,20]){
 const roof=x=>Math.abs(x-212)<=width*.5?8:0;
 const traffic=DronTraffic.create(p,{...flat,roof},null,true);
 seed=5;
 const car=make(kind,false,160,1,1);
 traffic.cars.push(car);
 let waited=false;
 for(let i=0;i<30*24;i++){
  traffic.update(1/30,null);
  if(car.waiting){
   assert(car.cover&&car.speed===0&&roof(car.x)===8);
   waited=true
  }
  if(car.x>235)break
 }
 assert.equal(waited,width===20,'incorrect cover '+[kind,width]);
 assert(car.x>235,'never left cover '+kind);
 if(waited)waits++
}
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
const traffic=DronTraffic.create(p,world,null,true);
traffic.beginFlight();
let flights=0;
for(let n=0;n<20;n++){
 traffic.cars.length=0;traffic.update(160,null);
 const h=traffic.cars.find(c=>c.kind===8);
 if(!h)continue;
 flights++;
 const pose=t=>DronTraffic.airPosition(h,t,{});
 const approach=pose(h.leg*.875),depart=pose(h.wait+h.leg*1.125);
 assert(approach.pitch>.12&&approach.climb<0&&depart.pitch<-.1&&depart.climb>0);
 let bank=0;
 for(let i=0;i<500;i++){
  h.age=i*(2*h.leg+h.wait)/500;
  traffic.update(0,null);
  assert(world.obstacleHeight(h.x,h.z,14)<h.y+.05,'obstacle on flight path');
  bank=Math.max(bank,Math.abs(h.roll));
  const dt=1e-4;
  const vertical=(pose(h.age+dt).y-pose(h.age-dt).y)/(2*dt);
  assert(Math.abs(h.climb-vertical)<.001,'replay velocity diverges from approach');
  const q=pose(h.age);
  for(const key of ['x','y','z','yaw','pitch','roll'])assert.equal(q[key],h[key]);
  if(h.landed){
   assert(h.pitch===0&&h.roll===0&&h.climb===0&&h.y===h.padY,'moving on pad');
   assert(h.speed===0&&Math.abs(h.y-world.floor(h.x,h.z))<.2);
   assert(!world.roadNear(h.pad,16)&&Geo.bank(p,h.pad)>16)
  }
 }
 assert(bank>.03&&bank<.12,'missing cruise lean or excessive roll');
}
assert(flights>=10,'no suitable landing sites');
const blocked=DronTraffic.create(p,{...flat,obstacleHeight:()=>35});
blocked.update(160,null);
assert(!blocked.cars.some(c=>c.kind===8),'should skip blocked pad');
console.log({encounters,waits,flights});
