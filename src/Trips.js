(function(G){
'use strict';
// Each road class has its own cruising speed in metres per second.
// The centre of a turn is slower than either straight on its sides.
const speed=[16,13,10,7], cache=new WeakMap();
function bend(a,b,c){
  const x=b[0]-a[0],y=b[1]-a[1],u=c[0]-b[0],v=c[1]-b[1];
  return 1-(x*u+y*v)/Math.sqrt((x*x+y*y)*(u*u+v*v));
}
function occupancy(p,objects=[]){
 let closed=0;
 for(const o of objects){
  if(!o.active)continue;
  const point=[o.x,o.z];
  for(let i=0;i<p.compounds.length;i++){
   if(Geo.clipSite(p.compounds[i],point,point))closed|=1<<i
  }
 }
 return closed
}
function network(p,closed=0){
  // Masks are scoped to this map. Keep only a few sets of trees across repairs.
  let graphs=cache.get(p.nodesList);
  if(!graphs)cache.set(p.nodesList,graphs=new Map());
  if(!graphs.has(closed)){
    if(graphs.size>=5)graphs.delete(graphs.keys().next().value);
    graphs.set(closed,{p,closed,stops:new Set(p.gids),trees:new Map(),pairs:new Map()})
  }
  return graphs.get(closed)
}
// Other pickup points are ordinary through streets. Checkpoints at the edge
// are terminals, and occupied parcels are closed in both directions.
function tree(g,start){
  if(g.trees.has(start))return g.trees.get(start);
  const nodes=g.p.nodesList, cost=nodes.map(()=>Infinity), back=[], queue=new Set([start]);
  cost[start]=0;
  while(queue.size){
    let u;
    for(const n of queue)if(u===undefined||cost[n]<cost[u])u=n;
    queue.delete(u);
    for(const e of nodes[u].e){
      const v=e.to;
      if(g.stops.has(v)||(e.sites&g.closed))continue;
      const turn=back[u]?bend(nodes[back[u].from].a,nodes[u].a,nodes[v].a):0;
      const t=cost[u]+e.w/speed[e.i]+turn;
      if(t<cost[v]){
        cost[v]=t;
        back[v]={from:u,id:e.id};
        queue.add(v);
      }
    }
  }
  g.trees.set(start,back);
  return back;
}
function measure(p,ids,path){
  const points=path.map(n=>p.nodesList[n].a),times=[0];
  let total=0,time=0,sharp=0,prev=0,sites=0;
  for(let i=0;i<ids.length;i++){
    const e=p.edges[ids[i]], next=i+1<ids.length?bend(points[i],points[i+1],points[i+2]):0;
    if(next>1.92)return; // No hairpin turns.
    sharp+=Math.max(0,next-1);
    total+=e.w;sites|=e.sites;
    time+=e.w/speed[e.i]+Math.min(e.w/8,(prev+next)*.5);
    times.push(time);
    prev=next;
  }
  // Prefer paths that fit the time window at normal speed. If needed,
  // adjust the pace of the entire leg, retaining local speed differences.
  const seconds=Math.round(Math.max(45,Math.min(75,time)));
  const score=Math.abs(time-seconds)*2+Math.abs(time-58)*.1+sharp*1.6+
    (path.length-new Set(path).size)*2;
  for(let i=1;i<times.length;i++)times[i]*=seconds/time;
  times[times.length-1]=seconds;
  // Favour a meaningful transit across a free yard, not a few metres at
  // the drop-off. Keep short local streets at their lower cruising speed.
  const end=points.at(-1),distance=new Map();
  for(const id of ids){
    const e=p.edges[id];if(!e.inside)continue;
    distance.set(e.site,(distance.get(e.site)||0)+e.inside)
  }
  let transit=0,interest=0;
  for(let i=0;i<p.compounds.length;i++){
    if(!(sites&(1<<i)))continue;
    const site=p.compounds[i],inside=distance.get(site.name)||0;
    if(inside<Math.min(site.w,site.h)*.52||Geo.clipSite(site,end,end))continue;
    transit|=1<<i;
    interest=Math.max(interest,site.type==='court'?10:13)
  }
  return {points,times,ids,total:Math.round(total),seconds,score,sites,transit,interest,time};
}
function options(g,start,end){
  const key=start+'-'+end;
  if(g.pairs.has(key))return g.pairs.get(key);
  const p=g.p,A=tree(g,start),B=tree(g,end),seen=new Set(),routes=[];
  // Insert a connecting street between the two trees. This can add a
  // circuit around a block near a gate, but never repeats a road segment.
  function join(u,v,id){
    if(p.edges[id].sites&g.closed)return;
    if((u!==start&&!A[u])||(v!==end&&!B[v])||A[u]?.from===v||B[v]?.from===u)return;
    const ids=[id],path=[u,v];
    while(u!==start){ids.unshift(A[u].id);u=A[u].from;path.unshift(u)}
    while(v!==end){ids.push(B[v].id);v=B[v].from;path.push(v)}
    if(path.indexOf(end)!==path.length-1||path.lastIndexOf(start)!==0)return;
    const sig=ids.join(',');
    if(seen.has(sig)||new Set(ids).size<ids.length)return;
    seen.add(sig);
    const route=measure(p,ids,path);
    if(route)routes.push(route);
  }
  for(const e of p.edges){join(e.u,e.v,e.id);join(e.v,e.u,e.id)}
  if(!routes.length)return [];
  routes.sort((a,b)=>a.score-b.score);
  const eligible=routes.filter(r=>r.score<=routes[0].score+25);
  const pool=[],ranked=eligible.sort((a,b)=>(a.score-a.interest)-(b.score-b.interest));
  // Give a different free site a chance even if it is served by fewer streets.
  let used=0;
  for(const r of ranked){
   if(!(r.transit&~used)||r.score>ranked[0].score+13)continue;
   pool.push(r);used|=r.transit;
   if(pool.length===4)break
  }
  for(const r of ranked)if(!pool.includes(r)){pool.push(r);if(pool.length>=40)break}
  if(pool.length===1&&routes[1])pool.push(routes[1]);
  g.pairs.set(key,pool);
  return pool;
}
function returnOptions(p,pool,other){
  const common=new Set(other.ids);
  const ranked=pool.map(r=>{
    const shared=r.ids.reduce((s,id)=>s+(common.has(id)?p.edges[id].w:0),0);
    const backtrack=other.ids.at(-1)===r.ids.at(-1);
    return {r,score:r.score-(r.transit&~other.transit?r.interest:r.interest*.23)+shared/r.total*14+(backtrack?9:0)+(shared>=r.total-.51?100:0)};
  }).sort((a,b)=>a.score-b.score);
  const count=Math.min(6,ranked.filter(x=>x.score<=ranked[0].score+8).length);
  return ranked.slice(0,count).map(x=>x.r);
}
function leg(r,reverse){
  const points=r.points.slice(),ids=r.ids.slice(),times=r.times.slice();
  if(reverse){
    points.reverse();ids.reverse();times.reverse();
    for(let i=0;i<times.length;i++)times[i]=r.seconds-times[i];
  }
  return {points,ids,total:r.total,seconds:r.seconds,times,sites:r.sites,transit:r.transit};
}
function trips(p,ingate,yard,outgate,variant=0,objects=[],bridge=null){
  const g=network(p,occupancy(p,objects)), y=p.yids[yard],v=Math.abs(Math.trunc(variant))||0;
  // The workshop can request both decks of one bridge. Select from the full
  // pool before sorting, since the scenic detour can rank below the top six.
  let back=options(g,p.gids[outgate],y);
  if(bridge)back=back.filter(r=>bridge.lower.some(id=>r.ids.includes(id))&&
      !bridge.upper.some(id=>r.ids.includes(id))&&Geo.distanceTo(bridge.underpass,Geo.runs(r.points))<.01);
  if(!back.length)return null;
  let forward=options(g,p.gids[ingate],y);
  if(bridge)forward=forward.filter(r=>bridge.upper.every(id=>r.ids.includes(id)));
  const choices=forward.slice(0,6);
  if(!choices.length)return null;
  const index=v%choices.length,a=choices[index];
  const exits=returnOptions(p,back,a);
  if(!exits.length)return null;
  const b=exits[(index+Math.floor(v/choices.length))%exits.length];
  return [leg(a,false),leg(b,true)];
}
// A blocked street can change only the upcoming leg. Keep its assigned
// gate and launch yard. Try a few distinct paths before the camera starts.
function passable(p,chosen,returning,penalty,objects=[]){
  const closed=occupancy(p,objects),blocked=chosen.sites&closed;
  let cost=blocked?Infinity:penalty(chosen),best=Number.isFinite(cost)?chosen:null;
  if(!cost)return chosen;
  const gate=p.gids.find(id=>p.nodesList[id].a===(returning?chosen.points.at(-1):chosen.points[0]));
  const yard=p.yids.find(id=>p.nodesList[id].a===(returning?chosen.points[0]:chosen.points.at(-1)));
  if(gate===undefined||yard===undefined)return best;
  const original=new Set(chosen.ids);
  const variants=options(network(p,closed),gate,yard)
    .filter(r=>blocked||r.ids.some(id=>!original.has(id)))
    .map(r=>({r,score:r.score+16*r.ids.reduce((s,id)=>s+(original.has(id)?p.edges[id].w:0),0)/r.total}))
    .sort((a,b)=>a.score-b.score);
  for(const entry of variants.slice(0,Number.isFinite(cost)?5:12)){
    const candidate=leg(entry.r,returning),n=penalty(candidate);
    if(!n)return candidate;
    if(n<cost){best=candidate;cost=n}
  }
  return best;
}
function test(p,variants=3){
  const g=network(p),stats={pairs:0,shortest:Infinity,longest:0,minSeconds:Infinity,maxSeconds:0,reversed:0};
  for(let i in p.gids)for(let y in p.yids)for(let j in p.gids)for(let v=0;v<variants;v++){
    const [a,b]=trips(p,i,y,j,v);
    stats.pairs++;
    if(a.ids.every(id=>b.ids.includes(id)))stats.reversed++;
    for(const r of [a,b]){
      stats.shortest=Math.min(stats.shortest,r.total);
      stats.longest=Math.max(stats.longest,r.total);
      stats.minSeconds=Math.min(stats.minSeconds,r.seconds);
      stats.maxSeconds=Math.max(stats.maxSeconds,r.seconds);
      if(r.seconds<45||r.seconds>75||r.times.length!==r.points.length||r.times.at(-1)!==r.seconds||
        r.times.some((t,k)=>k&&!(t>r.times[k-1]))||new Set(r.ids).size!==r.ids.length||
        r.points.slice(1,-1).some(q=>Array.from(g.stops).some(n=>p.nodesList[n].a===q)))
          throw Error('Ошибка маршрута '+[i,y,j,v].join('/'));
    }
  }
  return stats;
}
function valid(p,t){
 return !!t&&[t.inlet,t.outlet,t.yard,t.variant].every(Number.isInteger)&&t.inlet>=0&&t.inlet<p.gids.length&&
  t.outlet>=0&&t.outlet<p.gids.length&&t.inlet!==t.outlet&&t.yard>=0&&t.yard<p.yids.length&&t.variant>=0&&t.variant<6
}
// The operations map has ten launch courtyards. Permit the existing yard
// on a revisit only if all of the other safe courtyards are unavailable.
const startRadius=110;
function clearStart(p,i,objects=[]){
 const q=p.starts[i];if(!q)return false;
 const closed=occupancy(p,objects),stop=p.yards[i];
 if(p.compounds.some((s,j)=>(closed&(1<<j))&&Geo.clipSite(s,stop,stop)))return false;
 return !objects.some(o=>o.active&&Math.hypot(o.x-q.x,o.z-q.z)<startRadius)
}
function random(p,prev,rng=Math.random,objects=[]){
 const draw=(n,...except)=>{
  const pool=Array.from({length:n},(_,i)=>i).filter(i=>!except.includes(i));
  return pool[Math.floor(rng()*pool.length)]
 };
 const inlet=draw(p.gids.length,prev?.inlet);
 const outlet=draw(p.gids.length,inlet,prev?.outlet);
 const safe=Array.from({length:p.yids.length},(_,i)=>i).filter(i=>clearStart(p,i,objects));
 if(!safe.length)return null;
 const choices=safe.length>1?safe.filter(i=>i!==prev?.yard):safe;
 const yard=choices[Math.floor(rng()*choices.length)];
 return {inlet,outlet,yard,variant:draw(6),assigned:true}
}
G.CityTrips={trips,passable,test,valid,random,clearStart,startRadius,occupancy};
})(globalThis);
