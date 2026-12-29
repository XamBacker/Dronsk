'use strict';
// Check the moving body, not just its nominal speed or route cursor.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./Source/Rules');
require('./DronTraffic');
const {abs,cos,sin,hypot,min,max,PI}=Math;
let seed=913;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const flat={floor:()=>0,road:()=>0,hit:()=>false,roof:()=>0};
const types=['pickup','suv','van','truck','lorry','apc'];
const lengths=[5.32,4.84,4.48,8.44,7.84,7.04];
const edges=[0,1,2].map(i=>p.edges.find(e=>e.i===i&&!e.site).id);
function behind(c){
 return {x:c.x-4*sin(c.yaw),z:c.z+4*cos(c.yaw),y:1.75,yaw:c.yaw}
}
function fixture(kind,angle,tier,loaded=false){
 const a=angle*PI/180,net=DronTraffic.create(p,flat,null,true);
 const speed=loaded?9:VitokRules.speed[types[kind]][0]/3.6;
 const total=loaded?1980:280,seconds=total/speed;
 const route={ids:[edges[tier],edges[tier]],times:[0,60/speed,seconds],seconds,total,
   points:[[120,380],[180,380],[180+(total-60)*cos(a),380+(total-60)*sin(a)]]};
 const c={kind,friendly:false,age:0,speed,yaw:PI/2,x:120,z:380,y:0,route,
   phase:0,wheelTravel:0,wheelTurn:0,roll:0,pitch:0,jam:false,cargo:loaded?'EW':null};
 net.cars.push(c);
 return {c,net}
}
let cases=0,leastGain=Infinity,largestSwing=0;
const minima={};
function bend(kind,angle,hz,tier,lead){
 const {c,net}=fixture(kind,angle,tier);
 const key=[types[kind],angle,hz,tier,lead].join(' ');
 let entry,exit,drift=0,slow=Infinity;
 for(let frame=0;frame<20*hz;frame++){
  const {x,z,yaw,s,wheelTravel}=c;
  net.update(1/hz,s>60-lead?behind(c):null);
  if(c.s>92)break;
  if(c.s<54||c.s>66)continue;
  const movement=hypot(c.x-x,c.z-z)*hz;
  slow=min(slow,movement);
  assert(c.s>s&&c.wheelTravel>wheelTravel,key);
  assert(abs(Math.atan2(sin(c.yaw-yaw),cos(c.yaw-yaw)))*hz<16,key);
  if(c.s<57)entry=c.speed;
  if(c.s>=63&&exit===undefined)exit=c.speed;
  const swing=.79*lengths[kind]*abs(sin(c.slip));
  assert(swing<=.6&&c.slip*angle<=0,key);
  largestSwing=max(largestSwing,swing);
  drift=max(drift,abs(c.slip)*180/PI)
 }
 assert(c.s>92&&c.slip===0,key);
 assert(drift>3&&drift<9,key);
 if(lead===24){
  const gain=(exit-entry)*3.6;
  assert(gain>3,key+' gain '+gain);
  leastGain=min(leastGain,gain);
  const deg=abs(angle);
  minima[deg]=min(minima[deg]??Infinity,slow*3.6);
  // Hairpins are allowed to be slower than regular junctions.
  assert(slow>(deg>150?5:10),key+' slow '+slow)
 }else{
  // The short trough between pulses can coincide with the apex.
  assert(slow>3,key+' trough '+slow)
 }
 cases++
}
for(let kind=0;kind<6;kind++)for(const tier of [0,1,2])for(const hz of [24,60,120])
 for(const side of [-1,1])for(const degrees of [45,90,135,170])for(const lead of [24,45])
  bend(kind,side*degrees,hz,tier,lead);
console.log({cases,leastGain,largestSwing,minima});

// Check a loaded lorry at the same corner. Its accelerated delivery
// clock is separate from the street drivers and can never skip 200 s.
for(const side of [-1,1]){
 const {c,net}=fixture(3,side*90,0,true);
 let drift=0,apex=0,delivered;
 for(let i=0;i<60*221&&!delivered;i++){
  const old=c.phase;
  [delivered]=net.update(1/60,c.phase>4?behind(c):null);
  assert(c.phase>old);
  if(abs(c.phase*9-60)<1){
   drift=max(drift,abs(c.slip));
   apex=max(apex,c.speed)
  }
 }
 assert(delivered===c&&c.age>=200&&c.age<220);
 assert(drift>.04&&apex>=12);
 console.log('Loaded lorry',side*90,'degrees, delivery after',c.age.toFixed(2),'s')
}
