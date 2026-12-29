'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
eval(read('DronFleet.js')
 .replace('/*FLEETSRC*/',()=>read('FleetSource.js'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>read('FlightBridge.txt')));
require('./DronAir.js');
const fleet=DronFleet.create(require('./geo.json'));
const {sin,cos,hypot}=Math;
const approx=(a,b,tol=1e-5)=>assert(Math.abs(a-b)<tol,`${a} != ${b}`);
// The model is authored with +Z toward the cab. The renderer mirrors X/Z.
for(const distance of [10,100])for(let i=0;i<=16;i++){
 const car={kind:10,x:0,y:0,z:0,yaw:0,rackLift:i/16};
 const mesh=fleet.vehicle(car,distance);
 for(const side of [-.8,-.4,0,.4,.8]){
  const {mouth,ahead}=fleet.rackMouth(car,side);
  assert(ahead[2]>mouth[2]);assert(ahead[1]>mouth[1]);
  let rim=0;
  for(let j=0;j<mesh.length;j+=6){
   const d=hypot(mesh[j]+mouth[0],mesh[j+1]-mouth[1],mesh[j+2]+mouth[2]);
   if(Math.abs(d-.165)<1e-5)rim++;
  }
  assert(rim>=7,'visual mouth does not match mesh rim');
  if(i)assert(mouth[1]>fleet.rackMouth({...car,rackLift:0},side).mouth[1]);
 }
}
function world(q,v){
 const [x,y,z]=[-v[0],v[1],-v[2]];
 const a=cos(q.yaw),b=sin(q.yaw),h=cos(q.pitch),k=-sin(q.pitch),c=cos(q.roll),s=sin(q.roll);
 const B=[a*c+b*k*s,h*s,b*c-a*k*s,b*k*c-a*s,h*c,-b*s-a*k*c,-b*h,k,a*h];
 return [q.x+B[0]*x+B[3]*y+B[6]*z,q.y+B[1]*x+B[4]*y+B[7]*z,q.z+B[2]*x+B[5]*y+B[8]*z];
}
for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const [pitch,roll] of [[0,0],[.09,-.07],[-.08,.06]]){
 const car={kind:10,x:450,y:0,z:450,yaw,pitch,roll,speed:0,rackLift:1,salvoCycle:1,salvoTime:1.6};
 const air=DronAir.create({size:900},{roof:()=>-1,floor:()=>0},fleet,{play(){}});
 const items=[];air.step(.02,[],items,[],{x:440,y:8,z:435,yaw:0},[car]);
 const visual=items.find(a=>a.mesh===fleet.interceptor);assert(visual,'missing visual mesh');
 const {mouth,ahead}=fleet.rackMouth(car,-.8),a=world(car,mouth),b=world(car,ahead);
 [visual.x,visual.y,visual.z].forEach((v,i)=>approx(v,a[i]));
 const d=hypot(...b.map((v,i)=>v-a[i]));
 const displayed=[sin(visual.yaw)*cos(visual.pitch),sin(visual.pitch),-cos(visual.yaw)*cos(visual.pitch)];
 displayed.forEach((v,i)=>approx(v,(b[i]-a[i])/d));
 assert(displayed[0]*sin(yaw)-displayed[2]*cos(yaw)>0,'effect points toward rear');
}
console.log('Rack: both LODs, 17 lift stages, 5 decorative mouth rims and 12 rendered poses align.');
