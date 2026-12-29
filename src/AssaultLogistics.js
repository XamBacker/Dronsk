/* Final sortie only. Derive rear circuits from the native street graph.
   Entry and evacuation use AssaultRoads' planner, not a second map. */
(function(G){
'use strict';
const {min,max,abs}=Math;
function create(p,bank,plans,circuits){
 const {dist,mix,project,bank:shore,intersect}=G.Geo;
 const nodes=p.nodesList,xy=i=>nodes[i].a;
 const upper=bank==='north',gates=[[],[]],roads=nodes.map(()=>[]);
 const home=nodes.map(({a:[x,z]})=>{
  const river=p.river;
  let j=1;while(j+1<river.length&&river[j][0]<x)j++;
  const [a,b]=river[j-1],[u,v]=river[j];
  return (z<b+(x-a)*(v-b)/(u-a))===upper
 });
 const bridgeheads=p.edges.filter(e=>home[e.u]!==home[e.v]).sort((a,b)=>a.a[0]-b.a[0])
  .map(e=>home[e.u]?e.v:e.u);
 const stubs=nodes.filter(n=>n.e.length===1).sort((a,b)=>a.a[0]-b.a[0]);
 for(const n of stubs)gates[+home[n.i]].push(n.i);
 // No river crossing inside a lap. Wrecks present at map load are
 // excluded here; casualties during a sortie are handled by traffic.
 const blocks=(p.blockade||[]).map(w=>[w.x,w.z]);
 const usable=p.edges.filter(({a,b,u,v})=>{
  if(home[u]!==home[v]||blocks.some(q=>dist(q,project(q,a,b))<5.5))return false;
  for(const t of [0,.25,.5,.75,1])if(shore(p,mix(a,b,t))<5)return false;
  return true
 });
 for(const e of usable){
  roads[e.u].push(e.v);roads[e.v].push(e.u)
 }
 // Temporarily omit one edge and find a return leg. A predecessor
 // per node guarantees a simple cycle, without reversing at a dead end.
 const prev=new Int32Array(nodes.length),queue=new Int32Array(nodes.length);
 const rings=[],seen=new Set();
 for(const {u,v} of usable){
  prev.fill(-1);prev[u]=u;queue[0]=u;
  let end=1;
  for(let i=0;i<end&&prev[v]<0;i++){
   const at=queue[i];
   for(const to of roads[at]){
    if(prev[to]>=0||at===u&&to===v)continue;
    prev[to]=at;queue[end++]=to
   }
  }
  if(prev[v]<0)continue;
  const ids=[v];let length=dist(xy(v),xy(u));
  for(let a=v;a!==u;a=prev[a]){
   ids.push(prev[a]);length+=dist(xy(a),xy(prev[a]))
  }
  if(ids.length<4||length<135||length>620)continue;
  // Reject hairpins that a truck cannot take without a three-point turn.
  let tight=false;
  for(let j=0;j<ids.length;j++){
   const a=xy(ids[j]),b=xy(ids[(j+ids.length-1)%ids.length]),c=xy(ids[(j+1)%ids.length]);
   if((b[0]-a[0])*(c[0]-a[0])+(b[1]-a[1])*(c[1]-a[1])>.86*dist(a,b)*dist(a,c)){tight=true;break}
  }
  if(tight)continue;
  const key=ids.slice().sort((a,b)=>a-b).join('/');
  if(seen.has(key))continue;
  seen.add(key);
  rings.push({ids,length,home:home[u]})
 }
 // Gate distance follows the road, including detours around industrial
 // compounds. At a ford the first step may start in the water; no laps do.
 const distances=new Map();
 function fromGate(origin){
  if(distances.has(origin))return distances.get(origin);
  const cost=new Float64Array(nodes.length).fill(Infinity);
  const waiting=new Set([origin]);cost[origin]=0;
  while(waiting.size){
   let i=-1;
   for(const id of waiting)if(i<0||cost[id]<cost[i])i=id;
   waiting.delete(i);
   for(const e of nodes[i].e){
    const j=e.to;
    if(home[j]!==home[origin]||i!==origin&&!roads[i].includes(j))continue;
    const c=cost[i]+e.w*(e.site?1.5:1);
    if(c<cost[j]){cost[j]=c;waiting.add(j)}
   }
  }
  distances.set(origin,cost);return cost
 }
 const cache=new Map(),claimed=new Set();
 function district(friendly,line){
  const key=2*line+Number(friendly);
  if(cache.has(key))return cache.get(key);
  // Trucks on the far bank already sit behind the defenders' NEXT
  // position. The attackers leave their own bank only once it is secure.
  const local=friendly&&line<2;
  const plan=plans[!friendly&&!line?1:line];
  const front=plan.front,edgeZ=upper?0:p.size;
  const sides=front.slice(1).map((b,j)=>[front[j],b]);
  const polygon=front.concat([[p.size,edgeZ],[0,edgeZ]]);
  // Even-odd rule also works for the concave line near the western exit.
  function behind([x,z]){
   let inside=false;
   for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [a,b]=polygon[i],[c,d]=polygon[j];
    if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))inside=!inside
   }
   return inside===friendly
  }
  const screen=plan.posts.map(xy);
  const buffer=friendly?[118,65,84][line]:[64,92][line];
  const depth=nodes.map(({a,i})=>home[i]===local&&behind(a)?
   min(...sides.map(([u,v])=>dist(a,project(a,u,v))),...screen.map(q=>dist(q,a))):-1);
  const reserved=new Set();
  for(const path of plans[line][friendly?'friendly':'enemy']){
   for(let j=0;j<path.length;j++){
    const a=path[j],b=path[(j+1)%path.length];
    if(Number.isInteger(a)&&Number.isInteger(b))reserved.add(min(a,b)*nodes.length+max(a,b))
   }
  }
  // Keep the entire swept segment in the rear on detours as well as laps.
  const allowed=new Set();
  for(const {a,b,u,v,id} of usable){
   if(depth[u]<buffer||depth[v]<buffer)continue;
   if(screen.some(q=>dist(q,project(q,a,b))<buffer)||
      sides.some(([s,t])=>intersect([s,t],[a,b])||dist(s,project(s,a,b))<buffer||dist(t,project(t,a,b))<buffer))continue;
   allowed.add(id)
  }
  const candidates=[];
  for(const r of rings){
   if(r.home!==local)continue;
   let safe=true,shared=0;
   for(let j=0;j<r.ids.length&&safe;j++){
    const u=r.ids[j],v=r.ids[(j+1)%r.ids.length];
    if(!allowed.has(nodes[u].e.find(e=>e.to===v)?.id))safe=false;
    if(reserved.has(min(u,v)*nodes.length+max(u,v)))shared+=dist(xy(u),xy(v))
   }
   if(safe&&shared<.75*r.length)candidates.push({...r,overlap:shared/r.length})
  }
  if(!candidates.length)throw Error('Нет тыловых колец для '+plan.key+' / '+friendly);
  const district={candidates,depth,local,allowed,usage:new Map(),reservations:new Map()};
  cache.set(key,district);return district
 }
 function loop(friendly,line,index,gateId){
  const team=friendly?'friendly':'enemy';
  // Beyond the last junction each exit is a tree, not a street loop.
  // Use the surveyed yard connectors rather than crossing the front.
  if(!friendly&&line===2){
   const list=circuits[line].enemy,ring=list[index%list.length],at=ring.ports[0].at;
   return {...ring,gate:plans[line].anchors[ring.index].origin,
    depot:ring.ids[at],supply:ring.ids[(at+Math.floor(ring.ids.length/2))%ring.ids.length]}
  }
  const {candidates,depth,local,usage,reservations}=district(friendly,line);
  const sources=gates[+local];
  // Once armor has passed the bridges, the new rear is supplied from
  // a captured bridgehead. A depot is always a dry vertex on its loop.
  const gate=friendly&&line===2
   ? bridgeheads.includes(gateId)?gateId:bridgeheads[Math.floor(((index%gates[1].length)+.5)*bridgeheads.length/gates[1].length)]
   : sources.includes(gateId)?gateId:sources[index%sources.length];
  const key=gate+':'+index;
  if(reservations.has(key))return reservations.get(key);
  const access=fromGate(gate),desired=friendly?[235,140,180][line]:[114,192][line];
  let best,score=Infinity,depot;
  for(const r of candidates){
   let nearest=Infinity,port,mean=0,traffic=0;
   for(const id of r.ids){
    const d=access[id];
    if(d<nearest){port=id;nearest=d}
    mean+=depth[id];traffic+=usage.get(id)||0
   }
   const n=r.ids.length;
   const cost=(claimed.has(r.ids)?300:0)+traffic/n*160+r.overlap*380+abs(r.length-330)*.32+
    abs(mean/n-desired)*1.6+nearest*(friendly&&line===0?1.4:.6);
   if(cost<score){score=cost;best=r;depot=port}
  }
  if(!best)throw Error('Нет подвоза от ворот '+gate);
  const ids=best.ids.slice(),ports=ids.map((node,at)=>({at,node,gap:0}));
  // Choose the stop on the opposing arc by distance, not waypoint count.
  let supply,high=-1,length=0,j=ids.indexOf(depot);
  for(let k=1;k<ids.length;k++){
   const from=ids[j];j=(j+1)%ids.length;
   const id=ids[j];
   length+=dist(xy(from),xy(id));
   const score=min(length,best.length-length)+dist(xy(id),xy(depot))*.45;
   if(score>high){high=score;supply=id}
   usage.set(id,1+(usage.get(id)||0))
  }
  usage.set(depot,1+(usage.get(depot)||0));
  claimed.add(best.ids);
  const result={line,team,index,gate,ids,ports,depot,supply};
  reservations.set(key,result);
  return result
 }
 return {loop,allowed:(friendly,line)=>district(friendly,line).allowed}
}
G.AssaultLogistics={create};
})(globalThis);
