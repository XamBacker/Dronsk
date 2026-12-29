'use strict';
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(let f of ['Source/Rules','DronWorld','DronTraffic'])require('./'+f);
let seed=536213;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const base={floor:()=>0,road:()=>0,hit:()=>false};
const sim=()=>DronTraffic.create(p,base);
function straight(kind){
 // A pilot lane needs 53 uninterrupted metres. Graph cuts for gates
 // substantially reduce the number of long first legs on this map.
 for(let trial=0;trial<600;trial++){
  const net=sim();
  const car=net.cars.find(c=>c.kind===kind&&!c.friendly&&Geo.dist(...c.route.points.slice(0,2))>53&&Geo.bank(p,[c.x,c.z])>10);
  if(!car)continue;
  for(let c of net.cars.slice())if(c!==car)net.kill(c);
  return {car,net}
 }
 throw Error('Cannot find a long straight street for kind '+kind)
}
const tick=1/60;
function ahead(c,d,h=1){return{x:c.x+d*Math.sin(c.yaw),z:c.z-d*Math.cos(c.yaw),y:h,yaw:c.yaw+Math.PI}}
const topSpeed=['pickup','suv','van','truck','lorry','apc',null,'tank'].map(key=>key?VitokRules.speed[key][1]/3.6:0);
function check(car){
 assert(Number.isFinite(car.x+car.y+car.z+car.yaw+car.wheelAngle+car.wheelTurn+car.pitch+car.roll+car.speed));
 assert(car.speed>=0&&car.speed<=topSpeed[car.kind]+1e-6)
}
let mobile=0,passed=0,boost=0,skid=0,pivot=0,overflight=0,smoke=0,blocked=0,turn=0;
for(let kind of [0,1,2,3,4,5,7]){
 let {car,net}=straight(kind);
 const pulses=[];
 for(let i=0;i<60*5;i++){
  net.update(tick,ahead(car,-4));check(car);
  pulses.push(car.pulse);if(car.boosted)boost++;
  const items=[];net.dust(items,ahead(car,12));assert(items.length<=96);
  for(const s of items){
   if(s.plume==='smoke')smoke++;
   assert(Number.isFinite(s.alpha+s.x+s.y+s.z+s.scale));assert(s.alpha<=1&&s.alpha>0)
  }
  if(car.mode==='veer')pivot++;
 }
 assert(car.trail.length<=22);assert(car.wheelAngle>0);mobile++;
 if(kind!==7){assert.equal(pulses[20],1);assert.equal(pulses[144],0);assert.equal(pulses[174],2)}
 ;({car,net}=straight(kind));
 for(let i=0;i<30;i++){net.update(tick,ahead(car,3,95));if(car.boosted||car.pursuit)overflight++}
 ;({car,net}=straight(kind));
 for(let i=0;i<35;i++){net.update(tick,ahead(car,17));if(car.mode==='skid')skid++}
 ;({car,net}=straight(kind));
 for(let i=0;i<110;i++){let q=ahead(car,21);q.yaw=car.yaw;net.update(tick,q);if(car.mode==='turn')turn++}
 ;({car,net}=straight(kind));
 net.update(tick,null);
 const w={...ahead(car,26,0),kind:0};
 net.wrecks=[w];let closest=Infinity;
 for(let i=0;i<60*5;i++){
  net.update(tick,null);check(car);if(car.mode==='pass')passed++;
  closest=Math.min(closest,Math.hypot(w.x-car.x,w.z-car.z))
 }
 assert(closest>2,'Drove through a wreck '+kind+' '+closest);
 ;({car,net}=straight(kind));
 net.wrecks=[{...ahead(car,29,0),kind:4}];
 base.hit=()=>true;
 for(let i=0;i<60*4;i++){net.update(tick,null);check(car);if(car.backing)blocked++}
 base.hit=()=>false;
}
console.log({mobile,boost,overflight,skid,pivot,turn,smoke,passed,blocked});
assert(mobile===7&&boost>0&&skid>0&&pivot>0&&smoke>0&&passed>0&&blocked>0&&turn>0&&overflight===0);
// Follow a driver on Dronsk for five simulated minutes. Replace the lead car
// with a wreck at regular intervals and check for interpolation jumps.
seed=163861;
const w=DronWorld.build(p,{box(){},tri(){},quad(){}}),net=DronTraffic.create(p,w);
let step=0,maxDust=0,all=0,overlaps=0;
const modes={};
for(let i=0;i<18000;i++){
 const c=net.cars.find(c=>c.kind!==8&&!c.friendly);
 assert(c);
 const view={x:c.x-2*Math.sin(c.yaw),z:c.z+2*Math.cos(c.yaw),y:c.y+2,yaw:c.yaw};
 const prev=new Map(net.cars.map(q=>[q,[q.x,q.z]]));
 net.update(tick,view);const items=[];net.dust(items,view);maxDust=Math.max(items.length,maxDust);
 for(const q of net.cars){
  if(q.kind===8)continue;
  check(q);all++;
  if(w.hit(q.x,q.y+1,q.z))overlaps++;
  modes[q.mode]=(modes[q.mode]||0)+1;
  let a=prev.get(q);
  if(a)step=Math.max(step,Math.hypot(a[0]-q.x,a[1]-q.z))
 }
 if(i%1700===0&&i>0){net.wrecks.push({x:c.x,y:c.y,z:c.z,kind:c.kind,yaw:c.yaw});net.kill(c)}
}
console.log({step,maxDust,all,modes,overlaps});
assert(step<.42&&maxDust>0&&maxDust<=96);
