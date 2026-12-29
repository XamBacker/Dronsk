'use strict';
// Exercise the ordinary roads as well as the six staffed approaches, using
// the rendered town, not a flat replacement for the road or the shoulders.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','Source/Sky','DronWorld','DronChassis','DronTraffic','DronRender','PickupExterior','GateFilm'])require('./'+f);
const read=name=>fs.readFileSync(name,'utf8');
eval(read('DronFleet.js').replace('/*FLEETSRC*/',()=>read('FleetSource.js'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>read('FlightBridge.txt')));
const fleet=DronFleet.create(require('./geo.json'));
const world=DronWorld.build(p,{tri(){},quad(){},box(){},original(){}});
const {sin,cos,hypot,abs,min,max}=Math;
const gaps=[],touched=[],seen=new Set(),problems=[];
let frames=0,worst=0,roadGap=Infinity,checks=0;
assert.equal(p.gids.length,13);
for(const vr of [false,true])for(let i=0;i<13;i++)for(const leg of [0,1]){
 const other=(i+5)%13,route=CityTrips.trips(p,leg?other:i,(i+2)%10,leg?i:other,(3*i+leg)%6)[leg];
 const options={vr,hour:vr?23:14,optic:vr?1:0};
 const snapshot=JSON.stringify(route);
 const shot=GateFilm.create(p,world,fleet,route,leg,options);
 const name=p.gateNames[i]+' '+(leg?'out':'in')+(vr?' VR':'');
 assert(shot,name);assert.equal(shot.gate,i,name);assert(shot.duration>0&&Number.isFinite(shot.duration));
 assert(shot.cutTime>=0&&shot.cutTime<=route.seconds,name+' cut point');
 const dt=vr?1/72:1/60;
 let done=false,previous=null,first,last,nearest=Infinity,crossing=Infinity,high=0,low=Infinity;
 for(let j=0;j<=Math.ceil(shot.duration/dt)+2&&!done;j++){
  done=shot.step(j?dt:0);
  const c=shot.cam,q=shot.pose;
  assert(c&&q&&Array.isArray(shot.items)&&Array.isArray(shot.lights),name);
  assert([q.x,q.y,q.z,q.yaw,c.x,c.y,c.z,c.yaw,c.pitch,shot.t].every(Number.isFinite),name+' pose');
  assert.equal(!!c.vr,vr,name+' stereo');
  assert(shot.items.filter(t=>t.mesh?.length).length>=7,name+' exterior');
  if(previous){
   const dx=q.x-previous.x,dz=q.z-previous.z;
   if(dx*sin(q.yaw)-dz*cos(q.yaw)<-.02)problems.push([name,'backwards',j]);
   worst=max(worst,hypot(dx,dz));assert(hypot(dx,dz)<1.5,name+' teleport')
  }
  previous={x:q.x,z:q.z};
  const u=c.x-q.x,v=c.z-q.z;
  const lateral=abs(u*cos(q.yaw)+v*sin(q.yaw)),dist=hypot(u,v);
  const along=u*sin(q.yaw)-v*cos(q.yaw);
  if(!j)first=dist;
  last=dist;nearest=min(nearest,dist);
  if(abs(along)<1.7){
   crossing=min(crossing,lateral);
   // Compute the low lens in a banked, pitched chassis frame. Terrain
   // gradients alone can account for 10 cm between the axles.
   const B=shot.items[1].matrix;
   const gap=.288-(B[3]*u+B[4]*(c.y-q.y)+B[5]*v);
   low=min(low,gap);high=max(high,gap);
  }
  const gap=c.y-world.floor(c.x,c.z);roadGap=min(roadGap,gap);
  if(world.hit(c.x,c.y,c.z)&&!touched.includes(name))touched.push(name);
  if(j%8===0){
   for(const a of [-.79,.79])for(const b of [-1.628,1.67]){
    const x=q.x+a*cos(q.yaw)-b*sin(q.yaw),z=q.z+a*sin(q.yaw)+b*cos(q.yaw);
    if(world.hit(x,q.y+.54,z)&&!touched.includes(name))touched.push(name);
    checks++
   }
  }
  frames++
 }
 assert(done,name+' film did not finish');
 assert.equal(JSON.stringify(route),snapshot,name+' route clock mutated');
 assert(leg?first+4<last:last+4<first,name+' wrong direction');
 assert(min(first,last)<2.7&&crossing<.48,name+' camera missed the truck');
 assert(low>.065,name+' lens touches underside '+low);
 seen.add(i);gaps.push([nearest,low,high])
}
console.log({gates:seen.size,shots:gaps.length,frames,checks,roadGap,worst,
 centre:max(...gaps.map(a=>a[0])),clearance:min(...gaps.map(a=>a[1])),
 touched,problems:problems.slice(0,3)});
assert.equal(seen.size,13);assert.equal(gaps.length,52);
assert(!touched.length&&!problems.length);
