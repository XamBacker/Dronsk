'use strict';
// Exercise the saved map and every alternative rooftop in the actual 3D city.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./Source/Rules');require('./DronWorld');require('./Campaign');
const C=Campaign;
let seed=12345678;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const worlds=new Map(),groups=new Set();
let maxArt=0,maxAir=0,legacy=0,covered=0;
function coverage(s){
 for(const radar of s.objects.filter(o=>o.type==='Radar-A'||o.type==='Radar-B')){
  const ew=s.objects.find(o=>o.sector===radar.sector&&o.type==='EW');
  const d=C.dist(radar,ew);
  assert(d<60,'Radar left its sector coverage: '+JSON.stringify([radar,ew]));
  if(radar.type==='Radar-A')maxArt=Math.max(maxArt,d);else maxAir=Math.max(maxAir,d);
  if(!ew.active||!radar.active)continue;
  assert(VitokRules.covered(radar,[ew],1.5));
  assert.equal(VitokRules.sense(radar,ew,1.5,s.objects).jam,1);
  assert.equal(VitokRules.sense(radar,radar,1.5,s.objects).mark,false);
  ew.active=false;
  assert.equal(VitokRules.sense(radar,radar,1.5,s.objects).mark,true);
  ew.active=true;covered++
 }
}
for(let i=0;i<8000;i++){
 const s=C.fresh(p),[,,,,,r,,e]=s.objects;
 coverage(s);groups.add(r.group);worlds.set([r.group,r.x,r.z,e.x,e.z].join(':'),s)
}
assert.equal(groups.size,12);assert.equal(worlds.size,96);
const w=p.liveWorld=DronWorld.build(p,{box(){},quad(){},tri(){}});
const height=(x,z)=>w.roof(x,z)-w.floor(x,z);
let min=Infinity,max=0,moves=0;
function check(s){
 const [,,art,guard,aa,r,,e]=s.objects;
 assert.equal(r.type,'Radar-B');
 assert.equal(art.type,'Radar-A');
 for(const o of [aa,art])assert.equal(C.unitY(o,w),w.floor(o.x,o.z));
 for(const o of [e,r]){
  const y=C.unitY(o,w),h=height(o.x,o.z);
  assert.equal(y,w.roof(o.x,o.z));
  assert(h>=(o===e?7:16),'Insufficient height '+JSON.stringify(o));
  for(let i=0;i<36;i++){
   const a=i*Math.PI/18;
   assert(Math.abs(w.roof(o.x+1.15*Math.sin(a),o.z+1.15*Math.cos(a))-y)<.3,'Unsupported pad '+JSON.stringify(o))
  }
 }
 min=Math.min(min,height(r.x,r.z));max=Math.max(max,height(r.x,r.z));
 // A clear gap at ground level separates both structures, including after repair.
 let gap=false;
 for(let i=1;i<40;i++)if(height(r.x+(e.x-r.x)*i/40,r.z+(e.z-r.z)*i/40)<1)gap=true;
 assert(gap);assert(C.dist(r,e)<60&&C.dist(aa,guard)<60);
 assert(C.dist(aa,guard)>=5&&C.dist(aa,r)>=5);
 coverage(s);
 const before=JSON.stringify(s);
 C.migrateRoads(p,s);assert.equal(JSON.stringify(s),before,'Reload moved an existing pad')
}
const yes=()=>0,no=()=>1;
for(const s of worlds.values()){
 check(s);
 const [,,art,,aa,r,ew,e]=s.objects;
 for(const o of [r,e,aa,r,e,art,ew,art]){
  const old={...o};
  C.damage(s,o);
  const traffic={cargo:()=>({gate:0,route:{}}),update:()=>[]};
  C.advance(p,s,traffic,840,null,yes);
  assert(o.delivery,'No delivery for '+JSON.stringify(o));assert(C.dist(o,old)>3.6);check(s);
  traffic.update=()=>[{age:200,objectId:o.id}];
  C.advance(p,s,traffic,200,null,no);
  assert(o.active);check(s);moves++
 }
 for(const o of [r,e,art,ew]){s.clock+=840;C.damage(s,o);C.offline(s,s.left+86400,yes);assert(o.active);check(s)}
}
// Old ground markers and in-flight trucks survive even on sites with no second tall roof.
for(const index of [...groups,15,17,20]){
 const g=p.groups[index];
 let s;do{s=C.fresh(p)}while(Geo.dist(p.groups[s.objects[0].group].v,g.v)<=300);
 s.objects=s.objects.slice(0,6);delete s.defenseRevision;
 for(const [i,o] of s.objects.entries())o.sector=Math.floor(i/3);
 const [,,,e,aa,r]=s.objects;
 for(const [o,point] of [[e,g.v],[aa,g.targets[0]],[r,g.targets[1]]]){
  o.group=index;[o.x,o.z]=point;o.y=0;o.seen=true
 }
 const old=[r.x,r.z];
 C.damage(s,r);r.delivery={age:37,route:{roadRevision:3,seconds:110}};
 C.migrateRoads(p,s);
 assert.deepEqual(r.destroyedAt,old);assert.equal(r.delivery.age,37);
 assert.equal(r.delivery.route.roadRevision,-1);
 assert.equal(r.group,s.objects[7].group);assert.notEqual(r.group,aa.group);assert.equal(e.group,aa.group);
 assert(e.seen&&aa.seen);check(s)
}
// All pairs and both sector assignments previously offered by the city generator.
const old=p.groups.filter(t=>t.v[0]>100&&t.v[1]>145&&t.v[1]<795);
for(const west of old.filter(t=>t.v[0]<400))for(const east of old.filter(t=>t.v[0]>540&&Geo.dist(west.v,t.v)>300)){
 for(const sectors of [[west,east],[east,west]]){
  const s=C.fresh(p);s.objects=s.objects.slice(0,6);delete s.defenseRevision;
  for(const [i,o] of s.objects.entries()){
   o.sector=Math.floor(i/3);
   const g=sectors[o.sector],point=o.type==='EW'?g.v:g.targets[o.type==='AA'?0:1];
   o.group=p.groups.indexOf(g);[o.x,o.z]=point
  }
  C.migrateRoads(p,s);check(s);legacy++
 }
}
console.log({groups:groups.size,pairs:worlds.size,moves,min,max,legacy,covered,maxArt,maxAir});
