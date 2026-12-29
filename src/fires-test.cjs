'use strict';
// Exercise the real building anchors, the game wreck scatter and replay clock.
const fs=require('node:fs'),assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./DronWorld');require('./DronFires');
eval(fs.readFileSync('DronFleet.js','utf8').replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8')).replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')()).replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const world=DronWorld.build(p,{tri(){},quad(){},box(){},original(){}});
const bridge=DronFleet.flightBridge(world,{play(){}},DronFleet.create(require('./geo.json')),p.starts);
const wrecks=bridge.scatter(p,53241),fires=DronFires.create(p,world);
assert.equal(fires.sites.length,8);
const base=fires.sites.slice();
const eye={F:[0,0,-1],R:[1,0,0],U:[0,1,0],x:440,y:30,z:660,hx:1,hy:.6,xr:1.415,yr:1.17};
const sampleMode=(wrecks,assault)=>{
 const a={points:[],clouds:[],time:.25,day:1,dark:0};
 fires.append(eye,a,wrecks,true,assault);
 return a
};
sampleMode(undefined,true);
assert.equal(fires.sites.length,3*8);
const initial=fires.sites.slice();
let samples=0,peak=0;
function sample(site,t,lite=false,day=0,reserve=0){
 const v={F:[0,0,-1],R:[1,0,0],U:[0,1,0],x:site.x,y:site.y+2,z:site.z+14,hx:1,hy:.6,xr:1.415,yr:1.17};
 const a={points:Array.from({length:reserve},()=>[1,1,1,1]),clouds:[],time:t,day,dark:1-day};
 fires.append(v,a,wrecks,lite,true);
 assert(a.points.length<=4);
 assert(a.clouds.some(b=>b.t>.84));assert(a.clouds.some(b=>b.t<.24));
 for(let i=0;i<a.clouds.length;i++){
  const q=a.clouds[i];
  assert(Object.values(q).every(Number.isFinite));
  assert(q.r>0&&q.h>0&&q.alpha>0&&q.alpha<=1);
  if(i)assert(a.clouds[i-1].d>=q.d)
 }
 samples++;peak=Math.max(peak,a.clouds.length);
 return a
}
const first=sample(fires.sites[0],.25),light=first.points[0][3];
assert.equal(fires.sites.length,3*(8+5));
const counts={};
for(const s of fires.sites){
 counts[s.kind]=(counts[s.kind]||0)+1;
 if(s.kind==='wreck'){
  assert(wrecks.some(w=>w.static&&Math.hypot(w.x-s.x,w.z-s.z)<1.4));
  continue
 }
 assert(!world.roadNear([s.x,s.z],.75));
 const top=world.roof(s.x,s.z);
 if(s.kind==='ruin'){
  assert(top<=s.y+2&&p.homes.some(b=>{
   const a=b.fireAnchor;
   return a&&a.y===s.y&&((a.x===s.x&&a.z===s.z)||(2*b.q[0]-a.x===s.x&&2*b.q[1]-a.z===s.z))
  }));
  continue
 }
 assert.equal(s.y,top);
 assert(p.sites.some(b=>{
  if(b.type!==s.kind)return false;
  const x=s.x-b.x,z=s.z-b.y,C=Math.cos(b.angle),S=Math.sin(b.angle);
  return Math.abs(x*C+z*S)<b.w/2&&Math.abs(z*C-x*S)<b.h/2
 }));
 const h=top-world.floor(s.x,s.z);
 if(s.kind==='court')assert(h<.4&&VitokStarts.clear(p,s.x,s.z,1.7));
 else if(s.kind==='slab')assert(h>9);
 else assert(h>=1.6&&h<=18)
}
assert.deepEqual(counts,{ruin:19,wreck:5,court:4,slab:4,works:1,plant:1,hangars:1,cargo:1,elevator:1,mine:1,construction:1});
const sizes=fires.sites.map(s=>s.size);
assert(Math.max(...sizes)>2.5*Math.min(...sizes));
assert(sample(fires.sites[0],.25,false,1).points[0][3]<light);
assert.deepEqual(sample(fires.sites[0],.25,false,0,4).points,Array.from({length:4},()=>[1,1,1,1]));
for(const site of fires.sites){
 const snap=sample(site,1.38);
 for(let i=0;i<60;i++)sample(site,1.38+i*.123,i%2===0);
 assert.deepEqual(sample(site,1.38),snap);
 assert.notDeepEqual(sample(site,1.78).clouds,snap.clouds)
}
assert.deepEqual(sample(fires.sites[0],.25),first);
const v={F:[0,0,-1],R:[1,0,0],U:[0,1,0],x:440,y:30,z:660,hx:1,hy:.6,xr:1.415,yr:1.17};
for(let i=1;i<=16;i++){
 const next=bridge.scatter(p,1423567*i+53241);
 fires.append(v,{points:[],clouds:[],time:.25,day:1,dark:0},next,true,true);
 assert.equal(fires.sites.length,39);
 for(const [kind,count] of Object.entries(counts))assert.equal(fires.sites.filter(q=>q.kind===kind).length,count)
}
fires.append(v,{points:[],clouds:[],time:.25,day:1,dark:0},undefined,true,true);
assert.deepEqual(fires.sites,initial);
// Reuse a single renderer and the same wreck references in both directions.
for(const list of [undefined, wrecks]){
 const normal=sampleMode(list,false);
 assert.equal(fires.sites.length,list?13:8);
 assert.deepEqual(fires.sites.slice(0,8),base);
 assert(fires.sites.slice(8).every(s=>s.kind==='wreck'));
 const full=sampleMode(list,true);
 assert.equal(fires.sites.length,list?39:24);
 assert.notDeepEqual(full.clouds,normal.clouds);
 assert.deepEqual(sampleMode(list,false),normal);
 assert.equal(fires.sites.length,list?13:8)
}
console.log({counts,samples,peak})
