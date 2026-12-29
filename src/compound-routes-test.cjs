'use strict';
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./Source/Rules');require('./Campaign');
const sites=p.compounds,mask=o=>CityTrips.occupancy(p,o),stop=p.yards;
const objs=sites.map((s,i)=>({x:s.x,z:s.y,active:true,type:['EW','Radar-A','Radar-B','AA'][i%4]}));
const counts=sites.map(s=>({name:s.name,in:0,out:0}));
const used=new Set();
let legs=0,transits=0,reroutes=0,combinations=0;
assert.equal(sites.length,12);
assert.equal(mask(objs),4095);
for(let i=0;i<sites.length;i++){
 const obj=objs[i];
 for(let type of ['EW','Radar-A','Radar-B','AA']){
  assert.equal(mask([{...obj,type}]),1<<i);
  assert.equal(mask([{...obj,type,active:false}]),0)
 }
}
for(const g of p.groups){
 for(const [x,z] of [g.v,...g.targets]){
  const area=mask([{x,z,active:true}]);
  if(sites.some(s=>s.type===g.type||s.name===g.name))assert(area,g.name)
 }
}
for(const e of p.edges){
 for(let i=0;i<sites.length;i++){
  const s=sites[i],mid=Geo.mix(e.a,e.b,.5),dx=mid[0]-s.x,dz=mid[1]-s.y;
  if(Math.abs(dx*Math.cos(s.angle)+dz*Math.sin(s.angle))<s.w*.5-.02&&
     Math.abs(dz*Math.cos(s.angle)-dx*Math.sin(s.angle))<s.h*.5-.02)assert(e.sites&1<<i,'Unmarked edge '+e.id)
 }
}
function check(r,closed){
 assert(r.seconds>=45&&r.seconds<=75);
 assert.equal(r.sites&closed,0);
 for(const id of r.ids)assert.equal(p.edges[id].sites&closed,0)
}
for(let a=0;a<p.gids.length;a++)for(let y=0;y<p.yids.length;y++)for(let b=0;b<p.gids.length;b++)if(a!==b){
 for(let k=0;k<6;k++){
  const both=CityTrips.trips(p,a,y,b,k);
  for(const [leg,r] of both.entries()){
   check(r,0);legs++;
   if(r.transit)transits++;
   for(let id of r.ids)used.add(id);
   for(let i=0;i<sites.length;i++)if(r.transit&1<<i)counts[i][leg?'out':'in']++
  }
 }
}
assert(counts.every(s=>s.in&&s.out));
for(let e of p.edges)if(e.site)assert(used.has(e.id),e.site+' road missing '+e.id);
for(let i=0;i<sites.length;i++){
 const o=objs[i],closed=1<<i;
 for(let a=0;a<p.gids.length;a++)for(let y=0;y<p.yids.length;y++){
  const b=(a+3)%p.gids.length;
  const pair=CityTrips.trips(p,a,y,b,a%6,[o]);
  if(Geo.clipSite(sites[i],stop[y],stop[y])){
   assert(!CityTrips.clearStart(p,y,[o]));assert.equal(pair,null);continue
  }
  assert(pair,[i,a,y].join('/'));
  pair.forEach(r=>check(r,closed));combinations++;
  for(const [k,r] of CityTrips.trips(p,a,y,b,a%6).entries()){
   if(!(r.sites&closed))continue;
   const safe=CityTrips.passable(p,r,!!k,path=>{check(path,closed);return 0},[o]);
   assert(safe);check(safe,closed);reroutes++;
   assert.deepEqual(safe.points[0],r.points[0]);assert.deepEqual(safe.points.at(-1),r.points.at(-1));
   assert.equal(CityTrips.passable(p,r,!!k,()=>0,[{...o,active:false}]),r)
  }
 }
}
for(let a=0;a<p.gids.length;a++)for(let y=0;y<p.yids.length;y++){
 const mayPass=!sites.some(s=>Geo.clipSite(s,stop[y],stop[y]));
 const pair=CityTrips.trips(p,a,y,(a+1)%p.gids.length,4,objs);
 assert.equal(!!pair,mayPass,'all closed '+[a,y]);
 if(pair)pair.forEach(r=>check(r,4095))
}
const s={clock:0,left:1,missed:4,reports:[],objects:objs.slice(0,2).map(o=>({...o,active:false,allowed:0}))};
Campaign.offline(s,86401,()=>0,null,null,o=>!!(mask([{...o,active:true}])&1));
assert(!s.objects[0].active&&s.objects[1].active);
assert(reroutes>0);
console.log({legs,transits,combinations,reroutes,counts});

const group=p.groups.findIndex(g=>g.type==='mine');
for(const active of [true,false]){
 const old={objects:[{group,type:'Radar-A',x:162,z:755,seen:true,active}]};
 Campaign.migrateRoads(p,old);
 const obj=old.objects[0];assert.deepEqual([obj.x,obj.z],p.groups[group].targets[1]);
 if(!active)assert.deepEqual(obj.destroyedAt,[162,755]);
 const prev=JSON.stringify(old);Campaign.migrateRoads(p,old);assert.equal(prev,JSON.stringify(old))
}
