'use strict';
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
const sites=new Set(p.sites.filter(s=>['works','plant','cargo','hangars','elevator','construction','mine'].includes(s.type)).map(s=>s.name));
const cross=[114,34,67].map(i=>p.edges[i]);
// A defender rolls off the street into a bay (edgeId === -1). Include
// either endpoint of the exchange, checking the actual road beneath it.
const industrial=p.edges.filter(e=>sites.has(e.site));
function recordSite(c){
 for(const e of industrial){
  const dx=e.b[0]-e.a[0],dz=e.b[1]-e.a[1],x=c.x-e.a[0],z=c.z-e.a[1];
  const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz||1)));
  if(Math.hypot(x-dx*t,z-dz*t)<=3)engaged.add(e.site)
 }
}
function near(c,e){
 const dx=e.b[0]-e.a[0],dz=e.b[1]-e.a[1],x=c.x-e.a[0],z=c.z-e.a[1];
 const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz)));
 return Math.hypot(x-dx*t,z-dz*t)<=80
}
function traffic(){
 const t=DronTraffic.create(p,world,null,true);
 t.wrecks=(p.blockade||[]).map(w=>({...w,y:world.floor(w.x,w.z)}));
 return t
}
const covered=new Set(),engaged=new Set();
for(const bank of ['north','south']){
 const {routes}=AssaultAtlas.sectors(bank);
 assert.equal(routes.length,9);
 for(const ring of routes){
  assert(new Set(ring).size===ring.length&&ring.length>=3);
  ring.forEach((v,j)=>{
   const next=ring[(j+1)%ring.length],edge=p.nodesList[v].e.find(e=>e.to===next);
   assert(edge,bank+' missing '+v+' -> '+next);
   const road=p.edges[edge.id];
   assert(!cross.includes(road));
   if(sites.has(road.site))covered.add(road.site)
  })
 }
 const gates=AssaultAtlas.forBank(bank)[0].anchors.map(a=>a.origin);
 for(let i=0;i<gates.length-2;i++){
  let first=true;
  const r=AssaultRoads.create(p,world,null,traffic(),{bank,rng(){
   if(first){first=false;return (i+.5)/(gates.length-2)}
   return .38
  }});
  assert.deepEqual(r.entries,gates.slice(i,i+3));
  assert.equal(r.cars.filter(c=>c.role==='ambush').length,10);
  assert.equal(r.cars.filter(c=>c.role==='advance').length,3)
 }
 let seed=bank==='north'?1751:3502;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const tr=traffic(),shots=[0,0],peaks=[0,0,0];
 let first=Infinity,t=0,tracer=false,local=0,localTrucks=0;
 const r=AssaultRoads.create(p,world,null,tr,{bank,
  onMove(type,c,time,data){if(type==='supplyRoute'&&!time&&data.local&&!c.friendly)localTrucks++},
  onFire(a,b){
   shots[+a.friendly]++;
   if(!a.friendly){
    first=Math.min(first,t);
    if(Math.hypot(a.x-r.pickup.x,a.z-r.pickup.z)<200)local++;
    recordSite(a);recordSite(b)
   }
  },
  onKill(c){tr.wrecks.push({x:c.x,y:c.y,z:c.z,kind:c.kind,edgeId:c.edgeId,yaw:c.yaw})}
 });
 assert.equal(localTrucks,3);
 for(;t<330;t+=.08){
  r.step(.08);
  assert(!r.failed&&r.phase===0);
  cross.forEach((e,i)=>{peaks[i]=Math.max(peaks[i],r.cars.filter(c=>!c.friendly&&near(c,e)).length)});
  if(!tracer&&first<t){
   const items=[];r.draw(items,[],null,null);
   tracer=items.some(i=>i.plume==='motor'&&Math.hypot(i.dx,i.dz)>0&&Math.hypot(i.dx,i.dz)<=7.001)
  }
 }
 console.log(bank,{gates:r.entries,peaks,shots,first:Math.round(first),local,tracer});
 assert(first<55&&local>0&&shots[0]>10&&shots[1]>5&&tracer);
 assert(Math.max(...peaks)<5,'crowding at a crossing')
}
console.log({covered:[...covered],engaged:[...engaged]});
assert.deepEqual(covered,sites);
assert(engaged.size>=2,'industrial routes should see actual combat')
