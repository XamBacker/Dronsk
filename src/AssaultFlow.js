/* Local to one assault. Edges retain the original map IDs. No observations
   are inferred from the location of defenders still hiding in a yard. */
(function(G){
'use strict';
const {min,max,hypot}=Math;
function create(p,crossings,traffic){
 const nodes=p.nodesList,edges=p.edges,N=nodes.length;
 const spans=new Set(crossings.map(b=>b.id));
 const hot=new Float64Array(edges.length),blocked=new Float64Array(edges.length);
 const lanes=new Map(),claims=new Map();
 let seenWrecks=-1;
 function distance(x,z,e){
  const u=e.b[0]-e.a[0],v=e.b[1]-e.a[1],a=x-e.a[0],b=z-e.a[1];
  const f=max(0,min(1,(a*u+b*v)/(u*u+v*v||1)));
  return hypot(a-u*f,b-v*f)
 }
 function observe(a,b,t){
  const n=Math.ceil(hypot(a.x-b.x,a.z-b.z)/10);
  for(const e of edges){
   if(min(a.x,b.x)>max(e.a[0],e.b[0])+15||max(a.x,b.x)<min(e.a[0],e.b[0])-15||
      min(a.z,b.z)>max(e.a[1],e.b[1])+15||max(a.z,b.z)<min(e.a[1],e.b[1])-15)continue;
   for(let j=0;j<=n;j++){
    const f=j/(n||1);
    if(distance(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f,e)<(j<2?14:7)){
     hot[e.id]=max(hot[e.id],t+42);break
    }
   }
  }
 }
 function debris(){
  const wrecks=traffic.wrecks||[];
  if(seenWrecks===wrecks.length)return;
  seenWrecks=wrecks.length;blocked.fill(0);
  for(const w of wrecks){
   if(w.kind===null||w.falling)continue;
   if(edges[w.edgeId])blocked[w.edgeId]+=1;
   else for(const e of edges)if(distance(w.x,w.z,e)<3.3)blocked[e.id]+=1
  }
 }
 // Reuse the authored street graph. Only compute alternate paths at
 // decisions, never per frame. Bank changes are explicit mission orders.
 function path(from,to,t,{avoid=-1,previous=-1,exclude,allowed,unsafe,aware=true,limit=Infinity}={}){
  if(from===to)return [];
  if(!nodes[from]||!nodes[to])return null;
  debris();
  const cost=new Float64Array(N).fill(Infinity),prev=new Int32Array(N).fill(-1);
  const open=new Set([from]);cost[from]=0;
  while(open.size){
   let i=-1;
   for(const a of open)if(i<0||cost[a]<cost[i])i=a;
   if(i===to)break;
   open.delete(i);
   for(const e of nodes[i].e){
    const id=e.id,v=e.to;
    if(id===avoid||allowed&&!allowed.has(id)||spans.has(id)||i===from&&v===previous||v!==to&&exclude?.has(v))continue;
    const edge=edges[id],lane=roads.get(id),lock=lanes.get(lane?.lane??id);
    if(unsafe?.(edge))continue;
    const hazard=aware?max(0,hot[id]-t)*4:0;
    const price=cost[i]+e.w*(1+.08*e.i)+(edge.site?5:0)+hazard+blocked[id]*95+
      (lock&&lock.from!==(lane?Number(lane.forward!==i):i)?40:0);
    if(price<cost[v]&&price<=limit){cost[v]=price;prev[v]=i;open.add(v)}
   }
  }
  if(prev[to]<0)return null;
  const way=[];
  for(let i=to;i!==from;i=prev[i])way.push(i);
  return way.reverse()
 }
 function obstruction(id,t,aware=true){
  return id>=0&&(blocked[id]>0||aware&&hot[id]>t)
 }
 // A bypass rejoins the same ring downstream. Skip the first exposed
 // street, do not cut across the river or through an enemy junction.
 function bypass(r,s,t,exclude,forced=false,aware=true,allowed,loop){
  debris();
  for(let j=1;j+1<r.seq.length&&r.times[j]-s<85;j++){
   const from=r.seq[j],id=r.ids[j];
   if(r.times[j]<s+3||id<0||spans.has(id)||!nodes[from]||nodes[from].e.length<3)continue;
   if(!forced&&!r.ids.slice(j,j+3).some(k=>obstruction(k,t,aware)))continue;
   for(let k=min(j+4,r.seq.length-1);k>j;k--){
    const to=r.seq[k];
    if(!nodes[to]||to===from||r.ids.slice(j,k).some(n=>spans.has(n)||n<0))continue;
    if(loop&&r.seq.slice(j+1,k).some(n=>n===loop.depot||n===loop.supply))continue;
    const via=path(from,to,t,{avoid:id,previous:r.seq[j-1],exclude,aware,allowed});
    if(!via||via.length<2||via.includes(r.seq[j-1])||via.at(-2)===r.seq[k+1])continue;
    let length=0,risk=0,i=from;
    for(const v of via){
     const e=nodes[i].e.find(q=>q.to===v);
     length+=e.w;risk+=Number(obstruction(e.id,t,aware));i=v
    }
    const original=r.ids.slice(j,k).filter(n=>obstruction(n,t,aware)).length;
    if(length>r.times[k]-r.times[j]+265||risk>=original&&!forced)continue;
    return {j,k,via,avoid:id,from,to}
   }
   if(forced)break
  }
 }
 function release(u){
  const item=claims.get(u);
  if(!item)return;
  item.lane.users.delete(u);claims.delete(u);
  if(!item.lane.users.size){
   // Hand the next direction a brief exclusive admission window. Old
   // applicants can disappear when their platoon takes a different street.
   if(item.lane.opposite!=null){
    const l=item.lane;l.from=l.opposite;l.opposite=null;l.handoff=item.until-2.6
   }else lanes.delete(item.id)
  }
 }
 // Directional leases on bridge spans, ford and narrow through roads.
 // Units from the same direction share a lease and keep normal headway.
 function request(u,id,from,t){
  const old=claims.get(u);
  if(old&&old.id!==id)release(u);
  let lane=lanes.get(id);
  if(lane&&!lane.users.size&&t>lane.handoff){lanes.delete(id);lane=null}
  if(!lane){lane={from,users:new Set(),opposite:null};lanes.set(id,lane)}
  if(lane.from!==from){lane.opposite=from;return false}
  if(!lane.users.has(u)&&lane.users.size){
   if(lane.opposite!=null)return false;
   // Reserve enough room to clear the entrance before following a
   // stopped leader into a single-file factory passage.
   if(edges[id]?.site)for(const v of lane.users)
    if(v.still>1.5||v.retreat||v.pull)return false
  }
  lane.users.add(u);claims.set(u,{lane,id,until:t+3});return true
 }
 function update(t){
  for(const [u,q] of claims)if(!u.alive||q.until<t)release(u)
 }
 // A degree-two vertex in the middle of an alley is not a lay-by.
 // Treat the uninterrupted lane as one resource in both directions.
 const roads=new Map();
 const narrow=e=>e&&(e.i===3&&(e.site||e.w>15)||e.i===2&&e.site&&e.w>16);
 for(const e of edges){
  if(roads.has(e.id)||!narrow(e)||spans.has(e.id))continue;
  const lane=e.id;
  roads.set(lane,{lane,forward:e.u});
  for(const first of [e.u,e.v]){
   let i=first;
   while(nodes[i].e.length===2){
    const link=nodes[i].e.find(q=>!roads.has(q.id)&&!spans.has(q.id)&&narrow(edges[q.id]));
    if(!link)break;
    roads.set(link.id,{lane,forward:first===e.v?i:link.to});
    i=link.to
   }
  }
 }
 function gate(u,t){
  const r=u.c.route;
  if(u.claimRoute!==r){
   u.claimRoute=r;u.locks=[];
   for(let j=0;j<r.ids.length;j++){
    const id=r.ids[j],q=roads.get(id);
    if(!spans.has(id)&&!q)continue;
    const lane=q?q.lane:id,from=q?Number(q.forward!==r.seq[j]):r.seq[j];
    const prev=u.locks.at(-1);
    if(prev&&prev.end===j&&prev.id===lane&&prev.from===from)prev.end++;
    else u.locks.push({id:lane,from,j,end:j+1})
   }
  }
  const old=claims.get(u);
  for(const {id,j,end,from} of u.locks){
   const left=r.times[j]-u.s;
   if(left>(spans.has(id)?22:14))break;
   if(r.times[end]<u.s-u.halfLength-1)continue;
   if(left<0&&(old?.id!==id||old.lane.from!==from))continue;
   if(left>u.halfLength+1&&u.still>2.5&&old?.id===id&&old.lane.opposite!=null&&
      old.lane.users.size>1){release(u);return 0}
   if(request(u,id,from,t))return Infinity;
   if(left<0)return Infinity;
   return max(0,left-u.halfLength-5)
  }
  if(old)release(u);
  return Infinity
 }
 return {observe,path,obstruction,bypass,gate,request,update,release,spans,blocked,debris}
}
G.AssaultFlow={create};
})(globalThis);
