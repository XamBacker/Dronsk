'use strict';
// Run separately with node industrial-traffic-test.cjs. Use the same streets,
// colliders, lane interpolation, traffic controller and route saves as the game.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','Campaign','RideAvoidance'])require('./'+f);
const world=p.liveWorld=DronWorld.build(p,{tri(){},box(){},quad(){}});
let seed=87834;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
function create(){
 const net=DronTraffic.create(p,world,null,true);
 net.wrecks=p.blockade.map(w=>({...w,y:world.floor(w.x,w.z)}));
 return net
}
const pos=i=>p.nodesList[i].a;
const measures={journeys:0,planned:0,visited:new Set(),passed:new Set(),turns:0,clearance:0,escorts:0,closest:Infinity,repairs:0};
const length=Geo.dist;
const point=c=>[c.x,c.z];
const sizes=[[2.02,1.86,5.32],[2.10,2.06,4.84],[2.06,2.17,4.48],[2.78,3.11,8.44],[2.70,3.48,7.84],[3.04,2.53,7.04],[],[3.48,2.80,6.72]];
function stopCheck(q,stop,kind){
 const clearance=length(point(q),stop)-Math.hypot(sizes[kind][0],sizes[kind][2])*.5;
 measures.closest=Math.min(measures.closest,clearance);
 assert(clearance>0,'Vehicle at active stop '+JSON.stringify([point(q),stop,kind]));
}
function sweep(q,kind){
 const [w,h,l]=sizes[kind],W=w*.5,L=l*.5,C=Math.cos(q.yaw),S=Math.sin(q.yaw);
 for(const u of [-W,0,W])for(const v of [-L,0,L]){
  const x=q.x+C*u+S*v,z=q.z+S*u-C*v;
  // A low raised kerb at the foot of a slope may be above the road surface.
  const y=Math.max(world.floor(x,z)+.4,q.y+.7);
  const body=world.hit(x,y,z)&&world.roof(x,z)>y+.26;
  if(body||world.hit(x,q.y+h*.91,z))assert.fail('Body clipped scenery '+JSON.stringify({kind,x,y,z,at:[q.x,q.z],edge:q.edgeId,site:p.edges[q.edgeId]?.site}));
 }
 measures.clearance++
}
// Both orientations of every turn into, out of or within a parcel.
// Include the longest truck, the highest van and the widest chassis.
const probe=create();
for(const n of p.nodesList){
 if(!n.e.some(e=>e.site))continue;
 for(const a of n.e)for(const b of n.e){
  if(a.id===b.id||!a.site&&!b.site)continue;
  const points=[pos(a.to),n.a,pos(b.to)],u=length(points[0],n.a),v=length(points[2],n.a);
  const route={points,ids:[a.id,b.id],seconds:u+v,times:[0,u,u+v]};
  measures.turns++;
  for(const [kind,lane] of [[3,.88],[3,.68],[4,.88],[7,.88]])
   for(let t=-Math.min(u,11);t<=Math.min(v,11);t+=.42)sweep(probe.ride(route,u+t,lane,kind),kind)
 }
}
for(let sample=0;sample<60;sample++){
 const yard=sample%p.starts.length,stop=pos(p.yids[yard]),home=p.starts[yard],net=create();
 net.beginFlight(home,yard);
 const regular=net.cars.filter(c=>c.kind!==8),directed=regular.filter(c=>c.route.passage);
 assert.equal(regular.length,10);
 assert.equal(directed.length,3);
 assert.equal(new Set(directed.map(c=>c.route.passage)).size,3);
 for(const c of regular){
  const {points,ids,passage}=c.route;
  measures.journeys++;
  for(let i=0;i<ids.length;i++){
   const a=points[i],b=points[i+1];
   assert(length(stop,Geo.project(stop,a,b))>=8-1e-6);
   if(!c.friendly)assert(length(point(home),Geo.project(point(home),a,b))>=87.25-1e-6);
  }
  if(!passage)continue;
  measures.planned++;
  const first=ids.findIndex(id=>p.edges[id].site===passage);
  assert(first>0&& !p.edges[ids[first-1]].site);
  let out=first,inside=0;
  while(out<ids.length&&p.edges[ids[out]].site===passage){
   inside+=p.edges[ids[out]].inside;out++
  }
  assert(inside>=24&&out<ids.length&&!p.edges[ids[out]].site);
  assert(length(points[first],points[out])>10);
 }
 // Trace every route batch. Optional courtyard visits can occur late
 // in the sequence as changes in driver speed shift the random draws.
 {
  const dt=1/10;
  for(let k=0;k<440;k++){
   net.update(dt,null);
   for(const c of net.cars){
    if(c.kind===8)continue;
    stopCheck(c,stop,c.kind);
    const site=p.edges[c.edgeId]?.site;
    if(!site){
     if(c.entered&&!c.backing)measures.passed.add(c.entered);
     c.entered=null;continue
    }
    sweep(c,c.kind);
    if(c.route.passage===site){measures.visited.add(site);c.entered=site}
   }
  }
 }
 if(sample<30){
  const legs=CityTrips.trips(p,sample%p.gids.length,yard,(sample+3)%p.gids.length,sample%6);
  for(const r of legs){
   net.beginRide(r,yard);
   for(const c of net.cars){
    if(c.lead)measures.escorts++;
    for(let t=c.lead||0;t<c.route.seconds;t+=.25)stopCheck(net.ride(c.route,t,c.lead ? .76 : .88,c.kind),stop,c.kind)
   }
  }
 }
}
assert(measures.escorts>0);
for(const s of p.compounds)assert(measures.passed.has(s.name),'Never crossed '+s.name);
// Repeat a delivery and resume it with a stale road revision or stale edge id.
const net=create(),home=p.starts[0],target={x:732,z:761};
net.beginFlight(home,0);
const first=net.cargo(target,'EW','saved',1);
assert(first&&first.route.seconds>=200);
net.kill(first);
for(const mode of ['unchanged','old','wrongEdge']){
 const saved={age:31,route:structuredClone(first.route)};
 if(mode==='old')delete saved.route.roadRevision;
 if(mode==='wrongEdge')saved.route.ids[0]=p.edges.length+5;
 const c=net.cargo(target,'EW','saved',1,saved);
 assert(c&&c.age===31&&c.route.seconds>=200);
 assert.equal(c.route===saved.route,mode==='unchanged');
 net.kill(c)
}
// Moving either ground unit cannot prevent the next repair on a tiny roof.
const C=Campaign;
for(const [group,g] of p.groups.entries())if(g.type==='tower'){
 const s=C.fresh(p),traffic=create();
 traffic.beginFlight(p.starts.find(q=>length(point(q),g.v)>320));
 const cluster=s.objects=s.objects.slice(0,2);
 for(const [i,o] of cluster.entries()){
  o.group=group;[o.x,o.z]=i?g.targets[i-1]:g.v
 }
 for(let step=0;step<18;step++){
  const o=cluster[step%2];
  C.damage(s,o);C.advance(p,s,traffic,840,null,()=>0);
  assert(o.delivery,'Unreachable repair '+g.name+' '+o.type);
  C.advance(p,s,traffic,o.delivery.route.seconds+1,null,()=>1);
  assert(o.active&&!o.delivery);
  measures.repairs++
 }
}
console.log({...measures,visited:measures.visited.size,passed:measures.passed.size});
