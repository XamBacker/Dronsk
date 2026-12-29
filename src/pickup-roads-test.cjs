'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance'])require('./'+n);
const world=DronWorld.build(p,{box(){},tri(){},quad(){}});
const net=DronTraffic.create(p,world,null,true);
const {sin,cos,hypot,abs,min,max}=Math;
const dim=[[2.02,5.32],[2.10,4.84],[2.06,4.48],[2.78,8.44]];
function clearance(a,b){
 a={...a,x:a.x+1.52*sin(a.yaw),z:a.z-1.52*cos(a.yaw)};
 let d=-Infinity;
 for(const angle of [a.yaw,b.yaw,a.yaw+Math.PI/2,b.yaw+Math.PI/2]){
  const projection=(yaw,i)=>.5*(dim[i][0]*abs(cos(yaw-angle))+dim[i][1]*abs(sin(yaw-angle)));
  d=max(d,abs((a.x-b.x)*cos(angle)+(a.z-b.z)*sin(angle))-projection(a.yaw,0)-projection(b.yaw,b.kind))
 }
 return d;
}
// Recorded traffic poses from the ford, bridge approaches, a junction
// and residential streets. The bed camera is 1.52 m behind the vehicle centre.
const cases=[
 [220,{"x":257.9745572720853,"y":0.21,"z":460.68254560192156,"kind":1,"yaw":0.5456550545269918,"edgeId":112,"birth":27.666666666667158}],
 [437,{"x":661.4898384336481,"y":7.238867262858393,"z":508.92474140074773,"kind":0,"yaw":-0.10480497042125148,"edgeId":65,"birth":36.66666666666593}],
 [570,{"x":488.6551406088228,"y":7.113853205720293,"z":192.95779028869117,"kind":2,"yaw":3.086934704078432,"edgeId":436,"birth":21.611111111111942}],
 [697,{"x":662.7264547226742,"y":7.866641816937529,"z":496.6351657746158,"kind":0,"yaw":0.10598435798960024,"edgeId":65,"birth":36.78333333333259}],
 [834,{"x":664.7288848192986,"y":7.866641816937529,"z":455.68464253083926,"kind":2,"yaw":-3.035608295600193,"edgeId":65,"birth":14.411111111111067}],
 [940,{"x":258.4741719036375,"y":0.21,"z":459.85965091465914,"kind":0,"yaw":0.5456550545269918,"edgeId":112,"birth":27.00000000000046}],
 [947,{"x":254.61096103410384,"y":0.21,"z":466.11323298127206,"kind":0,"yaw":0.42119690096584145,"edgeId":112,"birth":35.66666666666653}],
 [1293,{"x":669.8830997100177,"y":2.1651621674191706,"z":407.2350225580798,"kind":2,"yaw":3.247577011579385,"edgeId":66,"birth":18.93333333333349}],
 [1417,{"x":662.6823228397213,"y":7.866641816937529,"z":497.05000547437356,"kind":1,"yaw":0.10598435798960024,"edgeId":65,"birth":35.28333333333268}],
 [1531,{"x":267.09178282500096,"y":2.2291266517033343,"z":442.61995306170104,"kind":0,"yaw":-2.5959375990628013,"edgeId":112,"birth":36.29166666666639}],
 [1722,{"x":223.11853019019205,"y":3.7778977759076784,"z":177.13693359182503,"kind":0,"yaw":1.490163450849722,"edgeId":76,"birth":14.833333333333288}]
];
let least=Infinity;
for(const [i,b] of cases){
 const route=CityTrips.trips(p,i%13,i%10,(i+2)%13,i%6)[i%2];
 net.wrecks=[];
 const q=net.ride(route,b.birth),t=b.birth;
 net.wrecks.push(b);
 let closest=Infinity,y=0,maxY=0,wall=0,maxD=0,prev;
 for(let j=0;j<=840;j++){
   const h=net.ride(route,t+j/120);
   if(!j){assert(Math.hypot(h.x-q.x,h.z-q.z)<.001);assert(Math.abs(q.yaw-h.yaw)<.001)}
   if(prev){maxD=max(maxD,Math.hypot(h.x-prev.x,h.z-prev.z));maxY=max(maxY,abs(Math.atan2(sin(h.yaw-prev.yaw),cos(h.yaw-prev.yaw))))}
   prev=h;
   if(world.hit(h.x,h.y+1,h.z))wall++;
   closest=min(closest,clearance(h,b))
 }
 least=min(least,closest);
 assert(closest>=0,'Vehicle intersection '+i+' by '+(-closest)+' m');
 assert.equal(wall,0,'Map collision on road '+b.edgeId);
 assert(maxD<.4&&maxY<.1,'Steering discontinuity on road '+b.edgeId);
}
console.log(cases.length,'real-road cases passed. Minimum clearance:',least.toFixed(3));
