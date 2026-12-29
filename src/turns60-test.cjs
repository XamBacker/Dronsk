'use strict';
// Use real street drivers on a clear junction to isolate the arc and the
// reverse slide. Mission traffic, collision and delivery tests use the city.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./Source/Rules');require('./DronTraffic');
const {PI,abs,sin,cos,hypot,atan2,max,min}=Math;
const angle=d=>atan2(sin(d),cos(d));
const id=p.edges.find(e=>e.i===0&&!e.site).id;
const flat={floor:()=>0,road:()=>0,hit:()=>false,roof:()=>0};
const classes=['pickup','suv','van','truck','lorry','apc',null,'tank'];
let seed=750343;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
function spawn(kind,side){
 const net=DronTraffic.create(p,flat,null,true);
 const points=side?[[120,380],[180,380],[180,380+side*220]]:[[110,125],[790,125]];
 const total=side?280:680,seconds=total/14;
 const route={points,ids:side?[id,id]:[id],total,seconds,times:side?[0,60/14,seconds]:[0,seconds]};
 const car={id:1,kind,friendly:false,age:0,speed:VitokRules.speed[classes[kind]][0]/3.6,
  x:points[0][0],z:points[0][1],y:0,yaw:PI/2,route,phase:0,wheelTravel:0,wheelTurn:0,roll:0,pitch:0};
 net.cars.push(car);
 return {net,car}
}
let corners=0,slides=0,maxOmega=0,minAdvance=1;
for(const hz of [24,60,120])for(const kind of [0,1,2,3,4,5,7]){
 const dt=1/hz;
 for(const side of [-1,1]){
  const {net,car:c}=spawn(kind,side);
  let progress=0,started=false,maxLock=0;
  for(let i=0;i<20*hz&&!(c.s>80);i++){
   const {x,z,yaw,wheelTravel}=c;
   net.update(dt,null);
   if(c.s<48)continue;
   const delta=angle(c.yaw-yaw),ds=hypot(c.x-x,c.z-z);
   // Up to three physics chords form the 24 Hz display interval.
   assert(abs(c.wheelTravel-wheelTravel-ds)<.0004,'wheel slip on dry turn');
   assert(side*delta>=-1e-7,'nose oscillation');
   if(abs(delta)>1e-6&&!started){started=true;assert(c.s<53.9,'late steering')}
   if(abs(c.s-60)<3)minAdvance=min(minAdvance,ds/(c.speed*dt));
   maxLock=max(maxLock,side*c.steer);
   progress+=delta
  }
  assert(abs(progress*side-PI/2)<.0001);
  assert(abs(c.wheelTurn-progress)<.0001);
  assert(kind===7?maxLock===0:maxLock>.18);
  corners++
 }
 if(kind===7)continue;
 const {net,car:c}=spawn(kind,0);
 for(let i=0;i<5*hz;i++)net.update(dt,null);
 const threat={x:c.x+4.5*net.vehicleSize[kind][2],z:c.z+1,y:1.75,yaw:c.yaw};
 let backwards=false,forward=false,run=false,exit=false,offset=0,rotation=0,origin;
 for(let i=0;i<8*hz;i++){
  const {x,z,yaw,wheelTravel}=c;
  net.update(dt,threat);
  if(!run&&c.mode!=='turn')continue;
  if(!run){origin=z;run=true}
  const delta=angle(c.yaw-yaw),wheel=c.wheelTravel-wheelTravel;
  rotation+=delta;
  maxOmega=max(maxOmega,abs(delta)*hz);
  offset=max(offset,abs(c.z-origin));
  if(wheel<-.001)backwards=true;
  if(backwards&&wheel>.001)forward=true;
  // A swinging chassis rotates faster than it rolls at broadside.
  if(abs(cos(c.yaw))>.998)assert(abs(wheel)*hz<1.8);
  if(c.mode==='road'){exit=true;break}
 }
 assert(exit&&backwards&&forward);
 assert(abs(abs(rotation)-PI)<.001);
 assert(offset>1.8&&offset<2.5);
 assert(abs(c.z-origin)<.01&&c.speed>8);
 slides++
}
assert(maxOmega<3.05,'abrupt swing');
assert(minAdvance>.86,'vehicle lost its momentum at apex');
console.log({corners,slides,maxOmega,minAdvance})
