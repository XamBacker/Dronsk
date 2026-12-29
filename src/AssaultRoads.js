/* Three lines, starting at the crossings. The route atlas belongs to the final sortie only. */
(function(G){
'use strict';
if(typeof require==='function')for(const name of ['AssaultAtlas','AssaultLogistics','AssaultFlow'])
 if(!G[name])require('./'+name);
const {abs,min,max,hypot,sin,cos,atan2,PI}=Math;
const clamp=(x,lo,hi)=>min(hi,max(lo,x));
const turn=x=>x-2*PI*Math.round(x/(2*PI));
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const Steering=G.DronSteering;
const lane=[1.54,1.04,.63,.24];
const armor=c=>c.kind===5||c.kind===7;
function river(p,x){
 const r=p.river;
 let i=1;
 while(i+1<r.length&&x>r[i][0])i++;
 const a=r[i-1],b=r[i];
 return a[1]+(b[1]-a[1])*clamp((x-a[0])/(b[0]-a[0]),0,1)
}
function side(p,x,z){return z<river(p,x)?'north':'south'}
// A crossing edge may include the approach road. Project the mapped
// bridge, ford or dam onto that edge once per sortie.
function crossingSites(p){
 const sites=[p.ford,p.dam,...(p.bridges||[])].filter(Boolean);
 const result=[];
 for(const {a,b,id} of p.edges){
  if(side(p,...a)===side(p,...b))continue;
  const length=hypot(b[0]-a[0],b[1]-a[1]);
  if(!length)continue;
  const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
  let gap=Infinity,x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
  for(const [X,Z] of sites){
   const d=clamp((X-a[0])*dx+(Z-a[1])*dz,0,length);
   const u=a[0]+d*dx,v=a[1]+d*dz,r=hypot(X-u,Z-v);
   if(r<gap&&r<12){x=u;z=v;gap=r}
  }
  result.push({id,x,z,dx,dz})
 }
 return result
}
// Secondary streaks are draw-only. Use an endpoint-derived phase so that
// camera count, particle count and frame rate cannot change the gameplay RNG.
function ricochet(items,a,b,t,round=0){
 if(t<0||t>=.32)return;
 const phase=b.x*.73+b.z*.27+round*4.1;
 const angle=atan2(b.x-a.x,a.z-b.z)+(sin(phase)>0?1:-1)*(.46+.51*abs(cos(phase)));
 for(let j=0;j<3;j++){
  const life=.32-j*.075;
  if(t>=life)continue;
  const dir=angle+sin(phase+j*7.9)*j*.65,v=j?14-j*2:29;
  const vx=v*sin(dir),vz=-v*cos(dir),vy=6.5+3*cos(phase+j*1.95);
  const x=b.x+vx*t,z=b.z+vz*t,y=b.y+.08+vy*t-10*t*t;
  const alpha=(1-t/life)*(j?.82:1),lag=min(t,j?.036:.085);
  if(lag>0)items.push({x,y,z,dx:-lag*vx,dy:lag*(20*t-vy-10*lag),dz:-lag*vz,
   scale:j?.16:.36,alpha,plume:'motor',round,ricochet:true});
  if(!j)items.push({x,y,z,scale:.7*alpha,alpha,plume:'glow',round,ricochet:true})
 }
}
// The observation film supplies its own absolute ages and actors. Only
// the appearance of the signals and rounds is shared with the live assault.
const climb=1.45,smokeLife=2.65,burnTime=9.5,launchHeight=2.9;
const rise=75-launchHeight; // Between the cruise (73 m) and delta (77 m) flyovers.
function signalAt(origin,color,clock,y=origin.y,delay=1){
 const plume=color==='red'?'signalRed':color==='white'?'signalWhite':'signalGreen';
 const phase=origin.x*.71+origin.z*.23+clock*3.13;
 return {x:origin.x,y:y+launchHeight,z:origin.z,age:-delay,plume,phase}
}
// Sample the powered arc at fixed emission times. Its last sample is
// always the live head during ascent. Older sections drift independently.
function flarePath(s,t){
 const u=min(1,t/climb),v=u*u,drop=max(0,t-climb);
 const x=s.x+v*(2.1+1.55*sin(s.phase))+.82*drop+.6*sin(drop*1.25);
 const z=s.z+v*(.85+1.8*cos(s.phase))+.32*drop+.5*sin(drop*.92);
 const y=s.y+rise*u*(2-u)-3.4*(drop-.5*(1-Math.exp(-2*drop)));
 return {x,y,z}
}
function flareSmoke(items,s){
 if(s.age>=climb+smokeLife)return;
 const end=min(s.age,climb),samples=42,step=climb/samples;
 let prev=null;
 for(let i=0;i<=samples;i++){
  const t=i===samples?end:min(end,i*step),lag=s.age-t;
  if(lag>smokeLife)continue;
  const q=flarePath(s,t),k=lag/smokeLife,h=q.y*.44+s.phase;
  const curl=.64*sin(h+.86*lag)+.36*cos(2.4*h-.75*lag);
  q.x+=lag*(.94+.49*curl);
  q.z+=lag*(.31+.39*cos(h*.83+lag));
  q.y+=lag*(.26+.14*sin(1.7*h));
  // Texture coordinates follow the same piece of smoke as it drifts.
  q.flow=(q.y-s.y)*.068+sin(s.phase);
  if(prev){
   const dx=q.x-prev.x,dy=q.y-prev.y,dz=q.z-prev.z;
   // Gentle widening and gaps in the older smoke, clean near the motor.
   const scale=.33+k*(2.18+.79*curl);
   const alpha=.86*(1-k*k)**2*(1-k*(.54+.46*sin(h*1.4)));
   if(alpha>.004&&dx*dx+dy*dy+dz*dz>.0001)
    items.push({...prev,dx,dy,dz,scale,alpha,flowEnd:q.flow,plume:'signalSmoke'})
  }
  if(t===end)break;
  prev=q
 }
}
function drawSignals(items,cam,signals,ending=false){
 for(const s of signals){
  if(ending&&!s.salute)continue;
  if(cam&&(cam.x-s.x)**2+(cam.z-s.z)**2>735**2)continue;
  const t=s.age;
  if(t<0||t>=burnTime)continue;
  flareSmoke(items,s);
  // Smooth, irregular pulses. Even two signals fired together have
  // independent light curves. Both eyes see exactly the same state.
  const phase=s.phase,fall=max(0,t-climb);
  const wobble=sin(9.7*t+phase+1.7*sin(4.3*t+phase))*.24+
               sin(22.9*t+2.7*phase)*.15+sin(54.1*t+phase*.47)*.085;
  const power=clamp(.83+wobble*(.35+.65*min(1,fall*2)),.36,1);
  const f=min(1,(burnTime-t)/2),fade=f*f*(3-2*f);
  items.push({...flarePath(s,t),plume:s.plume,scale:6+5*power,
   alpha:fade*(.22+.78*power),power})
 }
}
const burstInterval=.1;
function drawShells(items,lights,cam,shells){
 for(const {rounds,age:elapsed,flight,visual} of shells)for(let round=0;round<rounds.length;round++){
  const {a,b}=rounds[round],age=max(0,elapsed-round*burstInterval);
  if(age>flight+.79)continue;
  const f=min(1,age/flight),x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
  if(cam&&hypot(cam.x-x,cam.z-z)>280)continue;
  const y=a.y+(b.y-a.y)*f,t=age-flight;
  if(t<0){
   // Keep a visible tail on short shots, bounded by the muzzle.
   const lag=min(f,7/(hypot(b.x-a.x,b.z-a.z)||1));
   if(lag>0)items.push({x,y,z,dx:(a.x-b.x)*lag,dy:(a.y-b.y)*lag,dz:(a.z-b.z)*lag,
    plume:'motor',scale:1.02,alpha:.86,round,repeat:!!visual});
   items.push({x,y,z,plume:'glow',scale:1.44,alpha:1})
  }else{
   const base=items.length;
   ricochet(items,a,b,t,round);
   if(visual)for(let i=base;i<items.length;i++)items[i].repeat=true;
   if(t<.16){
    items.push({x,y,z,plume:'glow',scale:1.75,alpha:1-t/.16});
    lights.push({x,y,z,power:.19*(1-t/.16),nvAge:t,reach:66,gain:.62,duration:.16})
   }
   items.push({x,y:y+1.4*t,z,plume:'dust',scale:1.3+4*t,alpha:.72*(1-t/.8)})
  }
 }
}
function create(p,world,audio,traffic,options={}){
 const rng=options.rng||Math.random,bank=options.bank||(rng()<.5?'north':'south');
 const friendlySide=(x,z)=>side(p,x,z)===bank;
 const {cars,formation:{tree,vehicle,wake,motion}}=traffic;
 const units=[],shells=[],signals=[],nodes=p.nodesList.slice();
 const isHome=n=>friendlySide(...n.a);
 const gates=nodes.filter(n=>n.e.length===1),exits=gates.filter(n=>!isHome(n));
 const pick=list=>list[Math.floor(rng()*list.length)];
 const scale=G.DronTraffic.STREET_CARS;
 let phase=0,clock=0,pickup,listener=null,drone=null,failed=false;
 const lastLoss=[-Infinity,-Infinity];
 const notices=new Set(),departures=[];
 function send(code){
  if(notices.has(code))return;
  notices.add(code);
  options.onEvent?.(code)
 }
 // Select short, straight pull-outs. Probe the full sweep of the largest
 // hull, including its rear behind the hiding point and nose on the road.
 const hideCache=new Map(),hideWidths=[4.5,3.3,2.3,1.9,3.5],hideRails=[];
 for(const line of [p.rail,...(p.spurs||[])])for(let i=1;i<(line?.length||0);i++){
  const a=line[i-1],b=line[i];
  hideRails.push({a,b,w:hypot(a[0]-b[0],a[1]-b[1]),i:4})
 }
 const hideEdges=p.edges.concat(hideRails);
 function hideouts(n){
  if(hideCache.has(n.i))return hideCache.get(n.i);
  const out=[],[x,z]=n.a,roads=[],houses=[];
  hideCache.set(n.i,out);
  const floor=world.floor;
  for(const e of hideEdges){
   if(min(e.a[0],e.b[0])>x+36||max(e.a[0],e.b[0])<x-36||
      min(e.a[1],e.b[1])>z+36||max(e.a[1],e.b[1])<z-36||e.w<.1)continue;
   roads.push(e)
  }
  for(const h of p.homes||[])if(abs(h.q[0]-x)<46&&abs(h.q[1]-z)<46)houses.push(h);
  const starts=[n.a];
  for(const e of n.e)if(e.w>7){
   const b=p.nodesList[e.to].a,f=min(10/e.w,.86);
   starts.push([x+(b[0]-x)*f,z+(b[1]-z)*f])
  }
  for(const b of starts){
   const y=floor(...b);
   if(world.lakeDepth?.(...b)>0||world.obstacleHeight?.(...b,1.9,y+3.5)>y+.42)continue;
   for(let j=0;j<20;j++){
    const u=cos(j*PI/10),v=sin(j*PI/10);
    // Advance the probe until blocked. 1.94 m covers a 3.48 m tank
    // between adjacent 1.6 m samples. Leave 3.6 m at each end.
    let prev=y;
    for(let k=0;k<=16;k++){
     const d=1.6*k-3.6,X=b[0]+u*d,Z=b[1]+v*d,Y=floor(X,Z);
     if(X<3||Z<3||X>p.size-3||Z>p.size-3||abs(Y-prev)>(k ? .4 : .93)||
        abs(floor(X+1.8*v,Z-1.8*u)-Y)>.4||abs(floor(X-1.8*v,Z+1.8*u)-Y)>.4||
        world.lakeDepth?.(X,Z)>0||world.obstacleHeight?.(X,Z,1.94,Y+3.5)>Y+.42)break;
     prev=Y;
     if(k!==10&&k!==13&&k!==16)continue;
     const len=d-3.6,ax=b[0]+u*len,az=b[1]+v*len;
     let clearance=12,main=12,wall=27;
     for(const e of roads){
      const U=(e.b[0]-e.a[0])/e.w,V=(e.b[1]-e.a[1])/e.w;
      const dx=ax-e.a[0],dz=az-e.a[1],t=clamp(dx*U+dz*V,0,e.w);
      const gap=hypot(dx-U*t,dz-V*t)-hideWidths[e.i];
      clearance=min(clearance,gap);
      if(e.i<2||e.i===4)main=min(main,gap)
     }
     if(main<1.8)continue;
     for(const h of houses){
      const dx=ax-h.q[0],dz=az-h.q[1];
      // Favour a flank sheltered by a nearby facade.
      wall=min(wall,hypot(dx,dz)-min(h.w,h.h)*.5+abs(dx*u+dz*v)*.4)
     }
     const arch=world.roof?.(ax,az)>floor(ax,az)+3.5;
     const score=(arch?26:0)+(clearance>2?24:0)+min(6,main)*3+max(0,23-wall)*2+len*.6;
     out.push({a:[ax,az],b,score})
    }
   }
  }
  out.sort((a,b)=>b.score-a.score);
  // Retain distinct locations for units covering the same junction.
  let size=0;
  outer:for(const spot of out){
   for(let i=0;i<size;i++)if(hypot(spot.a[0]-out[i].a[0],spot.a[1]-out[i].a[1])<6)continue outer;
   out[size++]=spot;
   if(size===10)break
  }
  out.length=size;
  return out
 }

 function visible(a,b,d){
  if(d<3)return false;
  if(!world.hit)return true;
  const count=max(2,Math.ceil(d/1.1)),y=a.y+2.18;
  for(let k=1;k<count;k++){
   const f=k/count;
   if(world.hit(a.x+(b.x-a.x)*f,y+(b.y+1.48-y)*f,a.z+(b.z-a.z)*f))return false
  }
  return true
 }
 // A fork is a junction with at least three arms. Extra points on a bend,
 // on a grade or on a bridge don't advance the junction count.
 const delta=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
 const fork=n=>n.e.length>=3;
 const crossings=p.edges.filter(e=>isHome(nodes[e.u])!==isHome(nodes[e.v])).map(e=>{
  const [a,b]=isHome(nodes[e.u])?[e.u,e.v]:[e.v,e.u];
  return {a,b,id:e.id,ford:p.ford&&min(delta(nodes[a].a,p.ford),delta(nodes[b].a,p.ford))<1}
 });
 crossings.sort((a,b)=>nodes[a.a].a[0]-nodes[b.a].a[0]);
 const flow=G.AssaultFlow.create(p,crossings,traffic);
 const highway={closed:p.edges.map(e=>isHome(nodes[e.u])!==isHome(nodes[e.v])),trees:new Map()};
 // Prefer the street network. Industrial yards are a fallback for
 // destinations that do not have a street entrance.
 const streetNet={closed:p.edges.map(e=>highway.closed[e.id]||!!e.site),trees:new Map()};
 function path(a,b){
  const roads=tree(b,null,streetNet);
  const t=Number.isFinite(roads.cost[a])?roads:tree(b,null,highway),list=[];
  while(a!==b){
   a=t.prev[a];
   if(!Number.isInteger(a)||a<0||list.length>=p.nodesList.length)throw Error('Разрыв маршрута на берегу');
   list.push(a)
  }
  return list
 }
 const arms=nodes.map(n=>n.e.map(e=>{
  let at=e.to,prev=n.i,d=e.w,way=[at],site=!!p.edges[e.id].site;
  while(nodes[at].e.length===2&&way.length<nodes.length){
   const b=nodes[at].e.find(q=>q.to!==prev);
   if(!b)break;
   site||=!!p.edges[b.id].site;prev=at;at=b.to;d+=b.w;way.push(at)
  }
  return {way,to:at,d,first:e.to,major:e.i<2,site}
 }).filter(q=>q.way.every(i=>isHome(nodes[i])===isHome(n))));
 // The entrance sheet now only orders the spawn gates. No patrols,
 // defenders or extra wave are allocated for the former outer line.
 const [entryPlan,...plans]=G.AssaultAtlas.forBank(bank);
 const farBank=1,exitLine=plans.length-1,complete=plans.length,ambushRange=155;
 const unitsAt=(a,b)=>({x:a,y:world.floor(a,b)+.21,z:b});
 // The atlas orders boundary nodes west to east, including both side roads.
 // Reuse one contiguous set for the whole sortie and all its reserves.
 const startGate=Math.floor(rng()*(entryPlan.anchors.length-2));
 const entries=entryPlan.anchors.slice(startGate,startGate+3).map(a=>nodes[a.origin]);
 const perimeter=entries.map((gate,i)=>({gate,i,wave:0}));
 const column=entries[1];
 const lights=[0,1,2,3,4],enemy=u=>u.alive&&!u.c.friendly;
 const active=c=>c===pickup||cars.includes(c);
 const trace=(type,u,detail={},at=clock)=>options.onMove?.(type,u?.c,at,detail);
 let escortRequested=false,losses=0,nextGroup=220,occupied=false,established=true,readyAt=0,guard=false,relief=null;
 const frontNodes=plans.map(q=>new Set(q.posts));
 // A group is allocated a distinct frontage. The three crossing posts
 // never absorb the seven other defenders, even during a rotation.
 const sectors=plans.map(plan=>G.AssaultAtlas.sectors(plan.bank));
 const posts=[],alternate=[],routes=[];
 const selected=plans.map((plan,line)=>{
  const area=sectors[line],north=plan.bank==='north';
  const anchors=plan.anchors.filter((a,j,v)=>v.findIndex(b=>b.origin===a.origin)===j);
  const screens=anchors.map(g=>[g.node,...plan.posts.filter(i=>i!==g.node&&
    delta(nodes[i].a,nodes[g.node].a)<79)]);
  const groups=line<exitLine?[...screens,...area.groups.slice(0,7)]:area.groups;
  // Keep the ford guard at one of its two arms, not both.
  if(line===0&&!north)screens[0].push(253);
  posts[line]=[...new Set(groups.flat())];
  const list=[],views=new Map(),approaches=[];
  routes[line]=area.routes;
  const activeRings=area.routes.slice(0,line===exitLine?9:6);
  for(const loop of [...activeRings,...plan.friendly]){
   let prev=loop.at(-1);
   const point=i=>Number.isInteger(i)?nodes[i].a:i;
   for(const i of loop){
    const from=point(prev),to=point(i),n=Math.ceil(delta(from,to)/12);
    for(let j=1;j<=n;j++)approaches.push(unitsAt(from[0]+(to[0]-from[0])*j/n,from[1]+(to[1]-from[1])*j/n));
    prev=i
   }
  }
  function overlooks(b){
   if(!views.has(b)){
    const eye=unitsAt(...b);
    views.set(b,approaches.find(q=>{
     const d=dist(q,eye);
     return d<=ambushRange&&visible(eye,q,d)
    }))
   }
   return views.get(b)
  }
  const slots=new Map();
  for(const node of posts[line]){
   const n=nodes[node];
   const gate=anchors.reduce((a,b)=>delta(nodes[a.node].a,n.a)<delta(nodes[b.node].a,n.a)?a:b);
   const valid=[];
   for(const q of hideouts(n)){
    if(!line&&entries.some(g=>delta(g.a,q.a)<91||delta(g.a,q.b)<91))continue;
    if(friendlySide(...q.a)!==(plan.bank===bank)||friendlySide(...q.b)!==(plan.bank===bank)||
       abs(world.road(...q.b,n.e[0].id)-world.floor(...q.b))>1.1)continue;
    const clear=overlooks(q.b);
    const hidden=clear&&!visible(unitsAt(...q.a),clear,delta(q.a,[clear.x,clear.z]));
    valid.push({...q,node,line,rank:plan.depth,open:!!clear,watch:gate.watch,
     score:q.score+(hidden?36:0)+(clear?95:0)})
   }
   slots.set(node,valid)
  }
  alternate[line]=groups.map(group=>group.flatMap(id=>slots.get(id)));
  for(let k=0;k<scale;k++){
   let best=null,high=-Infinity;
   const first=groups[k][0],lock=line===0&&k<3;
   for(const q of alternate[line][k]){
    const spacing=list.reduce((v,s)=>min(v,delta(s.a,q.a),delta(s.b,q.b)),95);
    const blocked=traffic.wrecks?.some(w=>hypot(q.a[0]-w.x,q.a[1]-w.z)<6);
    const score=q.score-(blocked?1000:0)-max(0,48-spacing)*12+min(78,spacing)*1.25+
     (q.node===first?(lock?900:28):0)+rng()*8;
    if(score>high){best=q;high=score}
   }
   if(!best)throw Error('Нет укрытия на рубеже '+plan.key+' для машины '+k);
   list.push(best)
  }
  return list
 });

 // Yard points and their access to real roads are local to the assault.
 // Never feed those indices into the street planner or the ordinary game.
 const realCount=nodes.length;
 const circuits=plans.map((plan,line)=>{
  const result={};
  for(const team of ['friendly','enemy'])result[team]=plan[team].map((points,index)=>{
   const ports=[];
   const ids=points.map((a,at)=>{
    if(Number.isInteger(a)){ports.push({at,node:a,gap:0});return a}
    const i=nodes.length;
    nodes.push({i,a,e:[]});return i
   });
   for(const {at,edge} of plan.links[team][index]){
    const {u,v}=p.edges[edge];
    for(const node of [u,v]){
     if(isHome(nodes[node])!==(plan.bank===bank)||delta(nodes[node].a,p.ford)<1)continue;
     const gap=delta(nodes[ids[at]].a,nodes[node].a);
     if(gap>.001)ports.push({at,node,gap})
    }
   }
   // Control is awarded at the forward part of a circuit.
   // Precompute a capture radius separately for each approach. Every
   // ring has at least one reachable point, even on a short dirt spur.
   const anchors=plan.anchors.map(a=>nodes[a.node].a);
   function distance(x,z){
    let best=Infinity;
    for(const a of anchors)best=min(best,hypot(x-a[0],z-a[1]));
    return best
   }
   const reach=min(...ids.map(i=>distance(...nodes[i].a)))+15;
   return {line,team,index,ids,ports,distance,reach}
  });
  // Extend only the runtime armor circuits. Logistics continues to use
  // the original front, posts and access links of the selected atlas.
  for(const ids of routes[line]){
   const index=result.friendly.length;
   const distance=(x,z)=>min(...ids.map(i=>hypot(x-nodes[i].a[0],z-nodes[i].a[1])));
   result.friendly.push({line,team:'friendly',index,ids,ports:ids.map((node,at)=>({node,at,gap:0})),distance,reach:12,industry:true})
  }
  return result
 });
 const logistics=G.AssaultLogistics.create(p,bank,plans,circuits);
 function loopAt(loop,at,spin){
  const n=loop.ids.length;
  return Array.from({length:n},(_,k)=>loop.ids[(at+(k+1)*spin+n)%n])
 }
 function access(loop,from,spin){
  // Join a ring at a road vertex or at the projection on its access road.
  const costs=tree(from,null,highway).cost;
  let port,low=Infinity;
  for(const q of loop.ports){
   const cost=costs[q.node]+q.gap/7;
   if(cost<low){low=cost;port=q}
  }
  const {at,node,gap}=port,via=path(from,node);
  if(gap)via.push(loop.ids[at]);
  return {loop,at,node,gap,spin,via,lap:loopAt(loop,at,spin)}
 }
 function crossingFor(i,n){
  // Both approaches to the ford feed the same ford edge. Prefer
  // geographically adjacent rings for each of the three crossings.
  return crossings[min(crossings.length-1,Math.floor((i+.5)*crossings.length/n))]
 }
 // Immutable path segments. Retain the trailing portion when adding a
 // branch so that every member of a column follows the same turn.
 function route(seq){
  // Some ports are also street vertices. Never feed an empty leg to
  // the tangent/envelope samplers when connecting two paths.
  seq=seq.filter((id,j)=>!j||delta(nodes[id].a,nodes[seq[j-1]].a)>.001);
  const points=seq.map(i=>nodes[i].a),times=[0],ids=[];
  let total=0,cross=-1;
  for(let j=1;j<seq.length;j++){
   const edge=nodes[seq[j-1]].e.find(e=>e.to===seq[j]);
   const length=edge?.w??delta(points[j-1],points[j]);
   if(edge&&highway.closed[edge.id])cross=total+length*.5;
   ids.push(edge?.id??-1);total+=length;times.push(total)
  }
  return {seq,points,times,ids,total,seconds:total,cross,roadEnd:ids.length}
 }
 function spawn(kind,friendly,r,s,player=false){
  const c=vehicle(kind,friendly,r);
  if(player){traffic.kill(c);pickup=c}
  const q=traffic.ride(r,s,1,kind);
  Object.assign(c,q,{s,phase:s,speed:0,flare:9,pan:0,clock:0,boosted:false});
  c.role=player?'player':armor(c)?friendly?'advance':'ambush':'logistics';
  const u={c,alive:true,s,heavy:armor(c),watchS:s,watchAt:clock,replanAt:0,deliveryAt:0,goal:r.total,offset:0,still:0,pass:0,progress:s,
   bypass:0,junction:1,scan:0,next:0,boost:0,halfWidth:traffic.vehicleSize[kind][0]/2,
   halfLength:traffic.vehicleSize[kind][2]/2};
  u.radius=hypot(u.halfLength,u.halfWidth);
  units.push(u);return u
 }
 function assign(u,r,s=0){
  if(u.retreat)u.retreat.end=max(0,u.retreat.end+s-u.s);
  u.c.route=r;u.s=s;u.c.phase=s;u.goal=r.total;u.turnAt=null;u.shunt=null;
  u.junction=1;u.progress=s;u.pass=0;u.still=0;u.release=null
 }
 function link(u,j,next){
  if(!next.length)return;
  const r=u.c.route;
  const group=u.squad?.head===u?u.squad.group.filter(v=>v.alive&&v.c.route===r):[u];
  const last=min(...group.map(q=>q.s));
  let i=0;
  while(i+1<j&&r.times[i+1]<last-325)i++;
  const extended=route(r.seq.slice(i,j+1).concat(next));
  for(const v of group){
   const oldTurn=v.turnAt;
   assign(v,extended,v.s-r.times[i]);
   if(oldTurn!=null&&oldTurn<r.times[j]){
    const at=r.times.indexOf(oldTurn);
    if(at>=i)v.turnAt=extended.times[at-i]
   }
  }
  if(next[0]===r.seq[j-1]){
   for(const v of group){v.turnAt=extended.times[j-i];v.surveyedAt=null}
  }
 }
 function crossingRoute(i,goal,bridge){
  return path(i,bridge.a).concat(bridge.b,path(bridge.b,goal))
 }
 function nearestExit(i){
  return exits.reduce((a,b)=>tree(a.i,null,highway).cost[i]<tree(b.i,null,highway).cost[i]?a:b)
 }
 function onRoad(u,state){
  u.mode=state;u.c.action=state
 }
 function angle(from,to){return atan2(to[0]-from[0],from[1]-to[1])}
 // On a transition use the next street point of the current circuit.
 // A circuit consisting only of dirt tracks returns by its entry spur.
 function rejoin(u){
  const r=u.c.route,a=u.access||u.squad?.access;
  let j=1;
  while(j+1<r.seq.length&&(r.times[j]<u.s+3||r.seq[j]>=realCount))j++;
  const i=r.seq[j];
  return i<realCount?{j,i,spur:[]}:{j,i:a.node,spur:[a.node]}
 }
 function nextLap(u,a){
  const r=u.c.route;
  link(u,r.seq.length-1,a.lap)
 }
 function supplyRoute(u,line){
  const c=u.c,home=c.friendly;
  const {j,i,spur}=rejoin(u);
  const needsBridge=isHome(nodes[i])&&(home?line===exitLine:line>=farBank);
  const bridge=needsBridge?(home?crossingFor(u.index%entries.length,entries.length):u.bridge):null;
  const from=bridge?bridge.b:i;
  const loop=logistics.loop(home,line,u.index,bridge&&home?bridge.b:c.entry);
  const a=access(loop,from,u.spin);
  const via=bridge?path(i,bridge.a).concat(from):[];
  // Keep the current leg. The new ring becomes active only upon arrival.
  link(u,j,[...spur,...via,...a.via,...a.lap]);
  u.access=a;u.line=line;u.port=bridge;u.reverseLoop=false;u.arrived=false;u.stopAt=null;
  u.entryAt=c.route.times[c.route.seq.length-1-a.lap.length];
  onRoad(u,bridge?'cross':'supplyRun');
  trace('supplyRoute',u,{line,team:loop.team,index:loop.index,gate:loop.gate,depot:loop.depot,supply:loop.supply,bridge:bridge?.id})
 }
 function delivery(u){
  const c=u.c;
  if(u.leave)return;
  // Split off at the first street, retaining the gate approach of the
  // original pair. Logistics never inherits an armor leader's patrol.
  if(!u.access){
   u.squad.group=u.squad.group.filter(v=>v!==u);
   u.squad=null;
   supplyRoute(u,phase)
  }
  if(!u.arrived&&u.s>=u.entryAt-.01){
   u.arrived=true;u.dest=null;
   // The depot can be the very first node. The first moving frame may
   // already be beyond it, so do not wait an entire lap to pick up cargo.
   if(!c.loaded&&c.route.seq[c.route.times.indexOf(u.entryAt)]===u.access.loop.depot){
    c.loaded=true;trace('load',u,{line:u.line,node:u.access.loop.depot})
   }
   if(u.port){
    u.across=true;trace(c.friendly?'supplyCross':'across',u,{ford:u.port.ford,id:u.port.id})
   }
   onRoad(u,'patrol')
  }
  if(!u.arrived)return;
  if(c.friendly&&u.line<phase&&clock>=u.shiftAt){
   supplyRoute(u,phase);return
  }
  if(u.reverseLoop&&u.turnAt==null){
   const a=u.access,loop=a.loop,r=c.route;
   const j=r.times.findIndex((s,j)=>s>u.s+5&&loop.ids.includes(r.seq[j]));
   if(j>0){
    const at=loop.ids.indexOf(r.seq[j]);
    u.spin*=-1;u.reverseLoop=false;
    const lap=loopAt(loop,at,u.spin);
    link(u,j,lap.slice(0,lap.indexOf(loop.ids[a.at])+1));
    a.lap=loopAt(loop,a.at,u.spin)
   }
  }
  if(u.s+16>=c.route.total&&u.turnAt==null)nextLap(u,u.access);
  const r=c.route,loop=u.access.loop;
  // Slow curbside handover, no stationary queue in a through street.
  if(clock>=u.deliveryAt){
   for(let j=1;j<r.seq.length;j++){
    const d=r.times[j]-u.s;
    if(d<0)continue;
    if(d>12)break;
    const id=r.seq[j];
    if(id!==loop.depot&&id!==loop.supply)continue;
    if(d<2){
     u.deliveryAt=clock+2;
     c.loaded=id===loop.depot;
     trace(c.loaded?'load':'unload',u,{line:u.line,node:id})
    }
    u.unloading=clock+.7;break
   }
  }
 }
 function alliedAccess(index,line,wave,from,spin,second=false){
  const loops=circuits[line].friendly,base=plans[line].friendly.length;
  // One axis per entry. A wave reaches the bridgehead before it proceeds
  // to the factory exits, rather than circling a ramp for the whole phase.
  const k=line===0?base+index+(second?3:0):
   line===farBank&&!second?[0,2,5][index]:
   base+index+(line===exitLine&&wave===3?6:line===exitLine&&wave===2?3:0);
  const bridge=line>=farBank&&isHome(nodes[from])?crossings[index]:null;
  const a=access(loops[k],bridge?bridge.b:from,spin);
  if(bridge)a.via=path(from,bridge.a).concat(bridge.b,a.via);
  a.bridge=bridge;a.second=second;return a
 }
 function trackCircuit(g,a){
  g.access=a;g.transfer=true;g.arrived=false;
  const r=g.head.c.route;
  g.entryAt=r.times[r.seq.length-1-a.lap.length];
  trace('circuit',g.head,{line:a.loop.line,index:a.loop.index,team:a.loop.team,industry:!!a.loop.industry})
 }
 function deploy(f){
  const gate=f.gate,lead=gate===column&&!f.wave,index=f.i;
  const spin=(index+f.wave)%2?1:-1;
  const a=alliedAccess(index,f.wave,f.wave+1,gate.i,spin);
  const routeIn=route([gate.i,...a.via,...a.lap]);
  if(f.wave){
   // The previous pair may still be passing the spawn points. Keep
   // this wave pending until both positions are free.
   for(const s of [5,19]){
    const q=traffic.ride(routeIn,s,1);
    if(!gapAt(q.x,q.z,true,5)||units.some(v=>v.alive&&dist(v.c,q)<10))return
   }
  }
  const squad={group:[],wave:++f.wave,index,spin,escort:lead,safeUntil:0};
  for(let j=0;j<(lead?3:2);j++){
   const player=j===2,kind=player?0:j===0?((index+f.wave)%2?7:5):pick(lights);
   const u=spawn(kind,true,routeIn,(lead?33:19)-14*j,player);
   Object.assign(u.c,{entry:gate.i,wave:f.wave});
   u.squad=squad;u.tail=14*j;u.index=index+(squad.wave-1)*entries.length;u.spin=spin;u.shiftAt=0;u.origin=arms[gate.i][0].to;
   u.joined=false;
   if(!j)squad.head=u;
   // Keep the pickup in the lead pair's tracks even after the rear truck turns off.
   if(player)u.tail=14;
   onRoad(u,j?'follow':'entry');
   squad.group.push(u)
  }
  trackCircuit(squad,a);
  trace('wave',squad.head,{gate:gate.i,wave:f.wave});
  if(f.wave>1)send(f.wave===2?'reserve':'lastReserve')
 }
 function reinforcement(){
  for(const f of perimeter)if(f.wave<phase+1)deploy(f)
 }
 // At a fork take a lateral street and rejoin the assigned circuit
 // beyond the observed corridor. Reuse link() for the launch pickup.
 function divert(u,forced=false){
  if(u.turnAt!=null||u.leave||u.post||clock<u.replanAt)return false;
  const g=u.squad,c=u.c;
  if(c.friendly&&u.heavy&&(!g.arrived||g.head!==u))return false;
  if(!u.heavy&&!u.arrived)return false;
  if(!c.friendly&&u.heavy)return false;
  const r=c.route;
  u.replanAt=clock+(forced?2:1.15);
  const loop=u.access?.loop;
  // Surveyed cul-de-sacs near the river and beyond the last line have
  // only one safe lane. Use local passing there, never a cross-front path.
  if(loop&&!c.friendly&&(u.line===exitLine||u.line===0&&!u.across))return false;
  const allowed=loop?logistics.allowed(c.friendly,u.line):null;
  const detour=flow.bypass(r,u.s,clock,frontNodes[phase],forced,c.friendly,allowed,loop);
  if(!detour)return false;
  const {j,k,via}=detour;
  link(u,j,[...via,...r.seq.slice(k+1)]);
  u.replanAt=clock+10;
  trace(forced?'recover':c.friendly&&u.heavy?'flank':'bypass',u,{via,from:detour.from,to:detour.to,avoid:detour.avoid});
  return true
 }
 function sweep(u){
  const g=u.squad,a=g.access,r=u.c.route;
  if(!g.arrived)return;
  if(divert(u)){
   trace('smokeTurn',u,{junctions:1,spin:g.spin});return
  }
  // After returning fire, break away along the circuit for 1–3
  // junctions. Reverse along the same safe side of the line.
  const count=1+Math.floor(rng()*3);
  let j=1,remaining=count;
  for(;j+1<r.seq.length;j++){
   if(r.times[j]<u.s+6)continue;
   if((fork(nodes[r.seq[j]])||r.seq[j]>=realCount)&&!--remaining)break
  }
  const at=a.loop.ids.indexOf(r.seq[j]);
  if(at<0)return;
  g.spin*=-1;a.spin=g.spin;a.lap=loopAt(a.loop,at,g.spin);
  if(r.seq[j]>=realCount){
   // Keep the exit point of a yard loop at its surveyed access.
   const back=a.lap.indexOf(a.loop.ids[a.at]);
   link(u,j,a.lap.slice(0,back+1));
   a.lap=loopAt(a.loop,a.at,g.spin)
  }else{
   a.node=r.seq[j];a.gap=0;a.at=at;
   link(u,j,a.lap)
  }
  trace('smokeTurn',u,{junctions:count,spin:g.spin})
 }
 function alliedRoute(u){
  const g=u.squad,r=u.c.route;
  if(g.head!==u)return;
  const a=g.access;
  if(!g.arrived){
   if(u.s<g.entryAt-.01){
    if(a.loop.line>=phase)return;
    const goal=g.escort||g===relief?phase:min(phase,g.wave);
    if(goal<=a.loop.line)return;
    const {i,j,spur}=rejoin(u);
    const next=alliedAccess(g.index,goal,g.wave,i,g.spin);
    link(u,j,[...spur,...next.via,...next.lap]);trackCircuit(g,next);
    onRoad(u,next.bridge?'cross':'advance');
    return
   }
   g.arrived=true;g.transfer=false;
   g.sweepAt=clock+(a.loop.line===0?140:32)+g.index*6;
   onRoad(u,'outer');
   trace('arrive',u,{line:a.loop.line,index:a.loop.index});
   if(a.bridge&&!friendlySide(u.c.x,u.c.z))trace('crossing',u,{ford:a.bridge.ford,id:a.bridge.id})
  }
  // The escort stays at the front. Other pairs cover the last secured
  // district while the fresh wave passes through it.
  const goal=g.escort||g===relief?phase:min(phase,g.wave);
  const sweep=goal===a.loop.line&&goal<exitLine&&!a.second&&clock>=g.sweepAt;
  if(goal>a.loop.line||sweep){
   const {i,j,spur}=rejoin(u);
   const next=alliedAccess(g.index,goal,g.wave,i,g.spin,sweep);
   link(u,j,[...spur,...next.via,...next.lap]);
   trackCircuit(g,next);
   onRoad(u,next.bridge?'cross':'advance');
   return
  }
  if(r.total-u.s<12&&u.turnAt==null)nextLap(u,a)
 }
 function cover(u,spot,spawned=false){
  u.change=false;u.rotating=false;u.leave=false;u.next=clock+(spawned?0:1);
  u.checkAt=clock+38+(u.index%6)*4;u.lastShot=null;
  u.dest=null;u.march=false;u.post=spot;u.line=spot.line;u.goal=u.s;u.parked=true;
  const c=u.c;
  if(spawned){
   Object.assign(c,unitsAt(...spot.a),{yaw:angle(spot.a,spot.b),s:0,edgeId:-1});
   onRoad(u,'hidden')
  }else onRoad(u,'park');
  c.speed=0;c.backing=false;u.offset=0;u.target=null;
  trace('position',u,{rank:spot.rank,line:spot.line,node:spot.node,watch:spot.watch,a:spot.a,b:spot.b})
 }
 // A bay joins the junction along a surveyed arm. Use that exact point
 // for both entering and leaving the road instead of snapping to its node.
 function connect(r,spot,first){
  const a=nodes[spot.node].a,d=delta(spot.b,a);
  if(d<.1)return;
  const pos=first?0:r.points.length;
  const e=nodes[spot.node].e.find(e=>abs(delta(spot.b,nodes[e.to].a)+d-e.w)<.01);
  r.points.splice(pos,0,spot.b);
  r.seq.splice(pos,0,spot.node);
  r.ids.splice(first?0:r.ids.length,0,e?.id??-1);
  if(first){
   r.times=r.times.map(s=>s+d);r.times.unshift(0);
   if(r.cross>=0)r.cross+=d
  }else r.times.push(r.total+d);
  r.seconds=r.total+=d;r.roadEnd=r.ids.length
 }
 // The final few metres clear the entire vehicle past the map edge.
 const beyond=new Map();
 function outside(i){
  if(!beyond.has(i)){
   const [x,z]=nodes[i].a;
   const shift=v=>v===0?-5:v===p.size?5:0;
   const k=nodes.length;
   nodes.push({i:k,a:[x+shift(x),z+shift(z)],e:[]});beyond.set(i,k)
  }
  return beyond.get(i)
 }
 function transfer(u){
  const i=u.post.node,b=u.dest,goal=b?.node??nearestExit(i).i;
  const way=b?.line===farBank&&u.line===0?crossingRoute(i,goal,u.bridge):path(i,goal);
  if(!b)way.push(outside(goal));
  const r=route([i,...way]);
  connect(r,u.post,true);
  if(b)connect(r,b,false);
  if(!r.total){cover(u,b);return}
  assign(u,r);
  u.transferAt=clock;u.departed=u.post;u.post=null;u.parked=false;
  onRoad(u,b?u.rotating?'relocate':'redeploy':'exit')
 }
 function depart(u,dest){
  u.change=false;u.rotating=false;
  u.dest=dest;u.leave=!dest;u.target=null;
  u.retreat=null;u.c.disengaging=false;u.c.backing=false;
  if(u.heavy){
   u.march=true;u.next=0;
   // Don't finish reversing into an occupied bay after the exit order.
   if(u.mode==='hidden'||u.mode==='fire'||u.mode==='back'&&u.leave)onRoad(u,'out');
   u.evacuateAt=u.mode==='back'?clock+5:Infinity
  }else if(dest)supplyRoute(u,dest.line);
  else{
   const {i,j,spur}=rejoin(u);
   const gate=u.access.loop.gate??nearestExit(i).i;
   link(u,j,[...spur,...path(i,gate),outside(gate)]);
   onRoad(u,'exit')
  }
  trace(dest?'dispatch':'withdraw',u,{line:dest?.line,heavy:u.heavy})
 }
 function defender(line,i,kind){
  const spot=selected[line][i],n=nodes[spot.node];
  const u=spawn(kind,false,route([n.i,n.e[0].to]),0);
  u.index=i;
  cover(u,spot,true);
  return u
 }
 // Follow the surveyed approach backwards far enough for both vehicles
 // to enter frame, preferring the straight continuation of the deck.
 function approachRoad(bridge,deck){
  const seq=[bridge.a,bridge.b];
  let middle=delta(nodes[bridge.a].a,[deck.x,deck.z]);
  while(middle<78){
   const here=nodes[seq[0]],heading=angle(here.a,nodes[seq[1]].a);
   const bend=e=>abs(turn(angle(nodes[e.to].a,here.a)-heading));
   const next=here.e.filter(e=>isHome(nodes[e.to])&&!seq.includes(e.to))
    .sort((a,b)=>bend(a)-bend(b)||b.w-a.w)[0];
   if(!next)break;
   seq.unshift(next.to);middle+=next.w
  }
  return {seq,middle}
 }
 // A bay mouth may lie on the incoming lane. Stop at it instead of
 // overshooting to the junction and driving ten metres back down the road.
 function bayRoad(seq,spot){
  const road=route(seq),last=road.points.length-1,d=delta(spot.b,road.points[last]);
  if(d>.1&&abs(delta(road.points[last-1],spot.b)+d-(road.total-road.times[last-1]))<.01){
   road.points[last]=spot.b;road.times[last]=road.seconds=road.total-=d
  }else connect(road,spot,false);
  return road
 }
 // The bridgehead uses the same swept-hull survey as the regular lines,
 // including nearby streets whose junctions precede the atlas positions.
 function bankBays(bridge,deck,free){
  const {seq,middle}=approachRoad(bridge,deck),options=[],at=[deck.x,deck.z];
  for(const n of p.nodesList){
   if(isHome(n)||delta(n.a,at)>185)continue;
   const branch=seq.slice(0,-1).concat(path(n.i,bridge.b).reverse(),n.i);
   if(route(branch).total-middle>211)continue;
   for(const q of hideouts(n)){
    if(friendlySide(...q.a)||friendlySide(...q.b)||!free(q))continue;
    const spot={...q,node:n.i,line:farBank,rank:plans[farBank].depth,watch:bridge.b};
    const road=bayRoad(branch,spot),after=road.total-middle;
    if(after<30||abs(world.road(...spot.b,road.ids.at(-1))-world.floor(...spot.b))>1.1)continue;
    const yaw=angle(road.points.at(-2),spot.b),bend=abs(turn(angle(spot.a,spot.b)-yaw));
    const score=after+20*bend+max(0,after-100)*4-spot.score*.12;
    options.push({spot,road,middle,after,score})
   }
  }
  return options.sort((a,b)=>a.score-b.score)
 }
 // Commit a single cut in time. Reuse the actual defenders, not copies
 // for the movie. Only fill missing places if fewer than two per crossing
 // survived. A full roster's tenth vehicle holds an inland reserve bay.
 let bankScene=null;
 function secureBank(){
  if(phase!==farBank)return null;
  if(bankScene)return bankScene;
  const roster=units.filter(v=>enemy(v)&&v.heavy);
  const fixed=units.filter(v=>v.alive&&!roster.includes(v));
  const free=q=>gapAt(...q.a,false,5)&&gapAt(...q.b,false,5)&&
   !fixed.some(v=>hypot(v.c.x-q.a[0],v.c.z-q.a[1])<10)&&
   !traffic.wrecks?.some(v=>min(hypot(v.x-q.a[0],v.z-q.a[1]),hypot(v.x-q.b[0],v.z-q.b[1]))<8);
  const reserved=[];
  const room=(q,gap)=>reserved.every(s=>min(delta(s.a,q.a),delta(s.b,q.b),delta(s.a,q.b),delta(s.b,q.a))>=gap);
  const groups=crossings.map(bridge=>({bridge,deck:markers.find(m=>m.id===bridge.id),units:[]}));
  const choices=groups.map(g=>bankBays(g.bridge,g.deck,free));
  const count=max(roster.length,2*groups.length);
  for(let i=0;i<min(count,groups.length*3);i++){
   const k=i%groups.length,group=groups[k],list=choices[k];
   let bay;
   for(const gap of [15,12,10]){
    bay=list.find(v=>v.after>=(group.units.length?30:40)&&room(v.spot,gap));
    if(bay)break
   }
   if(!bay)continue;
   reserved.push(bay.spot);group.units.push(bay)
  }
  // Put the through vehicle ahead of the one that stops first.
  for(const g of groups)if(g.units[1]?.after>g.units[0].after)g.units.splice(0,2,g.units[1],g.units[0]);
  // Prefer the nearest filmable crossing. Keep the two road cursors
  // separate: the vehicles can turn into different streets after the span.
  const scene=groups.filter(g=>g.units.length>=2).sort((a,b)=>dist(a.deck,pickup)-dist(b.deck,pickup))[0];
  if(!scene)return null;
  function place(slot,bridge){
   const {spot}=slot,n=nodes[spot.node],idle=route([n.i,n.e[0].to]);
   const rank=reserved.indexOf(spot),kind=rank%2?5:7;
   const index=roster.findIndex(v=>v.c.kind===kind);
   const u=roster.length?roster.splice(max(index,0),1)[0]:spawn(kind,false,idle,0);
   flow.release(u);
   Object.assign(u,{bridge,index:rank,pull:null,retreat:null,departed:null,
    burst:null,repeats:[],look:null,focus:null,lock:null,threat:null,contact:null});
   assign(u,idle);
   cover(u,spot,true);
   const c=slot.car=u.c;
   Object.assign(c,{disengaging:false,pan:0,boosted:false,trail:[],lastSpeed:0,flare:9,shotPose:null});
   // Settle the chassis on the surveyed grade before the return to play.
   wake(c,1,clock)
  }
  for(const g of groups)for(const slot of g.units)place(slot,g.bridge);
  // A separate inland post must not retain an order into a reserved bay.
  for(const spot of [...selected[farBank],...alternate[farBank].flat()]){
   if(!roster.length)break;
   if(!free(spot)||!room(spot,14))continue;
   reserved.push(spot);place({spot},null)
  }
  for(let i=pending.length-1;i>=0;i--)if(!roster.includes(pending[i].u))pending.splice(i,1);
  const {road,middle}=scene.units[0];
  bankScene={...scene,road,middle,groups,units:scene.units.slice(0,2)};
  return bankScene
 }
 function escapeRoad(){
  // Choose an actual departure road. When the entire roster was stopped
  // in town, film the rear convoy just beyond the last defence instead.
  const gate=exits.find(n=>n.i===departures.at(-1)?.gate)||
   exits.reduce((a,b)=>a.e[0].w>b.e[0].w?a:b);
  const seq=[gate.i];let n=gate,d=0;
  while(d<155){
   const next=n.e.filter(e=>!seq.includes(e.to)&&!isHome(nodes[e.to])).sort((a,b)=>a.i-b.i||b.w-a.w)[0];
   if(!next)break;
   d+=next.w;seq.push(next.to);n=nodes[next.to]
  }
  seq.reverse();const road=route(seq);
  return {road,departures:departures.slice(-4)}
 }
 function start(){
  for(const f of perimeter)deploy(f);
  for(let i=0;i<scale;i++)defender(0,i,i%2?7:5);
  for(let i=0;i<scale;i++){
   // Only one local shuttle at each crossing. Other trucks start in the rear.
   // The remaining trucks already serve the depots across the river.
   const yard=circuits[0].enemy[[0,2,6][i]];
   const loop=yard?{...yard,depot:yard.ids[0],supply:yard.ids[Math.floor(yard.ids.length/2)]}
    :logistics.loop(false,0,i);
   const spin=i%2?1:-1;
   // Some small riverside rings are entirely made of yard waypoints.
   // Always retain a real street port for the order to cross the river.
   const port=loop.ports.reduce((a,b)=>a.gap<=b.gap?a:b);
   const lap=loopAt(loop,port.at,spin),r=route([loop.ids[port.at],...lap]);
   const kind=pick(lights);
   let start=0,high=-1;
   for(let j=0;j<20;j++){
    const s=r.total*j/20,q=traffic.ride(r,s,1,kind);
    const space=min(...units.map(u=>dist(q,u.c)),...(traffic.wrecks||[]).map(w=>dist(q,w)));
    if(!gapAt(q.x,q.z,false,5))continue;
    if(space>high){high=space;start=s}
   }
   const u=spawn(kind,false,r,start);
   u.access={loop,...port,spin,lap};u.line=0;
   u.spin=spin;u.index=i;u.arrived=true;u.across=!yard;
   u.bridge=crossings[i];
   onRoad(u,'patrol');
   trace('supplyRoute',u,{line:0,index:loop.index,team:loop.team,depot:loop.depot,supply:loop.supply,local:!!yard})
  }
 }
 let phaseAt=0;
 // Withdraw by alternating exits. Units stay in their bays and can fight
 // until their own slot opens. Dead members never hold up a column.
 const pending=[];
 let exitCoverLost=false,armorEscaped=false;
 // Two consecutive lines can share a physical bay. Reserve its road
 // opening too, while the previous occupant is reversing back into it.
 function bayFree(spot,except,gap=12){
  const blocks=q=>q?.a&&min(delta(spot.a,q.a),delta(spot.b,q.b),
   delta(spot.a,q.b),delta(spot.b,q.a))<gap;
  return !units.some(v=>v!==except&&enemy(v)&&v.heavy&&(blocks(v.post)||blocks(v.dest)))&&
   !pending.some(q=>q.u!==except&&q.u.alive&&blocks(q.spot))
 }
 function shiftArmor(){
  while(pending.length&&pending[0].at<=clock+1e-6){
   const {u,spot}=pending.shift();
   if(u.alive)depart(u,spot)
  }
 }
 function occupy(heavy,light){
  trace('occupied',null,{line:phase});
  phase++;phaseAt=clock;established=false;
  for(const u of units)if(u.alive&&u.c.friendly&&u.c.role==='logistics')u.shiftAt=clock+5+(u.index%7)*3;
  occupied=false;relief=null;
  trace('stage',null,{line:phase,key:plans[phase].key});
  const ordered=heavy.slice().sort((a,b)=>a.post.a[0]-b.post.a[0]);
  const destinations=selected[phase].map((spot,slot)=>({spot,slot})).sort((a,b)=>a.spot.a[0]-b.spot.a[0]);
  const queues=crossings.map(()=>[]);
  for(let j=0;j<ordered.length;j++){
   const u=ordered[j],column=Math.floor((j+.5)*3/ordered.length);
   let {spot,slot}=destinations[Math.floor((j+.5)*scale/ordered.length)];
   if(!bayFree(spot,u)){
    // Stay on the same line and prefer the same neighbourhood. Do not
    // displace another incoming column or its already assigned place.
    const options=alternate[phase].flat().filter(q=>bayFree(q,u)&&
     !destinations.some(d=>d.spot!==spot&&delta(d.spot.a,q.a)<20)&&
     !queues.some(a=>a.some(d=>delta(d.spot.a,q.a)<20||delta(d.spot.b,q.b)<12)));
    options.sort((a,b)=>delta(a.a,spot.a)-delta(b.a,spot.a));
    if(options.length)spot=options[0]
   }
   u.index=slot;
   if(phase===farBank)u.bridge=crossings[column];
   queues[column].push({u,spot})
  }
  while(queues.some(q=>q.length))for(const queue of queues)if(queue.length){
   pending.push({...queue.shift(),at:clock+pending.length*8})
  }
  shiftArmor();
  if(phase===farBank)send('bank');
  for(const u of light)if(u.line<phase)supplyRoute(u,phase);
  reinforcement();
  nextGroup=phase===exitLine?max(clock+45,804):Infinity
 }
 // Establish a line exactly once.
 function establish(heavy){
  // Every survivor has arrived. Killed units cannot delay the next transfer.
  pending.length=0;
  // The last line can receive a reserve on entry, but must not replace
  // its last defender if it was destroyed during the final transfer.
  if(!heavy.length&&!exitCoverLost){
   const free=selected[phase].map((s,i)=>({i,space:min(120,...units.filter(u=>u.alive)
    .map(u=>hypot(s.a[0]-u.c.x,s.a[1]-u.c.z)))})).sort((a,b)=>b.space-a.space);
   const safe=free.filter(t=>gapAt(...selected[phase][t.i].a,false,5));
   if(safe.length<2)return;
   const one=safe.shift().i;
   const two=safe.find(t=>t.space>12&&selected[phase][t.i].node!==selected[phase][one].node)?.i??safe[0].i;
   defender(phase,one,7);defender(phase,two,5);
   trace('replacement',null,{line:phase})
  }
  established=true;escortRequested=false;
  // Give the new positions a chance to engage before another withdrawal.
  readyAt=phase===farBank?max(clock+45,696):clock+20;
  trace('ready',null,{line:phase})
 }
 function advance(){
  if(phase===complete||failed)return;
  const allies=units.filter(u=>u.alive&&u.c.friendly&&u.heavy);
  const deployed=perimeter.every(f=>f.wave===phase+1);
  if(!allies.length&&deployed){failed=true;return}
  const alive=units.filter(enemy),light=alive.filter(u=>!u.heavy),heavy=alive.filter(u=>u.heavy);
  // Move a rear pair up if the current wave and its escort are lost.
  // Never count the player pickup or the helicopter as a separate wave.
  if(deployed&&allies.length&&!allies.some(u=>u.squad.escort||u.squad===relief||u.squad.wave>=phase)){
   relief=allies.reduce((a,b)=>a.squad.wave>=b.squad.wave?a:b).squad
  }
  if(!established){
   shiftArmor();
   if(!heavy.length)pending.length=0;
   if(!heavy.every(u=>u.line===phase&&u.post&&u.mode!=='park'))return;
   establish(heavy);
   if(!heavy.length&&!exitCoverLost)return
  }
  if(!occupied&&allies.some(u=>{
   const g=u.squad,l=g.access.loop,c=u.c;
   if(u!==g.head||l.line!==phase||c.s<50||friendlySide(c.x,c.z)!==(phase===0))return false;
   return g.arrived&&l.distance(c.x,c.z)<=l.reach||
    heavy.some(v=>v.post&&v.line===phase&&dist(c,v.c)<85&&c.s>90)
  })){
   occupied=true;
   if(phase===farBank)trace('bridge')
  }
  if(phase===exitLine&&!alive.length){
   if(occupied&&deployed){trace('occupied',null,{line:phase});phase=complete}
   return
  }
  // Finish local manoeuvres before issuing a new bank destination.
  // A line completely cleared by the player never waits for a timer.
  const due=!heavy.length||clock>=readyAt;
  const withdraw=phase===0?light.every(u=>u.across):true;
  if(phase<exitLine&&occupied&&deployed&&due&&withdraw&&
     heavy.every(u=>u.post&&!u.rotating)){
   occupy(heavy,light);
   if(!heavy.length)establish(heavy);
   return
  }
  if(phase===0){
   if(clock+1e-6<nextGroup)return;
   const u=light.find(v=>!v.dest&&!v.across);
   if(u){depart(u,{line:farBank});nextGroup=clock+50}
   return
  }
  if(phase!==exitLine)return;
  // No screen left. Release everyone on the same tick, even before
  // the timed withdrawal. Units in transit keep their current route.
  if(exitCoverLost&&light.length){
   if(nextGroup!==Infinity){
    nextGroup=Infinity;
    for(const u of light)if(!u.leave)depart(u,null);
    send('retreat')
   }
   return
  }
  if(!light.length&&!guard){
   guard=true;send('guard');nextGroup=max(clock+12,min(905,phaseAt+205))
  }
  if(clock+1e-6<nextGroup)return;
  // Wait for the previous class to clear the boundary, not just for
  // the last vehicle in that class to receive its withdrawal order.
  const group=light.length?light:heavy.some(u=>u.c.kind===5)?heavy.filter(u=>u.c.kind===5):heavy;
  const u=group.find(v=>!v.leave&&(!v.heavy||v.post&&!v.rotating));
  if(!u)return;
  depart(u,null);send('retreat');
  nextGroup=clock+(u.heavy?16:12)
 }
 function kill(c,removed=false){
  if(c===pickup||c.kind===8)return false;
  const u=units.find(d=>d.c===c);
  if(!u||!u.alive)return false;
  u.alive=false;flow.release(u);
  if(phase===exitLine&&u.heavy&&!c.friendly){
   // Earlier lines can still field reserves. On the final approach only a
   // combat loss counts, including a hit on armor driving towards an exit.
   if(removed)armorEscaped=true;
   else if(!units.some(v=>enemy(v)&&v.heavy)){
    if(!u.leave)exitCoverLost=true;
    if(!armorEscaped){
     const salute=units.filter(v=>v.alive&&v.c.friendly&&v.heavy&&active(v.c));
     // Resolve walks signals from the end. Preserve launch order even if
     // a single long observer frame contains several one-second cues.
     for(let i=salute.length-1;i>=0;i--)signal(salute[i],'green',-1,salute[i].c,i+1)
    }
   }
  }
  if(!c.friendly&&!u.leave)for(const v of units){
   if(v.alive&&!v.c.friendly&&v.heavy&&v.post&&!v.march&&dist(v.c,c)<62){
    v.change=true;v.reason='loss';v.checkAt=clock;
    trace('lossNearby',v,{lost:c.id})
   }
  }
  if(c.friendly){
   if(++losses>=entries.length)send('losses');
   if(u.squad?.head===u)u.squad.head=u.squad.group.find(v=>v.alive&&v.c.role!=='logistics')
  }
  return traffic.kill(c)
 }
 // One pair draws one ambush at a time. Two bays can share an
 // intersection, so keep its firing lane clear until the first backs out.
 function ambushTarget(u,at){
  let best=null,low=Infinity;
  for(const v of units){
   const b=v.c;
   if(!v.alive||!b.friendly||!v.heavy||!v.joined||friendlySide(b.x,b.z)!==(u.line===0))continue;
   const d=dist(at,b),score=d+(v.heavy?0:48);
   if(d<4||d>ambushRange||score>=low||clock<v.squad.safeUntil)continue;
   if(units.some(o=>o!==u&&o.alive&&o.post&&o.target?.squad===v.squad))continue;
   if(visible(at,b,d)){best=v;low=score}
  }
  return best
 }
 function exposed(v){
  return v?.alive&&v.post&&v.lastShot!=null&&clock-v.lastShot<=4&&
   (v.mode==='fire'||v.mode==='back')
 }
 function replyTarget(u){
  let best=null,low=Infinity;
  for(const v of units){
   if(!exposed(v))continue;
   const d=dist(u.c,v.c),score=v===u.threat?0:d;
   if(d<=175&&score<low&&visible(u.c,v.c,d)){best=v;low=score}
  }
  return best
 }
 // The turret drive is independent of route, reverse, reload and cover.
 // Aim in world coordinates, compensating the hull's turn on this tick.
 function bearing(c,b){return atan2(b.x-c.x,c.z-b.z)}
 function aimAt(c,b,dt){
  if(!b)return false;
  const delta=turn(bearing(c,b)-c.yaw-c.pan);
  c.pan=turn(c.pan+clamp(delta,-dt*2.85,dt*2.85));
  return abs(delta)<dt*2.85+.045
 }
 function watch(u){
  const c=u.c;
  if(u.focus?.alive&&clock<u.scanAt)return u.focus;
  if(!u.focus&&clock<u.scanAt)return;
  // Stagger the background scans. No target is acquired through a wall
  // and a visual sighting alone does not disclose an ambush to the column.
  u.scanAt=clock+.31+.037*(c.id%5);
  let score=Infinity,best=null;
  for(const v of units){
   if(!v.alive||v.c.friendly===c.friendly)continue;
   const dx=v.c.x-c.x,dz=v.c.z-c.z,d2=dx*dx+dz*dz;
   if(d2>176*176)continue;
   const cost=d2*(v===u.focus?.68:1)*(v.heavy?1:2.1);
   if(cost<score&&visible(c,v.c,Math.sqrt(d2))){score=cost;best=v}
  }
  u.focus=best;return best
 }
 function acquire(u,v){
  if(!v?.alive||u.lock?.id===v.c.id)return;
  const b=v.c;
  u.lock={id:b.id,x:b.x,y:b.y+1.38,z:b.z,at:clock}
 }
 function armRepeat(u,v){
  acquire(u,v);
  const mark=u.lock;
  if(mark.fired)return;
  mark.fired=true;
  // Use only the copied point, never a reference to the moving opponent.
  // Local variation must not advance the damage or route random streams.
  const due=mark.at+11.85+1.85*sin(mark.at*2.63+u.c.id*5.79);
  (u.repeats??=[]).push({...mark,due})
 }
 function repeatImpact(a,b){
  // When the shooter has changed street the shot can meet a nearer wall.
  const n=Math.ceil(dist(a,b)/.8);
  if(world.hit)for(let i=1;i<n;i++){
   const k=i/n,x=a.x+(b.x-a.x)*k,y=a.y+(b.y-a.y)*k,z=a.z+(b.z-a.z)*k;
   if(world.hit(x,y,z))return {x,y,z}
  }
  return {x:b.x,y:b.y,z:b.z}
 }
 // Both types of harmless shot use the actual muzzle and stop at the
 // first obstruction. No damage roll, return-fire trigger or new repeat.
 function visualRound(u,mark){
  const c=u.c,a=roundPose(c,0),b=repeatImpact(a,mark);
  if(c.kind===5)u.burst={point:mark,until:clock+.31};
  shells.push({rounds:[{a,b}],age:0,flight:clamp(dist(a,b)/285,.1,.75),visual:true,shooter:c});
  return b
 }
 function turret(u,dt){
  const c=u.c,mark=u.repeats?.[0],burst=u.burst;
  if(burst&&clock>=burst.until)u.burst=null;
  const repeat=mark&&clock>=mark.due-1.16;
  const current=u.target?.alive?u.target:null;
  if(current)acquire(u,current);
  const focus=u.covering?.target||current||(u.threat?.alive?u.threat:null)||(u.contact?.alive?u.contact:null)||watch(u);
  if(focus){
   const b=focus.c;
   u.look={x:b.x,z:b.z}
  }
  const point=u.burst?.point||(repeat?mark:focus?.c||u.look);
  const aligned=aimAt(c,point,dt);
  if(!repeat||clock<mark.due||u.burst||!aligned)return;
  u.repeats.shift();
  trace('repeat',u,{point:mark,impact:visualRound(u,mark)})
 }
 function readyToFire(u,v){
  return !u.burst&&abs(turn(bearing(u.c,v.c)-u.c.yaw-u.c.pan))<.045&&
         !(u.repeats?.length&&clock>=u.repeats[0].due-1.16)
 }
 // One signal per firing event. The origin and phase are independent of
 // subsequent vehicle motion, camera position, frame rate and combat RNG.
 function signal(u,color,bridge=-1,origin=u.c,salute=0){
  signals.push({...signalAt(origin,color,clock,u.c.y,salute||1),u,color,bridge,salute});
  trace('signalQueued',u,{color,bridge,salute})
 }
 const markers=crossingSites(p).map(q=>{
  const span=crossings.find(e=>e.id===q.id);
  const direction=p.edges[q.id].u===span.a?1:-1;
  const a=nodes[span.a].a,b=nodes[span.b].a;
  const gate=clamp(0,5-hypot(q.x-a[0],q.z-a[1]),hypot(q.x-b[0],q.z-b[1])-5);
  return {...q,gate,dx:q.dx*direction,dz:q.dz*direction}
 });
 function crossingSignal(u,x,z){
  const c=u.c;
  if(!c.friendly||u.green||x===c.x&&z===c.z)return;
  // A ford can sit at the last node of a long approach. Use the actual
  // deck marker with a small allowance for the turn onto the next edge.
  const e=markers.find(v=>v.id===c.edgeId);
  if(!e)return;
  const before=(x-e.x)*e.dx+(z-e.z)*e.dz,after=(c.x-e.x)*e.dx+(c.z-e.z)*e.dz;
  if(before<e.gate&&after>=e.gate){
   signal(u,'green',e.id,e);u.green=true
  }
 }
 function roundPose(a,age){
  const {x,y,z,yaw,pitch,roll,pan}=a;
  a.shotPose={x,y,z,yaw,pitch,roll,pan,crossfire:true};a.flare=age;
  audio?.play?.(a.kind===5?'btr':'tank',a,listener||pickup);
  return {x:x+2*sin(yaw+pan),z:z-2*cos(yaw+pan),y:y+2.2}
 }
 function shoot(u,t){
  const a=u.c,b=t.c,{x,y,z,yaw,pan}=a;
  armRepeat(u,t);
  const start=roundPose(a,0);
  signal(u,a.friendly?'white':'red');
  if(a.friendly)a.puffs=[{x,z,yaw,ground:y,time:clock,pivot:true}];
  const hit=rng()<.10,dx=hit?0:(rng()<.5?-1:1)*(3.6+3*rng());
  const end={x:b.x+cos(yaw+pan)*dx,z:b.z+sin(yaw+pan)*dx,y:b.y+(hit?1.38:.15)};
  shells.push({rounds:[{a:start,b:end}],age:0,flight:clamp(dist(a,b)/285,.1,.48),hit,t,shooter:a});
  if(!a.friendly){
   // Any surviving vehicle in the attacked pair can call for a reply.
   flow.observe(a,b,clock);
   u.lastShot=clock;
   const head=t.squad.head;
   t.squad.safeUntil=clock+7;
   if(head?.heavy&&head.alive){head.threat=u;head.scan=clock}
  }
  options.onFire?.(a,b,hit)
 }
 function respond(u,dt){
  const a=u.c;
  if(!u.heavy||!u.joined)return false;
  if(!exposed(u.threat))u.threat=null;
  if(!u.target&&clock>=max(u.next,u.scan)){
   u.target=replyTarget(u);u.lock=null;acquire(u,u.target);
   u.scan=clock+.24;u.ready=clock+.42;u.threat=null
  }
  const v=u.target;
  if(!v)return false;
  if(!exposed(v)||clock>u.ready+2.7||dist(a,v.c)>176){u.target=null;return false}
  if(clock>=u.ready&&a.speed===0&&readyToFire(u,v)){
   if(visible(a,v.c,dist(a,v.c))){
    shoot(u,v);u.next=clock+12+rng()*6;u.boost=clock+4.4;
    sweep(u)
   }
   u.target=null
  }
  return true
 }
 // Local bay motion uses the same straight track in both directions.
 // A reverse manoeuvre changes wheel rotation, never the hull heading.
 function slipBay(u,goal,dt){
  const c=u.c,heading=atan2(goal[0]-c.x,c.z-goal[1]);
  const ds=dt*2.7;
  const side=(c.id%2?1:-1);
  for(const a of [.65,1.14,1.43,1.58,1.84,2.1,-.8,-1.3,-1.64,-1.84,-2.1,2.4,-2.5]){
   const h=heading+side*a,x=c.x+ds*sin(h),z=c.z-ds*cos(h);
   if(rearBlock(u,x,z,c.yaw)||block(u,x,z,.1)||world.hit?.(x,c.y+1,z)&&!world.hit?.(c.x,c.y+1,c.z))continue;
   const aft=(x-c.x)*sin(c.yaw)-(z-c.z)*cos(c.yaw)<0;
   c.x=x;c.z=z;c.y=world.road(x,z,-1);c.s+=ds;c.wheelTravel+=aft?-ds:ds;
   return
  }
 }
 function bayDrive(u,goal,back,dt){
  const c=u.c,dx=goal[0]-c.x,dz=goal[1]-c.z,d=hypot(dx,dz);
  if(d<.002){c.speed=0;c.backing=false;return true}
  const angle=turn(atan2(dx,-dz)+(back?PI:0)-c.yaw);
  const yaw=Steering.yaw(c,angle,dt);
  if(rearBlock(u,c.x,c.z,yaw)){
   c.speed=0;c.backing=false;
   slipBay(u,goal,dt);return false
  }
  c.yaw=yaw;
  if(abs(angle)>.12){c.speed=0;c.backing=false;return false}
  let speed=min(back?4.7:6.4,c.speed+dt*4.8,Math.sqrt(12*d));
  const move=min(d,speed*dt),k=move/d;
  const blocker=block(u,c.x+dx*k,c.z+dz*k,2.4);
  if(blocker){
   yieldRoad(blocker,u);c.speed=0;c.backing=false;
   if(!back&&!u.march){u.target=null;onRoad(u,'back');trace(u.covering?'coverReverse':'reverse',u)}
   return false
  }
  if(rearBlock(u,c.x+dx*k,c.z+dz*k,c.yaw)){
   c.speed=0;c.backing=false;
   slipBay(u,goal,dt);return false
  }
  c.x+=dx*k;c.z+=dz*k;c.edgeId=-1;c.y=world.road(c.x,c.z,-1);
  c.backing=back;c.wheelTravel+=back?-move:move;c.s+=move;c.speed=move/dt;
  if(move>=d-.001){c.speed=0;c.backing=false;return true}
  return false
 }
 // A reserve bay is not a spawn. Leave along the probed arm and
 // physically drive to it, keeping the old lane reserved until departure.
 function relocate(u){
  const old=u.post;
  // Keep the crossing guarded instead of sending its sentries on a
  // timed patrol to unrelated inland bays. Fire and losses still trigger
  // a move, and orders for the exit line still take precedence.
  if(phase===farBank&&bankScene&&u.bridge&&!u.change)return false;
  if(!established||u.march||u.leave||u.rotating||u.line!==phase||
     phase===0&&occupied&&units.every(q=>!enemy(q)||q.heavy||q.across)||
     phase===farBank&&clock>=readyAt-12||phase===exitLine&&clock>=804)return false;
  let best,high=-Infinity;
  for(const q of alternate[phase][u.index]){
   const d=delta(q.a,old.a);
   if(!gapAt(...q.a,false,18)||!gapAt(...q.b,false,18))continue;
   if(!u.change&&units.some(v=>v!==u&&v.alive&&v.rotating&&v.dest?.node===q.node))continue;
   if(d<9||d>205||traffic.wrecks?.some(w=>hypot(w.x-q.a[0],w.z-q.a[1])<7))continue;
   if(units.some(v=>v!==u&&v.alive&&
    (v.post&&(delta(v.post.a,q.a)<36||delta(v.post.b,q.b)<29)||
     v.dest?.a&&(delta(v.dest.a,q.a)<36||delta(v.dest.b,q.b)<29))))continue;
   const cost=tree(old.node,null,highway).cost[q.node];
   if(!Number.isFinite(cost)||cost>26)continue;
   const score=q.score+(q.open?50:0)-cost*2+(q.node!==old.node?21:0)-
    (q===u.previousPost?80:0)-abs(d-48)*.24;
   if(score>high){high=score;best=q}
  }
  u.checkAt=clock+12;
  if(!best)return false;
  u.previousPost=old;u.rotating=true;u.change=false;
  u.dest=best;u.march=true;u.target=null;
  trace('relocate',u,{from:old.a,to:best.a,reason:u.reason||'watch'});
  u.reason=null;onRoad(u,'out');
  return true
 }
 // The last line has its own staggered clock, independent of the RNG
 // used for ordinary ambushes, route choices and damage.
 function nextCover(u){
  return clock+30+4.6*sin(u.c.id*2.39+clock*.79)
 }
 function nearestOpponent(c){
  let target=null,range=Infinity;
  for(const v of units){
   if(!v.alive||v.c.friendly===c.friendly)continue;
   const d=dist(v.c,c);
   if(d<range){target=v;range=d}
  }
  return target
 }
 function coverOut(u){
  const {a,b}=u.post,c=u.c;
  // Never push a departing vehicle out of the way for a cosmetic shot.
  const yaw=angle(a,b),steps=Math.ceil(delta(a,b)/2);
  if(block(u,...b,2.4)||!gapAt(...b,false,u.radius))return;
  for(let i=1;i<=steps;i++){
   const k=i/steps,x=a[0]+k*(b[0]-a[0]),z=a[1]+k*(b[1]-a[1]);
   if(world.hit?.(x,world.floor(x,z)+1.2,z)||rearBlock(u,x,z,yaw))return
  }
  const target=nearestOpponent(c);
  if(!target)return;
  u.covering={target,started:clock};u.coverAt=nextCover(u);
  u.parked=false;onRoad(u,'out');trace('coverOut',u,{target:target.c.id,next:u.coverAt})
 }
 function coverFire(u){
  const run=u.covering;
  if(!run.fired&&!u.change&&clock<u.endFire){
   const v=run.target=nearestOpponent(u.c);
   if(v){
    if(clock<u.ready||!readyToFire(u,v))return;
    const {x,y,z}=v.c,impact=visualRound(u,{x,y:y+1.38,z});
    signal(u,'red');trace('coverFire',u,{target:v.c.id,impact});
    run.fired=true;u.endFire=clock+.62;
    return
   }
  }
  if(!run.fired||clock>=u.endFire){onRoad(u,'back');trace('coverReverse',u)}
 }
 function ambush(u,dt){
  const c=u.c,{a,b}=u.post;
  c.boosted=false;
  if(u.march||u.leave)u.covering=null;
  if(u.mode==='hidden'){
   c.backing=false;
   if(u.march){onRoad(u,'out');return}
   if(u.change){
    if(relocate(u))return;
    u.change=false;u.checkAt=clock+8
   }
   const due=u.line===exitLine&&clock>=(u.coverAt??=nextCover(u));
   if(clock>=u.scan&&(due||clock>=u.next)){
    u.scan=clock+.29;
    const busy=units.some(v=>v!==u&&v.alive&&v.post&&v.mode!=='hidden'&&delta(b,v.post.b)<7);
    if(due&&!busy)coverOut(u);
    if(u.covering||clock<u.next){wake(c,dt,clock);return}
    const target=!busy&&ambushTarget(u,unitsAt(...b));
    if(!target&&clock>=u.checkAt){
     if(relocate(u))return;
     u.checkAt=clock+8
    }
    if(target){
     // The lead vehicle can see armor emerging from cover. Brake only
     // after it enters view; the reply still requires an observed shot.
     target.contact=u;
     u.target=target;u.lock=null;acquire(u,target);u.parked=false;
     onRoad(u,'out');trace('rollOut',u,{target:target.c.id})
    }
   }
  }else if(u.mode==='park'||u.mode==='back'){
   if(u.march&&clock>=u.evacuateAt){u.evacuateAt=Infinity;onRoad(u,'out');return}
   if(bayDrive(u,a,true,dt)){
    u.parked=true;
    if(u.covering){
     // If the road filled on the way out, retry once the bay is clear.
     if(!u.covering.fired)u.coverAt=clock+2;
     u.covering=null;
    }else{
     u.next=clock+4+rng()*5;
     if(!u.change)u.checkAt=clock+38+(u.index%6)*4
    }
    onRoad(u,u.march?'out':'hidden');trace('shelter',u)
   }
  }else if(u.mode==='out'){
   if(u.covering&&(u.change||clock-u.covering.started>8)){
    onRoad(u,'back');trace('coverReverse',u)
   }else if(bayDrive(u,b,false,dt)){
    if(u.march){u.march=false;transfer(u);return}
    onRoad(u,'fire');u.ready=clock+.24;u.rounds=0;u.endFire=clock+4
   }
  }else if(u.mode==='fire'&&u.covering)coverFire(u);
  else if(u.mode==='fire'){
   if(!u.target?.alive||dist(c,u.target.c)>170||!visible(c,u.target.c,dist(c,u.target.c)))
    u.target=ambushTarget(u,c);
   acquire(u,u.target);
   if(u.target&&clock>=u.ready&&readyToFire(u,u.target)&&u.rounds<2){
    shoot(u,u.target);u.rounds++;u.ready=clock+1.35;
    if(u.rounds===2)u.endFire=clock+.9
   }
   if(clock>=u.endFire||!u.target&&u.rounds>0||u.change){
    if(u.rounds){u.change=true;u.reason='fire'}
    u.target=null;onRoad(u,'back');trace('reverse',u)
   }
  }
  wake(c,dt,clock)
 }
 function resolveSignals(dt,filmTime=0){
  for(let i=signals.length-1;i>=0;i--){
   const s=signals[i];
   if(filmTime&&!s.salute)continue;
   s.age+=dt;
   // Substeps and dropped frames can overshoot the cue. Keep the overshoot
   // as animation time so the ascent never depends on screen refresh.
   if(s.u&&s.age>=-1e-8){
    s.age=max(0,s.age);
    if(s.salute){
     // Launch from the vehicle's current pose, not where it was when
     // the last tank was struck. A wreck cannot join the salute.
     const c=s.u.c;
     if(!s.u.alive||!active(c)){signals.splice(i,1);continue}
     s.x=c.x;s.y=c.y+launchHeight;s.z=c.z
    }
    trace('signal',s.u,{color:s.color,bridge:s.bridge,salute:s.salute,x:s.x,z:s.z,delay:s.age},clock+filmTime);
    s.u=null
   }
   if(s.age>=burnTime)signals.splice(i,1)
  }
 }
 // The last tank may also be the last vehicle. Continue the salute on
 // the observer clock without resuming traffic, gunfire or spawn logic.
 let exitTime=0;
 function endingSignals(t,items,cam){
  if(phase!==complete||t<exitTime||!signals.length)return;
  if(t>exitTime)resolveSignals(t-exitTime,t);
  exitTime=t;
  drawSignals(items,cam,signals,true)
 }
 function resolve(dt){
  resolveSignals(dt);
  for(let i=shells.length-1;i>=0;i--){
   const q=shells[i];q.age+=dt;
   const n=q.rounds.length,delay=n*burstInterval;
   if(q.shooter.kind===5&&n<4&&q.age+1e-8>=delay&&active(q.shooter)){
    const a=roundPose(q.shooter,q.age-delay),end=q.rounds[0].b;
    const yaw=atan2(end.x-a.x,a.z-end.z),offset=.36*sin(4*n);
    const b={x:end.x+offset*cos(yaw),y:end.y+.12*(n%2),z:end.z+offset*sin(yaw)};
    q.rounds.push({a,b})
   }
   if(!q.visual&&q.age>=q.flight&&!q.landed){
    q.landed=true;
    // Keep the exchange visible, including non-lethal impacts. Budget
    // NPC losses independently per side. FPV damage bypasses this code.
    const side=Number(q.t.c.friendly);
    if(q.hit&&q.t.alive&&clock-lastLoss[side]>=150){
     const count=units.filter(v=>v.alive&&v.heavy&&v.c.friendly===q.t.c.friendly).length;
     if((count>2||side&&clock>780)&&kill(q.t.c)){lastLoss[side]=clock;options.onKill?.(q.t.c,q.shooter)}
    }
   }
   if(q.age>q.flight+.79+(q.rounds.length-1)*burstInterval)shells.splice(i,1)
  }
 }
 // Work in the road tangent frame. Longitudinal braking, yielding and
 // passing share the same distance budget. Steering never moves a parked
 // vehicle, including a vehicle that has stopped to fire.
 const roadHalf=[4.5,3.3,2.3,1.9];

 // Distances are in horizontal world metres. Use the circumscribed
 // chassis circles, so a change of yaw cannot consume the requested gap.
 const clearance=40;
 function separation(a,b){return clearance+a.radius+b.radius}
 function gapAt(x,z,team,radius){
  for(const v of units)if(v.alive&&v.c.friendly!==team){
   const dx=v.c.x-x,dz=v.c.z-z,d=clearance+radius+v.radius;
   if(dx*dx+dz*dz<(d+1)*(d+1))return false
  }
  return true
 }
 // Check the whole proposed displacement, not just its longitudinal
 // component. Road offsets, evasive steering, turns and bay motion all
 // pass through this check. Reject before committing either cursor.
 function block(u,x,z,extra=.45){
  const c=u.c,dx=x-c.x,dz=z-c.z,sq=dx*dx+dz*dz;
  for(const v of units){
   if(!v.alive||v.c.friendly===c.friendly)continue;
   const a=v.c.x-c.x,b=v.c.z-c.z;
   if(abs(a)>55||abs(b)>55)continue;
   const range=separation(u,v)+extra;
   const dot=dx*a+dz*b;
   if(dot<=0)continue;
   const f=min(1,dot/(sq||1));
   if((a-dx*f)**2+(b-dz*f)**2<range*range)return v
  }
  return null
 }
 // Rear clearance is physical, independent of right of way. A convoy
 // partner (including the player's pickup) is solid even on the same route.
 // Test the four local chassis axes. Positive values mean a clear gap.
 function chassisGap(u,x,z,yaw,v){
  const b=v.c,dx=b.x-x,dz=b.z-z;
  const s=sin(yaw),c=cos(yaw),t=sin(b.yaw),d=cos(b.yaw);
  const C=abs(s*t+c*d),S=abs(s*d-c*t);
  return max(abs(dx*s-dz*c)-u.halfLength-C*v.halfLength-S*v.halfWidth,
   abs(dx*c+dz*s)-u.halfWidth-C*v.halfWidth-S*v.halfLength,
   abs(dx*t-dz*d)-v.halfLength-C*u.halfLength-S*u.halfWidth,
   abs(dx*d+dz*t)-v.halfWidth-C*u.halfWidth-S*u.halfLength)
 }
 function rearBlock(u,x,z,yaw){
  const a=u.c;
  for(const v of units){
   const b=v.c;
   if(v===u||!v.alive||b.friendly!==a.friendly||abs(x-b.x)>12||abs(z-b.z)>12||
      abs(a.y-b.y)>2.8)continue;
   const radius=u.radius+v.radius+2.6;
   if((x-b.x)**2+(z-b.z)**2>radius*radius)continue;
   // Check a half step as well, including the corners of a turning body.
   // If a vehicle enters reverse already too close it may still move apart.
   const gap=min(a.friendly?.1:.22,chassisGap(u,a.x,a.z,a.yaw,v));
   if(chassisGap(u,x,z,yaw,v)<gap-1e-7||
      chassisGap(u,(a.x+x)/2,(a.z+z)/2,a.yaw+turn(yaw-a.yaw)*.5,v)<gap-1e-7)return v
  }
  return null
 }
 // Clear the edge of a manoeuvring vehicle before returning to the
 // sampled lane. The route and the vehicle progress by the same budget.
 function skirt(u,peer,q,ds,dt){
  if(u.still<.15&&!peer.post)return false;
  const c=u.c,dx=q.x-c.x,dz=q.z-c.z;
  const yaw=atan2(dx,-dz),side=(c.x-peer.c.x)*cos(yaw)+(c.z-peer.c.z)*sin(yaw)>0?1:-1;
  const step=min(ds,3.8*dt);
  for(const angle of [.37,.7,1.05,1.37,1.64,1.84,2.1,-.8,-1.3,-1.64,-1.84,-2.1,2.4,-2.5]){
   const h=yaw+angle*side,x=c.x+step*sin(h),z=c.z-step*cos(h);
   if(rearBlock(u,x,z,c.yaw)||block(u,x,z,.1)||world.hit?.(x,c.y+1,z)&&!world.hit?.(c.x,c.y+1,c.z))continue;
   q.x=x;q.z=z;q.yaw=c.yaw;q.y=world.road(x,z,q.edgeId);
   return true
  }
  return false
 }
 // Reserve both ends of a bay for the defender. Ease off before a turn
 // into contact, irrespective of the facing of either chassis.
 // A column should not commit to a road which a withdrawing unit
 // is about to occupy. Inspect its actual leg, including a bend.
 function approach(v,metres){
  const r=v.c.route;
  if(v.post)return v.post.b;
  const s=min(r.total,v.s+metres);
  let i=1;
  while(i+1<r.times.length&&r.times[i]<s)i++;
  const f=(s-r.times[i-1])/(r.times[i]-r.times[i-1]||1);
  const a=r.points[i-1],b=r.points[i];
  return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]
 }
 function standOff(u){
  const c=u.c;
  let room=Infinity,other;
  const sx=sin(c.yaw),sz=-cos(c.yaw);
  function check(v,x,z,pad){
   const dx=x-c.x,dz=z-c.z;
   if(abs(dx)>113||abs(dz)>113)return;
   const along=dx*sx+dz*sz,across=dx*sz-dz*sx,d=separation(u,v)+pad;
   if(along<=0||abs(across)>=d)return;
   const free=along-Math.sqrt(d*d-across*across);
   if(free<room){room=free;other=v}
  }
  // A slow column may use the last few metres of its approach buffer
  // on the crossing. The swept hull-to-hull clearance still applies.
  const crossing=c.friendly&&u.heavy&&phase===farBank&&established&&
    !occupied&&clock>phaseAt+255&&flow.spans.has(c.edgeId);
  for(const v of units)if(v.alive&&c.friendly!==v.c.friendly){
   const o=v.c;
   if(abs(o.x-c.x)>138||abs(o.z-c.z)>138)continue;
   check(v,o.x,o.z,crossing?4:c.friendly?(u.heavy?10:13):3);
   if(c.friendly&&!v.post){
    check(v,...approach(v,19),8);
    if(v.heavy||v.leave||!v.arrived){
     check(v,...approach(v,43),8);check(v,...approach(v,76),7)
    }
   }
   if(c.friendly&&v.dest?.a){
    check(v,...v.dest.b,9);check(v,...v.dest.a,9)
   }
   if(c.friendly&&v.post){
    check(v,...v.post.b,crossing?2:7);
    check(v,...v.post.a,6)
   }
  }
  return {room:max(0,room),other}
 }
 // Preserve a column's route while withdrawing. The pickup starts
 // first and stops farther back. Its leader never cuts through it.
 function yieldRoad(u,foe,force=false){
  if(!foe||u.post||u.pull||!foe.alive)return;
  // A separated pickup must catch the departing lead vehicle. Reversing
  // both would pull that vehicle back across the road it just cleared.
  const separated=u.c===pickup&&u.squad.head!==u&&u.squad.head.s-u.s>36;
  if(separated&&!(foe.leave&&foe.post&&foe.march)){
   u.clearAt=clock+2;
   return
  }
  if(!u.c.friendly&&(u.mode==='redeploy'||u.leave)&&foe.retreat)return;
  // An evacuating vehicle can be trapped in its bay by a distant
  // follower. Back only that pickup out, never its entire column.
  const leader=separated?u:u.squad?.head||u;
  const members=separated?[u]:leader.squad?.group||[leader];
  if(leader.retreat||!leader.alive||u.retreat)return;
  // A column already leaving the contact zone must keep going. Reversing
  // would back it into the very vehicle to which it is yielding.
  const c=u.c;
  const forward=traffic.ride(c.route,min(u.s+2,c.route.total),1,c.kind);
  const ahead=dist(forward,foe.c)-dist(c,foe.c);
  if((!force&&(ahead>.05||u.escapeUntil>clock)||c.friendly&&foe.mode==='redeploy'&&ahead>.35)
    &&dist(c,foe.c)<85&&u.s+1<c.route.total){
   u.clearAt=clock+1.6;return
  }
  if(u.s<2||clock-u.fenced<3){
   if(!foe.post&&clock>(foe.fenced||-10)+3&&foe.s>3&&clock>(foe.yieldSince||-10)+3)yieldRoad(foe,u,true);
   return
  }
  const r=leader.c.route;
  let j=0;
  for(let i=1;i<r.times.length&&r.times[i]<leader.s-28;i++)
   if(fork(nodes[r.seq[i]])&&r.seq[i]<realCount)j=i;
  // Allow the withdrawing column to clear a full block before resuming.
  const transit=foe.mode==='redeploy'||foe.leave||foe.mode==='park';
  const end=transit?max(1,leader.s-105):max(1,leader.s-125,j?r.times[j]-8:leader.s-83);
  for(const m of members)if(m.alive&&!m.pull&&m.c.route===r){
   m.retreat={end:max(1,min(m.s-2,end-(m===leader?0:17))),foe};
   m.retreat.end=min(m.s,m.retreat.end);
   // Leave the launch pickup outside the arch during the regrouping pause.
   // Adjust only the stopping point. backOff still checks each swept step.
   if(m.c===pickup){
    const covered=s=>{
     const q=traffic.ride(r,s,1,m.c.kind);
     return world.roof(q.x,q.z)>q.y+2.55||world.pipeCover?.(q.x,q.y+2.55,q.z)
    };
    const stop=m.retreat.end;
    if(covered(stop))for(let d=2;d<=12&&stop-d>=1;d+=2){
     if(!covered(stop-d)&&!covered(stop-d+1.6)){
      m.retreat.end=stop-d;break
     }
    }
   }
   m.blockAt=null;m.c.speed=0;m.target=null;m.watchAt=clock;m.turnAt=null;
   m.yieldSince=clock;m.avoidUntil=clock+32;m.c.disengaging=true;
   flow.release(m)
  }
  // Supply vehicles split onto a separate route at spawn. If one is
  // still directly behind the withdrawing column, back it out too.
  for(const rear of units){
   if(!rear.alive||rear.c.friendly!==c.friendly||rear.pull||rear.retreat||rear.post||rear.s<2||
      rear.c.role!=='logistics'||rear.turnAt!=null)continue;
   const o=rear.c,dx=c.x-o.x,dz=c.z-o.z;
   if(abs(dx)>32||abs(dz)>32||cos(c.yaw-o.yaw)<.72)continue;
   const gap=dx*sin(o.yaw)-dz*cos(o.yaw);
   if(gap<1||gap>31||abs(dx*cos(o.yaw)+dz*sin(o.yaw))>4.5)continue;
   rear.retreat={end:max(1,rear.s-(leader.s-end)-max(0,14-gap)),foe};
   rear.c.speed=0;rear.c.disengaging=true;rear.yieldSince=clock;
   rear.blockAt=null;rear.turnAt=null;rear.watchAt=clock;rear.avoidUntil=clock+32;
   flow.release(rear)
  }
  trace('standOff',leader,{opponent:foe.c.id,line:leader.line??leader.squad?.access.loop.line})
 }
 function backOff(u,dt){
  const c=u.c,r=c.route,ret=u.retreat;c.backing=false;
  // The head cannot use the same end point as its trailing vehicle
  // when the retreat runs out of road at the map entry.
  let stop=ret.end;
  if(u.squad?.head===u)for(const v of u.squad.group)
   if(v!==u&&v.alive&&!v.pull&&v.c.route===r&&v.s<=u.s)
    stop=max(stop,(v.retreat?.end??v.s)+10);
  const left=u.s-stop;
  if(u.squad?.head!==u&&u.squad?.head?.alive&&u.c.route===u.squad.head.c.route&&
     u.squad.head.s-u.s>=30&&u.squad.head.retreat){
    c.speed=0;c.backing=false;wake(c,dt,clock);return
  }
  if(left<.02||clock-u.yieldSince>22||!ret.foe.alive){
   u.retreat=null;c.speed=0;c.backing=false;c.disengaging=false;u.blockAt=null;u.replanAt=clock;
   u.watchAt=clock;u.progress=u.s;u.still=0;
   u.junction=1;
   u.courseAt=0;
   // At the fork wait for the other column to clear the road instead
   // of immediately turning back into the same obstruction.
   if(c.friendly&&(ret.foe.mode==='redeploy'||ret.foe.leave||ret.foe.mode==='park')&&
       ret.foe.alive&&dist(c,ret.foe.c)<155&&clock-u.yieldSince>3){
    u.waitFor=ret.foe;u.resumeAt=clock+11
   }
   if(!avoidContact(u,true)&&u===u.squad?.head&&u.heavy)divert(u,true);
   return
  }
  const ds=min(left,dt*min(8.7,c.speed+dt*6,Math.sqrt(max(1,14*left))));
  const q=traffic.ride(r,max(0,u.s-ds),1,c.kind);
  // Preserve the lane the driver actually occupied. At a wreck the
  // default sampler can be several metres to one side of that lane.
  const prev=traffic.ride(r,u.s,1,c.kind);
  let x=q.x-prev.x,z=q.z-prev.z;
  // Follow the shoulder around the clearance circle on the way back.
  // Limit lateral drift to the actual roadway and check the new point.
  const near=block(u,c.x+x,c.z+z,.1);
  if(near&&hypot(prev.x-c.x,prev.z-c.z)<3.6){
   const dx=c.x-near.c.x,dz=c.z-near.c.z,f=(x*dx+z*dz)/(dx*dx+dz*dz||1);
   const X=x-dx*f,Z=z-dz*f;
   if(hypot(X,Z)>ds*.48&&!world.hit?.(c.x+X,c.y+1,c.z+Z)){
    x=X;z=Z
   }
  }
  const d=hypot(x,z);
  const angle=turn((d>1e-7?atan2(-x,z):q.yaw)-c.yaw);
  const yaw=Steering.yaw(c,angle,dt);
  c.boosted=false;c.backing=false;
  const k=min(1,1.25*ds/(d||1));
  const obstacle=block(u,c.x+x*k,c.z+z*k,.08);
  const travel=abs(angle)>.95||obstacle?0:k;
  if(rearBlock(u,c.x+x*travel,c.z+z*travel,yaw)){
   c.speed=0;
   ret.wait=(ret.wait||0)+dt;
   // Give a crossing vehicle time to clear, then replan here instead
   // of reversing through it or claiming progress along a blocked lane.
   if(ret.wait>1.3){
    const threat=ret.foe;
    // Repeated failed reversals at one junction can lock two followers
    // tail to tail. A short physical sidestep is allowed only after
    // repeated attempts and still observes every swept clearance.
    const jam=u.reverseJam;
    if(!jam||dist(c,jam)>1.5||clock-jam.last>10)
     u.reverseJam={x:c.x,z:c.z,at:clock,last:clock};
    else jam.last=clock;
    const repeated=clock-u.reverseJam.at>24;
    if(repeated||(threat.mode==='relocate'||threat.mode==='redeploy'||threat.leave)&&clock-threat.transferAt>40){
     const side=(u.c.id%2?1:-1),step=dt*3.4;
     for(const a of [.55,-.55,.94,-.94,1.3,-1.3,1.52,-1.52]){
      const angle=c.yaw+a*side,x=c.x-step*sin(angle),z=c.z+step*cos(angle);
      if(rearBlock(u,x,z,c.yaw)||block(u,x,z,.1)||world.hit?.(x,c.y+1,z)&&!world.hit?.(c.x,c.y+1,c.z))continue;
      c.backing=true;c.s+=step;c.speed=step/dt;c.wheelTravel-=step;
      c.x=x;c.z=z;c.y=world.road(x,z,c.edgeId);
      break
     }
    }
    if(!c.backing)ret.end=u.s
   }
   wake(c,dt,clock);return
  }
  ret.wait=0;c.yaw=yaw;
  if(abs(angle)>.95){
   c.speed=0
  }else if(obstacle){
   if(!obstacle.post&&obstacle.s>4)yieldRoad(obstacle,u,true);
   c.speed=0;ret.end=u.s;u.escapeUntil=clock+3;u.clearAt=clock+3;
   u.fenced=clock
  }else{
   u.s-=ds;c.phase=u.s;c.speed=ds/dt;c.s+=ds;c.wheelTravel-=d*k;
   c.backing=d>1e-6;c.x+=x*k;c.z+=z*k;c.edgeId=q.edgeId;
   c.y=world.road(c.x,c.z,q.edgeId);u.offset=0
  }
  wake(c,dt,clock)
 }
 // At a junction, test actual geometry of the next legs. A route may
 // rejoin beyond an occupied road, but never skip a ford or a depot.
 function alternateBay(u,r,j0){
  // If the final position is still inaccessible after several passes,
  // keep this vehicle on the same line and choose a nearer free bay.
  // Leave via the next junction, without moving the route cursor.
  // The new shoulder hold can occupy an approach to a bay. Give the
  // defender an alternate destination on the same bank in that case.
  const held=units.some(v=>v.alive&&v.pull);
  // An occupied approach can also be blocked by another moving
  // column. A late defender need not wait for a parked pickup.
  const local=u.mode==='relocate';
  if(!local&&(u.mode!=='redeploy'||!held&&phase!==exitLine))return false;
  if(clock-u.transferAt<(held?60:70))return false;
  const from=r.seq[j0];
  if(from>=realCount||r.times[j0]-u.s>50||r.seq[j0]===r.seq[j0-1])return false;
  if(isHome(nodes[from])!==isHome(nodes[u.dest.node]))return false;
  let best=null,low=max(held||local?125:0,r.total-r.times[j0]);
  for(const spot of alternate[phase].flat()){
   if(spot.node===u.dest.node||delta(nodes[from].a,spot.b)>=low||!gapAt(...spot.a,false,16)||!gapAt(...spot.b,false,16)||!bayFree(spot,u))continue;
   if(units.some(v=>v!==u&&enemy(v)&&v.heavy&&
      (v.post&&delta(v.post.a,spot.a)<36||v.dest?.a&&delta(v.dest.a,spot.a)<36)))continue;
   const via=path(from,spot.node);
   if(!local&&via[0]===r.seq[j0-1])continue;
   const length=route([from,...via]).total+delta(nodes[spot.node].a,spot.b);
   if(length>=low)continue;
   low=length;best={spot,via}
  }
  if(!best)return false;
  const rebuilt=route([...r.seq.slice(0,j0+1),...best.via]);
  if(r.seq[0]===r.seq[1])connect(rebuilt,u.departed,true);
  if(local)trace('redirectBay',u,{from:u.dest.a,to:best.spot.a,line:phase});
  u.dest=best.spot;
  connect(rebuilt,u.dest,false);
  assign(u,rebuilt,u.s);u.transferAt=clock;
  return true
 }
 function avoidContact(u,forced=false){
  const c=u.c,g=u.squad;
  if(u.post||u.retreat||g&&g.head!==u||u.turnAt!=null||clock<u.courseAt)return false;
  const r=c.route;
  if(r.seq.length<3)return false;
  const moving=!c.friendly;
  const job=g||u;
  const loop=u.access?.loop;
  const j0=r.times.findIndex(t=>t>=u.s+1);
  if(j0<0||j0+1>=r.seq.length)return false;
  u.courseAt=clock+.68;
  if(forced&&alternateBay(u,r,j0))return true;
  const risks=[];
  for(const v of units){
   if(!v.alive||v.c.friendly===c.friendly||dist(v.c,c)>210)continue;
   const safe=separation(u,v)+5;
   risks.push([v.c.x,v.c.z,safe]);
   if(v.post)risks.push([...v.post.b,safe]);
   else {
    // A stationary or reversing vehicle still occupies its footprint.
    // Do not also close the exit 27 m ahead of it during evacuation.
    if(!u.leave||!v.pull&&!v.retreat&&v.c.speed>=.5)risks.push([...approach(v,27),safe]);
    if(v.mode==='redeploy')risks.push([...approach(v,68),safe])
   }
  }
  if(!risks.length)return false;
  const cache=new Map();
  function unsafe(e){
   if(cache.has(e.id))return cache.get(e.id);
   const a=e.a,b=e.b,x=b[0]-a[0],z=b[1]-a[1],l=x*x+z*z||1;
   let danger=false;
   for(const [X,Z,radius] of risks){
    const dx=X-a[0],dz=Z-a[1],q=clamp((dx*x+dz*z)/l,0,1);
    if((dx-q*x)**2+(dz-q*z)**2<radius**2){danger=true;break}
   }
   cache.set(e.id,danger);return danger
  }
  // If a waiting vehicle cuts off a withdrawal, a short detour may
  // have no viable rejoin. Try the remaining road network to the
  // original crossing, then a different crossing or a free map exit.
  if(forced&&moving&&u.heavy&&clock-u.transferAt>(u.leave?25:100)&&
     (u.leave||u.mode==='redeploy'&&u.line===0&&u.dest?.line===farBank)&&
     clock>=(u.riverPlanAt||0)){
   u.riverPlanAt=clock+6;
   // A driver who backed all the way to the start of the street can
   // turn there, rather than retrying the same blocked first leg.
   const first=u.s<=1.05&&r.seq[0]!==r.seq[1]?0:j0;
   for(let j=first;j+1<r.seq.length&&r.times[j]-u.s<90;j++){
    const from=r.seq[j];
    if(from>=realCount||!fork(nodes[from])||isHome(nodes[from])===u.leave||
       !r.ids.slice(j,j+6).some(k=>k>=0&&unsafe(p.edges[k])))continue;
    const ways=u.leave?exits.map(e=>({a:e.i})):[u.bridge,...crossings.filter(b=>b!==u.bridge)];
    let best=null,low=Infinity;
    for(const bridge of ways){
     const via=flow.path(from,bridge.a,clock,{unsafe,aware:false,limit:low});
     if(!via||!u.leave&&unsafe(p.edges[bridge.id]))continue;
     const length=route([from,...via]).total;
     if(length>=low)continue;
     low=length;best={bridge,via};
     if(!u.leave&&bridge===u.bridge)break
    }
    if(!best)break;
    const {bridge,via}=best;
    if(u.leave)via.push(outside(bridge.a));
    else via.push(bridge.b,...path(bridge.b,u.dest.node));
    const next=route([...r.seq.slice(0,j+1),...via]);
    if(r.seq[0]===r.seq[1])connect(next,u.departed,true);
    if(!u.leave){connect(next,u.dest,false);u.bridge=bridge}
    assign(u,next,u.s);u.courseAt=clock+5;
    trace('transitBypass',u,{from,bridge:bridge.id,exit:u.leave?bridge.a:null});
    return true
   }
  }
  for(let j=j0;j+1<r.seq.length&&r.times[j]-u.s<(forced?90:44);j++){
   const from=r.seq[j],id=r.ids[j];
   if(id<0||from>=realCount||!fork(nodes[from])||flow.spans.has(id))continue;
   if(!forced&&!r.ids.slice(j,j+2).some(k=>k>=0&&unsafe(p.edges[k])))continue;
   const goal=job.arrived||u.leave||moving&&u.heavy?r.total:job.entryAt;
   const allowed=loop&&job.arrived&&!u.leave?logistics.allowed(c.friendly,u.line):null;
   let last=j;
   while(last+1<r.seq.length&&last<j+8&&r.times[last+1]<=goal+.01&&
     r.ids[last]>=0&&!flow.spans.has(r.ids[last])&&r.seq[last]!==r.seq[last+1]){
    last++;
    if(loop&&job.arrived&&(r.seq[last]===loop.supply||r.seq[last]===loop.depot))break
   }
   for(let k=last;k>j;k--){
    const to=r.seq[k];
    if(to===from||to>=realCount)continue;
    const via=flow.path(from,to,clock,{avoid:id,previous:r.seq[j-1],allowed,aware:c.friendly,
     exclude:frontNodes[phase],limit:r.times[k]-r.times[j]+420,unsafe});
    if(!via||via.at(-2)===r.seq[k+1])continue;
    const final=r.seq.at(-1),anchor=r.times[k];
    if(moving&&u.heavy){
     // connect() stores two different endpoints at the same street id.
     const rebuilt=route(r.seq.slice(0,j+1).concat(via,r.seq.slice(k+1)));
     if(r.seq[0]===r.seq[1])connect(rebuilt,u.departed,true);
     if(u.dest&&final===r.seq.at(-2))connect(rebuilt,u.dest,false);
     assign(u,rebuilt,u.s)
    }else{
     link(u,j,[...via,...r.seq.slice(k+1)]);
     if(!job.arrived&&job.entryAt>=anchor-.01)job.entryAt+=u.c.route.total-r.total
    }
    u.courseAt=clock+5;u.replanAt=clock+5;
    trace(c.friendly&&u.heavy&&via.length>1?'flank':'bypass',u,{via,from,to,avoid:id});
    return true
   }
   break
  }
  return false
 }
 // A real sighting down the street is distinct from a projected traffic
 // conflict. Never park on a crossing, inside a portal or under a pipe.
 function openVerge(q){
  const e=p.edges[q.edgeId];
  return !(e?.site&&e.i===3)&&!flow.spans.has(q.edgeId)&&abs(q.y-world.floor(q.x,q.z))<.68&&
   !(world.roof(q.x,q.z)>q.y+2.55||world.pipeCover?.(q.x,q.y+2.55,q.z))
 }
 // Leave the two entry slots clear for the next pair. A parked truck
 // must never require the very escort whose spawn it is blocking.
 function reverseRoom(u){
  return max(0,u.s-(u.c.route.seq[0]===u.c.entry?33:1))
 }
 function contactAhead(u){
  const c=u.c;
  if(u.s<6||clock<u.observeAt||u.turnAt!=null&&u.turnAt-u.s<1)return;
  u.observeAt=clock+.18+.027*(c.id%5);
  if(u.cleared&&(!u.cleared.alive||dist(u.cleared.c,c)>110))u.cleared=null;
  const X=sin(c.yaw),Z=-cos(c.yaw);
  let nearest=85,foe;
  for(const v of units){
   if(!enemy(v)||v===u.cleared||v.mode==='hidden')continue;
   const x=v.c.x-c.x,z=v.c.z-c.z,front=x*X+z*Z;
   if(front<10||front>=nearest||abs(z*X-x*Z)>15)continue;
   const d=hypot(x,z);
   if(d<nearest&&visible(c,v.c,d)){foe=v;nearest=d}
  }
  if(!foe||reverseRoom(u)<5||!openVerge(c))return;
  // The truck gives more ground to moving traffic. Keep bridge ramps
  // open, since there is nowhere for an escort to pass on a span.
  if(crossings.some(b=>min(delta(nodes[b.a].a,[c.x,c.z]),delta(nodes[b.b].a,[c.x,c.z]))<50))return;
  const i=p.edges[c.edgeId]?.i??2;
  const width=max(2.6,roadHalf[i]-lane[i]+.5);
  const ahead=new Set();
  for(const v of units)if(v.alive&&v.heavy&&v.c.friendly){
   const x=v.c.x-c.x,z=v.c.z-c.z,along=x*X+z*Z;
   if(along>2)ahead.add(v)
  }
  u.pull={X,Z,x:c.x,y:c.y,z:c.z,foe,ahead,since:clock,left:vergeRoom(u,foe.post?18:48),width};
  escortRequested=true;
  u.waitFor=null;u.blockAt=null;c.speed=0;c.disengaging=true;
  u.pass=0;flow.release(u);c.action='pullOver';
  trace('pullOver',u,{opponent:foe.c.id})
 }
 // Require a new forward crossing of the original road, in the same
 // direction and on the same level. A timer or a kill cannot release it.
 function escortPassed(h){
  for(const v of units){
   if(!v.alive||!v.heavy||!v.c.friendly)continue;
   const c=v.c,x=c.x-h.x,z=c.z-h.z,along=x*h.X+z*h.Z;
   if(along<6||h.ahead.has(v)){
    if(along<1)h.ahead.delete(v);
    continue
   }
   if(along>10||c.backing||c.speed<.5||abs(c.y-h.y)>2.8||abs(z*h.X-x*h.Z)>5||
      sin(c.yaw)*h.X-cos(c.yaw)*h.Z<.78)continue;
   return v
  }
 }
 // Send an available patrol down the occupied street, then rejoin its
 // previous circuit. The detour itself never releases the waiting driver.
 function requestPass(u,h){
  h.check=clock+7;
  const r=u.c.route;
  const j=r.times.findIndex(t=>t>u.s);
  if(j<1||r.seq[j]>=realCount||r.seq[j-1]>=realCount)return;
  const from=r.seq[j-1],to=r.seq[j];
  if(from===to||flow.spans.has(r.ids[j-1]))return;
  // A pickup left behind near the start of the previous line can also
  // be covered by an incoming reserve, before it takes its own crossing.
  const reserve=u.c===pickup&&clock-h.since>80;
  const available=units.filter(v=>v.alive&&v.heavy&&v.c.friendly&&(v.squad.arrived||reserve)&&
   v.squad.head===v&&!v.retreat&&!v.target&&v.turnAt==null&&!(v.taskUntil>clock)&&
   friendlySide(v.c.x,v.c.z)===isHome(nodes[from]));
  available.sort((a,b)=>dist(a.c,u.c)-dist(b.c,u.c));
  for(const v of available){
   const q=v.c.route,k=q.times.findIndex(t=>t>v.s+5);
   if(k<1||q.seq[k]>=realCount)continue;
   const node=q.seq[k],via=flow.path(node,from,clock,{limit:430});
   if(!via)continue;
   const back=flow.path(to,node,clock,{limit:490});
   if(!back)continue;
   if(!v.squad.arrived&&q.times[k]>v.squad.entryAt)continue;
   link(v,k,[...via,to,...back,...q.seq.slice(k+1)]);
   if(!v.squad.arrived)v.squad.entryAt+=v.c.route.total-q.total;
   h.check=v.taskUntil=clock+55;
   trace('coverRoad',v,{waiting:u.c.id});
   return
  }
 }
 // A second waiting truck or a stalled withdrawal must not force a
 // stop across the exit of a junction. Back off physically to leave the
 // mouth of the junction free, retaining the escort requirement.
 function vergeRoom(u,distance){
  const r=u.c.route,room=reverseRoom(u);
  let stop=u.s-min(distance,room);
  for(let i=r.times.length-1;i>=0;i--){
   if(r.times[i]>u.s||r.times[i]-stop< -10)continue;
   if(r.times[i]-stop<=10&&fork(nodes[r.seq[i]]))stop=r.times[i]-10
  }
  // Do not nose up to a second vehicle on the same shoulder. Allocate
  // a separate pull-out before committing to the bend or the junction.
  const held=units.filter(v=>v!==u&&v.alive&&v.pull&&dist(v.c,u.c)<distance+42);
  if(held.length){
   const initial=max(u.s-room,stop);
   const available=s=>{
    const q=traffic.ride(r,s,1,u.c.kind);
    return openVerge(q)&&held.every(v=>dist(q,v.c)>16)&&
     r.times.every((time,k)=>abs(time-s)>9||!fork(nodes[r.seq[k]]))
   };
   for(let s=initial;s<=u.s-5;s+=3)if(available(s))return u.s-s;
   for(let s=initial-3;s>=max(u.s-room,initial-30);s-=3)if(available(s))return u.s-s
  }
  return min(u.s-stop,room)
 }
 function makeRoom(u){
  const h=u.pull;
  if(!h?.parked||reverseRoom(u)<5||clock<h.nextMove)return;
  h.left=vergeRoom(u,38);h.parked=false;h.blocked=0;h.speed=0;
  h.nextMove=clock+9;u.c.action='pullOver'
 }
 function takeVerge(u,dt){
  const c=u.c,h=u.pull;
  c.speed=0;c.boosted=false;c.backing=false;
  u.watchAt=clock;u.watchS=c.s;
  if(!h.passed)h.passed=escortPassed(h);
  if(!h.parked){
   // Ease the rear axle towards the right shoulder and straighten up.
   const ds=min(h.left,dt*min(7.5,(h.speed||0)+dt*5,Math.sqrt(max(1,11*h.left))));
   const q=traffic.ride(c.route,u.s-ds,1,c.kind),prev=traffic.ride(c.route,u.s,1,c.kind);
   const shift=h.left>14?0:clamp(h.width-u.offset,0,ds*.34);
   let moved=false;
   for(const side of [shift,0]){
    const x=q.x-prev.x+cos(q.yaw)*side,z=q.z-prev.z+sin(q.yaw)*side,d=hypot(x,z);
    if(d<1e-7)continue;
    const k=min(1,ds*1.24/d),X=c.x+x*k,Z=c.z+z*k,Y=world.road(X,Z,q.edgeId);
    const delta=turn(atan2(-x,z)-c.yaw),yaw=Steering.yaw(c,delta,dt);
    if(abs(delta)>1.25){
     if(!rearBlock(u,c.x,c.z,yaw)){c.yaw=yaw;h.blocked=0}
     break
    }
    if(block(u,X,Z,.1)||rearBlock(u,X,Z,yaw)||
       !openVerge({x:X,y:Y,z:Z,edgeId:q.edgeId})||world.hit?.(X,Y+1,Z))continue;
    c.x=X;c.z=Z;c.y=Y;c.yaw=yaw;c.edgeId=q.edgeId;
    c.s+=ds;u.s-=ds;c.phase=u.s;c.wheelTravel-=d*k;
    c.speed=h.speed=ds/dt;c.backing=true;u.offset+=side*k;
    h.left-=ds;h.blocked=0;moved=true;break
   }
   if(!moved)h.blocked=(h.blocked||0)+dt;
   if(h.left<.001||h.blocked>1.3){
    h.parked=true;c.action='verge';u.still=4;h.check=clock+9;
    // The reversing driver can finish on the previous street at a bend.
    const lanePose=traffic.ride(c.route,u.s,1,c.kind);
    h.x=c.x;h.z=c.z;h.y=c.y;h.X=sin(lanePose.yaw);h.Z=-cos(lanePose.yaw);
    h.ahead.clear();
    for(const v of units)if(v.alive&&v.c.friendly&&v.heavy&&
       (v.c.x-c.x)*h.X+(v.c.z-c.z)*h.Z>=6)h.ahead.add(v);
    trace('verge',u,{opponent:h.foe.c.id})
   }
  }else{
   u.still=4;
   const guard=h.passed;
   if(!guard&&clock>h.check)requestPass(u,h);
   if(guard){
    u.pull=null;u.cleared=h.foe;c.disengaging=false;c.action=u.mode;
    u.still=0;u.progress=u.s;u.junction=1;u.replanAt=clock;u.courseAt=0;
    trace('resume',u,{by:guard.c.id})
   }
  }
  wake(c,dt,clock)
 }
 // Screen a three-point turn on both sides of the junction. The body,
 // not just the centre, has to fit. Recheck live traffic on every tick.
 function shuntClear(u,q){
  const c=u.c,y=world.road(q.x,q.z,c.edgeId);
  if(abs(y-c.y)>1||block(u,q.x,q.z,1)||rearBlock(u,q.x,q.z,q.yaw))return false;
  const S=sin(q.yaw),C=cos(q.yaw);
  for(const w of traffic.wrecks||[]){
   if(w.kind===null||abs(w.y-y)>3)continue;
   const size=traffic.vehicleSize[w.kind];
   if(size&&hypot(q.x-w.x,q.z-w.z)<u.radius+hypot(size[0],size[2])*.5+.2)return false
  }
  for(const l of [-u.halfLength,0,u.halfLength]){
   for(const a of [-u.halfWidth,0,u.halfWidth]){
    const x=q.x+S*l+C*a,z=q.z-C*l+S*a;
    if(min(x,z,p.size-x,p.size-z)<0||world.hit?.(x,y+.83,z)||world.hit?.(x,y+1.78,z))return false
   }
  }
  return true
 }
 function beginShunt(u,delta){
  if(Steering.tracks(u.c.kind)||abs(delta)<2.35||flow.spans.has(u.c.edgeId))return;
  for(const angle of [delta,delta-Math.sign(delta)*PI*2]){
   if(abs(angle)>PI+.39)continue;
   const steps=Steering.shuffle(u.c,angle);
   let clear=true;
   for(const part of steps){
    for(let i=1;i<=9;i++)if(!shuntClear(u,Steering.pose(part,i/9*part.arc))){clear=false;break}
    if(!clear)break
   }
   if(clear){
    u.shunt={steps,index:0,at:0,rate:0,wait:0};
    trace('threePoint',u);
    return
   }
  }
 }
 function maneuver(u,dt){
  const c=u.c,h=u.shunt,part=h.steps[h.index];
  c.boosted=false;c.slip=0;c.disengaging=true;c.backing=false;
  c.preSteer=part.gear*part.sign*.55;
  u.watchAt=clock;
  const da=Steering.sweep(part.arc-h.at,h.rate,dt,part.gear<0?.93:1.13,3.8);
  const next=Steering.pose(part,h.at+da);
  if(rearBlock(u,next.x,next.z,next.yaw)||block(u,next.x,next.z,.15)){
   h.rate=c.speed=0;
   // Traffic can enter after the initial survey. Release the manoeuvre
   // without teleporting the car or reserving the junction indefinitely.
   if((h.wait+=dt)>1.35){u.shunt=null;u.turnAt=null;c.disengaging=false}
  }else{
   h.wait=0;h.at+=da;h.rate=da/dt;
   const ds=abs(part.r)*da;
   Object.assign(c,next);
   c.y=world.road(c.x,c.z,c.edgeId);c.speed=ds/dt;
   c.wheelTravel+=part.gear*ds;c.s+=ds;c.backing=part.gear<0;
   if(h.at>=part.arc-1e-8){
    h.index++;h.at=h.rate=c.speed=0;
    if(h.index===h.steps.length){u.shunt=null;u.turnAt=null;c.disengaging=false}
   }
  }
  wake(c,dt,clock);c.preSteer=null
 }
 function drive(u,dt){
  if(u.shunt){
   if(u.turnAt!=null&&!u.retreat&&!u.pull)return maneuver(u,dt);
   u.shunt=null
  }
  if(u.c.friendly&&!u.heavy&&!u.retreat){
   if(!u.pull)contactAhead(u);
   if(u.pull){takeVerge(u,dt);return}
  }
  if(u.retreat){backOff(u,dt);return}
  u.c.backing=false;u.c.disengaging=false;
  const c=u.c;
  if(u.waitFor){
   const v=u.waitFor;
   if(clock<u.resumeAt&&v.alive&&(v.mode==='redeploy'||v.leave||v.mode==='park')&&
      dist(c,v.c)<155&&dist(c,v.c)>72){
    c.speed=0;c.boosted=false;wake(c,dt,clock);return
   }
   u.waitFor=null
  }
  if(c.role==='logistics')delivery(u);
  else if(c.friendly){
   if(!u.joined&&(delta([c.x,c.z],nodes[u.origin].a)<13||u.squad.arrived||
      c.s>arms[c.entry][0].d))u.joined=true;
   alliedRoute(u)
  }
  const aim=c.friendly&&u.heavy&&respond(u,dt),evade=clock<u.boost;
  // Count movement in odometer space: changing a route must not reset a
  // jam. A turret stop, a planned U-turn and a moving pivot are commands.
  if(c.s-u.watchS>1.3||aim||u.turnAt!=null&&u.turnAt-u.s<.02){
   u.watchS=c.s;u.watchAt=clock
  }
  const stalled=clock-u.watchAt;
  const reconsider=clock<u.avoidUntil&&(c.friendly&&!u.target||u.mode==='redeploy');
  if(!aim&&(stalled>3||reconsider)&&clock>=(u.courseAt||0))avoidContact(u,stalled>3);
  if(!aim&&c!==pickup&&clock>=u.replanAt)
   divert(u,stalled>3);
  const route=c.route,roadClass=p.edges[c.edgeId]?.i??2;
  const span=flow.spans.has(c.edgeId);
  const m=motion(c,dt,clock,drone,{s:u.s,roadClass,free:route.total-u.s,
   width:span?0:max(0,roadHalf[roadClass]-lane[roadClass]-u.halfWidth+1.15),
   site:!!p.edges[c.edgeId]?.site,evade:!c.friendly&&!u.post&&!span&&u.turnAt==null,
   canTurn:u.mode==='patrol'&&u.arrived&&u.turnAt==null});
  c.pulse=m.pulse;c.pursuit=m.pursuit;c.slip=m.slip;
  if(m.pivot&&c.speed<.001){
   const yaw=turn(c.yaw+m.pivotDelta);
   if(!rearBlock(u,c.x,c.z,yaw))c.yaw=yaw;
   else u.turnAt=null;
   c.speed=0;wake(c,dt,clock);return
  }
  if(m.turn)u.reverseLoop=true;
  let speed=m.speed;
  if(clock<u.unloading)speed=min(speed,3.8);
  const contact=u.contact;
  if(contact){
   if(!contact.alive||contact.target!==u||!contact.post||contact.mode!=='out'&&contact.mode!=='fire')u.contact=null;
   else if(!span&&visible(c,contact.c,dist(c,contact.c)))speed=min(speed,2.4)
  }
  if(evade)speed=max(speed,8.4);
  let stop=route.total,lead=null;
  if(c.friendly&&u.squad){
   const g=u.squad;
   for(const v of g.group)if(v!==u&&v.alive&&v.c.route===route&&v.tail<u.tail)lead=v;
   if(lead){
    // Stay on the leader's trail. At contact, soft vehicles wait a
    // street behind and rejoin once the head has cleared the next fork.
    const gap=lead.s-u.s,head=g.head;
    const engaged=head?.target||head?.boost>clock||head?.threat?.alive;
    const behind=engaged?30:14;
    if(engaged&&gap<behind)speed=min(speed,max(0,lead.c.speed*.5));
    stop=min(stop,max(u.s,lead.s-10));
    speed=min(speed+max(0,gap-16)*.36,max(0,lead.c.speed+(gap-behind)*.72),11.6)
   }
  }
  if(u.turnAt!=null){
   if(u.s>=u.turnAt-.01){
    const j=route.times.indexOf(u.turnAt);
    if(j>=0&&j+1<route.points.length){
     const delta=turn(angle(route.points[j],route.points[j+1])-c.yaw);
     if(abs(delta)>.035){
      if(u.surveyedAt!==u.turnAt){
       u.surveyedAt=u.turnAt;beginShunt(u,delta);
       if(u.shunt)return maneuver(u,dt)
      }
      const yaw=Steering.yaw(c,delta,dt,1.64);
      if(!rearBlock(u,c.x,c.z,yaw))c.yaw=yaw;
      else u.turnAt=null;
      c.speed=0;wake(c,dt,clock);return
     }
    }
    u.turnAt=null;u.surveyedAt=null
   }else stop=min(stop,u.turnAt)
  }
  const ahead=stop-u.s;
  const permit=flow.gate(u,clock);
  let room=min(ahead,permit);
  const laneWidth=lane[roadClass],margin=roadHalf[roadClass]-laneWidth-u.halfWidth;
  const onSpan=c.y>world.floor(c.x,c.z)+.68;
  const right=max(0,margin+(onSpan?0:.62));
  const sx=sin(c.yaw),sz=-cos(c.yaw);
  let shoulder=m.offset;
  let nearest=30,pass=null,oncoming=false,meet=0;
  while(u.junction<route.times.length&&u.s>route.times[u.junction]+20)u.junction++;
  for(const v of units){
   if(v===u||!v.alive||v.c.friendly!==c.friendly||v===lead||!v.pull&&u.squad&&u.squad===v.squad)continue;
   const o=v.c,x=o.x-c.x,z=o.z-c.z;
   if(abs(x)>32||abs(z)>32||abs(o.y-c.y)>3.4)continue;
   const along=x*sx+z*sz,across=-x*sz+z*sx;
   if(along< -10||along>31||abs(across)>22)continue;
   const heading=cos(c.yaw-o.yaw),lateral=sin(o.yaw-c.yaw);
   const length=u.halfLength+v.halfLength,width=u.halfWidth+v.halfWidth;
   const parked=v.pull||v.post&&v.mode!=='out'||v.still>3&&v.c.speed<.6;
   // Maintain clearance until both tails have passed. On minor roads
   // use the verge, but stay within the deck on elevated segments.
   if(!parked&&heading<-.65&&abs(across)<width+3.4&&along> -length-1&&along<26){
    oncoming=true;
    meet=max(meet,min(right+(onSpan?0:1.55),width*.5+.68-laneWidth));
   }
   if(along<0)continue;
   if(u.release===v&&(u.s>=u.releaseEnd||v.still<1))u.release=null;
   if(!parked&&v.still>2&&o.route!==route&&c.id<o.id&&(u.still>2||u.release===v)){
    if(u.release!==v){u.release=v;u.releaseEnd=u.s+9}
    if(heading<.68||along<length)continue
   }
   if(parked||v.still>4&&u.release===v){
    // Project the waiting vehicle onto our lane, including the bend
    // ahead. Keep the chosen side until the rear axle clears it.
    if(along>=nearest||along>ahead+length||abs(across)>8)continue;
    const at=min(stop,u.s+along),q=traffic.ride(route,at,1,c.kind);
    const dx=o.x-q.x,dz=o.z-q.z;
    const side=dx*cos(q.yaw)+dz*sin(q.yaw);
    const front=at-u.s+dx*sin(q.yaw)-dz*cos(q.yaw);
    const span=u.halfWidth+v.halfWidth*abs(cos(o.yaw-q.yaw))+v.halfLength*abs(sin(o.yaw-q.yaw));
    if(front<0||abs(side)>span+.66)continue;
    const left=side-span-.55,outer=side+span+.55;
    pass=side< -1.2&&outer<=right+.75?outer:left;
    nearest=front;continue
   }
   // Merging turns: the roads can appear parallel or opposed until
   // just before they meet. Reserve the shared node before either turn.
   if(o.route!==route&&(o.edgeId!==c.edgeId||c.edgeId<0)){
    const r=o.route;
    let yieldAt=Infinity;
    for(let i=u.junction;i<route.times.length&&route.times[i]-u.s<24;i++){
     const a=route.times[i]-u.s;
     if(a<u.halfLength+1||a>ahead+u.halfLength)continue;
     for(let j=v.junction;j<r.times.length&&r.times[j]-v.s<24;j++){
      const b=r.times[j]-v.s;
      if(b< -20||b>a+.55||abs(a-b)<=.55&&c.id<o.id)continue;
      if(route.points[i]!==r.points[j]&&hypot(route.points[i][0]-r.points[j][0],route.points[i][1]-r.points[j][1])>2)continue;
      if(route.ids[i]>=0&&route.ids[i]===r.ids[j-1]&&route.ids[i-1]===r.ids[j])continue;
      if(b>6&&b/max(1,o.speed)>a/max(c.speed,1)+2.4)continue;
      // A fork can have two overlapping entrances for several metres.
      // Keep the outside car clear of both legs of a shallow turn.
      const here=route.points[i],from=route.points[i-1];
      let clearance=length+2;
      for(const leg of [r.points[j-1],r.points[j+1]]){
       if(!leg||leg===from)continue;
       const x=here[0]-from[0],z=here[1]-from[1],X=here[0]-leg[0],Z=here[1]-leg[1];
       if(x*X+z*Z<=0)continue;
       const sine=abs(x*Z-z*X)/max(.1,hypot(x,z)*hypot(X,Z));
       clearance=max(clearance,min(20,u.halfLength+(width+1.6)/max(.15,sine)))
      }
      if(b>=-clearance)yieldAt=min(yieldAt,a-clearance)
     }
    }
    if(yieldAt<Infinity){room=min(room,max(0,yieldAt));continue}
   }
   if(abs(across)>10)continue;
   if(heading<-.65)continue;
   if(heading<.68){
    // Compare distances to the common crossing, giving identical
    // priority in both cars even when one has already braked.
    const other=-across/lateral,line=along+other*heading;
    if(other<-v.halfLength-u.halfWidth||line<0||line>30||other>30)continue;
    if(other>line+.6||abs(other-line)<=.6&&c.id<o.id)continue;
    if(other>v.halfLength+2&&other/max(1,o.speed)>line/max(1,c.speed)+2.5)continue;
    room=min(room,max(0,line-u.halfLength-v.halfWidth-1));continue
   }
   if(abs(across)>width+.5||along<.4||o.route===route&&v.s<=u.s)continue;
   const gap=along-length-.65;
   speed=min(speed,max(0,o.speed*heading+(gap-2)*.82));
   room=min(room,max(0,gap-.45))
  }
  if(oncoming)shoulder=max(shoulder,meet);
  if(pass!=null&&(u.pass<=u.s||nearest>=7&&nearest<17&&u.pass-u.s<12)){
   const extra=onSpan?0:1.55;
   u.bypass=clamp(pass,-2*laneWidth-right-extra,right+extra);
   u.pass=u.s+nearest+8.5
  }
  if(oncoming&&pass!=null&&u.s<u.pass&&u.bypass<0&&abs(u.offset)<.9&&nearest>8&&u.still<1.6){
   u.pass=u.s;room=min(room,max(0,nearest-10))
  }
  if(u.s<u.pass){
   shoulder=u.bypass;
   speed=min(speed,4.2)
  }
  if(c===pickup&&permit===Infinity&&(world.roof(c.x,c.z)>c.y+2.55||world.pipeCover?.(c.x,c.y+2.55,c.z))){
   speed=max(speed,6.6);
   room=max(room,min(1,route.total-u.s,lead?max(0,lead.s-u.s-8.5):1))
  }
  if(stalled>3&&(room<1||speed<.3)&&!lead&&!aim&&permit===Infinity){
   // A turn that has been blocked for several seconds may be cleared
   // at walking pace. Yield to moving traffic before taking the verge.
   const moving=units.some(v=>v.alive&&v!==u&&v.c.speed>1.3&&dist(v.c,c)<10);
   if((!moving||stalled>4.5)&&route.total-u.s>.001){
    speed=1.6;room=min(1,ahead);shoulder=max(shoulder,right)
   }
  }
  // Do not admit a fresh wave onto a bridge while a withdrawal is
  // still using that crossing or its ramp on the incoming lane.
  if(c.friendly&&phase===farBank&&!established){
   for(let j=0;j<route.ids.length;j++){
    if(!flow.spans.has(route.ids[j])||route.times[j]<u.s)continue;
    const free=route.times[j]-u.s-100;
    if(free>35)break;
    const id=route.ids[j];
    const other=units.find(v=>enemy(v)&&v.heavy&&v.bridge?.id===id&&v.line===0);
    // A unit already on the ramp ahead of the withdrawing vehicle
    // must clear it first. Backing into that vehicle would seal the ford.
    if(other&&clock>phaseAt+260&&free<1&&dist(other.c,c)<130){
     const ramp=route.points[j];
     const first=delta(ramp,[c.x,c.z])+25<delta(ramp,[other.c.x,other.c.z]);
     if(first||clock<u.committedUntil){u.committedUntil=clock+4;break}
    }
    if(other){
     room=min(room,max(0,free));
     if(free<1&&stalled>4){
      if(dist(other.c,c)>130||stalled>12&&(clock>phaseAt+260||escortRequested))yieldRoad(u,other);
      if(u.retreat)return
     }
    }
    break
   }
  }
  const limit=standOff(u);
  if(limit.other&&limit.room<24){
   room=min(room,limit.room);
   if(limit.room<2.5&&!aim){
    u.blockAt??=clock;
    const foe=limit.other;
    if(c.friendly){
     const engaged=u.heavy&&foe.post&&foe.mode!=='hidden';
     if(clock-u.blockAt>(engaged?5:u.heavy?2.8:1.6)){
      yieldRoad(u,foe);if(u.retreat)return
     }
    }else if(foe.pull){
     if(clock-u.blockAt>1)makeRoom(foe);
     if(clock-u.blockAt>4&&u.s>5)yieldRoad(u,foe,true);
     if(u.retreat)return
    }else if(clock-u.blockAt>.65){
     if(clock-u.blockAt>4&&u.s>5){
      yieldRoad(u,foe,true);if(u.retreat)return
     }else yieldRoad(foe,u)
    }
   }else u.blockAt=null
  }else u.blockAt=null;
  if((clock<u.clearAt||clock<u.escapeUntil)&&!aim){
   speed=max(7,speed);room=max(min(ahead,1),room)
  }
  if(aim||m.pivot)speed=0;
  const braking=aim?max(m.brake,10):m.brake;
  speed=min(speed,Math.sqrt(max(0,room*2*braking)));
  const start=u.s,oldYaw=c.yaw;
  const dv=clamp(speed-c.speed,-dt*braking,dt*(evade?max(4.8,m.accel):m.accel));
  const ds=min(max(0,(c.speed+dv)*dt),room);
  // Measure progress over a car length fraction. A single frame of
  // creeping must not reset priority and restart a deadlock.
  if(u.s-u.progress>1.6){u.progress=u.s;u.still=0}
  else u.still+=dt;
  u.parked=ahead<.15;
  if(ds>1e-6){
   const q=traffic.ride(route,start+ds,1,c.kind);
   const X=cos(q.yaw),Z=sin(q.yaw);
   const rate=min(u.s<u.pass ? .49 : .32,2.6/max(1,c.speed));
   const adjust=ds*rate;
   let offset=u.offset+clamp(shoulder-u.offset,-adjust,adjust);
   if(abs(offset)>.05&&world.hit?.(q.x+X*offset,q.y+1,q.z+Z*offset)&&!world.hit(q.x,q.y+1,q.z))
    offset=u.offset-clamp(u.offset,-adjust,adjust);
   q.x+=X*offset;q.z+=Z*offset;
   // When a wreck is newly added the shared road sampler may switch
   // the whole detour. Blend into it within the current wheel travel.
   const dx=q.x-c.x,dz=q.z-c.z;
   const k=min(1,min(1.29*ds,max(16.85,c.speed)*dt)/(hypot(dx,dz)||1));
   q.x=c.x+dx*k;q.z=c.z+dz*k;
   if(hypot(dx,dz)>1.8&&block(u,q.x,q.z,.1)){
    const prev=traffic.ride(route,start,1,c.kind);
    const fwd=traffic.ride(route,start+ds,1,c.kind);
    const X=fwd.x-prev.x,Z=fwd.z-prev.z,h=min(1,ds*1.24/(hypot(X,Z)||1));
    if(!block(u,c.x+X*h,c.z+Z*h,.1)){
     q.x=c.x+X*h;q.z=c.z+Z*h;u.clearAt=clock+1
    }
   }
   const clearing=clock<u.clearAt||clock<u.escapeUntil;
   let blocker=block(u,q.x,q.z,c.friendly?(clearing ? .08 : 3):1.9);
   // A bend can put the old lane inside our clearance circle while
   // the street continues away from it. Follow the tangent for the
   // first few metres, without ever relaxing the hard body clearance.
   if(blocker&&stalled>1.5&&hypot(dx,dz)<3.6){
    const a=c.x-blocker.c.x,b=c.z-blocker.c.z;
    const h=min(0,((q.x-c.x)*a+(q.z-c.z)*b)/(a*a+b*b||1));
    const x=q.x-a*h,z=q.z-b*h;
    if(hypot(x-c.x,z-c.z)>.55*ds&&!block(u,x,z,.08)&&
       (!world.hit?.(x,c.y+1,z)||world.hit?.(c.x,c.y+1,c.z))){
     q.x=x;q.z=z;blocker=null
    }
   }
   if(blocker){
    c.speed=0;c.boosted=false;
    if(c.friendly){
     u.clearAt=0;u.escapeUntil=0;
     yieldRoad(u,blocker,true)
    }else{
     if(blocker.pull)makeRoom(blocker);
     if(stalled>3&&u.s>5)yieldRoad(u,blocker,true);
     else yieldRoad(blocker,u)
    }
    wake(c,dt,clock);return
   }
   q.y=world.road(q.x,q.z,q.edgeId);
   const tangent=atan2(q.x-c.x,c.z-q.z);
   const yaw=q.yaw+clamp(turn(tangent-q.yaw),-.48,.48)*.7+m.slip;
   const delta=turn(yaw-oldYaw);
   // The road after a reverse or a bay exit may lead back past the
   // vehicle. Align before taking speed instead of sliding tail first.
   if(abs(delta)>1.24&&u.mode==='relocate'&&u.turnAt==null&&!m.pivot&&!span&&!clearing){
    const facing=Steering.yaw(c,abs(delta)>3.10&&c.yawRate?Math.sign(c.yawRate)*abs(delta):delta,dt);
    if(!rearBlock(u,c.x,c.z,facing)){
     c.yaw=facing;c.speed=0;c.boosted=false;wake(c,dt,clock);return
    }
   }
   // Wheelbase and load limit curvature. Acceleration changes the
   // available grip but never overrides the swept clearance check.
   const lock=Steering.tracks(c.kind)?.39:c.kind>=3?.29:.335;
   q.yaw=Steering.yaw(c,delta,dt,min(1.72,ds/dt*lock));
   const peer=rearBlock(u,q.x,q.z,q.yaw);
   if(peer&&!skirt(u,peer,q,ds,dt)){
    c.speed=0;c.boosted=false;wake(c,dt,clock);return
   }
   c.wheelTravel+=dist(q,c);
   u.offset=offset;u.s=start+ds;
   Object.assign(c,q,{speed:ds/dt,s:c.s+ds,phase:u.s,backing:false,boosted:evade||m.boosted});

  }else{c.speed=0;c.boosted=false}
  wake(c,dt,clock);
  if(u.s<route.total-.001)return;
  if(u.leave){
   // Only the small road roster is needed for the closing observer shot.
   departures.push({kind:c.kind,gate:route.seq.at(-2),jam:c.jam});
   trace('gone',u);kill(c,true);return
  }
  if(u.mode==='redeploy'||u.mode==='relocate'){flow.release(u);cover(u,u.dest);return}
 }

 start();
 function step(dt,cam,flying=true){
  if(!Number.isFinite(dt)||dt<0||phase===complete||failed)return;
  if(cam)listener=cam;
  drone=flying&&cam?.kind==null?cam:null;
  for(const u of units)if(u.alive&&!active(u.c))kill(u.c,true);
  advance();
  // A final FPV hit can end the assault before the next motion tick.
  // Never carry the previous frame's reverse animation into the credits.
  if(phase===complete||failed){
   for(const u of units)if(u.alive){u.c.speed=0;u.c.backing=false}
   return
  }
  while(dt>1e-8&&phase!==complete&&!failed){
   let h=min(dt,.08);
   if(nextGroup>clock+1e-7)h=min(h,nextGroup-clock);
   if(pending.length&&pending[0].at>clock+1e-7)h=min(h,pending[0].at-clock);
   dt-=h;clock+=h;
   for(const u of units)if(u.alive)u.c.flare+=h;
   flow.update(clock);resolve(h);reinforcement();
   for(const u of units)if(u.alive){
    u.c.age=clock;
    const {x,z,yaw}=u.c;
    if(u.post)ambush(u,h);else drive(u,h);
    if(u.alive&&u.heavy){
     u.c.pan=turn(u.c.pan+yaw-u.c.yaw);
     turret(u,h)
    }
    if(u.alive)crossingSignal(u,x,z)
   }
   advance()
  }
 }

 function draw(items,lights,fleet,cam){
  listener=cam;
  drawSignals(items,cam,signals);
  drawShells(items,lights,cam,shells)
 }
 return {step,cars,draw,kill,bank,endingSignals,friendlySide,pickup,secureBank,escapeRoad,entries:entries.map(n=>n.i),posts,circuits,get secured(){return occupied},get failed(){return failed},get phase(){return phase},get done(){return phase===complete}}
}
G.AssaultRoads={create,side,ricochet,crossingSites,signalAt,drawSignals,drawShells,burstInterval};
})(globalThis);
