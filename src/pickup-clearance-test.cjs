'use strict';
// Swept pickup envelope, including its 1.52 m offset from the bed camera.
// Check each legal turn at both ends of every compound street, even the
// less frequent paths which are not drawn from the 6 usual route choices.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronTraffic','RideAvoidance'])require('./'+n);
// Expose only the test instance's spatial hash for oriented rectangle tests.
// Using the full volume also catches thin railings and posts between probes.
const source=fs.readFileSync(require.resolve('./DronWorld'),'utf8');
vm.runInThisContext(source.replace('return {floor,ground:floor,', 'return {hash,cell,floor,ground:floor,'));
const world=DronWorld.build(p,{box(){},tri(){},quad(){}}),net=DronTraffic.create(p,world,null,true);
const {abs,min,max,cos,sin,hypot,floor,ceil}=Math, {hash,cell}=world;
assert(hash&&cell);
net.wrecks=(p.blockade||[]).map(o=>({...o,y:world.floor(o.x,o.z)}));
// Half extents of the pickup. Cover the standing player and camera bounce.
const W=1.01,L=2.66,H=2.65,seat=1.52;
let checked=0,directions=0,least=Infinity,worst,turns=0;
assert.equal(p.blockade.filter(v=>!v.station).length,9);
assert.equal(p.blockade.filter(v=>v.station).length,3);
for(const w of net.wrecks)assert(world.hit(w.x,w.y+.77,w.z),'Missing fixed wreck collider');
const seen=new Set(),hits=new Map(),covered=new Set();
let breaches=0;
for(const site of p.compounds){
 const C=cos(site.angle),S=sin(site.angle),streets=p.edges.filter(e=>e.site===site.name);
 if(site.type!=='court')assert(site.breaches?.length,'Missing side exit at '+site.name);
 for(const [u,v] of site.breaches||[]){
  const q=[site.x+u*C-v*S,site.y+u*S+v*C];
  const crossing=streets.find(e=>Geo.dist(q,Geo.project(q,e.a,e.b))<.1);
  assert(crossing,'Fence breach has no matching lane at '+site.name);
  const inward=([x,z])=>abs(u)>=site.w/2-.1?(x-q[0])*C+(z-q[1])*S:(x-q[0])*S-(z-q[1])*C;
  assert(inward(crossing.a)*inward(crossing.b)<0,'Lane stops at fence at '+site.name);
  breaches++;
 }
}
function inspect(route,sec,site){
 const q=net.ride(route,sec),C=cos(q.yaw),S=sin(q.yaw),x=q.x+seat*S,z=q.z-seat*C;
 const margin=3.35;
 if(!covered.has(site)&&world.roof(q.x,q.z)>q.y+H)covered.add(site);
 checked++;
 for(let i=floor((x-margin)/cell);i<=floor((x+margin)/cell);i++)for(let j=floor((z-margin)/cell);j<=floor((z+margin)/cell);j++){
  const bin=hash.get(i+j*256);if(!bin)continue;
  for(const o of bin){
   if(q.y+.3>=o.h||q.y+H<=o.l)continue;
   // The original arch approach uses thin sloped kerbs as contact
   // volumes. The pickup wheels run over these, like road joints.
   if(o.v===.1&&o.h-o.l<.27&&o.h<q.y+.52)continue;
   const dx=o.x-x,dz=o.z-z,rel=abs(o.co*C+o.si*S),cross=abs(o.co*S-o.si*C);
   // Separating-axis test in both vehicle and obstacle frames.
   const clear=max(abs(dx*C+dz*S)-W-rel*o.u-cross*o.v,abs(dx*S-dz*C)-L-cross*o.u-rel*o.v,
    abs(dx*o.co+dz*o.si)-o.u-W*rel-L*cross,abs(dx*o.si-dz*o.co)-o.v-W*cross-L*rel);
   if(clear<least){least=clear;worst={site,x,z,o,route:route.ids}}
   if(clear<0&&(!hits.has(o)||hits.get(o).clear>clear))hits.set(o,{site,x,z,o,route:route.ids,clear});
  }
 }
}
const pos=i=>p.nodesList[i].a;
// DronTraffic.baseRide blends headings within 8.5 m of each pose.
function tails(from,u,n=0){
 if(n>=8.51)return [[u]];
 const a=pos(from),b=pos(u),out=[];
 for(const e of p.nodesList[u].e){
  if(e.to===from)continue;
  const c=pos(e.to);
  if(((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/hypot(b[0]-a[0],b[1]-a[1])/e.w<-.92)continue;
  for(const t of tails(u,e.to,n+e.w))out.push([u,...t]);
 }
 if(!out.length||p.yids.includes(u))out.push([u]);
 return out;
}
for(const edge of p.edges){
 if(!edge.sites)continue;
 seen.add(edge.site);
 for(const [u,v] of [[edge.u,edge.v],[edge.v,edge.u]]){
  const before=turns;
  for(const pre of tails(v,u))for(const post of tails(u,v)){
   const nodes=[...pre.slice().reverse(),...post],points=nodes.map(pos),times=[0],ids=[];
   if(new Set(nodes).size!==nodes.length)continue;
   for(let j=1;j<nodes.length;j++){
    const link=p.nodesList[nodes[j-1]].e.find(e=>e.to===nodes[j]);
    ids.push(link.id);times.push(times.at(-1)+link.w/7);
   }
   const route={ids,points,times,seconds:times.at(-1)};
   // Include the entrance turn on the adjoining street, even when the
   // centre of this vehicle is outside the fence at the graph boundary.
   const start=max(0,times[pre.length-1]-5/7),end=min(route.seconds,times[pre.length]+5/7);
   const samples=ceil((end-start)*7/.12);
   for(let k=0;k<=samples;k++)inspect(route,start+(end-start)*k/samples,edge.site);
   turns++;
  }
  assert(turns>before, 'No through route for edge '+edge.id+' from '+u);
  directions++;
 }
}
console.log({checked,directions,turns,sites:seen.size,breaches,covered:covered.size,least,hits:hits.size});
if(least<.05)console.log(JSON.stringify(worst));
if(hits.size)console.log(JSON.stringify([...hits.values()]));
assert.equal(seen.size,12);
assert.equal(seen.size,p.compounds.length);
assert.equal(covered.size,seen.size);
assert(breaches>=12);
assert.equal(hits.size,0);
