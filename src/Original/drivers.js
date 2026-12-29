// Finite street trips. A diversion temporarily owns a vehicle's pose, then
// returns it to the same street without resampling or teleporting the mesh.
(function(G){
'use strict';
const {cos,sin,abs,min,max,sqrt,hypot,PI}=Math;
const {wrap,clamp}=Race;
const mod=(s,len)=>(s%len+len)%len;
const along=(c,d)=>c.s+(c.reverse?-d:d);
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const eventRate=.54,activity=1.4,rearChance=.85,burstTime=2.2,breakTime=.4;
const burstDuration=2*burstTime+breakTime;
const pivotBrake=.16,pivotTime=.48;
function peak(type){
  return Race.types[type][4];
}
// Times are measured on the physics clock. A short ramp back to cruise
// is part of the end of each pulse, keeping the entire gap at cruise.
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
function project(c,out,d){
  // A bystander can be mid-pivot, with zero linear velocity at impact.
  // Continue the rotation on the replay clock before projecting travel.
  if(c.pivot){
    const {elapsed,path,stop}=c.pivot,t=elapsed+max(0,(out.clock-c.clock)||0);
    if(t<=pivotTime){
      pivotPose(c,out,t);
      out.wheelTravel=(c.wheelTravel||0)+abs(out.s-c.s);
      return;
    }
    const dt=t-pivotTime,a=acceleration(c),ramp=min(dt,c.cap/a);
    out.speed=ramp*a;
    d=min(path.length,out.speed*(dt-ramp*.5));
    out.wheelTravel=(c.wheelTravel||0)+abs(stop.s-c.s)+d;
    path.sample(out,d);
  }else if(c.diversion){
    c.diversion.sample(out,min(c.progress+d,c.diversion.length));
  }else routePose(c,out,along(c,d));
}
// Cache only sites with open shoulders on both approaches. This is separate
// from scenery generation so the choice still changes with each round.
function shoulders(map){
  const pool=[];
  for(const [road,r] of Race.routes.entries()){
    for(let s=47;s<r.length;s+=73){
      const w={type:(road+pool.length)%3,onRoad:true,lower:false,wreck:true,smoke:0,scored:false};
      r.sample(w,s);
      if(map.yards.some(y=>!Wrecks.clearExit(y,w)))continue;
      if(Terrain.bridges.concat(Terrain.arches).some(a=>dist(a,w)<45))continue;
      if(map.plant.routes?.some(a=>nearRoute(a,w,20)))continue;
      if(Race.routes.some(a=>a!==r&&nearRoute(a,w,25)))continue;
      let good=true;
      for(const reverse of [false,true])for(const type of [3,7]){
        const c={s:s+(reverse?24:-24),type,route:r,reverse};
        routePose(c,c,c.s);
        if(!Maneuvers.pass(c,map,[w],w)){good=false;break;}
      }
      if(good)pool.push(w);
    }
  }
  return pool;
}
function nearRoute(route,pos,radius){
  for(const a of route.segments){
    const x=pos.x-a.x,z=pos.z-a.z,u=clamp(x*a.dx+z*a.dz,0,a.length);
    if((x-a.dx*u)**2+(z-a.dz*u)**2<radius*radius)return true;
  }
  return false;
}
function scatter(out,map,random){
  const pool=map.shoulders||(map.shoulders=shoulders(map));
  const sector=a=>Math.floor((a.x+345)/230)+Math.floor((a.z+345)/230)*3;
  const first=Math.floor(random()*pool.length);
  let added=0;
  for(let i=0;i<pool.length&&added<2;i++){
    const w=pool[(first+i)%pool.length];
    const k=out.findIndex(a=>!a.onRoad&&sector(a)===sector(w));
    if(k<0||out.some((a,j)=>j!==k&&dist(w,a)<(a.onRoad?92:33)))continue;
    out[k]={...w};added++;
  }
  return out;
}
// Double both variants of the previous fleet. The off-road cameo and
// helicopter have independent rolls and never consume a street slot.
function roadCount(seed,attempt){
  return 20+2*(seed&1);
}
const streets=[7,9,10,11,12,14,15,16,17].map(id=>Race.streets[id]);
function sideRoutes(){return streets;}

// Sample possible starts only once per sortie. Keep both sides of bridges
// and hangars eligible, but never start a trip behind a blocked crossing.
function entrances(f){
  const lanes=[];
  for(const route of [...Race.routes,...f.map.plant.transit,...Race.lower,...streets]){
    const lower=!!route.lower,road=Race.streets.indexOf(route);
    const special=route.loop?null:lower?'lower':streets.includes(route)?'side':'works';
    const edge=lower?10:6,gate=f.map.rail.closed.find(a=>a.id===road);
    const lo=gate?gate.s+21:edge,hi=route.length-edge;
    const points=[];
    if(route.loop||!f.wrecks.some(w=>nearRoute(route,w,w.scored?8:4.7))){
      const n=Math.ceil((hi-lo)/13),phase=f.spread();
      for(let i=0;i<=(route.loop?n-1:n);i++){
        const s=lo+(hi-lo)*(route.loop?i+phase:i)/n;
        if(route.loop&&Wrecks.distance(f.blocked,route,s,false)<48)continue;
        const p={route,road,s,lo,hi,special,lower};
        route.sample(p,s);
        points.push(p);
      }
    }
    lanes.push({route,points});
  }
  return lanes;
}
// Maximise distance to the closest neighbour. A short through road or a
// factory passage gets one car. Long circuits can take a second driver in
// the same direction. Never pick a visible replacement or a near miss.
function opening(f,occupied,slot,home,player,previous){
  let best,score=player?110*110:0;
  const fixed=slot<Race.routes.length;
  for(let i=fixed?slot:0;i<(fixed?slot+1:f.lanes.length);i++){
    const {route,points}=f.lanes[i];
    let count=0;
    for(const c of occupied)if(c!==previous&&c.route===route)count++;
    if(count&&(count>1||!route.loop))continue;
    for(const p of points){
      if((p.x-home.x)**2+(p.z-home.z)**2<(player?135:96)**2)continue;
      let d=Infinity;
      for(const q of occupied)if(q!==previous){
        d=min(d,(p.x-q.x)**2+(p.z-q.z)**2);
        if(d<=score)break;
      }
      if(count)d*=.92;
      if(d>score&&(!player||!Race.inView(player,p))){
        best=p;score=d;
      }
    }
  }
  // If a neighbourhood is boxed in by wrecks, the yard or the
  // extra vehicle, look for a more distant street instead of clustering.
  if(fixed&&(!best||score<110*110))
    return opening(f,occupied,Race.routes.length,home,player,previous)||best;
  return best;
}
// Starting the short trips last can box them in. Reconsider each choice
// twice before the countdown, without moving any vehicle once play starts.
function layout(f,cars,home){
  f.lanes=entrances(f);
  const slots=f.teams.map((_,i)=>i);
  const occupied=cars.slice(),starts=f.starts=[];
  for(let i=Race.routes.length-1;i>0;i--){
    const j=Math.floor(f.spread()*(i+1));
    [slots[i],slots[j]]=[slots[j],slots[i]];
  }
  for(const slot of slots){
    const p=opening(f,occupied,slot,home);
    starts[slot]=p;
    if(p)occupied.push(p);
  }
  for(let pass=0;pass<2;pass++){
    const gaps=starts.map(p=>{
      let d=Infinity;
      if(!p)return 0;
      for(const q of occupied)if(q!==p)d=min(d,(p.x-q.x)**2+(p.z-q.z)**2);
      return d;
    });
    slots.sort((a,b)=>gaps[a]-gaps[b]);
    for(const slot of slots){
      const old=starts[slot],p=opening(f,occupied,slot,home,null,old);
      if(!p)continue;
      starts[slot]=p;
      if(old)occupied[occupied.indexOf(old)]=p;else occupied.push(p);
    }
  }
}
function through(f,cars,car,home,player){
  const slot=car.road;
  const p=player?opening(f,cars,slot,home,player):f.starts[slot];
  if(!p)return false;
  Object.assign(car,p);car.slot=slot;
  if(!car.route.loop){
    // Leave enough road to build up speed, whichever end is chosen.
    const left=p.s-p.lo,right=p.hi-p.s;
    const room=min(100,(left+right)*.46);
    car.reverse=left>=room&&(right<room||f.spread()<left/(left+right));
    car.trip=car.reverse?left:right;
    car.stop=Infinity;
    car.speed=min(car.special==='works'?6:11,car.speed);
    if(car.reverse)car.yaw=wrap(car.yaw+PI);
  }
  return true;
}

// A cameo is an extra, finite appearance and never replaces a street car.
function special(f,cars,home){
  if(f.event()>=eventRate)return;
  const route=Backlots.pick(f.map,f.wrecks,cars,home,f.event);
  if(!route)return;
  const c={road:f.teams.length,friendly:false,special:'cameo',route,type:7,trip:route.length,s:0,speed:3.1,
    travelled:0,waiting:0,wheelTravel:0,wheelTurn:0,stop:Infinity,reverse:false,pan:0,
    flare:5,beat:6+6*f.event()-2.65};
  routePose(c,c,0);
  cars.push(c);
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
function gap(a,b){
  const dx=b.x-a.x,dz=b.z-a.z;
  if((dx*sin(a.yaw)+dz*cos(a.yaw))*(a.backing?-1:1)<-2)return Infinity;
  return max(0,hypot(dx,dz)-(a.friendly===b.friendly?29:39));
}
function share(a,b){
  const space=a.friendly===b.friendly?29:39;
  const regular=a.route!==b.route&&!a.special&&!b.special&&!a.diversion&&!b.diversion&&(!a.reverse||a.lower)&&(!b.reverse||b.lower);
  // A driver returning from a diversion can rejoin inside a junction
  // already reserved by another trip. Check local clearance there, too.
  const radius=regular?space+6:space+38;
  if(abs(a.x-b.x)>radius||abs(a.z-b.z)>radius)return !regular;
  const d=dist(a,b);
  if(d>radius)return !regular;
  if(!!a.lower!==!!b.lower&&abs((a.lower?Terrain.cut(a.x,a.z):0)-(b.lower?Terrain.cut(b.x,b.z):0))>4.5)return true;
  if(d<15){
    // Judge the actual travel direction even when a vehicle is backing
    // out of a side street. Changing gear must not rotate the body.
    for(const [c,other] of [[a,b],[b,a]]){
      const ahead=(other.x-c.x)*sin(c.yaw)+(other.z-c.z)*cos(c.yaw);
      if(!c.waiting&&!c.diversion&&ahead*(c.backing?-1:1)>0&&
        abs((other.x-c.x)*cos(c.yaw)-(other.z-c.z)*sin(c.yaw))<11.5){
        c.reverse=!c.reverse;c.backing=!c.backing;c.retiring=true;
        c.pending=null;c.stop=Infinity;c.cap=3.1;c.limit=c.unshared=Infinity;
      }
    }
  }
  const limit=max(0,d-space),nearA=gap(a,b),nearB=gap(b,a);
  if(nearA<Infinity&&nearB<Infinity){
    // At crossings one driver can pass the waiting car. Keep a minimum
    // lateral margin even when the approach was on a diversion.
    const side=(c,o)=>abs((o.x-c.x)*cos(c.yaw)-(o.z-c.z)*sin(c.yaw));
    const clearance=a.friendly===b.friendly?14:19;
    if(limit<12&&d>clearance&&abs(cos(a.yaw-b.yaw))<.92){
      for(const [go,wait] of [[a,b],[b,a]]){
        if(go.limit>0&&side(go,wait)>clearance){
          go.limit=min(go.limit,d-clearance);
          wait.limit=min(wait.limit,limit*.45);
          return true;
        }
      }
    }
    const u=max(1,a.speed),v=max(1,b.speed);
    a.limit=min(a.limit,limit*u/(u+v));b.limit=min(b.limit,limit*v/(u+v));
  }else if(nearA<Infinity)a.limit=min(a.limit,limit);
  else if(nearB<Infinity)b.limit=min(b.limit,limit);
  return true;
}
function distanceSq(c,p,dx,dz){
  const h=vehicleSize[c.type][1],dy=p.y+Terrain.level(p.x,p.z)-
    (Terrain.level(c.x,c.z)+(c.lower?Terrain.cut(c.x,c.z):0)+h*.5);
  return dx*dx+dz*dz+dy*dy;
}
function front(c,p){
  const dx=p.x-c.x,dz=p.z-c.z;
  return dx*sin(c.yaw)+dz*cos(c.yaw)>0&&distanceSq(c,p,dx,dz)<(6*vehicleSize[c.type][2])**2;
}
function burst(c,now){
  // A second sighting must not restart a pulse part-way through a gap.
  if(c.pursuit||now<c.cooldown||c.waiting||c.diversion)return;
  c.sprint=now+burstDuration;c.cooldown=now+6;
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
      c.sprint=now+burstDuration;
      c.cooldown=now+6;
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
// Only author stops at existing, named scenery. An arch belongs to its
// street, a bridge to the lane below it. Utility spans are never candidates.
function schedule(c,f){
  c.stop=Infinity;c.pending=null;
  if(c.special==='cameo'||c.retiring)return;
  const r=c.route,map=f.map,sites=[];
  function add(at,kind){
    let d=c.reverse?c.s-at:at-c.s;
    if(r.loop)d=mod(d,r.length);
    if(d<6+c.speed*c.speed/11.4||d>c.trip-c.travelled-5)return;
    const q={at,kind,d};r.sample(q,at);
    if(map.lake?.depth(q.x,q.z)>0)return;
    sites.push(q);
  }
  if(c.lower)add(r.cross,'bridge');
  else if(c.special==='works'){
    for(const a of map.courts.hangars)if(a.route===r)add(a.s,'hangar');
    if(r===map.plant.routes[1])for(const a of map.plant.halls){
      for(const s of r.segments){
        const x=a.x-s.x,z=a.z-s.z,u=x*s.dx+z*s.dz;
        if(u>=0&&u<s.length&&abs(x*s.dz-z*s.dx)<1)add(s.start+u,'hall');
      }
    }
  }else{
    for(const a of map.arches)if(a.id===c.road)add(a.s,'arch');
    const rail=map.rail?.bridge;
    if(rail&&rail.id===c.road)add(rail.s,'rail');
    for(const a of map.rail?.tunnels||[])if(a.id===c.road)add(a.s,'rail');
  }
  const chance=c.special||c.lower ? .84 : .68;
  if(sites.length&&f.rest()<chance){
    c.pending=sites[Math.floor(f.rest()*sites.length)];
    c.stop=c.travelled+c.pending.d;
    c.duration=2.2+2.3*f.rest();
  }
}
// Bucket the positions of the actual leafy cards just once per layout.
// A pull-off must end in foliage and fit the entire entry and exit curves.
const hedges=new WeakMap();
function bushAt(map,x,z,h){
  let index=hedges.get(map);
  if(!index){
    index=new Map();hedges.set(map,index);
    for(const a of map.verges?.bushSites||[]){
      const key=Math.floor(a.x/10)*1024+Math.floor(a.z/10);
      let list=index.get(key);
      if(!list)index.set(key,list=[]);
      list.push(a);
    }
  }
  let best=Infinity,site;
  for(let i=Math.floor((x-3)/10);i<=Math.floor((x+3)/10);i++)
    for(let j=Math.floor((z-3)/10);j<=Math.floor((z+3)/10);j++){
      const list=index.get(i*1024+j);if(!list)continue;
      for(const a of list){
        const d=(a.x-x)**2+(a.z-z)**2;
        if(d>best||d>a.r*a.r||a.h<h)continue;
        site=a;best=d;
      }
    }
  return site;
}
function shelter(c,f){
  const [w,h]=vehicleSize[c.type],offset=c.route.width*.5+max(w*.5+.53,1.86);
  const first=f.rest()<.5?1:-1;
  for(const run of [22,18,26]){
    const q={};routePose(c,q,along(c,run));
    for(const side of [first,-first]){
      const x=q.x+side*offset*cos(q.yaw),z=q.z-side*offset*sin(q.yaw);
      const bush=bushAt(f.map,x,z,max(1.8,h*.82));
      if(!bush||f.map.lake?.depth(x,z)>0)continue;
      const path=Maneuvers.pullOff(c,f.map,f.wrecks,side,offset,run);
      if(path){path.cover={kind:'bush',x,z,bush};return path;}
    }
  }
}

// Project the stationary shells onto this route once per trip. At bridges,
// compare road levels before admitting a potential obstruction.
function obstacles(c,list){
  const blocks=[];
  for(const w of list){
    if(!w.onRoad&&!w.scored)continue;
    const r=c.route;
    let best=Infinity,at=0;
    for(const a of r.segments){
      const x=w.x-a.x,z=w.z-a.z,u=clamp(x*a.dx+z*a.dz,0,a.length);
      const d=(x-u*a.dx)**2+(z-u*a.dz)**2;
      if(d<best){at=a.start+u;best=d;}
    }
    const p={};r.sample(p,at);
    const diff=w.yaw-p.yaw,[width,,length]=Wrecks.size(w);
    const edge=(width*abs(cos(diff))+length*abs(sin(diff))+vehicleSize[c.type][0])*.5+.32;
    if(best>edge**2)continue;
    const floor=c.lower?Terrain.cut(p.x,p.z):0;
    if(abs(floor-(w.lower?Terrain.cut(w.x,w.z):0))>3.9)continue;
    blocks.push({at,w});
  }
  return blocks;
}
function begin(c,path,mode){
  c.diversion=path;c.progress=0;c.mode=mode;c.waiting=0;c.stop=Infinity;c.pending=null;
  c.trip=max(c.trip+path.length-path.advance,c.travelled+path.length+3);
  if(!c.route.loop)c.trip=min(c.trip,c.travelled+path.length+max(0,(c.reverse?path.exit:c.route.length-path.exit)-5));
  c.limit=path.stop??Infinity;
  if(mode==='turn'){c.alert=0;c.turned=true;}
}
// The through roads have long open approaches as well as tight factory
// passages. Cache the speed envelope in both directions once per route.
// The two sweeps reserve braking distance on each side of a bend or shed.
const profiles=new WeakMap();
function worksLimit(route,map,s){
  let limits=profiles.get(route);
  if(!limits){
    const n=Math.ceil(route.length),a={},b={},p={};
    limits=new Float32Array(n+1);
    for(let i=0;i<=n;i++){
      route.sample(p,i);route.sample(a,i-5);route.sample(b,i+5);
      const bend=abs(wrap(b.yaw-a.yaw));
      const narrow=map.courts.hangars.some(t=>t.route===route&&abs(i-t.s)<t.d*.5+4)
        ||map.plant.halls.some(h=>abs(p.x-h.x)<h.w*.5+4&&abs(p.z-h.z)<h.d*.5+4)
        ||map.plant.towers.some(t=>dist(t,p)<t.r+4)||map.lake?.depth(p.x,p.z)>.02;
      limits[i]=bend>.19||narrow?10.2-5.8*clamp(bend/.7,0,1):peak(0);
    }
    for(let i=1;i<=n;i++)limits[i]=min(limits[i],sqrt(limits[i-1]**2+12));
    for(let i=n-1;i>=0;i--)limits[i]=min(limits[i],sqrt(limits[i+1]**2+12));
    profiles.set(route,limits);
  }
  return limits[Math.round(s)];
}
function boostBase(c){
  return c.special==='works'?8.7:Race.types[c.type][2];
}
function pulseBrake(c){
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
  const stop={type:c.type,route:c.route,reverse:c.reverse,s:along(c,c.speed*pivotBrake/2)};
  routePose(c,stop,stop.s);
  const exits=Maneuvers.veer(stop,f.map,f.wrecks);
  if(!exits.length)return;
  c.pivot={elapsed:-pivotBrake,start:c.s,speed:c.speed,stop,exits,path:exits[0]};
  c.mode='veer';
  c.evadeAt=f.clock+3.1;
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
  if(!p)c.pursuit=false;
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
      c.backing=!c.backing;c.reverse=!c.reverse;c.retiring=true;
      c.pending=null;c.stop=Infinity;
    }else if(left<54)endLimit=sqrt(3+9*left);
  }
  if(c.special==='cameo'&&c.backing)vignette(c,dt,player,f);
  if(c.backing){
    c.cap=c.pursuit?6.3:min(c.cap,4.6);
    // The main street may have changed since we came through: never
    // reverse into a parked shell after a queue reaches a bottleneck.
    for(const item of c.blocks){
      let d=c.reverse?c.s-item.at:item.at-c.s;
      if(c.route.loop)d=mod(d,c.route.length);
      if(d<0||d>12.5)continue;
      c.backing=false;c.reverse=!c.reverse;c.cap=2;break;
    }
    return;
  }
  // A driver can remember a short encounter. A rear approach alone
  // never authorizes a U-turn and neither does a high overflight.
  if(c.special==='cameo'&&c.pursuit)veer(c,cars,f);
  if(c.pivot&&c.pivot.elapsed<0&&p&&c.pivot.exits.length===2){
    // At the end of braking, lock the side facing the player most squarely.
    const {stop,exits:[left,right]}=c.pivot;
    const bearing=Math.atan2(p.x-stop.x,p.z-stop.z)-stop.yaw;
    c.pivot.path=abs(sin(bearing-left.turn))>=abs(sin(bearing-right.turn))?left:right;
  }
  if(c.diversion&&c.mode!=='veer'){
    c.cap=min(cruise,c.mode==='turn'?4.9:c.mode==='pass'?8.1:6.4);
    if(c.pursuit&&c.mode==='shelter')c.cap=min(cruise,8.1);
    if(c.mode==='skid')c.cap=c.progress<c.diversion.length*.5?4.4:cruise;
    if(c.diversion.stop!==undefined)c.limit=min(c.limit,max(0,c.diversion.stop-c.progress));
    return;
  }
  // Keep the factory turns and narrow passages slow. A burst never
  // overrides braking for a blocked lane or another car.
  if(now<c.sprint){
    c.pulse=boostPhase(c,now);
    const base=boostBase(c);
    const left=c.sprint-now-(c.pulse===1?burstTime+breakTime:0);
    c.cap=c.pulse?min(peak(c.type),base+max(0,left)*pulseBrake(c)):base;
  }
  c.cap=min(c.cap,endLimit);
  if(c.special==='cameo')vignette(c,dt,player,f);
  if(c.special==='works')c.cap=min(c.cap,worksLimit(c.route,f.map,c.s));
  if(c.special||c.lower){
    if(c.special==='side'&&ahead)evade(c,cars,player,f);
    return;
  }
  let gap=Infinity,block;
  for(const item of c.blocks){
    let d=c.reverse?c.s-item.at:item.at-c.s;
    if(c.route.loop)d=mod(d,c.route.length);
    if(d>=0&&d<gap){gap=d;block=item.w;}
  }
  if(gap<45){
    c.cap=min(c.cap,8.4);
    if(gap<=27.5&&gap>=11&&now>=c.tryPass&&!c.waiting){
      c.tryPass=now+.34;
      const path=Maneuvers.pass(c,f.map,f.wrecks,block);
      if(path){begin(c,path,'pass');return;}
    }
    // A blocked shoulder is never an invitation to drive through scenery.
    c.limit=min(c.limit,max(0,gap-10.5));
    if(gap<10.85&&!c.waiting){
      c.retiring=true;c.reverse=!c.reverse;c.backing=true;
      c.cap=2;c.limit=Infinity;c.stop=Infinity;c.pending=null;return;
    }
  }
  if(ahead&&gap>55&&evade(c,cars,player,f))return;
  if(c.alert>now&&!c.pursuit){
    c.cap=min(5.2,c.cap);
    // A turn reserves its full arc, including the return to this point.
    // Avoid starting two wide manoeuvres into one another at a junction.
    if(now>=c.check&&c.speed<6.45&&!cars.some(o=>o!==c&&dist(c,o)<49)){
      c.check=now+.43/activity;
      const path=Maneuvers.turn(c,f.map,f.wrecks);
      if(path){begin(c,path,'turn');c.cap=4.9;return;}
    }
    return;
  }
  if(!f.rest||now<c.sprint||gap<56||c.retiring||c.pending)return;
  const range=p?dist(p,c):Infinity,near=ahead&&range<89&&range>14;
  if(now>c.cool&&now>=c.seek&&c.trip-c.travelled>54){
    c.seek=now+(near ? .53/activity : 3+f.rest()*3.5);
    if((near||f.rest()<.16)&&!cars.some(o=>o!==c&&dist(c,o)<49)){
      const path=shelter(c,f);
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
  const ground=Terrain.level(x,z)+(c.lower?Terrain.cut(x,z):0);
  const event={x,z,yaw,ground,time:now,pivot:!!pivotOrigin};
  c.puffs=c.puffs?[c.puffs[c.puffs.length-1],event]:[event];
}
function acceleration(c){
  const baseAcc=(c.type<3?3.9:2.55)*activity;
  if(!c.pulse)return baseAcc;
  // The tracked model launches from rest after its stationary turn.
  if(c.mode==='veer')return peak(c.type)/1.08;
  // Even the slowest road class must have time to reach the common
  // ceiling and return to cruise inside a 2.2-second pulse.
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
  const base=boostBase(c),acc=acceleration(c);
  const braking=c.mode==='skid'?14.8:f.clock<=c.sprint+dt?pulseBrake(c):6.8*activity;
  c.speed=max(0,c.speed+clamp(goal-c.speed,-braking*dt,dt*acc));
  if(c.type===5||c.type===7)exhaust(c,f.clock,previous);
  // Rejoining the road is not a stop. Clamp this step at the join but
  // preserve the vehicle's momentum for the next step on the street.
  const d=min(c.limit,c.speed*dt,c.diversion?c.diversion.length-c.progress:Infinity);
  if(d<=1e-8){c.speed=0;return;}
  c.travelled+=d;
  const heading=c.yaw;
  c.wheelTravel=(c.wheelTravel||0)+(c.backing?-d:d);
  const path=c.diversion;
  if(path){
    c.progress+=d;path.sample(c,c.progress);
    if(path.stop!==undefined&&c.progress>=path.stop-.00001){
      c.speed=0;c.waiting=2.2+f.rest()*2.3;c.cover=path.cover;delete path.stop;
    }
    if(c.progress>=path.length-.00001){
      const turned=c.mode==='turn',slid=c.mode==='skid';
      if(turned)c.reverse=!c.reverse;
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
  c.wheelTurn=(c.wheelTurn||0)+wrap(c.yaw-heading);
  if(c.pending&&c.travelled>=c.stop-1e-6){
    c.waiting=c.duration;c.stop=Infinity;c.speed=0;c.cover=c.pending;c.pending=null;
  }
  if(c.travelled>=c.trip-1e-6)c.retiring=true;
  c.boosted=!!c.pulse&&c.speed>base+.02;
}
G.Drivers={schedule,prepare,drive,share,front,notice,project,gap,layout,through,sideRoutes,roadCount,special,nearRoute,scatter,eventRate,rearChance,burstTime,breakTime,burstDuration,boostPhase,peak,activity,puffLife};
})(window);
