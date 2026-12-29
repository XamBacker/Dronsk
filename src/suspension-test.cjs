'use strict';
// Exercise the same source bundle used by HTML and Android, without a GL context.
const assert=require('node:assert/strict'),fs=require('node:fs');
require('./DronChassis');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const pool=DronFleet.create(require('./geo.json'));
const city={edges:[0,1,2,3,3].map(i=>({i})),trusses:[{upper:[4]}]};
const road={yaw:1.04,pitch:.052,roll:-.031,speed:13,y:2,pan:.84,wheelTravel:29,wheelTurn:.6};
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' != '+b);
function scene(q,dist=12,where=city,time=3){
 const items=[];pool.draw(items,q,dist,time,[],where);return items
}
function pose({x,y,z,yaw,pitch,roll}){return [x,y,z,yaw,pitch,roll]}
const kinds=[0,1,2,3,4,5,7];
function rms(kind,edgeId,speed,cargo){
 let sum=0;
 for(let i=0;i<256;i++){
  const q={...road,x:80+i*.31,z:25+i*.12,kind,edgeId,speed,cargo};
  const b=scene(q,75)[0];
  const a=b.y-q.y,p=b.pitch-q.pitch,r=b.roll-q.roll;
  assert(Math.abs(a)<=.09201&&Math.abs(p)<=.03801&&Math.abs(r)<=.05001);
  sum+=a*a+p*p+r*r
 }
 return Math.sqrt(sum/256)
}
const summary={};
for(const kind of kinds){
 const main=rms(kind,0,13),rough=rms(kind,3,13);
 assert(main>.003&&rough>main*1.35);
 assert.equal(rms(kind,3,0),0);
 assert(rms(kind,3,1)<rough*.45&&rms(kind,4,13)<main);
 summary[kind]=[main,rough].map(v=>+v.toFixed(4));
 for(const friendly of [true,false])for(const d of [14,77]){
  const q=Object.freeze({...road,x:23.1,z:125.7,kind,edgeId:2,friendly,jam:kind===5,cargo:kind===3?'AA':null});
  const fixed=scene(q,d,null),items=scene(q,d),body=items[0];
  assert.notDeepEqual(pose(body),pose(fixed[0]));
  assert.deepEqual(pose(body),pose(scene(q,d,city,121)[0]));
  assert.deepEqual(pose(body),pose(scene(q,d===14?77:14)[0]));
  const firstWheel=kind===5?3:kind===3||kind===7?2:1;
  for(let i=firstWheel;i<items.length;i++)assert.deepEqual(pose(items[i]),pose(fixed[i]));
  if(kind===3)assert.deepEqual(pose(body),pose(items[1]));
  if(kind===5||kind===7){
   const turret=items[1],M=turret.matrix;
   const pivot=kind===5?-1.019:0;
   close(turret.y,body.y+pivot*Math.sin(body.pitch));
   close(M[4],Math.cos(body.pitch)*Math.cos(body.roll));
   if(kind===5)assert.equal(M,items[2].matrix)
  }
 }
}
assert(rms(3,2,11,'AA')<rms(3,2,11));
assert(rms(7,2,11)<rms(5,2,11));
const heli={...road,x:0,z:0,kind:8,edgeId:1};
assert.deepEqual(scene(heli).map(pose),scene(heli,12,null).map(pose));
// A replay uses the road and direction when recorded, even if the driver
// subsequently reversed onto a different road, or we seek repeatedly.
const world={hit:()=>false,roof:()=>2,floor:()=>2,road:()=>2};
const m=DronFleet.flightBridge(world,{play(){}},pool);
const q={kind:3,yaw:0,x:701,z:650,y:2,speed:11,edgeId:2,backing:true,cargo:'EW'};
const r={cruise:65,home:{x:701,y:2.25,z:690},hits:0,t:0,total:0,traffic:{cars:[q]},cam:{x:701,y:2.25,z:690,yaw:0,pitch:0},pack:{load:2},wrecks:[]};
m.begin(r);r.pilot.show=null;
function step(){r.t+=1/60;r.total+=1/60;return m.step(r,1/60,()=>{},false)}
for(let i=0;i<99;i++)step();
r.pilot.pos={x:q.x,y:1.55,z:q.z+16};r.look.yaw=0;r.pilot.yaw=Math.PI;
let c;for(let i=0;i<95&&!c;i++)c=step();
assert.equal(c?.car,q);m.crash(r,q);
const expected=scene(q)[0];q.edgeId=0;q.backing=false;
for(const angle of [0,1,0]){
 m.play(r,r.clip.contact-.15,angle);const items=[];m.drawPlayback(items,r,[],city);
 const frame=r.playback.cars[0];
 assert.equal(frame.edgeId,2);assert.equal(frame.backing,true);
 const b=items.find(a=>a.mesh===pool.vehicle(q,12)||a.mesh===pool.vehicle(q,90));
 for(const key of ['pitch','roll','y'])close(b[key],expected[key])
}
console.log('Suspension RMS (asphalt, unpaved)',summary,'replay seeks',3);
