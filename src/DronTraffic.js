(function(G){
'use strict';
if(!G.DronSteering&&typeof require==='function')require('./DronSteering');
// Roads use map metres. Route clocks always use simulated seconds, never wall time.
const MIN_HAUL=200,TAU=2*Math.PI;
// The full truck, including its front corners, stays outside 80 m.
// Allow for its 4.45 m half-diagonal, the lane and curved junctions.
// A loaded truck can also move 7.1 m laterally to clear a wreck.
const START_RADIUS=80,STREET_MARGIN=START_RADIUS+7.25,HAUL_MARGIN=START_RADIUS+14;
// Ordinary traffic only. A single additional slot keeps the free hunt
// populated near the camera. Story deliveries and flights are independent.
const STREET_CARS=10,STREET_CAP=11;
// The pickup stops on the road, several metres from the launch pad.
// Allow a truck corner, the lane offset and the smoothing at the junction.
const STOP_MARGIN=8,ROAD_REVISION=2;
// The two named vehicles are independent of the ambient traffic lottery.
// Reuse the game's tracked and six-wheel driving profiles.
const MOBILE_AA=9,HIMARS=10,PATROL_GAP=200;
const unique=kind=>kind===MOBILE_AA||kind===HIMARS;
const tracked=kind=>kind===7||kind===MOBILE_AA;
const rates=['pickup','suv','van','truck','lorry','apc','','tank','helicopter','tank','lorry'];
const cmp=(a,b)=>a.score-b.score;
const clamp=(t,a,b)=>Math.max(a,Math.min(t,b));
const rnd=(lo,hi)=>lo+Math.random()*(hi-lo);
const wrap=a=>a-TAU*Math.round(a/TAU);
const raw=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const speed=(type,boost=0)=>G.VitokRules.speed[type][boost]/3.6;
const roadFactor=[1,.89,.76,.59],laneWidth=[1.54,1.04,.63,.24];
const vehicleSize=[[2.02,1.86,5.32],[2.10,2.06,4.84],[2.06,2.17,4.48],[2.78,3.11,8.44],
  [2.70,3.48,7.84],[3.04,2.53,7.04],[3.48,2.80,6.72],[3.48,2.80,6.72],null,
  [2.96,3.55,6.64],[2.66,3.46,7.88]];
// Five overlapping circles cover the complete hull, including its corners.
// The same spatial indices contain bridge decks, portals and thin pipe spans.
// Driver headings use +Z forward; rendered cars use -Z forward.
function launchOpen(world,car){
 const [width,,length]=vehicleSize[car.kind??car.type];
 const heading=car.kind!=null?car.yaw:Math.PI-car.yaw;
 const s=Math.sin(heading),c=Math.cos(heading),top=car.y+2.35;
 const radius=Math.hypot(width*.5+.12,length*.125);
 for(let i=-2;i<=2;i++){
  const d=length*.25*i,x=car.x+s*d,z=car.z-c*d;
  if(world.obstacleHeight?.(x,z,radius)>top)return false
 }
 // Some lightweight map views expose only centreline collision queries.
 const steps=world.obstacleHeight?4:Math.ceil(length/.32);
 const lanes=world.obstacleHeight?2:Math.ceil(width/.32);
 for(let i=0;i<=steps;i++)for(let j=0;j<=lanes;j++){
  const d=length*(i/steps-.5),u=width*(j/lanes-.5);
  const x=car.x+s*d+c*u,z=car.z-c*d+s*u;
  if(world.roof?.(x,z)>top||world.pipeCover?.(x,top,z))return false
 }
 return true
}
// Pure sampling into a separate pose also anchors airborne effects during replays.
function altitude(a){
 const u=Math.min(1,a*4);
 return 39*u*u*(3-2*u)
}
function airRange(a){return 400*(a<1/6?3*a*a:a-1/12)*(12/11)}
function airPosition(c,age=c.age,out=c){
 const u=age/c.leg,from=u<=1,rest=u>1&&u<1+c.wait/c.leg;
 const a=clamp(from?1-u:u-1-c.wait/c.leg,0,1);
 const reach=airRange(a)*(from?-1:1);
 out.x=c.pad[0]+Math.sin(c.yaw)*reach;
 out.z=c.pad[1]-Math.cos(c.yaw)*reach;
 // Keep the entire swept disk inside the surveyed corridor. The
 // approach flares nose-up as speed falls. Weight settles on the wheels
 // before the outbound acceleration tips the nose down again.
 const u4=Math.min(1,4*a),air=u4*u4*(3-2*u4),phase=1.17*age+c.yaw;
 const rate=(from?-1:1)*24*u4*(1-u4)/c.leg;
 const bob=.46+.36*Math.sin(phase),brake=4*air*(1-air);
 out.y=c.padY+(39+bob)*air;
 out.climb=(39+bob)*rate+air*.36*1.17*Math.cos(phase);
 out.pitch=air*(-.069+.016*Math.sin(phase-.65))+(from?.198:-.092)*brake;
 out.roll=air*(.046*Math.sin(.62*age+c.yaw)+.016*Math.sin(phase*1.6))+
          (from?.041:-.03)*brake;
 out.speed=speed('helicopter')*(12/11)*Math.min(1,6*a);
 out.landed=rest;out.yaw=c.yaw;return out
}
function create(p,world,audio,transfer=false,allowSpecial=null){
 const nodes=p.nodesList,edges=p.edges,cars=[],shape=new WeakMap(),trees=new Map();
 let serial=0,localDelay=0,airDelay=rnd(24,62),fillDelay=0;
 const ends=nodes.filter(n=>n.e.length===1).map(n=>n.i);
 const length=e=>raw(nodes[e.u].a,nodes[e.v].a);
 const edgeTime=edges.map(e=>length(e)/(roadFactor[e.i]*speed('loaded')));
 const pos=i=>nodes[i].a;
 // A fixed disk around the courtyard, never around the moving camera.
 // Changes are made between flights. No clipping or teleporting at a
 // radius boundary, even when both ends of a road are outside the disk.
 let home=null,drop=null,streets=null,freight=null,allies=null;
 function clear(a,b,r,origin=home){
  if(!origin)return true;
  const x=b[0]-a[0],z=b[1]-a[1],u=origin.x-a[0],v=origin.z-a[1];
  const t=clamp((u*x+v*z)/(x*x+z*z||1),0,1);
  return (u-t*x)**2+(v-t*z)**2>=r*r
 }
 // Keep ordinary transfer traffic out of the pickup's swept corridor,
 // including the fork where the lead car leaves the convoy. Do this once
 // per journey, independently of camera aim and look-ahead ride() calls.
 let convoy=[];
 function reserveTrip(route){
  for(let i=1;i<route.points.length;i++){
   const a=route.points[i-1],b=route.points[i];
   convoy.push({a,b,x:min(a[0],b[0])-8,X:max(a[0],b[0])+8,z:min(a[1],b[1])-8,Z:max(a[1],b[1])+8})
  }
 }
 function sharedRoad(a,b){
  const u={x:a[0],z:a[1]},v={x:b[0],z:b[1]};
  for(const s of convoy){
   if(max(u.x,v.x)<s.x||min(u.x,v.x)>s.X||max(u.z,v.z)<s.z||min(u.z,v.z)>s.Z)continue;
   if(!clear(s.a,s.b,8,u)||!clear(s.a,s.b,8,v)||
      !clear(a,b,8,{x:s.a[0],z:s.a[1]})||!clear(a,b,8,{x:s.b[0],z:s.b[1]})||
      Geo.intersect([a,b],[s.a,s.b]))return true
  }
  return false
 }
 function graph(radius){
  const closed=new Uint8Array(edges.length),degree=new Uint16Array(nodes.length);
  for(const e of edges){
   if(clear(pos(e.u),pos(e.v),radius)&&clear(pos(e.u),pos(e.v),STOP_MARGIN,drop)&&
     (!convoy.length||!sharedRoad(pos(e.u),pos(e.v)))){degree[e.u]++;degree[e.v]++}
   else closed[e.id]=1
  }
  return {closed,degree,trees:new Map()}
 }
 function stopAt(yard){
  const a=nodes[p.yids?.[yard]]?.a;
  return a?{x:a[0],z:a[1]}:null
 }
 function reserve(point,yard){
  drop=stopAt(yard);
  home=point?{x:point.x,z:point.z}:null;
  allies=drop||convoy.length?graph(0):null;
  streets=home?graph(STREET_MARGIN):allies;
  freight=home?graph(HAUL_MARGIN):null;
  approaches.clear()
 }
 function nearest(q){
  let d=Infinity,point,e;
  for(let f of edges){
   const a=pos(f.u),b=pos(f.v),x=b[0]-a[0],z=b[1]-a[1];
   const u=clamp(((q[0]-a[0])*x+(q[1]-a[1])*z)/(x*x+z*z),0,1);
   const v=[a[0]+u*x,a[1]+u*z],h=raw(q,v);
   if(h<d){d=h;point=v;e=f}
  }
  return {e,point};
 }

 // Exit the graph through a checked driveway. Sweep the width of the truck
 // at wheel, cab and load height. Avoid bridge drops, deep water and walls.
 const approaches=new Map();
 function driveway(goal){
  const token=goal.join(',');
  if(approaches.has(token))return approaches.get(token);
  const road=nearest(goal),gap=raw(goal,road.point);
  if(!world.hit||gap<.5)return road;
  const [X,Z]=goal;
  function sweep(a,b,buffer,step=.5){
   const d=raw(a,b);if(d<.1)return 0;
   const ux=(b[0]-a[0])/d,uz=(b[1]-a[1])/d;
   let y0=world.floor(...a);
   for(let f=0;f<=d+buffer+step;f+=step){
    const x=a[0]+ux*f,z=a[1]+uz*f,y=world.floor(x,z);
    if(Math.abs(y-y0)>.3||Geo.bank(p,[x,z])<1.6)return Math.min(d,Math.max(0,f-buffer-.6));
    for(let s=-1.42;s<=1.43;s+=.71){
     const u=x-s*uz,v=z+s*ux;
     if(world.roof(u,v)>y+.48&&(world.hit(u,y+.66,v)||world.hit(u,y+1.86,v)||world.hit(u,y+2.4,v)||world.hit(u,y+3.26,v)))
       return Math.min(d,Math.max(0,f-buffer-.6))
    }
    y0=y
   }
   return d
  }
  const options=[];
  for(const e of edges){
   if(X<Math.min(e.a[0],e.b[0])-gap-26||X>Math.max(e.a[0],e.b[0])+gap+26||Z<Math.min(e.a[1],e.b[1])-gap-26||Z>Math.max(e.a[1],e.b[1])+gap+26)continue;
   const q=Geo.project(goal,e.a,e.b),dx=(e.b[0]-e.a[0])/e.w,dz=(e.b[1]-e.a[1])/e.w;
   for(let off of [0,-5,5,-11,11,-18,18]){
    const a=Geo.project([q[0]+dx*off,q[1]+dz*off],e.a,e.b);
    if(off&&raw(a,q)<Math.abs(off)-.1)continue;
    const d=raw(goal,a);
    if(d>gap+26||world.road(...a,e.id)-world.floor(...a)>.32)continue;
    options.push({e,point:a,score:d})
   }
  }
  options.sort(cmp);
  let best=road,remaining=gap;
  function attempt(start,corner){
   const a=corner||start.point,d=raw(a,goal);
   if(d<.5)return;
   if(corner){
    const k=raw(start.point,a);
    if(k<4||sweep(start.point,a,2.4)<k)return
   }
   let run=sweep(a,goal,3.3);
   if(run<1.5||d-run>=remaining-.02)return;
   // Recheck the leading route with a short step to catch thin fences.
   if(corner&&sweep(start.point,corner,2.4,.1)<raw(start.point,corner))return;
   run=Math.min(run,sweep(a,goal,3.3,.1));
   if(run<1.5||d-run>=remaining-.02)return;
   const v=[a[0]+(X-a[0])*(run/d),a[1]+(Z-a[1])*(run/d)];
   remaining=d-run;
   best={point:start.point,e:start.e,tail:corner?[corner,v]:[v]}
  }
  for(const r of options.slice(0,39)){
   attempt(r);
   if(remaining<.1)break
  }
  if(remaining>5){
   for(const r of options.slice(0,12)){
    const [x,z]=r.point,d=r.score;
    for(let offset of [-8,8,-17,17]){
     const a=[(X+x)/2+(Z-z)*offset/d,(Z+z)/2-(X-x)*offset/d];
     if(Math.abs(offset)>d*.68)continue;
     attempt(r,a)
    }
    if(remaining<.1)break
   }
  }
  approaches.set(token,best);
  return best
 }
 // An unloading point can be in the middle of an edge. In that case both
 // directions lead into a virtual terminal node, with their own partial times.
 function tree(source,target,network=null){
  const cache=network?network.trees:trees;
  if(source!=null&&cache.has(source))return cache.get(source);
  const N=nodes.length,cost=new Float64Array(N).fill(Infinity),prev=new Int32Array(N).fill(-1),via=new Int32Array(N).fill(-1);
  const queue=new Set();
  function seed(u,c,id=-1){cost[u]=c;queue.add(u);via[u]=id}
  let sealed=-1;
  if(target){
   const {point,e}=target;
   if(raw(point,pos(e.u))<1e-6)seed(e.u,0);
   else if(raw(point,pos(e.v))<1e-6)seed(e.v,0);
   else{
    sealed=e.id;
    for(const n of [e.u,e.v])if(!network||clear(point,pos(n),HAUL_MARGIN))
     seed(n,edgeTime[e.id]*raw(point,pos(n))/length(e),e.id)
   }
  }else seed(source,0);
  while(queue.size){
   let u=-1;
   for(let v of queue)if(u<0||cost[v]<cost[u])u=v;
   queue.delete(u);
   for(let e of nodes[u].e){
    if(e.id===sealed||network?.closed[e.id])continue;
    const c=cost[u]+edgeTime[e.id];
    if(c+1e-7<cost[e.to]){cost[e.to]=c;prev[e.to]=u;via[e.to]=e.id;queue.add(e.to)}
   }
  }
  const t={cost,prev,via};
  if(source!=null)cache.set(source,t);
  return t
 }
 function measure(points,ids,type){
  const max=speed(type),times=[0];
  let total=0,time=0,turn=0,penalty=0;
  for(let i=0;i<ids.length;i++){
   let a=points[i],b=points[i+1],c=points[i+2],len=raw(a,b),next=0;
   if(c){
    const dp=((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(len*raw(b,c));
    next=clamp(1-dp,0,2);
    if(next>1.8)penalty+=12+140*(next-1.8);
   }
   total+=len;
   time+=len/(roadFactor[edges[ids[i]].i]*max)+Math.min(.068*len,(turn+next)*.41);
   times.push(time);turn=next
  }
  return {points,ids,total,times,seconds:time,penalty}
 }
 function haul(from,target,finish,age){
  const start=tree(from,null,freight),wanted=MIN_HAUL+rnd(9,24);
  // Try every linking street in both directions. A route is allowed to visit
  // a junction twice, but no immediate reversals or waiting at the depot.
  const bridges=[];
  function link(u,v,id){
   if(freight?.closed[id]||start.via[u]===id||finish.via[v]===id)return;
   const eta=start.cost[u]+finish.cost[v]+edgeTime[id];
   if(!Number.isFinite(eta))return;
   bridges.push({u,v,id,score:Math.abs(eta-wanted*.947)+Math.max(0,MIN_HAUL*.93-eta)*3+Math.random()*5});
  }
  for(const e of edges){link(e.u,e.v,e.id);link(e.v,e.u,e.id)}
  bridges.sort(cmp);
  let best=null,uniques=0;
  const seen=new Set();
  for(let {u,v,id}of bridges){
   let ids=[id],points=[pos(u),pos(v)];
   while(start.prev[u]!==-1){
    ids.unshift(start.via[u]);u=start.prev[u];points.unshift(pos(u))
   }
   while(finish.prev[v]!==-1){
    ids.push(finish.via[v]);v=finish.prev[v];points.push(pos(v))
   }
   if(finish.via[v]!==-1){ids.push(finish.via[v]);points.push(target.point)}
   const hash=ids.join(',');
   if(seen.has(hash))continue;
   seen.add(hash);
   const route=measure(points,ids,'loaded');
   if(!Number.isFinite(route.seconds)||route.total<1)continue;
   const delta=route.seconds-wanted;
   let approachPenalty=0;
   if(target.tail){
    const a=points.at(-2),b=points.at(-1),c=target.tail[0];
    const cos=((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(raw(a,b)*raw(b,c));
    approachPenalty=Math.max(0,-.35-cos)*58
   }
   // Prefer a broad tour on both axes over repeated passes up one road.
   let x=Infinity,z=Infinity,X=-Infinity,Z=-Infinity;
   for(const a of points){x=min(x,a[0]);X=max(X,a[0]);z=min(z,a[1]);Z=max(Z,a[1])}
   const narrow=max(0,p.size*.55-(X-x))+max(0,p.size*.55-(Z-z));
   const score=route.penalty+approachPenalty+Math.abs(delta)+Math.max(0,MIN_HAUL-route.seconds)*3
     +narrow*.45+(ids.length-new Set(ids).size)*9+Math.random()*4;
   if(!best||score<best.score)best={score,route};
   if(++uniques>=40&&best.score<16)break
  }
  if(!best)return null;
  // Keep a little time for acceleration even on a shorter route.
  const r=best.route,seconds=Math.ceil(Math.max(MIN_HAUL+9,r.seconds,age+1));
  // A short trip is stretched over all moving segments. The very last
  // segment still leads into the actual unloading point, never a timer stop.
  for(let i=1;i<r.times.length;i++)r.times[i]*=seconds/r.seconds;
  r.times[r.times.length-1]=r.seconds=seconds;
  if(target.tail){
   r.roadEnd=r.ids.length;
   for(let pt of target.tail){
    const len=raw(pt,r.points.at(-1));
    r.points.push(pt);r.ids.push(-1);r.total+=len;
    r.seconds+=len/4.15;r.times.push(r.seconds)
   }
  }
  r.roadRevision=ROAD_REVISION;
  return r
 }
 // Edge ids are not stable when new streets split the old network.
 // Check both endpoints, allowing a final partial road and an off-road tail.
 function currentHaul(r){
  const {ids,points,times,roadEnd=ids?.length}=r;
  if(r.roadRevision!==ROAD_REVISION||!ids?.length||!(roadEnd>0&&roadEnd<=ids.length)||
    points?.length!==ids.length+1||times?.length!==points.length||times[0]!==0||
    times.at(-1)!==r.seconds||!Number.isFinite(r.seconds)||!points.every(a=>a&&Number.isFinite(a[0]+a[1])))return false;
  return ids.every((id,i)=>{
   if(!(times[i+1]>times[i]))return false;
   if(i>=roadEnd)return id===-1;
   const e=edges[id];if(!e)return false;
   const a=points[i],b=points[i+1],u=pos(e.u),v=pos(e.v);
   const other=raw(a,u)<1e-5?v:raw(a,v)<1e-5?u:null;
   // Partial driveways use surveyed endpoints; merged graph nodes may
   // be a few millimetres off. Keep the saved itinerary in that case.
   return other&&raw(a,b)>0&&(raw(b,other)<1e-5||i===roadEnd-1&&raw(b,Geo.project(b,u,v))<.035)
  })
 }
 // Arc-length data is deliberately not placed in the save file.
 function prepare(route){
  if(shape.has(route))return shape.get(route);
  const s=[],d=[0],pts=route.points;
  for(let j=0;j<route.ids.length;j++){
   let a=pts[j],b=pts[j+1],len=raw(a,b),x=(b[0]-a[0])/len,z=(b[1]-a[1])/len;
   let yaw=Math.atan2(x,-z);if(j)yaw=s[j-1].yaw+wrap(yaw-s[j-1].yaw);
   const e=edges[route.ids[j]],prev=j&&edges[route.ids[j-1]];
   // Store one shared turn-in distance for both sides of each junction.
   // Widen a fillet only on open streets. Industrial slots, hairpins and
   // junctions with a short approach retain their surveyed clearances.
   let arc=2.4;
   if(e&&prev&&!e.site&&!prev.site){
    const tier=Math.max(e.i,prev.i),bend=Math.abs(yaw-s[j-1].yaw);
    const reach=tier===0?6.4:tier===1?5.6:tier===2?4.6:2.4;
    arc+=(reach-arc)*clamp((.75*Math.PI-bend)/(.25*Math.PI),0,1)
   }
   s.push({x,z,len,yaw,lane:e?laneWidth[e.i]:0,arc});d.push(d[j]+len)
  }
  const data={s,d};shape.set(route,data);return data
 }
 // The player, companion and supply vehicle all use authored route clocks.
 // Ordinary drivers own their steering and always sample the unmodified lane.
 // The debris from fixed installations has no chassis. Don't let a
 // rooftop tripod register as a phantom lorry on the road beneath it.
 const groundDebris=[];
 function roadWrecks(){
  if(!state.wrecks.some(w=>w.kind===null))return state.wrecks;
  groundDebris.length=0;
  for(const w of state.wrecks)if(w.kind!==null)groundDebris.push(w);
  return groundDebris
 }
 function ride(route,elapsed,lane=0,kind=0){
  return G.RideAvoidance?
   G.RideAvoidance.sample(route,elapsed,lane,roadWrecks(),baseRide,world,vehicleSize,kind,p):
   baseRide(route,elapsed,lane)
 }
 function baseRide(route,elapsed,lane=0,street=false,kind=0){
  let t=clamp(elapsed,0,route.seconds),{s,d}=prepare(route);
  const times=route.times;
  let lo=0,hi=s.length;
  while(lo+1<hi){const j=(lo+hi)>>1;if(times[j]<=t)lo=j;else hi=j}
  const i=lo,leg=s[i],next=s[i+1],prev=s[i-1];
  const v=leg.len/(times[i+1]-times[i]),a=route.points[i];
  const f=clamp((t-times[i])*v,0,leg.len),b=leg.len-f;
  let x=a[0]+leg.x*f,z=a[1]+leg.z*f;
  // Quadratic fillets stay within the road width, with shared tangents.
  const last=f<b,other=last?prev:next,u=last?f:b;
  if(other){
   const reach=street||route.seq&&lane===1?(last?leg:other).arc:2.4;
   const k=Math.min(reach,.48*leg.len,.48*other.len);
   if(u<k){
    const g=(k-u)*(k-u)/(4*k)*(last?1:-1);
    x+=(leg.x-other.x)*g;z+=(leg.z-other.z)*g;
    if(street){
     // On the inside of a hairpin the changing lane offset can even
     // reverse the centre at the apex. Give the join a forward tangent
     // while keeping both endpoints and their derivatives unchanged.
     const half=(last?leg.yaw-other.yaw:other.yaw-leg.yaw)*.5;
     const forward=cos(half)-sin(half)*lane*(leg.lane+other.lane)*.75/6.8;
     if(forward<.5){
      const shift=(.5-forward)*u*(1-u/k)**2*(last?1:-1);
      const mid=(leg.yaw+other.yaw)*.5;
      x+=sin(mid)*shift;z-=cos(mid)*shift
     }
    }
   }
  }
  // Heading follows a wider arc than the vehicle centre for steady VR.
  const at=d[i]+f,r=lane?6.8:8.5;
  let j=i,k=i,X=0,Z=0,lateral=0,weight=0,heading=0;
  while(j>0&&d[j]>at-r)j--;
  while(k+1<s.length&&d[k+1]<at+r)k++;
  for(let n=j;n<=k;n++){
   const L=Math.max(-1,(d[n]-at)/r),R=Math.min(1,(d[n+1]-at)/r);
   const w=(R-L)-(R**3-L**3)/3;
   X+=s[n].x*w;Z+=s[n].z*w;lateral+=s[n].lane*w;weight+=w;
   if(street)heading+=s[n].yaw*w
  }
  // Street drivers can encounter hairpins. Average their unwrapped
  // headings so opposite unit vectors cannot cancel and flip the nose.
  let angle=street?heading/weight:leg.yaw+wrap(Math.atan2(X,-Z)-leg.yaw);
  if(street&&other){
   // The front axle enters a bend ahead of the centre. Broaden the
   // tangent interpolation for long vehicles, without displacing their
   // safety envelope or changing the lane on a short industrial link.
   const corner=last?leg:other;
   if(corner.arc>2.4){
    const blend=Math.min(.48*leg.len,.48*other.len,7.45+.23*vehicleSize[kind][2]);
    if(u<blend&&blend>r){
     const x=Math.min(u/r,1),y=u/blend;
     angle+=(leg.yaw-other.yaw)*(y-x)*(.75-.25*(x*x+x*y+y*y))
    }
   }
  }
  if(lane){
   const amount=lane*lateral/weight*(route.loop?1:clamp(Math.min(at,d[d.length-1]-at)/9,0,1));
   x-=Z/weight*amount;z+=X/weight*amount
  }
  const edgeId=route.ids[i];
  const y=edgeId===-1?world.floor(x,z)+.21*clamp(1-(at-d[route.roadEnd])/5,0,1):world.road(x,z,edgeId);
  return {x,z,y,yaw:angle,edgeId,speed:v}
 }
 function vehicle(kind,friendly,route){
  const c={id:++serial,kind,friendly,age:0,speed:0,yaw:0,x:0,y:0,z:0,route,phase:0,
   wheelAngle:0,wheelTravel:0,wheelTurn:0,roll:0,pitch:0,
   jam:!friendly&&(unique(kind)?Math.random()<.5:kind<=5&&Math.random()<.14),cage:kind===5||kind===7};
  if(route)Object.assign(c,baseRide(route,0,route.loop?.88:0,!!route.loop));
  cars.push(c);return c
 }
 // Two deliveries may be dispatched on the same tick. Never place
 // another model on an occupied gate, or schedule a head-on meeting
 // between two vehicles whose routes cannot be changed in flight.
 function haulConflicts(route,phase){
  for(const c of cars)if(c.cargo){
   const r=c.route;
   for(let j=0;j<route.ids.length;j++){
    if(route.times[j+1]<phase)continue;
    const u=route.points[j],v=route.points[j+1];
    for(let i=0;i<r.ids.length;i++){
     if(r.times[i+1]<c.phase)continue;
     const gap=max(r.times[i]-c.phase-route.times[j+1]+phase,
      route.times[j]-phase-r.times[i+1]+c.phase);
     if(gap>16)continue;
     const a=r.points[i],b=r.points[i+1];
     if(r.ids[i]===route.ids[j]&&route.ids[j]>=0&&
        (b[0]-a[0])*(v[0]-u[0])+(b[1]-a[1])*(v[1]-u[1])<0)return true;
     if(gap>7)continue;
     // Distinguish shared geography from actually sharing that space at
     // the same time. Routes may be very long between consecutive nodes.
     const ta=r.times[i]-c.phase,tb=route.times[j]-phase;
     const dtA=r.times[i+1]-r.times[i],dtB=route.times[j+1]-route.times[j];
     const ax=(b[0]-a[0])/dtA,az=(b[1]-a[1])/dtA,bx=(v[0]-u[0])/dtB,bz=(v[1]-u[1])/dtB;
     for(const delta of [-6,-4,-2,0,2,4,6]){
      const lo=max(0,ta,tb+delta),hi=min(ta+dtA,tb+dtB+delta);
      if(hi<lo)continue;
      const x=a[0]-u[0]-ax*ta+bx*(tb+delta),z=a[1]-u[1]-az*ta+bz*(tb+delta);
      const dx=ax-bx,dz=az-bz,t=clamp(-(dx*x+dz*z)/(dx*dx+dz*dz||1),lo,hi);
      if((x+dx*t)**2+(z+dz*t)**2<14**2)return true
     }
    }
   }
  }
  return false
 }
 function cargo(destination,type,id,gate,saved){
  let index=gate==null?Math.floor(Math.random()*p.gids.length):+gate;
  if(!Number.isInteger(index)||p.gids[index]==null)index=0;
  // Older saves can have a 100 s itinerary. Replace it with a city tour
  // at deployment but keep all actual seconds already driven by the truck.
  const savedSeconds=Number.isFinite(saved?.route?.seconds)?max(0,saved.route.seconds):0;
  let route=savedSeconds>=MIN_HAUL?saved.route:null;
  const age=savedSeconds?clamp(+saved.age||0,0,savedSeconds):0;
  const phase=route?clamp(+saved.phase||age,age,min(route.seconds,age+max(0,route.seconds-MIN_HAUL))):age;
  // Reuse a saved truck at its exact old pose if the remaining haul is
  // legal. On a new deployment only, reroute conflicts without resetting
  // elapsed delivery time. An unreachable drop is deferred by Campaign.
  if(home&&dist(home,destination)<START_RADIUS)return null;
  if(route&&!currentHaul(route))route=null;
  if(route&&home&&route.points.some((a,i)=>i&&route.times[i]>=phase&&
     !clear(route.points[i-1],a,HAUL_MARGIN)))route=null;
  if(!route){
   const target=driveway([destination.x,destination.z]);
   if(home){
    let pt=target.point;
    if(!clear(pt,pt,HAUL_MARGIN))return null;
    for(const next of target.tail||[]){
     if(!clear(pt,next,HAUL_MARGIN))return null;
     pt=next
    }
   }
   const finish=tree(null,target,freight);
   for(let j=0;j<p.gids.length&&!route;j++){
    const gate=(index+j)%p.gids.length,from=p.gids[gate];
    if(!Number.isFinite(finish.cost[from]))continue;
    const start=pos(from);
    if(!age&&cars.some(c=>c.kind!==8&&hypot(c.x-start[0],c.z-start[1])<16))continue;
    for(let n=0;n<2;n++){
     const candidate=haul(from,target,finish,age);
     if(!candidate)break;
     if(haulConflicts(candidate,age))continue;
     route=candidate;index=gate;break
    }
   }
   if(!route)return null
  }
  const car=vehicle(3,false,route);
  Object.assign(car,{cargo:type,objectId:id,gate:index,jam:false,cage:false});
  car.age=age;car.phase=route===saved?.route?phase:age;
  Object.assign(car,ride(route,car.phase,.68,car.kind));
  if(route===saved?.route&&saved.slip){
   const slip=clamp(saved.slip,-.098,.098),angle=car.yaw-slip;
   const pivot=vehicleSize[3][2]*.29;
   car.x+=pivot*(sin(car.yaw)-sin(angle));car.z-=pivot*(cos(car.yaw)-cos(angle));
   car.yaw=wrap(angle);car.slip=slip
  }
  // Resumed cargo owns its saved position. Newly generated ambient
  // traffic at that position has not been shown yet and can be replaced.
  for(const q of cars.slice()){
   if(q===car||q.kind===8||abs(q.y-car.y)>3.9||dist(q,car)>=11)continue;
   if(!q.cargo&&!q.lead&&q.age===0){
    if(!unique(q.kind)){kill(q);continue}
    if(patrol(q.kind,q))continue
   }
   if(touching(publicHull(q),publicHull(car))){kill(car);return null}
  }
  return car
 }
 function kill(car){
  const i=cars.indexOf(car);if(i<0)return false;
  cars.splice(i,1);return true
 }
 // Through traffic crosses the map and leaves only at a real road end.
 // Streets already used on this journey get a low selection weight.
 function localRoute(edge,initial,forward,type,network,prefix){
  let u=forward?edge.v:edge.u,last=edge;
  const pts=prefix?prefix.pts.slice():[],ids=prefix?prefix.ids.slice():[];
  pts.push(initial,pos(u));ids.push(edge.id);
  const used=new Set(ids),limit=rnd(530,1150);
  let length=0;
  for(let i=0;i<ids.length;i++)length+=raw(pts[i],pts[i+1]);
  for(let n=0;n<100;n++){
   const choices=nodes[u].e;
   if(choices.length<2)break;
   if(length>limit){
    let exit=null,min=Infinity;
    for(let id of ends){
     const t=tree(id,null,network);
     const cost=t.cost[u]+rnd(0,20);
     if(cost<min&&t.via[u]!==last.id){exit=t;min=cost}
    }
    if(exit){
     while(exit.prev[u]!==-1){
      ids.push(exit.via[u]);u=exit.prev[u];pts.push(pos(u))
     }
     break
    }
   }
   let pick=null,score=-Infinity;
   const a=pts[pts.length-2],b=pos(u);
   for(let e of choices){
    if(e.id===last.id||network?.closed[e.id])continue;
    const c=pos(e.to),cos=((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(raw(a,b)*raw(b,c));
    const s=cos+rnd(0,2.1)-e.i*.18-(used.has(e.id)?2:0)-((network?network.degree[e.to]:nodes[e.to].e.length)===1?2:0);
    if(s>score){pick=e;score=s}
   }
   if(!pick)break;
   last=pick;used.add(pick.id);ids.push(pick.id);length+=raw(b,pos(pick.to));u=pick.to;pts.push(pos(u))
  }
  return measure(pts,ids,type)
 }
 // A few of the regular cars start on a feeder street, cross a site
 // between two different gates, then rejoin the ordinary city traffic.
 // Enumerate only the small subgraphs marked on the shared street graph.
 let passages;
 function connections(site){
  const paths=[];
  function walk(u,via,ids,inside){
   const links=nodes[u].e;
   if(ids.length&&inside>=24&&links.some(e=>!e.site)){
    paths.push({via,ids});return
   }
   for(const e of links){
    if(e.site!==site.name||via.includes(e.to))continue;
    walk(e.to,[...via,e.to],[...ids,e.id],inside+e.inside)
   }
  }
  for(const n of nodes)if(n.e.some(e=>!e.site)&&n.e.some(e=>e.site===site.name))walk(n.i,[n.i],[],0);
  return {site,paths}
 }
 function spawnRoom([x,z]){
  return min(x,z,p.size-x,p.size-z)>=18&&!state.wrecks.some(w=>hypot(w.x-x,w.z-z)<18)&&
   !cars.some(c=>hypot(c.x-x,c.z-z)<29)
 }
 function crossing(type,network){
  if(!p.compounds?.length)return null;
  const taken=cars.map(c=>c.route?.passage).filter(Boolean);
  if(taken.length>=(transfer?1:3))return null;
  if(!passages)passages=p.compounds.map(connections);
  // One courtyard and two industrial sites, rotating the choices each time.
  const court=transfer?Math.random()<.35:!passages.some(({site})=>site.type==='court'&&taken.includes(site.name));
  const options=passages.filter(({site})=>!taken.includes(site.name)).map(({site,paths})=>({
   site,paths,score:Math.random()+((site.type==='court')===court?0:1)
  })).sort(cmp);
  for(const {site,paths} of options){
   const offset=Math.floor(Math.random()*paths.length);
   for(let j=0;j<paths.length;j++){
    const path=paths[(j+offset)%paths.length];
    if(path.ids.some(id=>network?.closed[id]))continue;
    const via=path.via.slice(),ids=path.ids.slice();
    // Extend outwards from each gate, favouring the gentler turns.
    function extend(u,v){
     let best,score=-Infinity;
     const a=pos(v),b=pos(u);
     for(const e of nodes[u].e){
      if(e.site||network?.closed[e.id]||via.includes(e.to))continue;
      const c=pos(e.to),dot=((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(raw(a,b)*raw(b,c));
      if(dot<-.68)continue;
      const s=dot+Math.random();
      if(s>score){best=e;score=s}
     }
     return best
    }
    const exit=extend(via.at(-1),via.at(-2));
    if(!exit)continue;
    let run=rnd(45,115),start;
    while(run>0){
     const next=extend(via[0],via[1]);
     if(!next||next.to===exit.to)break;
     const a=pos(via[0]),b=pos(next.to),len=raw(a,b);
     ids.unshift(next.id);via.unshift(next.to);
     if(run<len-2){
      const f=min(len,max(3,run))/len;
      start=[a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])];break
     }
     run-=len
    }
    if(via.length===path.via.length)continue;
    const pts=via.map(pos),out=pts.pop();
    if(start)pts[0]=start;
    if(!spawnRoom(pts[0]))continue;
    const edge=edges[exit.id];
    const r=localRoute(edge,out,edge.v===exit.to,type,network,{pts,ids});
    r.passage=site.name;
    return r
   }
  }
  return null
 }
 function drawType(){
  const x=Math.random();
  return transfer?Math.floor(x*5):x<.2?0:x<.36?1:x<.5?2:x<.65?3:x<.8?4:x<.93?5:7
 }
 function spawn(near){
  let best=null,low=Infinity;
  const kind=drawType(),friend=transfer||(!near&&kind!==7&&Math.random()<.2);
  const network=friend?allies:streets;
  const route=near?null:crossing(rates[kind],network);
  if(route)return add(route);
  function add(r){
   const v=vehicle(kind,friend,r);
   v.speed=min(v.speed,11);v.mode='road';
   return v
  }
  const j0=(Math.random()*edges.length)|0,heading=near?.yaw??0;
  for(let n=0;n<(near?edges.length:36);n++){
   const e=edges[(j0+n)%edges.length];
   if(e.w<13||network?.closed[e.id])continue;
   const a=pos(e.u),b=pos(e.v),q=rnd(.25,.75),x=a[0]+(b[0]-a[0])*q,z=a[1]+(b[1]-a[1])*q;
   let score=rnd(0,32);
   if(near){
    const dx=x-near.x,dz=z-near.z,r=Math.hypot(dx,dz);
    if(r<37)continue;
    score+=Math.abs(r-76)+20*(1-(dx*Math.sin(heading)-dz*Math.cos(heading))/r)
   }
   if(score>=low||!spawnRoom([x,z]))continue;
   best={e,initial:[x,z]};low=score;
   if(near&&low<16)break
  }
  if(!best)return;
  const e=best.e;
  let forward=Math.random()<.5;
  if((network?network.degree[e.v]:nodes[e.v].e.length)===1)forward=false;
  if((network?network.degree[e.u]:nodes[e.u].e.length)===1)forward=true;
  return add(localRoute(e,best.initial,forward,rates[kind],network))
 }
 // Unlike through traffic, these two drivers stay in the city for the
 // entire outing. Close a route around a block by finding another road
 // between the ends of the starting street. The join lies on a straight
 // section, with the same lane and heading on both sides of the seam.
 // Opposite half-planes keep the full routes apart at all speeds, even
 // between samples. Leave room for the lane offset and both chassis.
 let patrolAxis=0,patrolSide=0;
 function inSector(kind,x,z,margin){
  if(!patrolSide||!unique(kind))return true;
  const side=kind===MOBILE_AA?patrolSide:-patrolSide;
  return side*((patrolAxis?z:x)-p.size*.5)>=PATROL_GAP*.5+margin
 }
 function patrol(kind,car){
  const first=(Math.random()*edges.length)|0,prev=new Int32Array(nodes.length);
  const queue=new Int32Array(nodes.length);
  const permitted=nodes.map(n=>inSector(kind,n.a[0],n.a[1],12));
  const closed=e=>e.i>=3||e.site||streets?.closed[e.id]||!permitted[edges[e.id].u]||!permitted[edges[e.id].v];
  let route=null;
  for(let n=0;n<edges.length;n++){
   const e=edges[(first+n)%edges.length];
   if(e.w<26||closed(e))continue;
   const a=pos(e.u),b=pos(e.v),mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
   if(!spawnRoom(mid))continue;
   const from=Math.random()<.5?e.u:e.v,to=from===e.u?e.v:e.u;
   prev.fill(-1);prev[to]=e.id;queue[0]=to;
   for(let i=0,end=1;i<end&&prev[from]<0;i++){
    for(const next of nodes[queue[i]].e){
     if(next.id===e.id||prev[next.to]>=0||closed(next))continue;
     prev[next.to]=next.id;queue[end++]=next.to
    }
   }
   if(prev[from]<0)continue;
   const points=[mid,pos(from)],ids=[e.id];
   for(let i=from;i!==to;){
    const link=edges[prev[i]];
    i=i===link.u?link.v:link.u;
    ids.push(link.id);points.push(pos(i))
   }
   ids.push(e.id);points.push(mid);
   const candidate=measure(points,ids,rates[kind]);
   if(!route||route.total<candidate.total)route=candidate;
   if(route.total>=320)break
  }
  if(!route)return false;
  route.loop=true;
  // A new launch pad or a resumed truck may occupy the old route.
  // Change the route during the cut, keeping the original vehicle/id.
  if(car){
   car.route=route;drivers.delete(car);
   Object.assign(car,baseRide(route,0,.88,true),{slip:0,puffs:null,trail:null,nextPuff:0,lastHeading:null})
  }else car=vehicle(kind,false,route);
  car.mode='road';car.speed=min(11,car.speed);
  return true
 }
 let patrolStart=0;
 function deploy(){
  patrolStart=f.clock;
  // Check the campaign cooldown once per outing. A kill removes a car
  // from this fleet permanently, even if a day passes before returning.
  const aa=allowSpecial?.(MOBILE_AA),truck=allowSpecial?.(HIMARS);
  patrolSide=aa&&truck?(Math.random()<.5?1:-1):0;
  if(patrolSide)patrolAxis=Math.random()<.5?0:1;
  if(aa)patrol(MOBILE_AA);
  if(truck)patrol(HIMARS)
 }
 // Main rotor radius 9.93 m, rear blade reaches 13.8 m from the hub.
 // A 16 m disk swept at 3 m intervals encloses both between samples.
 function helicopter(){
  const pads=p.glades?.length?p.glades:[[455,470]];
  const start=Math.floor(Math.random()*pads.length),heading=rnd(0,TAU);
  // A meadow on the planning map may contain a new road, a grove or a
  // utility line. Find a dry, level clearing nearby, then test both legs.
  const top=(x,z)=>world.obstacleHeight?.(x,z,16)??world.roof?.(x,z)??-Infinity;
  for(let i=0;i<420;i++){
   const [x0,z0]=pads[(start+i)%pads.length];
   const r=i<pads.length?0:32+(i%17)*9,bearing=heading+2.4*i;
   const x=x0+r*cos(bearing),z=z0+r*sin(bearing),pad=[x,z];
   if(min(x,z,p.size-x,p.size-z)<24||Geo.bank(p,pad)<17||world.roadNear?.(pad,18)||
      Geo.raildist(p,pad)<18||state.wrecks.some(q=>hypot(q.x-x,q.z-z)<21)||
      p.groups.some(g=>[g.v,...(g.targets||[])].some(a=>raw(a,pad)<22)))continue;
   const base=world.floor(x,z);
   if(top(x,z)>base+.09||
      p.beltTrees?.some(a=>raw(a,pad)<19)||p.wildTrees?.some(a=>raw(a,pad)<19))continue;
   for(let j=0;j<5;j++){
    const yaw=heading+j*PI/5,s=sin(yaw),c=cos(yaw);
    let hi=base,lo=base;
    for(const [u,v] of [[-1.88,-1.62],[1.88,-1.62],[0,3.32]]){
     const y=world.floor(x+u*c+v*s,z+u*s-v*c);
     hi=max(hi,y);lo=min(lo,y)
    }
    if(hi-lo>.16)continue;
    let ok=true;
    const padY=hi+.02;
    for(let d=3;d<=402&&ok;d+=3){
     const a=(d-3)<airRange(1/6)?sqrt((d-3)*11/14400):(d-3)*11/4800+1/12;
     for(const side of [-d,d]){
      const X=x+side*s,Z=z-side*c;
      if(top(X,Z)>padY+altitude(a)-.12||
          d<=9&&world.roadNear?.([X,Z],16)){ok=false;break}
     }
    }
    if(!ok)continue;
    const craft=vehicle(8,false,null);
    Object.assign(craft,{pad,padY,yaw,length:400,leg:400/speed('helicopter'),wait:rnd(3,6)});
    airPosition(craft);return
   }
  }
 }

 // Original Vitok driver controller. The adapter below samples Dronsk's
 // branching road graph by metres. Its private headings keep +Z forward,
 // so the original Hermite, skid and track-turn equations stay intact.
 const radii=[.407,.416,.366,.601,.574,.445,.383,.383,null,.346,.545];
 const {cos,sin,abs,min,max,sqrt,hypot,PI,atan2}=Math;
 const Wrecks={size:w=>vehicleSize[w.type]||vehicleSize[3]};
 const Race={types:rates.map(type=>type?[0,0,speed(type),0,speed(type,1)]:[])};
 const chase=rates.slice(0,6).map(type=>({
  first:speed(type,1),repeat:speed(type,2),low:speed(type,3)
 }));
 chase[HIMARS]=chase[4];
 const Maneuvers=(()=>{
function road(c,d,offset=0){
  const r=c.route,p={};
  let s=c.s+(c.reverse?-d:d);
  if(r.loop)s=(s%r.length+r.length)%r.length;
  else if(s<0||s>r.length)return null;
  r.sample(p,s);
  if(c.reverse)p.yaw=wrap(p.yaw+PI);
  p.s=s;p.x+=offset*cos(p.yaw);p.z-=offset*sin(p.yaw);
  return p;
}
function curve(c,yaw=c.yaw){
  const path=[{x:c.x,z:c.z,yaw,t:0}];
  function append(x,z,yaw){
    const p=path[path.length-1],len=hypot(x-p.x,z-p.z);
    if(len<.001||abs(wrap(yaw-p.yaw))>len*(c.type<3?.34:.27))return false;
    path.push({x,z,yaw,t:p.t+len});return true;
  }
  // Cubic Hermite shoulders meet both the centreline and the stop on
  // their tangents. Use the actual curve length for constant-speed sampling.
  function join(q){
    if(!q)return false;
    const p=path[path.length-1],d=hypot(q.x-p.x,q.z-p.z),n=Math.ceil(d/.52);
    if(d<1)return false;
    const h=.355*d;
    const bx=p.x+h*sin(p.yaw),bz=p.z+h*cos(p.yaw);
    const cx=q.x-h*sin(q.yaw),cz=q.z-h*cos(q.yaw);
    for(let i=1;i<n;i++){
      const u=i/n,v=1-u,l=v*v,r=u*u,m=2*v*u;
      const x=l*v*p.x+3*u*l*bx+3*r*v*cx+r*u*q.x;
      const z=l*v*p.z+3*u*l*bz+3*r*v*cz+r*u*q.z;
      const dx=l*(bx-p.x)+m*(cx-bx)+r*(q.x-cx);
      const dz=l*(bz-p.z)+m*(cz-bz)+r*(q.z-cz);
      if(!append(x,z,atan2(dx,dz)))return false;
    }
    return append(q.x,q.z,q.yaw);
  }
  function sample(out,distance){
    let lo=0,hi=path.length-1;
    while(lo+1<hi){
      const i=(hi+lo)>>1;
      if(path[i].t<=distance)lo=i;else hi=i;
    }
    const a=path[lo],b=path[hi],u=clamp((distance-a.t)/(b.t-a.t),0,1);
    out.x=a.x+(b.x-a.x)*u;out.z=a.z+(b.z-a.z)*u;
    out.yaw=wrap(a.yaw+wrap(b.yaw-a.yaw)*u);
  }
  return {append,join,path,sample};
}
// A local oriented footprint versus a box (four separating axes), or a
// segment with thickness. The static map already adds the collision margin.
function overlap(o,p,C,S,y,H,W,L){
  const x=o.x-p.x,z=o.z-p.z;
  if(o.inv){
    const r=Math.sqrt(o.s2);
    if(o.y+max(0,o.b)+r<y+.2||o.y+min(0,o.b)-r>y+H)return false;
    let lo=0,hi=1;
    const clip=(u,d,b)=>{
      if(abs(d)<1e-8)return abs(u)<=b;
      const a=(-b-u)/d,c=(b-u)/d;
      lo=max(lo,min(a,c));hi=min(hi,max(a,c));
      return lo<=hi;
    };
    return clip(x*C-z*S,o.a*C-o.c*S,W+r)&&clip(x*S+z*C,o.a*S+o.c*C,L+r)&&
      clip(o.y-y-(H+.2)/2,o.b,(H-.2)/2+r);
  }
  if(o.y+o.b<y+.2||o.y-o.b>y+H)return false;
  const a=abs(o.cs*C+o.sn*S),b=abs(o.cs*S-o.sn*C);
  return abs(x*C-z*S)<=W+o.a*a+o.c*b && abs(x*S+z*C)<=L+o.a*b+o.c*a &&
    abs(x*o.cs-z*o.sn)<=o.a+W*a+L*b && abs(x*o.sn+z*o.cs)<=o.c+W*b+L*a;
}

function wreckHit(wrecks,q,C,S,y,H,W,L){
 for(const w of wrecks){
  if(abs(w.x-q.x)>12||abs(w.z-q.z)>12)continue;
  const [a,b,d]=Wrecks.size(w);
  if(overlap({x:w.x,y:w.y+b*.5,z:w.z,a:a*.5+.2,b:b*.5,c:d*.5+.2,cs:cos(w.yaw),sn:sin(w.yaw)},q,C,S,y,H,W,L))return true
 }
 return false
}
function valid(c,map,wrecks,path){
 const [width,H,length]=vehicleSize[c.type],W=width/2+.12,L=length/2+.13;
 let prior;
 for(const q of path){
  const C=cos(q.yaw),S=sin(q.yaw),x=q.x,z=q.z;
  if(min(x,z,p.size-x,p.size-z)<1)return false;
  // Shoulder passes, skids and evasive turns may leave the road.
  if(!inSector(c.type,x,z,6))return false;
  // The tracked patrol can cut briefly across a thin fence during
  // a pivot exit. Cover the gaps between the spline knots as well.
  if(c.type===MOBILE_AA&&world.hit){
   if(prior)for(let k=1;k<5;k++){
    const u=x+(prior.x-x)*k/5,v=z+(prior.z-z)*k/5,h=world.road(u,v,c.edgeId);
    if(world.hit(u,h+.69,v)||world.hit(u,h+H*.96,v))return false
   }
   prior=q
  }
  if(Geo.bank(p,[x,z])<W){
   // The playable ford has a broad submerged roadbed, also at its turn.
   if(!p.ford||hypot(x-p.ford[0],z-p.ford[1])>32||
      !p.edges.some(e=>e.dirt&&raw([x,z],Geo.project([x,z],e.a,e.b))<=5.2-W))return false
  }
  // Includes skids, track pivots, turns, shelter and passes around wrecks.
  if(home&&!c.friendly&&dist(home,q)<START_RADIUS+hypot(W,L)+.5)return false;
  if(drop&&dist(drop,q)<STOP_MARGIN)return false;
  for(const s of convoy)if(!clear(s.a,s.b,8,q))return false;
  // A turning vehicle can swing a corner over an off-road launch pad
  // even when its centre never approaches the pad. Reserve its footprint.
  if(p.starts)for(const home of p.starts){
   const dx=home.x-x,dz=home.z-z;
   if(abs(dx*C-dz*S)<W+.6&&abs(dx*S+dz*C)<L+.6)return false
  }
  const y=world.floor(x,z);
  const deck=world.road(x,z,c.edgeId);
  if(deck>y+.5)return false;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const X=x+i*W*C+j*L*S,Z=z+j*L*C-i*W*S,h=world.floor(X,Z);
   if(abs(h-y)>.4+.23*(abs(i*W)+abs(j*L)))return false;
   if(world.hit&&(world.hit(X,h+.7,Z)||world.hit(X,h+H*.8,Z)))return false;
   // Clearance under gates and overhangs is measured at the actual roof
   // of the chassis, relative to its road height, including the stop.
   if(world.hit&&world.hit(x+i*width*.5*C+j*length*.5*S,deck+H*.96,z+j*length*.5*C-i*width*.5*S))return false
  }
  if(wreckHit(wrecks,q,C,S,y,H,W,L))return false
 }
 return true
}
function finish(c,map,wrecks,track,exit,advance,side,offset,stop){
  const {path,sample}=track;
  if(!valid(c,map,wrecks,path))return null;
  const plan={length:path[path.length-1].t,sample,exit,advance,side,offset};
  if(stop!==undefined)plan.stop=stop;
  return plan;
}
// A passing bay has a flat outer section. Keep rolling alongside the
// other vehicle until its tail is clear. A painted lane or one-point
// pull-off is too short for two lorries moving in opposite directions.
function shoulder(c,side,amount,run,hold,late=false){
  if(c.backing||c.pivot||c.diversion||c.fixed)return;
  const advance=run+hold+(late?9:run),end=road(c,advance);
  if(!end)return;
  const track=curve(c);
  const a=road(c,run,side*amount),b=road(c,run+hold,side*amount);
  if(!a||!b)return;
  if(abs(wrap(c.yaw-a.yaw))>.42||abs(wrap(a.yaw-b.yaw))>.42||abs(wrap(b.yaw-end.yaw))>.42){
   // On a bend follow the same road fillet all the way through the
   // turn. Cutting the chord here could take a lorry across a fence.
   const n=Math.ceil(advance/.42);
   let entry,stand;
   for(let i=1;i<=n;i++){
    const d=i*advance/n,k=clamp(min(d/run,(advance-d)/(advance-run-hold)),0,1);
    const q=road(c,d,side*amount*k*k*(3-2*k));
    if(!track.append(q.x,q.z,q.yaw))return;
    if(d<=run||entry==null)entry=track.path.at(-1).t;
    if(d<=run+hold)stand=track.path.at(-1).t
   }
   const plan=finish(c,f.map,f.wrecks,track,end.s,advance,side,amount);
   if(plan){plan.entry=entry;plan.stand=stand}
   return plan
  }
  if(late){
   // A blind bend gives little run-up. Blend in the lateral tyre slip
   // while pointing forward so the rear does not clip the other bonnet.
   const n=Math.ceil(hypot(a.x-c.x,a.z-c.z)/.38);
   for(let i=1;i<=n;i++){
    const u=i/n,k=u*u*(3-2*u),q=road(c,run*u,k*side*amount);
    const yaw=wrap(c.yaw+k*wrap(a.yaw-c.yaw)+sin(PI*u)*side*min(.21,run*.055));
    if(!track.append(q.x,q.z,yaw))return
   }
  }else if(!track.join(a))return;
  const entry=track.path.at(-1).t;
  // Once on a straight shoulder, keep the same physical distance from
  // its edge. At the start of a trip the lane itself is still widening.
  if(late&&abs(wrap(b.yaw-a.yaw))<.035){
   const C=cos(a.yaw),S=sin(a.yaw),u=(b.x-a.x)*C-(b.z-a.z)*S;
   if(u*side>0&&u*side<1.6){b.x-=u*C;b.z+=u*S}
  }
  if(!track.join(b))return;
  const stand=track.path.at(-1).t;
  if(!track.join(end))return;
  const plan=finish(c,f.map,f.wrecks,track,end.s,advance,side,amount);
  if(plan){plan.entry=entry;plan.stand=stand}
  return plan
}
function pullOff(c,map,wrecks,side,offset,run){
  const advance=2*run,end=road(c,advance);
  if(!end)return null;
  const track=curve(c);
  if(!track.join(road(c,run,side*offset)))return null;
  const stop=track.path[track.path.length-1].t;
  if(!track.join(end))return null;
  return finish(c,map,wrecks,track,end.s,advance,side,offset,stop);
}
// Validate the full sweep of the hull before committing to a stationary
// turn. The departure starts on the new tangent, then rejoins the route.
function veer(c,map,wrecks){
  const angle=70*PI/180,lead=.62;
  const exits=[];
  for(const side of [-1,1]){
    const turn=side*angle,yaw=wrap(c.yaw+turn);
    const sweep=[];
    for(let i=0;i<=28;i++)sweep.push({x:c.x,z:c.z,yaw:c.yaw+turn*i/28});
    if(!valid(c,map,wrecks,sweep))continue;
    // Leave on a short tangent so even a coarse frame sees the full
    // angle. Ease back parallel to the old line before the final merge.
    const x=c.x+lead*sin(yaw),z=c.z+lead*cos(yaw);
    for(const [radius,advance] of [[5.8,24],[4.9,19],[4.1,15]]){
      const end=road(c,advance);
      if(!end)continue;
      const track=curve(c,yaw);
      track.append(x,z,yaw);
      for(let j=1;j<=16;j++){
        const a=yaw-turn*j/16;
        track.append(x+side*radius*(cos(a)-cos(yaw)),z-side*radius*(sin(a)-sin(yaw)),wrap(a));
      }
      if(!track.join(end))continue;
      if(track.path.some(p=>map.lake?.depth(p.x,p.z)>.02))continue;
      const offset=lead*sin(angle)+radius*(1-cos(angle));
      const result=finish(c,map,wrecks,track,end.s,advance,side,offset);
      if(result){result.turn=turn;exits.push(result);break;}
    }
  }
  return exits;
}
// The animated body oversteers while momentum carries it sideways.
// Validate the actual rotated hull at each knot, including on the way back.
function skid(c,map,wrecks,first,offset=c.route.width*.5+.7){
  const run=max(c.speed*1.16,c.type<3?15:18),advance=2*run;
  const end=road(c,advance);
  if(!end||end.s<(c.lo??0)||end.s>(c.hi??c.route.length))return null;
  for(const side of [first,-first]){
    const track=curve(c);
    if(!track.join(road(c,run,side*offset))||!track.join(end))continue;
    const length=track.path[track.path.length-1].t;
    let wet=false;
    for(const p of track.path){
      if(map.lake?.depth(p.x,p.z)>.02){wet=true;break;}
      const t=PI*p.t/length;
      p.yaw=wrap(p.yaw+side*(c.type<3?.43:.32)*sin(t)*sin(2*t));
    }
    if(wet)continue;
    const result=finish(c,map,wrecks,track,end.s,advance,side,offset);
    if(result)return result;
  }
  return null;
}
function turn(c,map,wrecks){
  const size=vehicleSize[c.type],radius=max(4.1,.75*size[2]+.32);
  // A pair of mirrored approach lobes around a semicircle. Try an opening
  // on either shoulder, then a later opening further along the street.
  next:for(const [shift,gap] of [[0,2.45],[.48,3.05],[-.48,3.05],[1,3.72],[-1,3.72],[0,3.72]]){
    const r=radius*(shift===0?1:.94),lead=gap*r;
    const center=road(c,lead,shift*r);
    if(!center||abs(wrap(center.yaw-c.yaw))>.49)continue;
    const sign=shift<0?-1:1,track=curve(c);
    if(!track.join(road(c,lead,(shift+sign)*r)))continue;
    const n=Math.ceil(PI*r/.48);
    for(let i=1;i<=n;i++){
      const yaw=center.yaw-sign*PI*i/n;
      if(!track.append(center.x+sign*r*cos(yaw),center.z-sign*r*sin(yaw),wrap(yaw)))continue next;
    }
    if(!track.join({x:c.x,z:c.z,yaw:wrap(c.yaw+PI)}))continue;
    const candidate=finish(c,map,wrecks,track,c.s,0,sign,(abs(shift)+1)*r);
    if(candidate)return candidate;
  }
  return null;
}
// A reverse slide carries the centre backwards along the existing lane.
// The body swings across the velocity vector, then faces the new travel
// direction. Check both shoulders, finally try the centre of a wide lane.
// Integrate a smooth steering-rate ramp at the two ends of the slide.
// The short constant-rate portion keeps a large vehicle from whipping
// through the middle while the wheels are changing direction.
function swingAngle(t){
 const ramp=.29;
 if(t>.5)return 1-swingAngle(1-t);
 if(t>=ramp)return (t-ramp*.5)/(1-ramp);
 const u=t/ramp;
 return ramp*u*u*u*(1-.5*u)/(1-ramp)
}
function swing(c,map,wrecks){
 const heavy=c.type>=3,run=heavy?19.5:15.6;
 const end=road(c,run);
 if(!end||abs(wrap(end.yaw-c.yaw-PI))>.26)return null;
 const n=Math.ceil(run/.42);
 const lane=[];
 for(let i=1;i<=n;i++){
  const q=road(c,run*i/n);
  if(!q||abs(wrap(q.yaw-c.yaw-PI))>.27)return null;
  lane.push(q)
 }
 // Give the rear axle room to describe a J, falling back through
 // narrower shoulders only after sweeping the whole vehicle.
 const sweep=heavy?2.36:2.08;
 for(const offset of [sweep,-sweep,1.32,-1.32,0]){
  const side=offset<0?-1:1,track=curve(c);
  for(let i=0;i<n;i++){
   const q=lane[i],t=(i+1)/n;
   const lateral=offset*sin(PI*t)**2;
   const angle=wrap(q.yaw-side*PI*(1-swingAngle(t)));
   if(!track.append(q.x+lateral*cos(q.yaw),q.z-lateral*sin(q.yaw),angle))break
  }
  if(track.path.length!==n+1)continue;
  const path=finish(c,map,wrecks,track,end.s,run,side,abs(offset));
  if(path){path.swing=true;return path}
 }
 return null
}
function pass(c,map,wrecks,gap){
  // If the second wreck is close, stay on the shoulder until BOTH are
  // cleared. Never join the normal lane inside a neighbouring wreck.
  const [width,,length]=vehicleSize[c.type],knots=[];
  let start=Infinity,end=0,right=1.05,left=1.05;
  const ahead=at=>c.reverse?c.s-at:at-c.s;
  const wrapped=at=>(ahead(at)+c.route.length)%c.route.length;
  const loop=c.route.loop&&c.blocks.slice().sort((a,b)=>wrapped(a.at)-wrapped(b.at));
  for(let i=0;i<c.blocks.length;i++){
    const {at,w}=loop?loop[i]:c.blocks[c.reverse?c.blocks.length-1-i:i];
    const d=loop?wrapped(at):ahead(at);
    if(d<gap)continue;
    if(d>gap+54||end&&d>end+26)break;
    const q=road(c,d);
    if(!q)continue;
    const delta=(w.x-q.x)*cos(q.yaw)-(w.z-q.z)*sin(q.yaw);
    const [a,,l]=Wrecks.size(w),dx=abs(sin(w.yaw-q.yaw)),dz=abs(cos(w.yaw-q.yaw));
    const guard=(l*dz+a*dx)*.5+length*.46+.47;
    const clearance=(width+a*dz+l*dx)*.5+.75;
    right=max(right,clearance+delta);left=max(left,clearance-delta);
    start=min(start,d-guard);end=max(end,d+guard);
    knots.push(d);
  }
  if(!knots.length||end<4)return null;
  if(c.diversion)start=max(2.5,start);
  if(start<2||end-start<1.4)return null;
  const first=c.diversion?.side||(right<=left?1:-1);
  for(const extra of [0,.85])for(const side of [first,-first]){
    const offset=(side>0?right:left)+extra;
    const advance=end+max(11,2.7*offset);
    const target=road(c,advance);
    if(!target)continue;
    const track=curve(c);
    if(!track.join(road(c,start,side*offset)))continue;
    let prev=start,clear=true;
    for(const d of knots){
      if(d-prev<8||end-d<8)continue;
      if(!track.join(road(c,d,side*offset))){clear=false;break}
      prev=d;
    }
    if(!clear||!track.join(road(c,end,side*offset))||!track.join(target))continue;
    const result=finish(c,map,wrecks,track,target.s,advance,side,offset);
    if(result)return result;
  }
  return null;
}

 // A second impact can invalidate the exit of a pass already in progress.
 // Rebuild only the remaining arc, preserving the current tangent and pose.
 function recheck(c,f){
  const path=c.diversion,[width,H,length]=vehicleSize[c.type],q={};
  delete path.blockedAt;
  for(let t=c.progress;t<path.length;t+=.55){
   path.sample(q,t);
   if(!wreckHit(f.wrecks,q,cos(q.yaw),sin(q.yaw),world.road(q.x,q.z,c.edgeId),H,width*.5+.12,length*.5+.13))continue;
   if(path.swing){path.blockedAt=max(c.progress,t-.9);return}
   const at=road(c,path.advance*c.progress/path.length);
   if(at){
    const from={...c,s:at.s};
    let d=Infinity;
    for(const b of c.blocks){
     const u=c.reverse?at.s-b.at:b.at-at.s;
     if(u>=0)d=min(d,u)
    }
    const next=pass(from,f.map,f.wrecks,d);
    if(next){
     c.s=at.s;c.diversion=next;c.progress=0;return
    }
   }
   path.blockedAt=max(c.progress,t-.9);return
  }
 }
 return {pass,skid,turn,veer,pullOff,shoulder,recheck,swing,wreckHit}
 })();
 const Drivers=(()=>{
const mod=(s,len)=>(s%len+len)%len;
const along=(c,d)=>c.s+(c.reverse?-d:d);
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const activity=1.4,rearChance=.85,burstTime=2.2,breakTime=.4;
const burstDuration=2*burstTime+breakTime;
const pivotBrake=.16,pivotTime=.48;
function peak(type){
  return Race.types[type][4];
}
// The pulse pair repeats, but the high launch peak belongs only to the
// opening 2.2 seconds of one continuous chase. Neither the 0.4 second
// trough nor another sight check re-arms it.
function startSprint(c,now){
  c.sprint=now+burstDuration;c.cooldown=now+6;
  c.openingEnd=now+burstTime;
  const profile=chase[c.type];
  if(profile)c.launchAccel=(profile.first-min(c.speed,profile.first))/.50;
}
function boostPhase(c,now){
  if(!c.sprint||now>=c.sprint-1e-8)return 0;
  const left=c.sprint-now;
  // The next pair is booked during the 0.4 s gap after its predecessor.
  if(left>burstDuration+1e-8)return 0;
  if(left>burstTime+breakTime+1e-8)return 1;
  return left<=burstTime+1e-8?2:0;
}
function routePose(c,out,s){
  c.route.sample(out,s);
  if(!!c.reverse!==!!c.backing)out.yaw=wrap(out.yaw+PI);
}
// Negative time is a brief, smooth stop on the existing path. Integrate
// the easing curve exactly so all frame rates reach the same pivot point.
function pivotPose(c,out,t){
  const {start,speed,stop,path}=c.pivot;
  if(t<0){
    const u=clamp(1+t/pivotBrake,0,1);
    out.s=start+(stop.s-start)*u*(2-u*u*(2-u));
    out.speed=speed*(1-u*u*(3-2*u));
    routePose(c,out,out.s);
  }else{
    const u=min(1,t/pivotTime);
    out.x=stop.x;out.z=stop.z;out.s=stop.s;out.speed=0;
    out.yaw=wrap(stop.yaw+path.turn*u*u*(3-2*u));
  }
}
function vignette(c,dt,player,f){
  c.flare+=dt;c.beat-=dt;
  if(c.beat<=0){
    // Select a piece of scenery for the next turn of the animated silhouette.
    let nearest=Infinity,face=c.yaw;
    for(const a of f.map.lots){
      const d=dist(a,c);
      if(d<14||d>=nearest||a===c.lastBackdrop)continue;
      nearest=d;face=Math.atan2(a.x-c.x,a.z-c.z);c.backdrop=a;
    }
    c.lastBackdrop=c.backdrop;c.face=face;
    // The flash follows 2.65 s of animation. Carry the fractional frame
    // into the next cue so its timing is independent of the frame rate.
    c.poseTime=3.85+c.beat+dt;
    c.beat+=6+6*(f.event||f.ai)();
  }
  if(c.poseTime>0){
    const prev=c.poseTime;c.poseTime-=dt;
    const turn=wrap(c.face-c.yaw-c.pan);
    c.pan=wrap(c.pan+clamp(turn,-dt*1.7,dt*1.7));
    if(f.clock>=c.sprint)c.cap=min(c.cap,1.65);
    if(prev>1.2&&c.poseTime<=1.2){
      c.flare=0;
      if(player)player.pop=true;
    }
  }else c.pan=wrap(c.pan+clamp(-c.pan,-.66*dt,.66*dt));
}
// Compare the driven lanes where the vehicles will meet, not their
// current centres. The lane offset tapers to zero at either end of a route.
function laneGap(c,peer,offset,distance){
 if(c.fixed||peer.fixed||peer.diversion||peer.pivot)return offset;
 const a={},b={},at=max(0,(distance-(vehicleSize[c.type][2]+vehicleSize[peer.type][2])*.5-1.6)*.47);
 routePose(c,a,clamp(c.s+(c.reverse?-at:at),0,c.route.length));
 routePose(peer,b,clamp(peer.s+(peer.reverse?-at:at),0,peer.route.length));
 if(cos(a.yaw-b.yaw)>-.97)return offset;
 return clamp((b.x-a.x)*cos(a.yaw)-(b.z-a.z)*sin(a.yaw),-4,4)
}
function bayFor(c,amount,distance,tight,paired,margin){
 if(c.fixed||c.pivot||c.diversion||c.backing)return;
 const room=(distance-margin)*(paired?.47:.9);
 const run=min(clamp(distance*.29,max(7.5,4.52*sqrt(abs(amount))),12.5),max(.55,room));
 const hold=paired?max(9,distance*.53+10-run):tight?6:clamp(distance*.54+5-run,7,24);
 return Maneuvers.shoulder(c,Math.sign(amount),abs(amount),run,hold,run<7.5||distance<22)
}
function reserve(c,peer,bay){
 const limit=c.pending?Infinity:c.limit;
 begin(c,bay,'yield');
 c.limit=limit;
 bay.yieldTo=peer;
}
function bookBay(wait,go,offset,other,room,distance){
 if(f.clock<(wait.retryBay||0)&&wait.triedPeer===go)return false;
 wait.retryBay=f.clock+.21;wait.triedPeer=go;
 const gap=laneGap(wait,go,offset,distance),gap2=laneGap(go,wait,other,distance);
 const margin=(vehicleSize[wait.type][2]+vehicleSize[go.type][2])*.5+1.6;
 // First let the ally pull right. If one shoulder is fenced, try the
 // other vehicle. On narrow streets split the clearance across both sides.
 for(const tight of [false,true]){
  const extra=tight?.12:.86;
  if(distance>20||tight){
   for(const c of [wait,go]){
    const amount=max(.86,room+extra-(c===wait?gap:gap2));
    if(amount>5)continue;
    const bay=bayFor(c,-amount,distance,tight,false,margin);
    if(bay){reserve(c,c===wait?go:wait,bay);return true}
   }
  }
  const amount=max(.65,(room+extra-min(gap,gap2))*.5);
  for(const bias of tight?[0,.68,-.68]:[0]){
   const a=bayFor(wait,-amount-bias,distance,tight,true,margin);
   if(!a)continue;
   const b=bayFor(go,-amount+bias,distance,tight,true,margin);
   if(!b)continue;
   reserve(wait,go,a);reserve(go,wait,b);
   return true
  }
 }
 return false
}
// Steering uses +Z. Predict the meeting point from the two tangents.
// A load has a fixed itinerary, so a street driver yields to it. Otherwise
// allies yield first, regardless of iteration order.
function share(a,b){
  const x=b.x-a.x,z=b.z-a.z;
  if(abs(a.y-b.y)>3.9||x*x+z*z>60*60)return;
  const d=hypot(x,z);
  if(d<14)a.close=b.close=true;
  const passing=a.diversion?.yieldTo===b?a:b.diversion?.yieldTo===a?b:null;
  if(passing){
   // During a late encounter allow the driver to reach the shoulder
   // before closing the remaining gap. Do not book a second diversion.
   const bay=passing.diversion,other=bay.yieldTo;
   if(other.diversion?.yieldTo!==passing&&passing.progress<bay.entry){
    const length=(vehicleSize[a.type][2]+vehicleSize[b.type][2])*.5;
    const free=d-length-(bay.entry-passing.progress)-1.4;
    other.limit=min(other.limit,max(0,free))
   }
   return
  }
  const ax=sin(a.yaw)*(a.backing?-1:1),az=cos(a.yaw)*(a.backing?-1:1);
  const bx=sin(b.yaw)*(b.backing?-1:1),bz=cos(b.yaw)*(b.backing?-1:1);
  const along=x*ax+z*az,other=-x*bx-z*bz;
  const side=az*x-ax*z,across=bx*z-bz*x;
  const dot=ax*bx+az*bz,cross=ax*bz-az*bx;
  const different=a.friendly!==b.friendly;
  const [wa,,la]=vehicleSize[a.type],[wb,,lb]=vehicleSize[b.type];
  const extra=(a.type>=5?.35:0)+(b.type>=5?.35:0);
  const lateral=(wa+wb)/2+extra+.36;
  const longitudinal=(la+lb)/2+extra+.9;
  const aFirst=!!a.fixed!==!!b.fixed?a.fixed:different?!a.friendly:
   !!a.diversion!==!!b.diversion?a.diversion:a.type!==b.type?a.type>b.type:a.id<b.id;
  const wait=aFirst?b:a,go=aFirst?a:b;
  // Two long bodies taking the same sharp corner in opposite directions
  // may only become head-on once they are already within braking distance.
  // Check for a shared stretch of lane before entering that corner.
  if((unique(a.type)||unique(b.type))&&d>15&&d<44&&dot>-.94&&dot<.4&&along>0&&other>0&&
     !a.fixed&&!b.fixed&&!a.diversion&&!b.diversion&&!a.pivot&&!b.pivot&&!a.backing&&!b.backing){
   const A={},B={};
   for(const at of [.4,.55,.7]){
    routePose(a,A,a.s+(a.reverse?-at:at)*d);routePose(b,B,b.s+(b.reverse?-at:at)*d);
    if(cos(A.yaw-B.yaw)>-.91||dist(A,B)>8)continue;
    const gap=(B.x-A.x)*cos(A.yaw)-(B.z-A.z)*sin(A.yaw);
    if(abs(gap)<lateral&&bookBay(wait,go,gap,gap,lateral+.5,d))return;
    break
   }
  }
  if(dot>.82){
    // Convoy and rear-end approach, including a driver in reverse.
    const ahead=along>=other?along:other,follow=along>=other?a:b,lead=follow===a?b:a;
    if(abs(follow===a?side:across)>lateral+.4)return;
    const free=max(0,ahead-longitudinal-(different&&follow.friendly?6:1.6));
    const pace=max(0,lead.speed*dot);
    follow.limit=min(follow.limit,free+pace*pace/11.4);
    follow.cap=min(follow.cap,pace+free*.65);
    if(free===0&&pace<.5)follow.limit=0;
    return
  }
  if(along<0||other<0)return;
  const lateralGap=max(abs(side),abs(across));
  if(dot<-.94&&lateralGap<lateral+2.6||dot<-.81&&d<21&&lateralGap<lateral+1.6){
    if(min(abs(side),abs(across))>=lateral+(different?.75:0))return;
    if(wait.mode==='yield'||go.mode==='yield')return;
    if(bookBay(wait,go,wait===a?side:across,go===a?side:across,lateral,d))return;
    // Keep looking for a gap in a fence or an exit from a narrow
    // underpass. Changing gear here makes both drivers reverse in turn.
    const free=max(0,d-longitudinal-.9);
    wait.limit=min(wait.limit,free*.44);
    go.limit=min(go.limit,free*.56);
    return
  }
  if(abs(cross)<.14)return;
  const entryA=-across/cross,entryB=side/cross;
  if(entryA<=0||entryB<=0)return;
  // Do not yield to a parallel street, a crossing behind a car or a
  // junction that the other car will only reach long after we clear it.
  const ta=entryA/max(3,a.speed),tb=entryB/max(3,b.speed);
  if(min(ta,tb)>3.4||abs(ta-tb)>2.1)return;
  const clearance=max(longitudinal+1,(lateral+2)/abs(cross)+max(la,lb)/2);
  const aCommitted=entryA<clearance,bCommitted=entryB<clearance;
  const letA=aCommitted!==bCommitted?aCommitted:
    different||a.fixed||b.fixed?aFirst:abs(ta-tb)>.4?ta<tb:aFirst;
  const loser=letA?b:a;
  const free=max(0,(letA?entryB:entryA)-clearance-(different&&loser.friendly?4:.6));
  loser.limit=min(loser.limit,free);
}
function distanceSq(c,p,dx,dz){
  const h=vehicleSize[c.type][1],dy=p.y-(c.y+h*.5);
  return dx*dx+dz*dz+dy*dy;
}
function front(c,p){
  const dx=p.x-c.x,dz=p.z-c.z;
  return dx*sin(c.yaw)+dz*cos(c.yaw)>0&&distanceSq(c,p,dx,dz)<(6*vehicleSize[c.type][2])**2;
}
function burst(c,now){
  // A second sighting must not restart a pulse part-way through a gap.
  if(c.pursuit||now<c.cooldown||c.waiting||c.diversion)return;
  startSprint(c,now);
}
function notice(c,p,f){
  const dx=p.x-c.x,dz=p.z-c.z,along=dx*sin(c.yaw)+dz*cos(c.yaw);
  const length=vehicleSize[c.type][2],now=f.clock;
  const far=(7*length)**2;
  const r2=dx*dx+dz*dz>=far?Infinity:distanceSq(c,p,dx,dz);
  // Roll once on entry, even with 120 physics updates per second. A small
  // dead band keeps jitter at the boundary from causing another roll.
  if(r2>(2.25*length)**2||along>length*.2)c.rearChecked=false;
  if(along<0&&r2<=(2*length)**2&&!c.rearChecked){
    c.rearChecked=true;
    if(f.notice()<rearChance)burst(c,now);
  }
  if(along>0&&r2<(6*length)**2){
    if(!c.turned&&!c.special&&!c.lower)c.alert=now+6;
    else burst(c,now);
  }
  // The old sight checks can still start a reaction earlier. At two
  // lengths the response is unconditional, even in a blind spot, on a
  // cooldown or in cover. Rear and side encounters don't unlock U-turns.
  if(r2>=far){
    if(c.pursuit||now<c.sprint){c.pursuit=false;c.sprint=now;c.cooldown=0;}
  }else if(c.pursuit||r2<=(2*length)**2||now<c.sprint){
    if(!c.pursuit&&!(now<c.sprint)){
      startSprint(c,now);
    }
    c.pursuit=true;
    // Anchor to the previous boundary rather than a render frame. A long
    // approach alternates the same pulse and gap without accumulating lag.
    if(now>=c.sprint-1e-8)c.sprint+=burstDuration+breakTime;
    if(c.waiting>0||c.pending||c.diversion?.stop!==undefined){
      c.waiting=0;c.stop=c.limit=Infinity;c.pending=c.cover=null;
      if(c.diversion)delete c.diversion.stop;
    }
  }
  return along>0;
}
// Project the stationary shells onto this route once per trip. At bridges,
// compare road levels before admitting a potential obstruction.
function obstacles(c,list){
  const blocks=[],r=c.route,q={};
  for(const w of list){
    // A looping route can visit the same street or crossing more than once.
    // Keep distinct visits, coalescing projections at adjacent road knots.
    const [width,,length]=Wrecks.size(w);
    let last=null;
    for(const a of r.segments){
      const x=w.x-a.x,z=w.z-a.z,u=clamp(x*a.dx+z*a.dz,0,a.length);
      if((x-u*a.dx)**2+(z-u*a.dz)**2>81)continue;
      const at=a.start+u;
      r.sample(q,at);
      if(abs(q.y-w.y)>3.9)continue;
      const diff=w.yaw-q.yaw;
      const edge=(width*abs(cos(diff))+length*abs(sin(diff))+vehicleSize[c.type][0])*.5+.32;
      const sq=(q.x-w.x)**2+(q.z-w.z)**2;
      if(sq>edge**2)continue;
      if(last&&at-last.at<7){
        if(sq<last.sq){last.at=at;last.sq=sq}
      }else blocks.push(last={at,w,sq});
    }
  }
  return blocks.sort((a,b)=>a.at-b.at);
}
function begin(c,path,mode){
  c.diversion=path;c.progress=0;c.mode=mode;c.waiting=0;c.stop=Infinity;c.pending=null;
  c.trip=max(c.trip+path.length-path.advance,c.travelled+path.length+3);
  if(!c.route.loop)c.trip=min(c.trip,c.travelled+path.length+max(0,(c.reverse?path.exit:c.route.length-path.exit)-5));
  c.limit=path.stop??Infinity;
  if(mode==='turn'){c.alert=0;c.turned=true;}
}
function boostBase(c){
  return c.special==='works'?8.7:Race.types[c.type][2];
}
function pulseBrake(c){
  if(chase[c.type])return (c.top-chase[c.type].low)/.48;
  return max(10,(peak(c.type)-boostBase(c))/1.06);
}
// A single shoulder slide per head-on encounter. Only book the path
// when both the moving car and its exit have room on the existing street.
function evade(c,cars,player,f){
  const p=player.pos,dx=p.x-c.x,dz=p.z-c.z,range=6*vehicleSize[c.type][2];
  const lateral=dx*cos(c.yaw)-dz*sin(c.yaw);
  if(abs(lateral)>5.5||dx*dx+dz*dz>=range*range||!front(c,p)||
      !(cos(player.yaw-c.yaw)<-.78)||c.retiring||c.speed<7||
      f.clock<c.evadeAt||cars.some(o=>o!==c&&dist(c,o)<50))return false;
  c.evadeAt=f.clock+2;
  const path=Maneuvers.skid(c,f.map,f.wrecks,lateral>0?-1:1);
  if(!path)return false;
  begin(c,path,'skid');
  if(!c.pursuit)c.sprint=0;
  c.pulse=c.alert=0;c.cap=4.4;
  return true;
}
function veer(c,cars,f){
  if(c.retiring||c.pivot||c.diversion||f.clock<c.evadeAt)return;
  c.evadeAt=f.clock+.55;
  if(cars.some(o=>o!==c&&dist(c,o)<38))return;
  const stop={edgeId:c.edgeId,type:c.type,friendly:c.friendly,route:c.route,reverse:c.reverse,s:along(c,c.speed*pivotBrake/2)};
  routePose(c,stop,stop.s);
  const exits=Maneuvers.veer(stop,f.map,f.wrecks);
  if(!exits.length)return;
  c.pivot={elapsed:-pivotBrake,start:c.s,speed:c.speed,stop,exits,path:exits[0]};
  c.mode='veer';
  c.evadeAt=f.clock+3.1;
}
function changeGear(c,retire){
  // The sign of velocity changes, but the body orientation stays put.
  c.backing=!c.backing;c.reverse=!c.reverse;
  c.pending=null;c.stop=Infinity;c.limit=Infinity;c.speed=0;
  if(retire&&!c.route.loop)c.retiring=true;
  c.reverseAt=c.travelled;c.pace=0;c.check=0;
}
function pace(c,now){
  const profile=chase[c.type];
  c.opening=!!profile&&now<c.openingEnd-1e-8;
  c.top=profile?(c.opening?profile.first:profile.repeat):peak(c.type);
}
function pulseCap(c,now){
  c.pulse=boostPhase(c,now);
  const base=chase[c.type]?.low??boostBase(c);
  const left=c.sprint-now-(c.pulse===1?burstTime+breakTime:0);
  return c.pulse?min(c.top,base+max(0,left)*pulseBrake(c)):base;
}
// Loaded lorries stay on the authored delivery route. Spend only the time
// above the minimum haul on a burst; never arrive early or park to wait.
function haulStep(c,p,now,dt,scheduled,room,cap){
  if(p)notice(c,p,f);
  else{c.pursuit=false;c.sprint=0;c.cooldown=0}
  pace(c,now);c.pulse=0;
  const goal=c.pursuit?min(cap,pulseCap(c,now)):scheduled;
  const rise=c.pursuit?acceleration(c):5,brake=c.pursuit?pulseBrake(c):10;
  const next=c.pursuit||c.hot?c.speed+clamp(goal-c.speed,-brake*dt,rise*dt):scheduled;
  c.hot=c.pursuit||next>scheduled+.01;
  c.speed=clamp(next,scheduled,min(max(scheduled,cap),scheduled*(1+room/dt)));
  return dt*c.speed/scheduled
}
function prepare(c,dt,cars,player,f){
  const now=f.clock,cruise=Race.types[c.type][2],p=player?.pos;
  if(!c.blocks){
    c.blocks=obstacles(c,f.wrecks);c.cap=cruise;
    c.check=0;c.pace=0;c.seek=0;c.tryPass=0;c.alert=0;c.evadeAt=0;
    c.mode='road';c.cool=0;c.sprint=0;c.cooldown=0;c.rearChecked=false;
  }
  if(now>=c.pace){
    c.pace=now+(1.5+f.ai()*2.2)/activity;
    const look={};routePose(c,look,along(c,13));
    const bend=abs(wrap(look.yaw-c.yaw));
    c.desired=cruise*(f.ai()<.53*activity?1:.64+.27*f.ai())*clamp(1.09-.68*bend,.54,1);
  }
  c.cap=c.special==='works'?min(8.7,c.desired):c.desired;
  c.boosted=false;c.pulse=0;
  const ahead=p&&notice(c,p,f);
  if(!p){c.pursuit=false;c.sprint=0;c.cooldown=0;}
  const profile=chase[c.type];
  pace(c,now);
  if(c.waiting>0){c.cap=0;return;}
  c.cover=null;
  if(c.travelled>=c.trip-.00001)c.retiring=true;
  // A finite street may end on camera. Roll back in reverse gear, keeping
  // the model facing the same way, until it can leave the scene unseen.
  let endLimit=Infinity;
  if(!c.route.loop&&!c.diversion){
    const edge=c.lower?10:c.special==='works'?6:0;
    const left=c.reverse?c.s-(c.lo??edge):(c.hi??c.route.length-edge)-c.s;
    if(left<.28){
      changeGear(c,true);
    }else if(left<54)endLimit=sqrt(3+9*left);
  }
  if(c.special==='cameo'&&c.backing)vignette(c,dt,player,f);
  if(c.backing&&!c.diversion){
    c.cap=profile?min(endLimit,c.pursuit?10.4:8.1):(c.pursuit?6.3:min(c.cap,4.6));
    // The main street may have changed since we came through: never
    // reverse into a parked shell after a queue reaches a bottleneck.
    for(const item of c.blocks){
      let d=c.reverse?c.s-item.at:item.at-c.s;
      if(c.route.loop)d=mod(d,c.route.length);
      if(d<0||d>12.5)continue;
      changeGear(c,false);c.cap=2;return;
    }
    if((profile||c.route.loop)&&now>=c.check&&c.travelled-c.reverseAt>4.5&&c.speed>4){
      c.check=now+.26;
      if(!cars.some(o=>o!==c&&dist(c,o)<34)){
        const path=Maneuvers.swing(c,f.map,f.wrecks);
        if(path){begin(c,path,'turn');c.cap=9.6}
      }
    }
    return;
  }
  // A driver can remember a short encounter. A rear approach alone
  // never authorizes a U-turn and neither does a high overflight.
  if(tracked(c.type)&&c.pursuit&&c.blocks.every(q=>abs(q.at-c.s)>38))veer(c,cars,f);
  if(c.pivot&&c.pivot.elapsed<0&&p&&c.pivot.exits.length===2){
    // At the end of braking, lock the side facing the player most squarely.
    const {stop,exits:[left,right]}=c.pivot;
    const bearing=Math.atan2(p.x-stop.x,p.z-stop.z)-stop.yaw;
    c.pivot.path=abs(sin(bearing-left.turn))>=abs(sin(bearing-right.turn))?left:right;
  }
  if(c.diversion&&c.mode!=='veer'){
    if(c.diversion.swing){
      // Bleed a little speed as the chassis comes broadside. Let the
      // drivetrain take up the load on the last third of the rotation.
      const u=c.progress/c.diversion.length;
      const exit=clamp((u-.4)/.6,0,1);
      c.cap=min(cruise,9.6-.6*sin(PI*u)**2+2.3*exit*exit*(3-2*exit))
    }else c.cap=min(cruise,c.mode==='turn'?6.5:c.mode==='pass'?8.1:c.mode==='yield'?11:6.4);
    if(c.pursuit&&c.mode==='shelter')c.cap=min(cruise,8.1);
    if(c.mode==='skid')c.cap=c.progress<c.diversion.length*.5?4.4:cruise;
    if(c.diversion.stop!==undefined)c.limit=min(c.limit,max(0,c.diversion.stop-c.progress));
    if(c.diversion.blockedAt!==undefined){
      c.limit=min(c.limit,max(0,c.diversion.blockedAt-c.progress));
      if(c.limit<.05)c.retiring=true
    }
    return;
  }
  // Keep the factory turns and narrow passages slow. A burst never
  // overrides braking for a blocked lane or another car.
  if(now<c.sprint)c.cap=pulseCap(c,now);
  c.cap=min(c.cap,endLimit);
  if(c.special==='cameo')vignette(c,dt,player,f);
  
  if(c.pivot||c.diversion)return;
  let gap=Infinity;
  for(const item of c.blocks){
    let d=c.reverse?c.s-item.at:item.at-c.s;
    if(c.route.loop)d=mod(d,c.route.length);
    if(d>=0&&d<gap)gap=d;
  }
  if(gap<45){
    c.cap=min(c.cap,8.4);
    if(gap<=27.5&&gap>=11&&now>=c.tryPass&&!c.waiting){
      c.tryPass=now+.34;
      const path=Maneuvers.pass(c,f.map,f.wrecks,gap);
      if(path){begin(c,path,'pass');return;}
    }
    // A blocked shoulder is never an invitation to drive through scenery.
    c.limit=min(c.limit,max(0,gap-10.5));
    if(gap<10.85&&!c.waiting){
      changeGear(c,true);c.cap=2;return;
    }
  }
  if(!c.special&&ahead&&gap>55&&evade(c,cars,player,f))return;
  if(c.alert>now&&!c.pursuit){
    // Only brake for a reversing turn if there is actually room behind
    // us. A blocked shoulder still permits the regular forward loop.
    const giveWay=profile&&!c.retiring&&
      (c.reverse?c.route.length-c.s:c.s)>30&&
      !cars.some(o=>o!==c&&dist(c,o)<34)&&
      !c.blocks.some(b=>abs(b.at-c.s)<36);
    c.cap=giveWay?0:min(5.2,c.cap);
    if(giveWay){
      if(c.speed<.35){changeGear(c,false);c.alert=0;c.turned=true;c.cap=8.1}
      return
    }
    // A turn reserves its full arc, including the return to this point.
    // Avoid starting two wide manoeuvres into one another at a junction.
    if(now>=c.check&&c.speed<6.45&&!cars.some(o=>o!==c&&dist(c,o)<49)){
      c.check=now+.43/activity;
      const path=Maneuvers.turn(c,f.map,f.wrecks);
      if(path){begin(c,path,'turn');c.cap=6.5;return;}
    }
    return;
  }
  if(!f.rest||now<c.sprint||gap<56||c.retiring||c.pending)return;
  const range=p?dist(p,c):Infinity,near=ahead&&range<89&&range>14;
  if(now>c.cool&&now>=c.seek&&c.trip-c.travelled>54){
    c.seek=now+(near ? .53/activity : 3+f.rest()*3.5);
    if((near||f.rest()<.16)&&!cars.some(o=>o!==c&&dist(c,o)<49)){
      const path=c.route.shelter(c,f);
      if(path){begin(c,path,'shelter');c.cap=6.4;return;}
    }
  }
  if(ahead&&range<46)c.cap=cruise;
}
// These event arrays are shared by both eyes and replay samples. Replace
// the list only on birth and expiry so past samples remain unchanged.
const puffLife=3;
function exhaust(c,now,previous,pivotOrigin=null){
  const a=c.puffs;
  if(a&&now-a[0].time>=puffLife)c.puffs=a.length===2&&now-a[1].time<puffLife?[a[1]]:undefined;
  if(!pivotOrigin){
    if(!c.pulse||c.pivot||c.speed<=previous||c.backing||(c.diversion&&c.mode!=='veer'))return;
    if(c.sprint===c.puffSprint&&c.pulse===c.puffPhase)return;
  }
  c.puffSprint=c.sprint;c.puffPhase=c.pulse;
  const {x,z,yaw}=pivotOrigin||c;
  const ground=c.y;
  const event={x,z,yaw,ground,time:now,pivot:!!pivotOrigin};
  c.puffs=c.puffs?[c.puffs[c.puffs.length-1],event]:[event];
}
function acceleration(c){
  const baseAcc=(c.type<3?3.9:2.55)*activity;
  if(chase[c.type]&&(c.backing||c.diversion?.swing))return c.type<3?10.6:8.7;
  if(!c.pulse)return baseAcc;
  const profile=chase[c.type];
  if(profile)return c.opening?max(baseAcc,c.launchAccel):(profile.repeat-profile.low)/.65;
  // The tracked model launches from rest after its stationary turn.
  if(c.mode==='veer')return peak(c.type)/1.08;
  // Other tracked movements keep their original, slower ramp.
  return max(baseAcc*1.7,(peak(c.type)-boostBase(c))/1.02);
}
function drive(c,dt,f){
  // If another vehicle takes the run-in, yield as usual and try later.
  if(c.pivot&&c.pivot.elapsed<0&&abs(c.pivot.stop.s-c.s)>c.limit){
    c.pivot=null;c.mode='road';
  }
  if(c.pivot){
    // Rotate the tracks in opposite directions, without advancing the
    // centre, odometer or route cursor. Carry the last partial tick over.
    const q=c.pivot,remaining=pivotTime-q.elapsed,before=c.s,heading=c.yaw;
    q.elapsed=min(pivotTime,q.elapsed+dt);
    if(abs(q.elapsed)<1e-8)q.elapsed=0;
    pivotPose(c,c,q.elapsed);
    const d=abs(c.s-before);
    c.travelled+=d;c.wheelTravel=(c.wheelTravel||0)+d;
    c.wheelTurn=(c.wheelTurn||0)+wrap(c.yaw-heading);
    c.boosted=false;
    if(q.elapsed>=0&&!c.diversion){
      // A single event starts both the turn and the smoke. Anchor it to
      // the stationary pose even when a frame spans the braking boundary.
      begin(c,q.path,'veer');
      exhaust(c,f.clock-q.elapsed,0,q.stop);
    }
    if(dt<=remaining+1e-8)return;
    dt-=remaining;c.pivot=null;
  }
  const goal=min(c.cap,sqrt(2*5.7*c.limit)),previous=c.speed;
  const base=chase[c.type]?.low??boostBase(c),acc=acceleration(c);
  const braking=(c.mode==='skid'||c.alert>f.clock&&c.cap===0)?14.8:f.clock<=c.sprint+dt?pulseBrake(c):6.8*activity;
  c.speed=max(0,c.speed+clamp(goal-c.speed,-braking*dt,dt*acc));
  if(c.type===5||tracked(c.type))exhaust(c,f.clock,previous);
  // Rejoining the road is not a stop. Clamp this step at the join but
  // preserve the vehicle's momentum for the next step on the street.
  let d=min(c.limit,c.speed*dt,c.diversion?c.diversion.length-c.progress:Infinity);
  if(d<=1e-8){c.speed=0;return;}
  // The graph measures two straight legs. On the rounded inside lane
  // the same cursor step can move the car less than half that distance.
  // Correct only a free bend and keep the original stop/avoidance limits.
  const arc=(c.fastBend||c.rounded)&&!c.diversion&&c.limit>7&&dt<=1/60;
  const x=c.x,z=c.z;
  if(arc){
    const q=c.arcSample||(c.arcSample={});
    routePose(c,q,along(c,d));
    const chord=hypot(q.x-x,q.z-z);
    d=min(c.limit,d*clamp(d/max(chord,.001),.75,c.fastBend?2.4:1.85));
  }
  c.travelled+=d;
  const heading=c.yaw;
  const path=c.diversion;
  // Match wheel rotation to the projected travel during lateral slip.
  const roll=c.backing?-1:1;
  if(path){
    c.progress+=d;path.sample(c,c.progress);
    if(path.swing)c.backing=c.progress<path.length*.5;
    if(path.stop!==undefined&&c.progress>=path.stop-.00001){
      c.speed=0;c.waiting=2.2+f.rest()*2.3;c.cover=path.cover;delete path.stop;
    }
    if(c.progress>=path.length-.00001){
      const turned=c.mode==='turn',slid=c.mode==='skid';
      // Only a forward loop still needs to flip the route. A reverse
      // slide switched it when the driver originally changed gear.
      if(path.swing)c.backing=false;
      else if(turned)c.reverse=!c.reverse;
      c.s=path.exit;c.diversion=null;c.cool=f.clock+6;c.mode='road';c.pace=0;
      if(slid)c.evadeAt=f.clock+5;
      if(turned||slid)burst(c,f.clock);
      routePose(c,c,c.s);
    }
  }else{
    const next=along(c,d);
    c.s=c.route.loop?mod(next,c.route.length):clamp(next,0,c.route.length);
    routePose(c,c,c.s);
  }
  const dyaw=wrap(c.yaw-heading);
  const mid=heading+dyaw*.5;
  const wheelStep=path?.swing?(c.x-x)*sin(mid)+(c.z-z)*cos(mid):hypot(c.x-x,c.z-z)*roll;
  c.wheelTravel=(c.wheelTravel||0)+wheelStep;
  c.wheelTurn=(c.wheelTurn||0)+dyaw;
  if(c.pending&&c.travelled>=c.stop-1e-6){
    c.waiting=c.duration;c.stop=Infinity;c.speed=0;c.cover=c.pending;c.pending=null;
  }
  if(c.travelled>=c.trip-1e-6)c.retiring=true;
  c.boosted=!!c.pulse&&c.speed>base+.02;
}

 return {drive,prepare,obstacles,share,activity,haulStep,front,notice,pace,pulseCap,acceleration,pulseBrake,exhaust,pivotBrake}
 })();

 // Distance sampling keeps the driver's odometer independent of the
 // precomputed trip times, which are still authoritative for deliveries.
 const drivers=new WeakMap(),state={cars,vehicleSize,kill,update,cargo,ride,dust,wrecks:[],beginRide,beginFlight,pickYard,get travelling(){return transfer}};
 // Assault uses its own convoy clock and no refill lottery. Keep the
 // street geometry, suspension, vehicle IDs and collision list shared.
 if(transfer)state.formation={tree,vehicle,wake,motion:formationMotion};
 // The escort shares the road ahead of the pickup. At arrival it takes
 // the last available fork before the stop. On departure it starts beyond
 // the stop. Nobody else inherits permission to drive through this point.
 function escort(route,lead){
  const {points,ids,times}=route;
  const departing=drop&&!clear(points[0],points[0],STOP_MARGIN,drop);
  let stop=ids.length;
  if(drop){
   for(let i=0;i<ids.length;i++){
    if(departing&&times[i+1]<=lead)continue;
    const start=departing&&times[i]<lead?baseRide(route,lead):null;
    if(!clear(start?[start.x,start.z]:points[i],points[i+1],STOP_MARGIN,drop)){stop=i;break}
   }
  }
  let node;
  for(;stop>0;stop--){
   node=nodes[edges[ids[stop-1]].u];
   if(raw(node.a,points[stop])>.01)node=nodes[edges[ids[stop-1]].v];
   if(stop===ids.length||node.e.some(e=>e.id!==ids[stop-1]&&!allies?.closed[e.id]))break
  }
  if(!stop||times[stop]<lead)return null;
  const r={points:points.slice(0,stop+1),ids:ids.slice(0,stop),times:times.slice(0,stop+1),seconds:times[stop]};
  while(r.seconds<route.seconds+lead+.3){
   const next=node.e.find(e=>e.id!==r.ids.at(-1)&&!allies?.closed[e.id]&&!r.points.includes(pos(e.to)));
   if(!next)break;
   node=nodes[next.to];r.points.push(node.a);
   r.ids.push(next.id);r.seconds+=next.w/[16,13,10,7][next.i];r.times.push(r.seconds)
  }
  return r
 }
 // Validate actual fillets and detours, not just the gap at the gate.
 // Some pickup routes double back over the last part of the escort route.
 function leadFits(route,through,lead,kind){
  for(let t=0;t<route.seconds+.12;t+=.12){
   const q=ride(route,t),b=ride(through,t+lead,.76,kind);
   const dx=q.x+1.52*sin(q.yaw)-b.x,dz=q.z-1.52*cos(q.yaw)-b.z;
   if(dx*dx+dz*dz<56.25&&abs(q.y-b.y)<3.9)return false
  }
  return true
 }
 function beginRide(route,yard){
  if(yard==null&&p.yids)yard=p.yids.findIndex(i=>raw(pos(i),route.points[0])<.01||raw(pos(i),route.points.at(-1))<.01);
  transfer=true;cars.length=0;convoy=[];reserve(null,yard);
  if(Math.random()<.65){
   const lead=rnd(2.35,3.05),through=escort(route,lead);
   if(through&&dist(baseRide(through,lead,.76),baseRide(route,0))>10){
    const kind=Math.floor(Math.random()*3);
    if(leadFits(route,through,lead,kind)){
     const c=vehicle(kind,true,through);
     Object.assign(c,ride(through,lead,.76,c.kind),{lead,mode:'road',jam:false});
     reserveTrip(through)
    }
   }
  }
  reserveTrip(route);allies=graph(0);
  for(let i=0;i<2;i++)spawn(null)
 }
 function conflicts(car,origin,stop){
  if(car.kind===8)return false;
  const unsafe=q=>!car.friendly&&dist(q,origin)<STREET_MARGIN||stop&&dist(q,stop)<STOP_MARGIN;
  if(unsafe(car)||car.route.points.some((a,i)=>i&&(
    !car.friendly&&!clear(car.route.points[i-1],a,STREET_MARGIN,origin)||
    !clear(car.route.points[i-1],a,STOP_MARGIN,stop))))return true;
  // A diversion may leave a safe road and sweep into the next yard.
  const c=drivers.get(car);
  if(c?.diversion||c?.pivot){
   // During braking either exit can still be selected on the next frame.
   const paths=c.diversion?[c.diversion]:c.pivot.elapsed<0?c.pivot.exits:[c.pivot.path];
   const q={};
   for(const path of paths)for(let d=c.diversion?c.progress:0;d<path.length;d+=.5){
    path.sample(q,d);if(unsafe(q))return true
   }
  }
  return false
 }
 // A hunt can move the drop onto a later segment of an allied trip.
 // Keep the car on its current street and pick another continuation.
 function rerouteFriend(car){
  const edge=edges[car.edgeId];
  if(!car.friendly||!edge||!drop||dist(car,drop)<STOP_MARGIN)return false;
  const a=pos(edge.u),b=pos(edge.v),q=Geo.project([car.x,car.z],a,b);
  if(raw(q,[car.x,car.z])>3)return false;
  let forward=(b[0]-a[0])*sin(car.yaw)>(b[1]-a[1])*cos(car.yaw);
  for(let trial=0;trial<2;trial++,forward=!forward){
   const end=forward?b:a;
   if(raw(q,end)<.25||!clear(q,end,STOP_MARGIN,drop))continue;
   car.route=localRoute(edge,q,forward,rates[car.kind],allies);
   drivers.delete(car);
   return true
  }
  return false
 }
 function pickYard(pool){
  // In hunt, prefer unoccupied yards which preserve the most journeys.
  // Random ties keep successive deployments unpredictable.
  let score=Infinity,choices=[];
  for(const i of pool){
   const h=p.starts[i],stop=stopAt(i);let cost=0;
   for(const c of cars)if(conflicts(c,h,stop))cost+=dist(c,h)<STREET_MARGIN?STREET_CAP+1:1;
   if(cost<score){score=cost;choices=[]}
   if(cost===score)choices.push(i)
  }
  return choices[Math.floor(Math.random()*choices.length)]
 }
 function beginFlight(point,yard){
  if(point&&yard==null)yard=p.starts?.findIndex(h=>dist(point,h)<.01);
  if(!transfer){
   if(point&&(!home||dist(point,home)>.01)){
    reserve(point,yard);
    // Only the hunt changes yards between flights. Keep the rest of the
    // fleet, their velocities and wreck avoidance untouched across cuts.
    for(let i=cars.length-1;i>=0;i--){
     const car=cars[i];
     if(!conflicts(car,home,drop))continue;
     if(unique(car.kind)?!patrol(car.kind,car):!rerouteFriend(car))kill(car)
    }
    const missing=STREET_CARS-cars.filter(c=>c.kind!==8&&!c.cargo&&!unique(c.kind)).length;
    for(let i=0;i<missing;i++)spawn(null);
   }
   return false
  }
  convoy=[];reserve(point,yard);
  transfer=false;cars.length=0;fillDelay=localDelay=0;
  for(let i=0;i<STREET_CARS;i++)spawn(null);
  deploy();
  if(Math.random()<.1)helicopter();
  return true
 }
 const f={clock:0,wrecks:[],ai:Math.random,rest:Math.random,notice:Math.random,map:{
  lake:{depth:(x,z)=>max(0,-Geo.bank(p,[x,z]))},lots:p.groups.map(g=>({x:g.v[0],z:g.v[1]}))
 }};
 let version=0;
 function turnCap(bend){return min(23,12.5/sin(min(PI/2,bend*.85)))}
 function streetLimits(r,s,d){
  // Two sweeps of the original worksLimit braking envelope, at graph knots.
  const limits=new Float32Array(d.length).fill(60);
  // A slight street bend should not erase a whole acceleration. Sharp
  // intersections, gates and industrial lanes still require braking.
  const chaseLimits=new Float32Array(d.length).fill(60);
  for(let i=1;i<s.length;i++){
   const bend=abs(wrap(s[i].yaw-s[i-1].yaw));
   if(bend>.19)limits[i]=10.2-5.8*clamp(bend/.7,0,1);
   if(bend>.22)chaseLimits[i]=turnCap(bend)
  }
  function smooth(a,k){
   for(let i=1;i<d.length;i++)a[i]=min(a[i],sqrt(a[i-1]**2+k*s[i-1].len));
   for(let i=s.length-1;i>=0;i--)a[i]=min(a[i],sqrt(a[i+1]**2+k*s[i].len))
  }
  smooth(limits,12);smooth(chaseLimits,18);
  return (c,cur,route=c.route)=>{
   const i=c.leg;
   route.width=[9.4,7.3,5.6,4.2][cur.i];
   const open=chase[c.type]&&c.pursuit&&!c.backing&&cur.i<3&&!cur.site;
   c.fastBend=open&&(c.s-d[i]<7&&chaseLimits[i]<=23||d[i+1]-c.s<7&&chaseLimits[i+1]<=23);
   const a=open?chaseLimits:limits,k=open?18:12;
   const cap=open?c.top:(c.pulse?c.top:speed(rates[c.type]))*roadFactor[cur.i];
   // Finish braking at turn-in, then build speed through the apex. A
   // short gap between pulses is already handled by the engine governor.
   const at=open?clamp(c.s+(c.reverse?-6:6),0,r.total):c.s;
   let j=i;
   while(j>0&&d[j]>at)j--;
   while(j+1<s.length&&d[j+1]<at)j++;
   return min(cap,sqrt(a[j]**2+k*max(0,at-d[j])),sqrt(a[j+1]**2+k*max(0,d[j+1]-at)))
  };
 }
 // Assault owns the route cursor and junction reservations. The regular
 // street controller owns acceleration, visibility, tyres and evasive cues.
 // No entity is added to the ambient spawn/despawn scheduler here.
 const assaultDrivers=new WeakMap();
 function formationRoute(r){
  const q=prepare(r);
  if(!q.streetLimit)q.streetLimit=streetLimits(r,q.s,q.d);
  // Assault paths use metres for both their time and distance samples.
  return {length:r.total,envelope:q.streetLimit,sample(out,s){
   const b=baseRide(r,s,1);
   out.x=b.x;out.y=b.y;out.z=b.z;out.yaw=wrap(PI-b.yaw);out.edgeId=b.edgeId
  }}
 }
 function formationMotion(car,dt,clock,cam,options={}){
  const {roadClass=2,site=false,width=0,free=Infinity,evade=false,canTurn=false}=options;
  const r=car.route,kind=car.kind,cruise=Race.types[kind][2];
  const sight=evade&&!car.friendly&&cam&&cam.kind==null&&
   Number.isFinite(cam.x+cam.y+cam.z+cam.yaw);
  let c=assaultDrivers.get(car);
  if(!c||clock-c.last>max(.25,dt*2)||clock<c.last){
   c={type:kind,special:tracked(kind)?'tracked':null,mode:'road',friendly:car.friendly,
    sprint:0,evadeAt:0,cooldown:0,turned:false,alert:0,previous:car.speed};
   assaultDrivers.set(car,c)
  }
  if(r!==c.source){
   c.source=r;c.leg=0;c.route=formationRoute(r)
  }
  c.last=clock;c.speed=car.speed;c.yaw=wrap(PI-car.yaw);c.edgeId=car.edgeId;
  c.x=car.x;c.y=car.y;c.z=car.z;c.puffs=car.puffs;
  c.s=clamp(options.s??car.phase??0,0,r.total);
  while(c.leg>0&&c.s<r.times[c.leg])c.leg--;
  while(c.leg+1<r.ids.length&&c.s>=r.times[c.leg+1])c.leg++;
  const edge=edges[r.ids[c.leg]]||{i:roadClass,site:true};
  f.clock=clock;
  let ahead=false,turn=false,offset=0,slip=0,pivot=false,pivotDelta=0;
  if(sight)ahead=Drivers.notice(c,cam,f);
  else{
   c.pursuit=false;c.alert=c.sprint=c.cooldown=0;c.rearChecked=false;c.dodge=null;
   c.turned=false
  }
  Drivers.pace(c,clock);
  c.pulse=0;
  let goal=clock<c.sprint?Drivers.pulseCap(c,clock):cruise;
  goal=min(goal,c.route.envelope(c,edge));
  const open=width>.3&&free>14&&!site&&!edge.site&&edge.i<3;
  // Validate rare detours against the same hull, grade, wrecks and scenery
  // as in free hunt. Priority/yield decisions still override lateral motion.
  if(sight&&open&&!c.dodge&&clock>=c.evadeAt&&(ahead||tracked(kind)&&c.pursuit)){
   const near=d=>cars.some(q=>q!==car&&q.kind!==8&&abs(q.y-car.y)<4&&dist(q,car)<d);
   const lateral=(cam.x-c.x)*cos(c.yaw)-(cam.z-c.z)*sin(c.yaw);
   c.evadeAt=clock+.38;
   if(tracked(kind)&&c.pursuit&&!near(38)){
    syncWrecks();
    const paths=Maneuvers.veer(c,f.map,f.wrecks);
    const path=paths.find(q=>q.side*lateral<0)||paths[0];
    if(path&&path.advance<=free){
     c.dodge={path,at:car.s,rotation:-path.turn,brake:max(14.8,c.speed/Drivers.pivotBrake),expires:clock+5};
     c.evadeAt=clock+3.1
    }
   }else if(chase[kind]&&ahead&&free>35&&!near(50)&&Drivers.front(c,cam)){
    const headOn=cos(cam.yaw-car.yaw)<-.78&&abs(lateral)<=5.5;
    if(headOn&&c.speed>=7&&width>.65){
     syncWrecks();
     const path=Maneuvers.skid(c,f.map,f.wrecks,lateral>0?-1:1,min(width,c.route.width*.5+.7));
     if(path&&path.advance<=free){
      c.dodge={path,at:car.s,expires:clock+6,skid:true};
      c.evadeAt=clock+6
     }
    }
    if(!c.dodge&&canTurn&&!c.turned&&!c.pursuit&&c.alert>clock){
     syncWrecks();
     if(Maneuvers.turn(c,f.map,f.wrecks)){
      c.turned=turn=true;c.alert=0;c.evadeAt=clock+6
     }
    }
   }
  }
  let brake=clock<=c.sprint+dt&&c.sprint>0?Drivers.pulseBrake(c):6.8*Drivers.activity;
  const dodge=c.dodge;
  if(dodge){
   const {path,at}=dodge,progress=clamp((car.s-at)/path.advance,0,1);
   if(clock>=dodge.expires||progress>=1||!open)c.dodge=null;
   else if(dodge.rotation){
    goal=0;pivot=true;
    brake=dodge.brake;
    if(c.speed<.001){
     if(!dodge.started){
      dodge.started=true;dodge.at=car.s;
      Drivers.exhaust(c,clock,0,c)
     }
     pivotDelta=G.DronSteering.sweep(dodge.rotation,dodge.omega||0,dt,1.7,8.5);
     dodge.omega=pivotDelta/dt;
     dodge.rotation-=pivotDelta;
     if(abs(dodge.rotation)<1e-8)dodge.rotation=0
    }
   }else{
    const q={};
    path.sample(q,progress*path.length);
    const b=baseRide(r,c.s,1);
    offset=clamp((q.x-b.x)*cos(b.yaw)+(q.z-b.z)*sin(b.yaw),-width,width);
    slip=clamp(wrap(PI-q.yaw-b.yaw),-.48,.48);
    if(dodge.skid&&progress<.5){goal=min(goal,4.4);brake=14.8}
   }
  }
  if(!c.dodge&&chase[kind]&&dt>0&&(c.pulse||car.slip||c.fastBend)){
   // Share the street tyre swing model without consuming route distance.
   const pose={slip:-(car.slip||0),cargo:true};
   cornerPose(c,pose,dt);slip=-pose.slip
  }else c.tangent=c.yaw;
  if(kind===5||tracked(kind)){
   if(!pivot)Drivers.exhaust(c,clock,c.previous);
   car.puffs=c.puffs
  }
  c.previous=c.speed;
  return {speed:goal,accel:Drivers.acceleration(c),brake,turn,offset,slip,pivot,pivotDelta,
    boosted:!!c.pulse&&c.speed>(chase[kind]?.low??cruise)+.02,pursuit:!!c.pursuit,pulse:c.pulse}
 }
 function driver(car){
  const r=car.route,{s,d}=prepare(r);
  const segments=s.map((l,i)=>({x:r.points[i][0],z:r.points[i][1],start:d[i],length:l.len,dx:l.x,dz:l.z}));
  function sample(out,m){
   if(r.loop)m=(m%r.total+r.total)%r.total;
   let i=0,k=s.length;
   while(i+1<k){let j=(i+k)>>1;if(d[j]<=m)i=j;else k=j}
   const time=r.times[i]+(r.times[i+1]-r.times[i])*(m-d[i])/s[i].len;
   const q=baseRide(r,time,.88,true,car.kind);
   out.rounded=m-d[i]<s[i].arc&&s[i].arc>2.4||
     i+1<s.length&&d[i+1]-m<s[i+1].arc&&s[i+1].arc>2.4;
   out.x=q.x;out.y=q.y;out.z=q.z;out.yaw=wrap(PI-q.yaw);out.edgeId=q.edgeId;out.leg=i
  }
  // A single overhead ray also sees pipes, gates, crane beams and wires.
  // Require continuous roof coverage along both sides of the actual body.
  function sheltered(q,type){
   const [w,h,l]=vehicleSize[type],S=sin(q.yaw),C=cos(q.yaw);
   const overhead=q.y+max(3.55,h+.42);
   if(world.roof(q.x,q.z)<overhead)return false;
   if(p.industrialGates?.some(g=>hypot(g.q[0]-q.x,g.q[1]-q.z)<l*.5+1.6))return false;
   for(const v of [-l*.49,0,l*.49])for(const u of [-max(1.38,w*.48),0,max(1.38,w*.48)]){
    const x=q.x+C*u+S*v,z=q.z+C*v-S*u;
    if(world.roof(x,z)<overhead||world.hit?.(x,q.y+h,z)||world.hit?.(x,q.y+.7,z))return false
   }
   return true
  }
  function shelter(c,f){
   if(!world.roof)return;
   for(const run of [18,22,26]){
    const q={};sample(q,c.s+(c.reverse?-run:run));
    for(const side of [1,-1]){
     const offset=route.width*.5+1.4;
     const x=q.x+side*offset*cos(q.yaw),z=q.z-side*offset*sin(q.yaw);
     if(!sheltered({x,z,yaw:q.yaw,y:world.road(x,z,q.edgeId)},c.type))continue;
     const path=Maneuvers.pullOff(c,f.map,f.wrecks,side,offset,run);
     if(path){path.cover={kind:'canopy',x,z};return path}
    }
   }
  }
  const route={sample,segments,width:7,length:r.total,shelter,loop:r.loop};
  const c={id:car.id,route,s:0,type:car.kind,speed:car.speed,travelled:0,wheelTravel:0,wheelTurn:0,
   special:car.kind===7?'cameo':car.kind===MOBILE_AA?'tracked':null,stop:Infinity,trip:r.loop?Infinity:r.total,friendly:car.friendly,waiting:0,
   pan:0,flare:5,beat:rnd(3,9),version};
  sample(c,0);
  const envelope=streetLimits(r,s,d);
  c.envelope=()=>envelope(c,edges[r.ids[c.leg]]);
  // Check successive metres along the actual driven lane. A roof can
  // span multiple graph edges or be far from their midpoints.
  if(world.roof&&f.rest()<.68){
   const q={};
   for(let m=25;m<r.total-10;m+=2.4){
    sample(q,m);
    if(!sheltered(q,c.type))continue;
    c.pending={at:m,kind:'roof'};c.stop=m;c.duration=rnd(2.8,6.1);break
   }
  }
  if(car.kind===5)c.initialBeat=c.beat;
  drivers.set(car,c);return c
 }
 // Independent scenery animation. The cupola scans, holds for a short
 // volley, eases back and rests. No changes to steering or the game RNG.
 function apcCue(c,dt){
  c.flare+=dt;c.beat-=dt;
  if(c.beat<=0){
   const n=c.take=(c.take||0)+1;
   const beat=c.initialBeat+n*3.79;
   c.sweep=(n%2===1?1:-1)*(.86+.62*sin(beat*.96)+.25);
   c.panAge=-c.beat;c.beat+=7.5+2.6*cos(beat);
   c.rounds=4+Math.floor(1.97+1.96*sin(beat*1.41));c.nextRound=1.72;c.volley=0
  }else if(c.panAge!=null)c.panAge+=dt;
  if(c.panAge==null)return;
  const t=c.panAge;
  const ease=a=>{a=clamp(a,0,1);return a*a*(3-2*a)};
  c.pan=c.sweep*ease(t/1.53)*(1-ease((t-2.71)/1.62));
  if(t>=c.nextRound&&c.volley<c.rounds){
   c.flare=t-c.nextRound;c.nextRound+=.119;c.volley++
  }
 }
 // Keep route tangents separate from body heading. The nose is anchored
 // near the front axle, so the outward displacement falls on the rear.
 // The exported transform is shared by the renderer, collision and replay.
 function cornerPose(c,car,dt){
  const prev=c.tangent??c.yaw;
  c.tangent=c.yaw;
  const edge=edges[c.edgeId];
  const open=chase[c.type]&&edge&&edge.i<3&&!edge.site&&!c.backing&&
    !c.diversion&&!c.pivot&&c.mode==='road'&&dt>0&&dt<.25;
  if(!open){car.slip=0;return}
  const rate=wrap(c.yaw-prev)/dt;
  const grip=clamp((c.speed-5)/4,0,1);
  const [width,h,len]=vehicleSize[c.type],pivot=len*.29;
  // Reserve at most 60 cm for the rear swing, including long trucks.
  const limit=min(c.type<3?.149:.098,.59/(pivot+len*.5));
  // A long chassis spans a wider steering transition. Retain the
  // same rear swing during a burst, even on the more gradual entry.
  const response=c.rounded?.63*(7.45+.23*len)/6.8:.63;
  const target=c.pulse||c.fastBend?limit*grip*clamp(rate*response,-1,1):0;
  let slip=car.slip||0;
  slip+=(target-slip)*(1-Math.exp(-dt*(abs(target)>abs(slip)?13:7.8)));
  car.slip=0;
  if(abs(slip)<.0008)return;
  const sx=sin(c.yaw),sz=cos(c.yaw);
  // Fade the swing next to a wall or a settled wreck. Never put a rear
  // corner into a closed gate or across the reserved launch boundary.
  for(let n=0;n<3;n++,slip*=.5){
   const angle=c.yaw+slip,xDir=sin(angle),zDir=cos(angle);
   const x=c.x+pivot*(sx-xDir),z=c.z+pivot*(sz-zDir);
   if(home&&!c.friendly&&hypot(home.x-x,home.z-z)<START_RADIUS+hypot(width,len)/2+.4)continue;
   if(drop&&hypot(drop.x-x,drop.z-z)<STOP_MARGIN)continue;
   const side=Math.sign(slip)*width*.5;
   const X=x-xDir*len*.5-zDir*side,Z=z-zDir*len*.5+xDir*side;
   if(world.hit&&(world.hit(X,c.y+.67,Z)||world.hit(X,c.y+h*.79,Z)||world.hit(X,c.y+h*.96,Z)))continue;
   if(f.wrecks.length&&Maneuvers.wreckHit(f.wrecks,{x,z},zDir,xDir,c.y,h,width*.5,len*.5))continue;
   car.slip=slip;car.x=x;car.z=z;car.yaw=wrap(PI-angle);
   if(!car.cargo)car.wheelTurn-=slip;
   return
  }
 }
 // Four separating axes over the current hulls. Allow for the armour
 // cages and the rear swing of a drifting vehicle. This last guard
 // also covers a path changing direction during the current tick.
 function publicHull(car){
  return {x:car.x,y:car.y,z:car.z,yaw:PI-car.yaw,type:car.kind}
 }
 function touching(a,b){
  const x=b.x-a.x,z=b.z-a.z;
  if(x*x+z*z>121||abs(a.y-b.y)>3.9)return false;
  const [w,,l]=vehicleSize[a.type],[W,,L]=vehicleSize[b.type];
  const m=.19+(a.type>=5?.35:0)+(b.type>=5?.35:0);
  const ca=cos(a.yaw),sa=sin(a.yaw),cb=cos(b.yaw),sb=sin(b.yaw);
  const c=abs(ca*cb+sa*sb),s=abs(ca*sb-sa*cb);
  return abs(ca*x-sa*z)<(w+W*c+L*s)/2+m&&abs(sa*x+ca*z)<(l+L*c+W*s)/2+m&&
    abs(cb*x-sb*z)<(W+w*c+l*s)/2+m&&abs(sb*x+cb*z)<(L+l*c+w*s)/2+m
 }
 // One timed truck can arrive earlier after a burst. Reserve the actual
 // merge, rather than relying on headings that only meet after the bend.
 // At most two deliveries are active. Look ahead five times per second.
 const fixedLanes=new WeakMap();
 function mergeQueue(a,b){
  if(abs(a.x-b.x)>65||abs(a.z-b.z)>65)return;
  if(f.clock>=(a.checkMerge||0)||a.peer!==b){
   a.checkMerge=f.clock+.2;a.peer=b;
   const path=c=>{
    const truck=c.car,out=[truck];
    for(let i=1;i<=13;i++)out.push(ride(truck.route,truck.phase+.24*i,.68,truck.kind));
    return out
   };
   const A=path(a),B=path(b);
   let iA=14,iB=14;
   for(let i=0;i<A.length;i++)for(let j=0;j<B.length;j++){
    const u=A[i],v=B[j];
    if(abs(u.y-v.y)>3.9||(u.x-v.x)**2+(u.z-v.z)**2>12**2)continue;
    iA=min(iA,i);iB=min(iB,j)
   }
   if(iA===14)a.first=null;
   else if(!a.first||!iA||!iB)a.first=iA<=iB?a:b;
   const pathWait=a.first===a?B:A,at=a.first===a?iB:iA;
   a.space=a.first?max(0,dist(pathWait[0],pathWait[at])-3):Infinity
  }
  if(a.first){
   const wait=a.first===a?b:a;
   wait.limit=min(wait.limit,a.space)
  }
 }
 // One five-second stop every thirty seconds, offset by half a period.
 // If a vehicle arrives under a roof, it has up to four seconds to find
 // open sky. A missed window expires instead of joining the next volley.
 function mobileStop(c){
  const elapsed=f.clock-patrolStart+(c.type===MOBILE_AA?15:0);
  const cycle=Math.floor(elapsed/30),t=elapsed-cycle*30;
  if(t>27&&launchOpen(world,c))c.cap=min(c.cap,6*(30-t));
  if(!cycle||t>=9)return false;
  if(c.deployed===cycle){
   if(f.clock-c.haltTime>=5)return false;
   if(!launchOpen(world,c)){c.haltTime=-Infinity;return false}
  }else{
   if(t>4||c.pivot)return false;
   if(!launchOpen(world,c)){
    c.waiting=0;
    return false
   }
   c.cap=0;
   if(c.speed>.2)return false;
   c.deployed=cycle;c.haltTime=f.clock
  }
  c.speed=0;c.boosted=false;c.jamTime=0;
  return true
 }
 function syncWrecks(){
  // An impact can move the same wreck object before it comes to rest.
  // Refresh only for material changes, preserving the cheap static path.
  const roadDebris=roadWrecks();
  if(roadDebris.length!==f.wrecks.length||roadDebris.some((w,i)=>{
   const q=f.wrecks[i];
   return w!==q.source||abs(w.x-q.x)>.2||abs(w.z-q.z)>.2||abs(w.y-q.y)>.25||
    abs(PI-(w.yaw||0)-q.yaw)>.08||(w.kind??3)!==q.type
  })){
   f.wrecks=roadDebris.map(w=>({x:w.x,y:w.y??world.floor(w.x,w.z),z:w.z,yaw:PI-(w.yaw||0),type:w.kind??3,source:w}));version++
  }
 }
 function runDrivers(dt,player){
  const street=[],active=[],fleet=[];
  for(const car of cars)if(car.cargo||car.lead){
   let lane=fixedLanes.get(car);
   if(!lane){
    lane={type:car.kind,id:car.id,friendly:car.friendly,fixed:true,car};
    fixedLanes.set(car,lane)
   }
   Object.assign(lane,publicHull(car),{speed:car.speed,cap:Infinity,limit:Infinity});
   // The tablet advances a delivery by many seconds in one update. Keep
   // the endpoint free while street drivers negotiate their final turns.
   if(dt>.25&&car.cargo&&car.phase+dt<car.route.seconds){
    const pose=ride(car.route,car.phase+dt,.68,car.kind);
    Object.assign(lane,pose,{yaw:PI-pose.yaw,speed:0})
   }
   fleet.push(lane)
  }
  syncWrecks();
  for(const car of cars)if(!car.cargo&&!car.lead&&car.kind!==8){
   const c=drivers.get(car)||driver(car);
   if(c.version!==version){
    c.version=version;
    if(c.blocks)c.blocks=Drivers.obstacles(c,f.wrecks);
    if(c.diversion&&(c.mode==='pass'||c.mode==='yield'||c.diversion.swing))Maneuvers.recheck(c,f);
    c.tryPass=0
   }
   street.push(car);active.push(c);fleet.push(c)
  }
  const view=player?{pos:{x:player.x,z:player.z,y:player.y??world.floor(player.x,player.z)+2},yaw:PI-(player.yaw||0)}:null;
  // Limit work on long clock jumps in the tablet. Cargo still takes the
  // exact elapsed time. Ordinary traffic integrates at up to 60 Hz in play.
  const ticks=max(1,min(15,Math.ceil(dt*60))),step=dt/ticks;
  for(let n=0;n<ticks;n++){
   f.clock+=step;
   for(const c of active){
    c.waiting=max(0,c.waiting-step);c.limit=c.waiting?0:max(0,c.stop-c.travelled);
    Drivers.prepare(c,step,fleet,c.friendly?null:view,f);
    if(!c.diversion&&!c.pivot)c.cap=min(c.cap,c.envelope());
    c.close=false;
   }
   for(let i=0;i<fleet.length;i++)for(let j=i+1;j<fleet.length;j++){
    const a=fleet[i],b=fleet[j];
    if(abs(a.x-b.x)>60||abs(a.z-b.z)>60)continue;
    if(a.fixed&&b.fixed)mergeQueue(a,b);else Drivers.share(a,b)
   }
   for(const c of active){
    const path=c.diversion;
    if(path?.yieldTo){
     const q=path.yieldTo;
     // The vehicle we let through can turn away without ever crossing
     // our position. Release the shoulder when it leaves or stops short.
     path.held=c.speed<.3?(path.held||0)+step:0;
     const passed=((q.x-c.x)*sin(q.yaw)+(q.z-c.z)*cos(q.yaw))*(q.backing?-1:1);
     if(!fleet.includes(q)||passed>7||dist(c,q)>63||path.held>1.3)delete path.yieldTo;
     else c.limit=min(c.limit,max(0,path.stand-c.progress))
    }
    const before=c.close?{
     x:c.x,y:c.y,z:c.z,yaw:c.yaw,edgeId:c.edgeId,leg:c.leg,rounded:c.rounded,s:c.s,travelled:c.travelled,
     wheelTravel:c.wheelTravel,wheelTurn:c.wheelTurn,progress:c.progress,mode:c.mode,
     diversion:c.diversion,backing:c.backing,reverse:c.reverse,waiting:c.waiting,
     pivot:c.pivot?{...c.pivot}:null
    }:null;
    // Keep a deployed vehicle in the collision and right-of-way checks.
    if(unique(c.type)&&mobileStop(c))continue;
    Drivers.drive(c,step,f);
    if(before&&fleet.some(o=>o!==c&&touching(c,o))){
     Object.assign(c,before);c.speed=0;c.boosted=false;
    }
    c.jamTime=!c.waiting&&c.speed<.25?(c.jamTime||0)+step:0;
    if(c.jamTime>5&&!c.route.loop)c.retiring=true;
    if(c.type===5)apcCue(c,step);
    if(c.diversion||c.pivot)c.y=world.road(c.x,c.z,c.edgeId)
   }
  }
  for(const v of fleet)if(v.fixed)v.car.clearance=min(v.cap,sqrt(11.4*v.limit));
  for(let i=0;i<active.length;i++){
   const c=active[i],car=street[i];
   Object.assign(car,{x:c.x,y:c.y,z:c.z,yaw:wrap(PI-c.yaw),edgeId:c.edgeId,speed:c.speed,
    wheelTravel:c.wheelTravel,wheelTurn:-c.wheelTurn,travelled:c.travelled,backing:!!c.backing,
    mode:c.mode,pan:-c.pan,flare:c.flare,pulse:c.pulse,boosted:c.boosted,pursuit:!!c.pursuit,
    puffs:c.puffs,waiting:c.waiting,cover:c.cover,s:c.s,phase:c.s/c.route.length*car.route.seconds});
   if(unique(car.kind)){
    const t=f.clock-(c.haltTime??-Infinity);
    car.salvoCycle=t<5?c.deployed:0;
    car.salvoTime=t<5?t:0;
    const k=car.salvoCycle?clamp(min(t/1.45,(5-t)/1.45),0,1):0;
    car.rackLift=k*k*(3-2*k)
   }
   cornerPose(c,car,dt);
   if(car.slip&&c.close){
    const hull=publicHull(car);
    if(fleet.some(o=>o!==c&&touching(hull,o))||
       cars.some(o=>o!==car&&o.kind!==8&&o.slip&&touching(hull,publicHull(o)))){
     car.x=c.x;car.z=c.z;car.yaw=wrap(PI-c.yaw);car.slip=0;car.wheelTurn=-c.wheelTurn
    }
   }
   if(c.retiring&&!c.route.loop&&(!player||dist(car,player)>120))kill(car)
  }
 }
 function wake(car,dt,clock=f.clock){
  G.DronSteering.wheels(car,dt);
  car.clock=clock;
  car.wheelAngle=car.wheelTravel/radii[car.kind];
  const sn=sin(car.yaw),cs=cos(car.yaw),H=(u,v)=>world.road(car.x+sn*v+cs*u,car.z-cs*v+sn*u,car.edgeId);
  const pitch=clamp(atan2(H(0,1.8)-H(0,-1.8),3.6),-.29,.29);
  const roll=clamp(atan2(H(.9,0)-H(-.9,0),1.8),-.2,.2);
  // Keep the driver's exact position and wheel paths. Blend the grade with
  // sprung-body lean and brake dive before exporting the pose to replay and
  // contact. The unfrozen camera is deliberately irrelevant to this motion.
  const k=1-Math.exp(-11*dt);
  const roadClass=edges[car.edgeId]?.i??3,gravel=roadClass>=2||edges[car.edgeId]?.dirt;
  const turn=dt>0?clamp(wrap(car.yaw-(car.lastHeading??car.yaw))*car.speed/dt,-9,9):0;
  const acc=dt>0?clamp((car.speed-(car.lastSpeed??car.speed))/dt,-7,5):0;
  const sprung=tracked(car.kind)?.23:car.kind>=3?.68:1;
  const paving=(gravel?.013:.003)*min(1,abs(car.speed)*.21);
  const irregularity=.54*sin(car.x*.9+car.z*.63)+.46*sin(car.z*1.98-car.x*1.56);
  car.pitch+=(pitch+sprung*(.0028*acc+paving*irregularity)-car.pitch)*k;
  car.roll+=(roll+sprung*(.0032*turn+paving*(sin(car.z*.86-car.x*1.4)-irregularity))-car.roll)*k;
  car.lastHeading=car.yaw;car.lastSpeed=car.speed;
  if(clock>=(car.nextPuff||0)){
   const trail=car.trail=car.trail?.slice(-21)||[];
   const grit=(gravel?1.19:roadClass?.69:.47)+abs(turn)*.031+abs(car.slip||0)*2.1;
   trail.push({x:car.x,z:car.z,yaw:car.yaw,time:clock,speed:car.speed,ground:car.y,grit});
   car.nextPuff=clock+.064
  }
 }
 // Keep a separate route cursor so a resumed delivery retains the exact
 // distance earned during a chase. Never rewrite a saved street or its ETA.
 const haulers=new WeakMap();
 function haulPose(car,dt,player){
  const r=car.route,age=car.age-dt,{s,d}=prepare(r);
  const old=car.phase,credit=max(0,r.seconds-MIN_HAUL-(old-age));
  if(dt===0)return;
  let driver=haulers.get(car);
  if(!driver&&(car.slip||player&&!car.friendly&&dist(player,car)<60&&credit>0)){
   driver={type:3,turned:true,mode:'road',special:'haul',speed:car.speed,cooldown:0,sprint:0};
   haulers.set(car,driver)
  }
  let phase=old+dt;
  car.pulse=0;car.boosted=car.pursuit=false;
  if(driver&&dt<=.25&&credit>1e-8){
   Object.assign(driver,{x:car.x,y:car.y,z:car.z,yaw:PI-car.yaw});
   let i=driver.index||0;
   while(i+1<s.length&&r.times[i+1]<=old)i++;
   driver.index=i;
   const v=s[i].len/(r.times[i+1]-r.times[i]);
   const cur=edges[r.ids[i]];
   let cap=cur&&cur.i<3&&!cur.site?chase[3].first:v;
   if(cap>v){
    // Use the same turn limit as the street drivers. Wreck avoidance and
    // the final driveway always have priority over the faster clock.
    const m=(old-r.times[i])*v+d[i];
    for(let j=i;j<s.length-1&&d[j+1]-m<36;j++){
     const bend=abs(wrap(s[j+1].yaw-s[j].yaw));
     if(bend>.22)cap=min(cap,sqrt(turnCap(bend)**2+18*max(0,d[j+1]-m)))
    }
    if(state.wrecks.some(w=>dist(car,w)<42)||cars.some(q=>q!==car&&q.kind!==8&&abs(q.y-car.y)<4&&dist(q,car)<25))cap=v
   }
   phase=old+Drivers.haulStep(driver,player,f.clock,dt,v,credit,cap);
   car.pulse=driver.pulse;car.pursuit=driver.pursuit;
   car.boosted=!!car.pulse&&driver.speed>v+.005
  }
  car.phase=min(phase,car.age+max(0,r.seconds-MIN_HAUL));
  const pose=ride(r,car.phase,.68,car.kind);
  Object.assign(car,pose);
  if(driver){
   if(driver.hot)car.speed=driver.speed;
   if(dt>.25||credit<=1e-8){driver.speed=car.speed=pose.speed;driver.hot=driver.pursuit=false;driver.sprint=0;}
   driver.yaw=PI-pose.yaw;driver.edgeId=pose.edgeId;driver.pulse=car.boosted?car.pulse:0;
   driver.x=car.x;driver.y=car.y;driver.z=car.z;
   cornerPose(driver,car,dt)
  }
 }
 function update(dt,player,rideTime){
  const arrivals=[];
  if(!Number.isFinite(dt)||dt<0)return arrivals;
  const focus=player&&Number.isFinite(player.x)&&Number.isFinite(player.z);
  let nearby=false,count=0,air=false;
  if(dt>0)runDrivers(dt,focus?player:null);
  for(let i=cars.length-1;i>=0;i--){
   const c=cars[i];c.age+=dt;
   if(c.kind===8){
    if(c.age>=2*c.leg+c.wait){kill(c);continue}
    air=true;airPosition(c);continue
   }
   if(c.lead){
    // Entry film skips part of the route before the first live tick.
    const cut=dt===0&&Number.isFinite(rideTime);
    if(cut)c.age=rideTime;
    const x=c.x,z=c.z,yaw=c.yaw;
    const q=ride(c.route,c.age+c.lead,.76,c.kind);
    if(c.age+c.lead>=c.route.seconds)q.speed=0;
    Object.assign(c,q);
    if(!cut){c.wheelTravel+=hypot(x-c.x,z-c.z);c.wheelTurn+=wrap(c.yaw-yaw)}
   }else if(c.cargo){
    const x=c.x,z=c.z,yaw=c.yaw;
    const live=dt>0&&dt<=.25;
    const prev=live?{x,y:c.y,z,yaw,edgeId:c.edgeId,phase:c.phase,age:c.age-dt,slip:c.slip}:null;
    // Keep credited acceleration, delivery time and saved route position
    // consistent while queuing. Waiting never advances the delivery phase.
    const ratio=live&&c.clearance<Infinity?min(1,c.clearance/max(4,c.speed)):1;
    c.age-=dt*(1-ratio);
    if(ratio>0)haulPose(c,dt*ratio,focus?player:null);
    if(live){
     const q=publicHull(c);
     if(!ratio||cars.some(o=>o!==c&&o.kind!==8&&abs(o.x-c.x)<11&&abs(o.z-c.z)<11&&touching(q,publicHull(o)))){
      Object.assign(c,prev);c.speed=0;c.boosted=false;
     }else c.speed*=ratio;
    }
    c.wheelTravel+=hypot(x-c.x,z-c.z);c.wheelTurn+=wrap(c.yaw-yaw);
    if(c.phase>=c.route.seconds-1e-8&&c.age>=MIN_HAUL){
     kill(c);arrivals.push(c);continue
    }
   }else if(!unique(c.kind))count++;
   wake(c,dt);
   if((c.kind===5||c.kind===7)&&c.flare>=0&&c.flare<dt&&dt<=.25){
    // Store a world-space anchor for a lingering puff, even as the vehicle
    // turns away. The immutable snapshot survives replay seeks.
    const {x,y,z,yaw,pitch,roll,pan}=c;
    const previous=c.shotPose;
    const pose=c.shotPose={x,y,z,yaw,pitch,roll,pan};
    if(c.kind===5){
     // Sparks last longer than the interval between consecutive rounds.
     // Flatten the last poses so recordings never retain a linked history.
     pose.fired=c.age-c.flare;
     if(previous&&pose.fired-previous.fired<.432){
      const {earlier=[],...last}=previous;
      pose.earlier=[last,...earlier.slice(0,2).filter(p=>pose.fired-p.fired<.432)]
     }
    }
    if(focus&&dist(c,player)<280)audio?.play(c.kind===5?'btr':'tank',c,player)
   }
   if(focus&&!c.friendly&&dist(c,player)<130)nearby=true
  }
  if(transfer)return arrivals;
  localDelay-=dt;fillDelay-=dt;airDelay-=dt;
  if(!air&&airDelay<=0){helicopter();airDelay=rnd(95,150)}
  if(focus&&!nearby&&localDelay<=0&&count<STREET_CAP){
   spawn(player);count++;localDelay=4
  }
  if(count<STREET_CARS&&fillDelay<=0){spawn(null);fillDelay=1.8}
  return arrivals
 }
function wakeSprites(car,lite,put,pos){
  const trail=car.trail;
  if(!trail||car.wreck||car.part||car.soot>0||car.kind===8)return;
  const [width,height,length]=vehicleSize[car.kind];
  const heavy=car.kind>=3,step=lite||Math.hypot(car.x-pos.x,car.z-pos.z)>63?4:2;
  // Small bow waves straddle the front corners. Only wet road surfaces
  // make spray. A road below level under a bridge is still dry.
  if(car.y<.35&&car.speed>1){
   const sn=Math.sin(car.yaw),cs=Math.cos(car.yaw),v=.42*length;
   for(const side of [-1,1]){
    const x=car.x+sn*v+cs*side*width*.43,z=car.z-cs*v+sn*side*width*.43;
    const depth=world.lakeDepth?.(x,z)??0;
    if(depth<=.21)continue;
    const strength=min(1,(depth-.21)*1.8)*min(1,car.speed*.12);
    for(let i=0;i<3;i++){
     const w=side*i*.14,a=.5+.5*sin(car.clock*13+2*i+side);
     put(x+cs*w-sn*i*.3,.095+.21*strength*a,z+sn*w+cs*i*.3,
      .72+.41*strength,.24+.34*a,.558,(.71-i*.12)*strength)
    }
   }
  }
  for(let i=trail.length-1;i>=0;i-=step){
    const p=trail[i],age=car.clock-p.time;
    if(age<0||age>1.45)continue;
    const c=-Math.cos(p.yaw),s=Math.sin(p.yaw),a=age/1.45;
    const seed=p.time*179+car.kind*3.1;
    const k=Math.min(1,p.speed/12),alive=(1-a)*(1-a);
    if(p.speed>.8){
      // Dust starts in two narrow bands, then spreads and falls off in the wake.
      for(const side of [-1,1]){
        const u=(width*.4+a*(.85+.37*Math.sin(seed)))*side;
        const v=-length*.345-.72*age;
        const r=(.29+1.48*a)*(.88+.21*Math.sin(seed+side))*(heavy?1.32:1);
        const X=p.x+c*u+s*v,Z=p.z-s*u+c*v;
        if(p.ground<.35&&world.lakeDepth?.(X,Z)>.21){
          if(age<.81){
            // Join successive spray samples into two foamy streaks.
            const crest=(1-age/.81)*k;
            put(X,.035,Z,r*1.55+.41,.29+r*.2,.558,crest*.63);
            put(X+side*c*a+.6*s,.062+.12*Math.sin(seed+side)*a,Z-side*s*a+.6*c,
              r*1.26+.34,.23+r*.21,.558,crest*.52);
          }
        }else put(X+.55*age,p.ground+.13+r*(.25+.13*Math.cos(seed+side)),
            Z,r*1.52,r,.54,k*alive*(heavy?.57:.48)*(step>1?1.18:1)*p.grit);
      }
    }
    if(heavy){
      const u=width*.32,v=-length*.47-age*(.93+.4*k);
      const size=(.19+.86*a)*(.97+.21*Math.sin(seed));
      put(p.x+c*u+s*v+age*.91,p.ground+height*.48+age*(1.15+.23*Math.cos(seed)),
        p.z-s*u+c*v,size*1.27,size*1.07,.009+.06*a,alive*(.43+.4*k));
    }
  }
}
// Render-only smoke stamps are reconstructed from the recorded clock.
// The half-second bloom is shared by the two eyes, including in replay.
function exhaustClouds(cars,put,lite,pos){
  for(const car of cars){
    if(!car.puffs||car.wreck||car.part)continue;
    const [width,height,length]=vehicleSize[car.kind];
    for(const p of car.puffs){
      const age=car.clock-p.time;
      if(age<0||age>=3||(p.x-pos.x)**2+(p.z-pos.z)**2>213**2)continue;
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
      const t=Math.min(1,2*age),open=t*(2-t),q=age/3;
      const alpha=Math.min(1,(p.pivot ? .24 : 0)+age*22,2*(1-q))*(1-.44*q);
      const reach=length*1.5*open;
      const u=width*.32*(1-open),v=-length*.47;
      const x=p.x+c*u+s*v,z=p.z-s*u+c*v;
      const count=lite?7:13;
      for(let j=0;j<count;j++){
        const a=j*2.399963+p.time*.28,f=.5+.5*Math.sin(16.73*j+7.82);
        const k=Math.sqrt((j+.25)/count),r=.75*reach*k;
        const w=.43+reach*(.25+.135*(1-k)+.083*f)+age*.31;
        const X=x+Math.sin(a)*r+age*.64,Z=z+Math.cos(a)*r-.34*age;
        const ground=world.floor(X,Z);
        const base=p.ground*(1-open)+open*ground;
        const y=base+.51*height+age*(.49+.58*f)+open*(1.9*f-.64);
        put(X,y,Z,w,w*(.72+f*.23),.042+.27*f+.18*q,alpha*(.8+.17*f)*(lite?1.18:1));
      }
    }
  }
}

 function dust(items,cam){
  let budget=96;
  const near=cars.filter(c=>c.kind!==8&&dist(c,cam)<216).sort((a,b)=>dist(a,cam)-dist(b,cam));
  function put(x,y,z,w,h,kind,alpha){
   if(budget<=0||alpha<.012)return;
   if((x-cam.x)*sin(cam.yaw||0)-(z-cam.z)*cos(cam.yaw||0)<-8)return;
   const plume=kind===.558?'trail':kind>=.52?'dust':'smoke';
   items.push({x,y,z,plume,scale:(w+h)*.77,alpha:min(1,alpha)});budget--
  }
  exhaustClouds(near,put,near.length>4,cam);
  for(const c of near){
   if(!budget)break;
   wakeSprites(c,dist(c,cam)>54||near.length>5,put,cam)
  }
 }

 if(!transfer){
  for(let i=0;i<STREET_CARS;i++)spawn(null);
  deploy();
  if(Math.random()<.1)helicopter()
 }
 return state
}
G.DronTraffic={create,launchOpen,airPosition,STREET_CARS,MIN_HAUL,START_RADIUS,PATROL_GAP}
})(globalThis);
