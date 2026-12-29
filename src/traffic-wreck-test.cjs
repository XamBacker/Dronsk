'use strict';
// Run separately from the map-wide traffic soak to exercise exact lane geometry.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./Source/Rules');require('./DronTraffic');
let seed=3319;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const v=13,step=1/60,yaw=Math.PI/2,streetZ=125;
const flat={floor:()=>0,road:()=>0,hit:()=>false};
function travel(points){
 const ids=[],times=[0];
 let total=0;
 for(let j=1;j<points.length;j++){
  total+=Geo.dist(points[j-1],points[j]);ids.push(0);times.push(total/v)
 }
 return {points,times,ids,total,seconds:total/v}
}
const road=travel([[150,streetZ],[310,streetZ]]);
const twice=travel([[150,streetZ],[310,streetZ],[310,205],[150,205],[150,streetZ],[310,streetZ]]);
const wreck=(x,y=0,z=streetZ+1.35)=>({x,y,z,kind:0,yaw,edgeId:0});
function simulate({route=road,kind=0,world=flat,blocks=[],change,mode}){
 // Transfer suppresses automatic refills in a single-lane fixture.
 const net=DronTraffic.create(p,world,null,true);
 const c={kind,friendly:true,age:0,speed:v,yaw,x:150,z:streetZ,y:0,route,phase:0,wheelTravel:0,wheelTurn:0,roll:0,pitch:0};
 if(mode==='lead')c.lead=2;
 if(mode==='cargo')c.cargo='fixture';
 net.cars.push(c);net.wrecks=blocks;
 const closest=blocks.map(()=>Infinity);
 let passes=0,diverting=false,reverse=false,offset=0,arrived=0;
 for(let i=0;i<60*250&&net.cars.includes(c);i++){
  if(change)change(c,blocks,i);
  const x=c.x,z=c.z;
  if(net.update(step,null).includes(c))arrived++;
  if(i)assert(Math.hypot(x-c.x,z-c.z)<.43,'teleport at '+JSON.stringify([c.mode,x,z,c.x,c.z]));
  if(c.mode==='pass'&&!diverting)passes++;
  diverting=c.mode==='pass';reverse||=!!c.backing;
  blocks.forEach((b,j)=>{
   if(Math.abs(b.y-c.y)>3.9)return;
   closest[j]=Math.min(closest[j],Math.hypot(b.x-c.x,b.z-c.z))
  });
  if(c.x>196&&c.x<212)offset=Math.max(offset,Math.abs(c.z-streetZ));
  if(!mode&&c.x>300&&c.s>route.total-14)break;
  if(c.lead&&c.age+c.lead>=route.seconds)break;
  if(reverse)break;
 }
 return {closest,passes,reverse,offset,arrived,c};
}
for(const kind of [0,1,2,3,4,5,7]){
 const r=simulate({kind,blocks:[wreck(204),wreck(218)]});
 assert.equal(r.passes,1,'must pass both wrecks in one move');
 assert(!r.reverse&&r.c.x>300);
 assert(r.closest.every(d=>d>2.54),JSON.stringify(r.closest));
 assert(Math.abs(r.c.z-streetZ)<1.5,'vehicle did not return to its lane');
}
const repeat=simulate({route:twice,blocks:[wreck(204)]});
assert.equal(repeat.passes,2,'missed the second passage on the same road');
assert(!repeat.reverse&&repeat.closest[0]>2.5);
const over=simulate({blocks:[wreck(204,7)]});
assert.equal(over.passes,0,'road under a bridge must stay clear');
const moved=simulate({blocks:[wreck(204,0,142)],change(c,a,i){if(i===28)a[0].z=streetZ+1.35}});
assert.equal(moved.passes,1,'settled wreck was ignored');
assert(moved.closest[0]>2.5);
const closed=simulate({blocks:[wreck(204)],world:{...flat,hit:()=>true}});
assert(closed.reverse&&closed.closest[0]>9,'both shoulders blocked');
const shoulder=simulate({blocks:[wreck(204)],world:{...flat,hit:(x,y,z)=>z<124.2}});
assert(shoulder.offset>3.5&&!shoulder.reverse,'did not try the other side');
console.log('Traffic: seven vehicle classes, grouped wrecks, revisits, bridge levels, changing poses and blocked shoulders OK.');
const late=simulate({kind:1,blocks:[wreck(204),wreck(218,0,142)],change(c,a){
 if(c.mode==='pass'&&c.x>=193)a[1].z=streetZ+1.35;
}});
assert(late.c.x>300&&late.closest.every(d=>d>2.5),'new impact during a committed pass');
require('./RideAvoidance.js');
const escort=simulate({mode:'lead',kind:1,blocks:[wreck(204),wreck(218)]});
assert(escort.closest.every(d=>d>2.35)&&escort.c.x>309,'escort clipped an obstacle');
const supply=travel([[150,streetZ],[310,streetZ],[310,310],[660,310],[660,105],[100,105],[100,750],[100,105]]);
const truck=simulate({route:supply,mode:'cargo',kind:3,blocks:[wreck(204),wreck(218)]});
assert(truck.closest.every(d=>d>2.7),'cargo clipped an obstacle');
assert.equal(truck.arrived,1);
assert(truck.c.age>=200&&Math.abs(truck.c.age-supply.seconds)<=step,'delivery timer changed');
assert(Math.hypot(truck.c.x-100,truck.c.z-105)<.01,'truck did not reach delivery point');
console.log('Changing obstruction during a pass, companion and supply vehicle OK. Delivery took',truck.c.age.toFixed(2),'s.');
