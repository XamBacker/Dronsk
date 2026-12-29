'use strict';
// Inspect the actual drawing and collision passes, including rotated plots.
const p=require('./world-env.cjs'), assert=require('node:assert/strict');
require('./DronWorld');
const lamps=[],skips=[],aprons=[];
const mesh={
 tri(){},original(){},
 box(x,y,z,w,h,d,c){
  if(w===.18&&h===7.77&&d===.18)lamps.push([x,y,z]);
  if(w===3.14&&h===.28&&d===1.54)skips.push([x,y,z]);
 },
 quad(a,b,c,d,k){
  if(this.material===233&&Math.abs(Math.hypot(a[0]-b[0],a[2]-b[2])-5.925)<.0001)
   aprons.push([a,b,c,d])
 }
};
const w=DronWorld.build(p,mesh);
assert(lamps.length>=14&&skips.length>=4&&aprons.length>=200);
for(const [x,y,z]of lamps){
 assert(w.hit(x,w.floor(x,z)+.3,z)&&w.hit(x,y+3.1,z));
 assert(!w.roadNear([x,z],.7))
}
for(const [x,y,z]of skips)assert(w.hit(x,y+.9,z)&&!w.roadNear([x,z],1.2));
for(const corners of aprons)for(const [x,y,z]of corners)assert(Math.abs(y-w.floor(x,z)-.101)<.001);
const sites={station:[-23,5,.65],cargo:[27,18,.74],works:[-43,33,.52],plant:[-10,-9,.8],hangars:[-2,29,1.1],mine:[5,-24,1.1],construction:[28,-27,.93],radio:[-7,-3,.74],elevator:[-13,8,.64]};
for(const [key,[x,z,h]]of Object.entries(sites)){
 const s=p.sites.find(q=>q.type===key),c=Math.cos(s.angle),t=Math.sin(s.angle);
 const u=s.x+x*c-z*t,v=s.y+x*t+z*c;
 assert(w.hit(u,w.floor(u,v)+h,v),key);
 assert(!w.roadNear([u,v],.5),key)
}
console.log({lots:Object.keys(sites).length,lamps:lamps.length,skips:skips.length,aprons:aprons.length});
