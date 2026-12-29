'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./Source/Rules');require('./DronTraffic');
// Enumerate the actual city pads including all shared roof alternatives.
eval(fs.readFileSync('Campaign.js','utf8').replace('G.Campaign={','G.Campaign={roofPairs,preferred,'));
const C=Campaign;
let seed=450308;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const yes=()=>0;
let layouts=0,minStarts=Infinity;
const districts=p.groups.map((g,i)=>i).filter(i=>C.preferred(p.groups[i]));
for(const a of districts)for(const b of districts){
 const A=p.groups[a],B=p.groups[b];
 if(A.v[0]>=400||B.v[0]<=540||Geo.dist(A.v,B.v)<=300)continue;
 let count=0;
 for(const [roof,pair] of Object.entries(C.roofPairs))for(const d of districts){
  const anchors=[A.v,B.v,p.groups[d].v];
  if(+roof===d||anchors.some((v,i)=>anchors.slice(i+1).concat(pair.EW).some(w=>Geo.dist(v,w)<=230)))continue;
  const ground=[A,B,p.groups[d]].flatMap(g=>[g.v,...g.targets]);
  const air=[...pair.EW,...pair['Radar-B']];
  // Count courtyards even after arbitrary local repairs. Every ground
  // pad or jammer in another sector may shift by up to 24 map units.
  const safe=p.starts.filter((q,i)=>{
   const at=[q.x,q.z];
   if(air.some(t=>Geo.dist(at,t)<=110)||ground.some(t=>Geo.dist(at,t)<=134))return false;
   for(const site of p.compounds)if(Geo.clipSite(site,p.yards[i],p.yards[i])){
    const envelope={...site,w:site.w+48,h:site.h+48};
    if(air.some(t=>Geo.clipSite(site,t,t))||ground.some(t=>Geo.clipSite(envelope,t,t)))return false
   }
   return true
  });
  assert(safe.length,'No launch yard for '+[a,b,d,roof]);
  minStarts=Math.min(minStarts,safe.length);count++;layouts++
 }
 assert(count,'No separate radar sites for '+[a,b])
}
// Even closing every compound at once must leave a route to every
// exterior yard. Inner yards are never selected in closed compounds.
const closed=p.compounds.map(g=>({x:g.x,z:g.y,active:true}));
for(let yard=0;yard<p.yards.length;yard++){
 if(p.compounds.some(g=>Geo.clipSite(g,p.yards[yard],p.yards[yard])))continue;
 for(let gate=0;gate<p.gids.length;gate++)
  assert(CityTrips.trips(p,gate,yard,(gate+1)%p.gids.length,0,closed))
}
for(let n=0;n<1000;n++){
 const s=C.fresh(p),all=s.objects;
 assert.equal(new Set(all.map(o=>o.id)).size,8);
 assert.equal(new Set(all.map(o=>o.group)).size,4);
 const ew=all.filter(o=>o.type==='EW');
 assert.equal(ew.length,4);
 for(const q of all.filter(o=>o.type!=='EW')){
  const own=ew.filter(o=>o.sector===q.sector);
  assert.equal(own.length,1);assert.equal(own[0].group,q.group);
  assert.deepEqual(ew.filter(o=>C.dist(o,q)<67.5),own);
  assert(ew.every(o=>o===own[0]||C.dist(o,own[0])>180));
  assert(!VitokRules.sense(q,q,1.5,all).mark);
  own[0].active=false;assert(VitokRules.sense(q,q,1.5,all).mark);own[0].active=true
 }
 const route=CityTrips.random(p,null,Math.random,all);
 assert(CityTrips.valid(p,route));assert(CityTrips.clearStart(p,route.yard,all));
 if(n<36)assert(CityTrips.trips(p,route.inlet,route.yard,route.outlet,route.variant,all));
 const [a,b]=all.filter(o=>o.type==='AA');
 C.damage(s,a);assert(!s.won);C.damage(s,b);assert(!s.won&&!s.assaultReady);
 C.damage(s,all.find(o=>o.type==='Radar-A'));assert(!s.assaultReady);
 C.damage(s,all.find(o=>o.type==='Radar-B'));assert(s.assaultReady&&!s.won)
}
const traffic={update:()=>[],cargo:()=>({gate:0,route:{seconds:240}})};
const tick=(s,minute,dt=24)=>{C.setGameTime(s,minute);C.advance(p,s,traffic,dt,null,yes)};
const pending=s=>s.objects.filter(o=>o.delivery);
const failed=s=>s.objects.filter(o=>!o.active);
const saved=s=>JSON.parse(JSON.stringify(s));
{
 let s=C.fresh(p);
 const when=1440+600.25;
 C.setGameTime(s,when);
 for(const o of s.objects.filter(o=>o.type==='EW'))C.damage(s,o);
 tick(s,when+1439.999,1000);assert.equal(pending(s).length,0);
 tick(s,when+1440);assert.equal(pending(s).length,1);
 const first=pending(s)[0];
 traffic.update=()=>[{objectId:first.id,age:199.999}];
 tick(s,when+1441);assert(!first.active);assert.equal(pending(s).length,2);
 traffic.update=()=>[{objectId:first.id,age:200}];
 tick(s,when+1442);assert(first.active&&!first.delivery&&!first.destroyedAt);
 s=saved(s);C.migrateRoads(p,s);
 const second=pending(s)[0];
 C.intercept(s,{objectId:second.id});
 tick(s,when+1444);assert.equal(pending(s).length,0);
 C.offline(s,s.left+86400*10,yes);assert.equal(failed(s).length,3);
 tick(s,when+1500);assert.equal(pending(s).length,0);
 tick(s,4320);assert.equal(pending(s).length,1);
 C.offline(s,s.left+86400*10,yes);assert.equal(failed(s).length,2);
 assert.equal(pending(s).length,1);
 tick(s,4370);assert.equal(pending(s).length,1);
 traffic.update=()=>[]
}
{
 const s=C.fresh(p),o=s.objects[0];o.seen=true;
 const {x,z}=C.ring(o);
 const hit=C.support(s,{},'avia',x,z,()=>.99,2160);
 assert.equal(hit.hit,o);assert.equal(o.repairAt,3600);
 tick(s,3599.99,1800);assert(!o.delivery);
 tick(s,3600);assert(o.delivery);
 C.intercept(s,{objectId:o.id});assert(C.repairPending(s,o));
 tick(s,5039.99);assert(!o.delivery);
 tick(s,5040);assert(o.delivery);
}
{
 const s=C.fresh(p);C.setGameTime(s,2600);
 s.objects.length=6;delete s.defenseRevision;
 for(const [i,o] of s.objects.entries()){
  o.sector=Math.floor(i/3);const group=s.objects[3*o.sector].group;
  if(o.type.startsWith('Radar')){o.group=group;[o.x,o.z]=p.groups[group].targets[1];o.seen=true}
 }
 const art=s.objects[2],air=s.objects[5];
 art.active=false;art.allowed=12;const pin=[art.x,art.z];
 C.migrateRoads(p,s);assert.equal(s.objects.length,8);
 assert(air.active&&air.seen);assert(!art.active&&art.repairAt===4040);
 assert.deepEqual(art.destroyedAt,pin);assert.equal(art.destroyedGroup,s.objects[0].group);
 const prior=saved(s);C.migrateRoads(p,s);assert.deepEqual(saved(s),prior)
}
console.log({layouts,minStarts,dayLimit:2,haul:DronTraffic.MIN_HAUL,calendar:'OK',migration:'OK'});
