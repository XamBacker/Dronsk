'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronWorld','DronTraffic','DronPursuit','DronVolley'])require('./'+n);
eval(fs.readFileSync('DronFleet.js','utf8').replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8')).replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')()).replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const w=DronWorld.build(p,{box(){},tri(){},quad(){}}),traffic=DronTraffic.create(p,w);
let seed=8783;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
const count=+(process.argv[2]||180);
let minK=Infinity,maxK=0,maxTurn=0,seconds=0,peakBank=0;
let strikes=0,embedded=0,hidden=0,crashes=0,turns=0,n=0,close=0,clear=0,maxSpeed=0,maxY=0,worst=0,worstCost=0,sum=0;
for(let i=0;i<count;i++){
 const j=i%2,route=CityTrips.trips(p,i%13,i%10,(i+2)%13,i%3)[j],t=2+rand()*(route.seconds-17);
 const car=traffic.ride(route,t);
 const r={route,traffic,encounters:i%4,cam:{x:car.x,y:car.y+2.38,z:car.z,yaw:car.yaw,pitch:0},pack:{car:!!(i%3)},t,total:t,falls:[]};
 const start=performance.now(),b=r.incoming=DronPursuit.start(r,w,rand);
 assert(b.limit<=9.57&&b.limit>=5.24);seconds+=b.limit;
 const cost=performance.now()-start;worstCost=Math.max(worstCost,cost);sum+=cost;
 const a=b.a,dt=1/[30,60,90,72,48][i%5];
 let blocked=false,ob=0,late=false,angle=0;
 for(let h=1;h<=Math.ceil(b.limit/dt);h++){
  r.t=t+Math.min(b.limit,h*dt);r.total=r.t;
  let c=traffic.ride(route,r.t);
  Object.assign(r.cam,{x:c.x,y:c.y+2.38,z:c.z});
  const last=b.yaw,oldT=b.t; DronPursuit.advance(r,b,w,dt);
  assert([b.yaw,b.roll,b.x,b.y,b.z,b.lean,b.a].every(Number.isFinite));
  if(b.scraped){strikes++;break}
  if(b.t>oldT+1e-9){
   const v=Math.hypot(b.dx,b.dy,b.dz),pitch=b.lean+DronFleet.lean;
   assert(Math.abs(v-b.speed)<1e-6);
   assert(Math.abs(Math.cos(pitch)*Math.sin(b.yaw)*v-b.dx)<1e-6);
   assert(Math.abs(-Math.cos(pitch)*Math.cos(b.yaw)*v-b.dz)<1e-6);
   assert(Math.abs(Math.sin(pitch)*v-b.dy)<1e-6);
   minK=Math.min(minK,v*3.6);maxK=Math.max(maxK,v*3.6);
   maxTurn=Math.max(maxTurn,Math.abs(b.yaw-last)/dt);peakBank=Math.max(peakBank,Math.abs(b.roll))
  }
  if(w.hit(b.x,b.y,b.z)){embedded++;blocked=true}
  if(b.hidden){hidden++;ob++;assert(!DronVolley.held(r))}
  if(b.t/b.limit>.88){
   close++;if(!b.hidden)clear++;else late=true
  }
  worst=Math.max(worst,ob/h*(h>300?1:0));
  maxSpeed=Math.max(maxSpeed,Math.hypot(b.dx,b.dz));maxY=Math.max(maxY,Math.abs(b.dy));
  angle=Math.max(Math.abs(Math.atan2(Math.sin(b.a-a),Math.cos(b.a-a))),angle);n++
 }
 if(blocked)crashes++;
 if(angle>.16)turns++;
 if(!b.scraped)assert(Math.hypot(b.x-r.cam.x,b.y-r.cam.y,b.z-r.cam.z)<.80)
}
assert(minK>=62-.02&&maxK<=72+1e-5);assert(maxTurn<3);assert.equal(embedded,0);assert(strikes<count*.10);
console.log({n,minK,maxK,maxTurn,peakBank,average:seconds/count,strikes,embedded,crashes,turns,hidden,lateClear:clear/close,maxSpeed,maxY,worst,meanBuild:sum/count,worstCost});
const D=DronPursuit,r={total:1,cam:{},falls:[]},b={x:355,y:38,z:450,lean:0,phase:0,roll:0,yaw:1};
let pops=0,calls=0;
for(let i=0;i<1000;i++){
 const boom=D.down(r,b,w,{play(){}},()=>{calls++;return (i+.5)/1000});
 if(boom){pops++;assert.equal(r.pop.scale,1/1.5)}else assert(r.falls.length);
 r.falls=[];r.pop=null
}
assert.equal(pops,500);assert.equal(calls,1000);assert(turns>count*.9);
const pool=DronFleet.create(require('./geo.json'));DronFleet.flightBridge(w,{play(){}},pool);
const v={right:[1,0,0],up:[0,1,0],front:[0,0,1]},at={x:0,y:0,z:-100};
for(const age of [.01,.19,.39,.87,1.3,1.8]){
 const sample=scale=>DronFleet.impact.cloud({x:0,y:0,z:0,dx:0,dz:0,ground:-10,age,high:true,scale},at,v,false);
 const base=sample(1),small=sample(2/3);
 function radius(q){
  const a=new Float32Array(q.bytes.buffer);let size=0;
  for(let i=0;i<a.length;i+=4)size=Math.max(size,Math.hypot(a[i],a[i+1],a[i+2]));
  return size
 }
 assert(Math.abs(radius(small)/radius(base)-2/3)<.001)
}
console.log({pops,calls,radius:'2/3',meshes:'OK'});
