/* Arcade tag rules, street geometry and launch sequence. */
(function(G){
'use strict';
const PI=Math.PI, TAU=2*PI, clamp=(a,b,c)=>Math.min(c,Math.max(b,a));
const wrap=a=>a-TAU*Math.floor((a+PI)/TAU);
// The three lighter models share the remaining 52% in their original ratio.
// Physics uses m/s. All six road classes have one shared sprint ceiling.
const light=52/(18+14+11),shift=10/3.6,roadPeak=79/3.6;
const tank=8.4+shift,rotor=17.6+7/3.6;
const types=[
  ['Пикап',18*light,16.5+shift,100,roadPeak],
  ['Внедорожник',14*light,15.2+shift,140,roadPeak],
  ['Микроавтобус',11*light,14+shift,180,roadPeak],
  ['Грузовик',15,12.8+shift,230,roadPeak],
  ['КамАЗ',15,11.8+shift,280,roadPeak],
  ['Броневик',18,10.6+shift,350,roadPeak],
  // Keep the remaining mesh and replay IDs stable. Slot 6 is retired.
  ['',0,0,0,0],
  ['Т-72',0,tank,600,tank+4],
  ['Вертолёт',0,rotor,800,rotor]
];
const regular=types.map((_,i)=>i).filter(i=>types[i][1]>0);
const speed=20;
const weight=types.reduce((sum,t)=>sum+t[1],0);
function random(seed){
  return ()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296; };
}
function world(){
  const cells=new Map(), fires=[];
  function insert(item,x0,z0,x1,z1){
    for(let i=Math.floor(x0/20);i<=Math.floor(x1/20);i++)
      for(let j=Math.floor(z0/20);j<=Math.floor(z1/20);j++){
        let key=i*512+j;
        if(!cells.has(key)) cells.set(key,[]);
        cells.get(key).push(item);
      }
  }
  return {
    fires, yards:[], lots:[],
    solid(x,y,z,w,h,d,label,yaw=0){
      const a=w/2+.24,b=h/2+.24,c=d/2+.24;
      const cs=Math.cos(yaw),sn=Math.sin(yaw);
      const rx=Math.abs(a*cs)+Math.abs(c*sn),rz=Math.abs(c*cs)+Math.abs(a*sn);
      insert({x,y,z,a,b,c,cs,sn,label},x-rx,z-rz,x+rx,z+rz);
    },
    line(x,y,z,x2,y2,z2,r,label){
      const a=x2-x,b=y2-y,c=z2-z, s=r+.23;
      insert({x,y,z,a,b,c,label,inv:1/(a*a+b*b+c*c||1),s2:s*s},
        Math.min(x,x2)-s,Math.min(z,z2)-s,Math.max(x,x2)+s,Math.max(z,z2)+s);
    },
    fire(x,y,z,size=1){fires.push({x,y,z,size});},
    nearby(x,z){return cells.get(Math.floor(x/20)*512+Math.floor(z/20))||[];},
    hit(p){
      const bucket=cells.get(Math.floor(p.x/20)*512+Math.floor(p.z/20));
      if(bucket)for(const o of bucket){
        const x=p.x-o.x,y=p.y-o.y,z=p.z-o.z;
        if(o.inv){
          const k=clamp((x*o.a+y*o.b+z*o.c)*o.inv,0,1);
          if((x-o.a*k)**2+(y-o.b*k)**2+(z-o.c*k)**2<=o.s2)return o.label;
        }else if(Math.abs(y)<=o.b&&Math.abs(x*o.cs-z*o.sn)<=o.a&&Math.abs(z*o.cs+x*o.sn)<=o.c)return o.label;
      }
    }
  };
}
// Each street is an actual polyline. Corners are rounded before both meshing
// and arc-length sampling, so the traffic and the visible pavement agree.
function path(nodes,loop=true,width=8){
  const pts=[];
  const point=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const n=nodes.length;
  for(let i=0;i<n;i++){
    const a=nodes[(i-1+n)%n],b=nodes[i],c=nodes[(i+1)%n];
    if(!loop&&(i===0||i===n-1)){pts.push(b);continue;}
    const r=Math.min(loop?15:9,distance(a,b)*.33,distance(b,c)*.33);
    const left=point(b,a,r/distance(a,b)),right=point(b,c,r/distance(b,c));
    for(let j=0;j<=5;j++){
      const u=j/5;pts.push(point(point(left,b,u),point(b,right,u),u));
    }
  }
  if(loop)pts.push(pts[0]);
  const segments=[];let length=0;
  for(let i=1;i<pts.length;i++){
    const [x,z]=pts[i-1],[u,v]=pts[i],l=Math.hypot(u-x,v-z);
    if(l<1e-5)continue;
    const dx=(u-x)/l,dz=(v-z)/l;
    segments.push({x,z,dx,dz,length:l,start:length,yaw:Math.atan2(dx,dz),width});
    length+=l;
  }
  function sample(out,s){
    let t=loop?((s%length)+length)%length:clamp(s,0,length);
    let i=0,j=segments.length-1;
    while(i<j){
      const k=(i+j+1)>>1;if(segments[k].start<=t)i=k;else j=k-1;
    }
    const a=segments[i];t-=a.start;
    out.x=a.x+a.dx*t;out.z=a.z+a.dz*t;
    const b=segments[(i+1)%segments.length],c=segments[(i-1+segments.length)%segments.length];
    const blend=Math.min(1.7,a.length*.5);
    out.yaw=a.yaw;
    if(t<blend&&(loop||i))out.yaw+=wrap(c.yaw-a.yaw)*.5*(1-t/blend);
    else if(t>a.length-blend&&(loop||i<segments.length-1))out.yaw+=wrap(b.yaw-a.yaw)*.5*(1-(a.length-t)/blend);
  }
  return {length,sample,segments,width,loop};
}
const routes=[
  path([[-307,-224],[-233,-279],[-115,-253],[-100,-154],[-146,-83],[-268,-99],[-303,-141]],true,7.6),
  path([[-71,-297],[86,-286],[161,-236],[127,-165],[107,-98],[40,-87],[-87,-131]],true,8),
  path([[121,-168],[218,-194],[291,-150],[310,-32],[250,13],[156,5],[90,-36]],true,7.1),
  path([[-165,-89],[-82,-43],[-21,-53],[106,-28],[144,65],[65,125],[-61,92],[-153,25]],true,9.3),
  path([[-299,-29],[-219,-54],[-152,14],[-168,96],[-224,144],[-282,115],[-313,55]],true,7.3),
  path([[-219,148],[-130,119],[-49,106],[25,178],[-6,282],[-124,300],[-270,259]],true,7.7),
  path([[69,122],[155,63],[248,79],[296,171],[270,269],[128,293],[47,237]],true,8.2)
];
const streets=routes.concat([
  [[-244,-274],[-225,-196],[-195,-177],[-173,-86],[-208,-43]],
  [[-308,-161],[-220,-184],[-94,-172],[22,-188],[130,-170]],
  [[-270,-102],[-290,-30],[-290,20],[-212,28],[-151,19],[-31,18],[105,-27]],
  [[-43,-290],[-21,-219],[7,-161],[30,-90],[3,-46],[-28,8],[-59,94]],
  [[-94,-130],[-107,-79],[-103,-50],[-80,13],[-104,63],[-130,118],[-150,195],[-127,298]],
  [[154,-230],[226,-268],[287,-254],[281,-163]],
  [[224,-191],[200,-88],[155,4],[153,64],[112,161],[125,291]],
  [[-311,203],[-246,210],[-139,194],[14,209],[81,164],[166,149],[297,169]],
  [[-191,112],[-216,54],[-221,-46]],[[69,124],[33,52],[64,-14],[102,-100]],
  [[-7,275],[44,242],[127,223],[214,215],[257,75],[242,10]],
  [[-287,-232],[-306,-273],[-298,-312]],[[163,146],[188,98]],[[31,-87],[56,-137],[96,-133]],
  [[-167,83],[-119,100]],[[208,-103],[264,-108],[280,-92]], [[-153,200],[-90,233],[-67,262]],
  [[-259,115],[-287,151],[-310,142]], [[-269,258],[-292,290]],[[281,120],[318,97]]
].map((p,i)=>path(p,false,i<7?5.8:4.2)));
const segments=streets.flatMap(p=>p.segments);
function clearance(x,z){
  let d=Infinity;
  for(const a of segments){
    const u=x-a.x,v=z-a.z;
    if(Math.abs(u)>a.length+Math.min(60,d)+6||Math.abs(v)>a.length+Math.min(60,d)+6)continue;
    const t=clamp(u*a.dx+v*a.dz,0,a.length);
    d=Math.min(d,Math.hypot(u-t*a.dx,v-t*a.dz)-a.width*.5);
  }
  return d;
}
function routeGap(p,route){
  let d=Infinity;
  for(const a of route.segments){
    const x=p.x-a.x,z=p.z-a.z,t=clamp(x*a.dx+z*a.dz,0,a.length);
    d=Math.min(d,(x-t*a.dx)**2+(z-t*a.dz)**2);
  }
  return Math.sqrt(d);
}
// Roads run close together in a few places. Bake each approach distance
// once, so an approaching driver can yield before entering a narrow stretch.
const spacing=[29,39],brake=5.5;
const guides=routes.map(route=>{
  const n=Math.ceil(route.length/2),step=route.length/n;
  const positions=Array.from({length:n},(_,i)=>{const p={};route.sample(p,i*step);return p;});
  const lanes=routes.map(other=>{
    if(route===other)return null;
    const gap=positions.map(p=>routeGap(p,other));
    return spacing.map(radius=>{
      const ahead=new Float32Array(n);
      let distance=Infinity;
      // Scan twice to include the join between the last and first segment.
      for(let k=2*n-1;k>=0;k--){
        const i=k%n;distance=gap[i]<radius+step?0:distance+step;
        ahead[i]=distance;
      }
      return ahead;
    });
  });
  const parking=[];
  for(let i=0;i<n;i++)if(lanes.every(a=>!a||a[1][i]>3))parking.push((i+.5)*step);
  return {lanes,step,parking};
});
const fleets=new WeakMap();
function approach(car,other){
  if(car.special||other.special||car.diversion||other.diversion||car.reverse&&!car.lower||other.reverse&&!other.lower)
    return Drivers.gap(car,other);
  // Reserve the short through road while its driver is moving. Main street
  // traffic yields before entering it, then resumes when the trip ends.
  if(other.lower&&other.travelled<other.trip)
    return Math.max(0,routeGap(car,other.route)-spacing[car.friendly===other.friendly?0:1]);
  if(car.lower)return car.travelled<car.trip?0:Infinity;
  if(other.lower)return Infinity;
  const guide=guides[car.road],i=Math.floor(car.s/guide.step);
  const lane=guide.lanes[other.road][car.friendly===other.friendly?0:1];
  return Math.max(0,lane[i]-(car.s-i*guide.step));
}
function stopPoints(road){
  // Terrain loads after the roads. Exclude bridge decks and gateways from
  // scheduled stops, leaving them open for through traffic.
  const guide=guides[road];
  if(!G.Terrain)return guide.parking;
  if(!guide.stops)guide.stops=guide.parking.filter(s=>
    Terrain.bridges.every(b=>b.id!==road||Math.abs(s-b.s)>21)&&
    Terrain.arches.every(a=>a.id!==road||Math.abs(s-a.s)>13));
  return guide.stops;
}
function placeCar(c){
  c.route.sample(c,c.s);
  if(c.reverse)c.yaw=wrap(c.yaw+PI);
}
function underpass(cars,car,home,player,route){
  // Reuse a vacant slot on the incoming lane. These roads have no loop;
  // release them off camera at the inner end before the junction.
  if(cars.some(c=>(c.lower&&c.travelled<c.trip)||routeGap(c,route)<70))return false;
  const finish={};route.sample(finish,10);
  if(routes.some((r,i)=>i!==car.road&&routeGap(finish,r)<42))return false;
  if(Wrecks.distance(fleets.get(cars).blocked,route,route.length-10,true)<route.length-20)return false;
  const c={...car,route,lower:true,s:route.length-10,reverse:true,trip:route.length-20,stop:Infinity};
  placeCar(c);
  if((c.x-home.x)**2+(c.z-home.z)**2<135**2||G.Race.inView(player,c))return false;
  if(cars.some(o=>(c.x-o.x)**2+(c.z-o.z)**2<90**2))return false;
  cars.push(c);return true;
}
function dispatch(cars,road,home,player){
  const fleet=fleets.get(cars),{rnd,teams}=fleet;
  let route=routes[road];
  let roll=rnd()*weight,type;
  for(type of regular){
    roll-=types[type][1];
    if(roll<0)break;
  }
  const car={road,route,friendly:teams[road],type,speed:types[type][2],travelled:0,waiting:0};
  if(fleet.map){
    car.wheelTravel=car.wheelTurn=0;
    if(!Drivers.through(fleet,cars,car,home,player))return false;
    if(!car.route.loop){cars.push(car);return true;}
    route=car.route;road=car.road;
  }else{
    const lower=player&&G.Race.lower?.find(r=>r.id===road);
    if(lower&&rnd()<.45&&underpass(cars,car,home,player,lower))return true;
    let best=-1,offset=0;
    for(let k=0;k<88;k++){
      // Try random locations first, then scan for a clear stretch.
      car.s=route.length*(k<24?rnd():(k-24)/64);
      if(Wrecks.distance(fleet.blocked,route,car.s,false)<48)continue;
      route.sample(car,car.s);
      let d=Math.hypot(home.x-car.x,home.z-car.z);
      if(player&&(d<135||G.Race.inView(player,car)))continue;
      for(const c of cars){
        if(approach(c,car)<30&&approach(car,c)<30){d=-1;break;}
        d=Math.min(d,Math.hypot(car.x-c.x,car.z-c.z));
      }
      if(d>best){best=d;offset=car.s;}
      if(best>=115)break;
    }
    if(best<90)return false;
    car.s=offset;route.sample(car,offset);
  }
  const offset=car.s;
  // The trip distance is an off-camera retirement mark in a live
  // district. A visible car stays in motion after passing this point.
  const goal=route.length*(.44+.43*rnd()),spots=stopPoints(road);
  car.trip=Infinity;
  for(const s of spots){
    const d=(s-offset+route.length)%route.length;
    if(d>85&&Math.abs(goal-d)<Math.abs(goal-car.trip))car.trip=d;
  }
  if(!fleet.map)car.trip=Math.min(car.trip,Wrecks.distance(fleet.blocked,route,offset,false));
  if(!Number.isFinite(car.trip))return false;
  car.stop=Infinity;
  // Only the standalone road-layout preview (no scenery loaded) uses
  // virtual stops. Gameplay schedules actual cover in Drivers.schedule.
  if(!fleet.map&&rnd()<.65&&car.trip>180){
    const pauseAt=car.trip*(.25+.45*rnd());
    for(const s of spots){
      const d=(s-offset+route.length)%route.length;
      if(d>55&&d<car.trip-55&&Math.abs(d-pauseAt)<Math.abs(car.stop-pauseAt))car.stop=d;
    }
  }
  if(!fleet.map)car.duration=2.5+4*rnd();
  cars.push(car);return true;
}
function traffic(seed,attempt,origin,wrecks=[],map=null){
  const rnd=random((seed^Math.imul(attempt+1,0x9e3779b9))>>>0);
  const cars=[], home=origin||{x:0,z:0};
  const teams=routes.map((_,i)=>i<2);
  for(let i=teams.length-1;i>0;i--){
    const j=Math.floor(rnd()*(i+1));[teams[i],teams[j]]=[teams[j],teams[i]];
  }
  if(map){
    const count=Drivers.roadCount(seed,attempt);
    const side=random(seed^Math.imul(attempt+53,0x423e885));
    let allies=4;
    for(let i=routes.length;i<count;i++){
      const friendly=side()<allies/(count-i);
      teams.push(friendly);
      if(friendly)allies--;
    }
  }
  if(wrecks.some(w=>w.debris||w.fragments))wrecks=Wrecks.parts(wrecks.slice());
  const fleet={rnd,teams,blocked:Wrecks.lanes(wrecks),next:0,vacant:[],
    wrecks,map,clock:0,ai:random(seed^Math.imul(attempt+13,0x1af52b7)),round:attempt,
    rest:random(seed^Math.imul(attempt+29,0x277803d)),notice:random(seed^Math.imul(attempt+7,0x7d1fd25))};
  fleets.set(cars,fleet);
  if(map){
    // Reserve the bonus appearance before distributing regular trips.
    fleet.event=random(seed^Math.imul(attempt+41,0x6ab984d));
    fleet.spread=random(seed^Math.imul(attempt+91,0x3487b6f));
    Drivers.special(fleet,cars,home);
    Drivers.layout(fleet,cars,home);
    for(let i=0;i<teams.length;i++)dispatch(cars,i,home);
    cars.air=AirTraffic.create(map,seed,attempt,wrecks,home);
  }else{
    // In the scenery-free road preview, start with the central road.
    for(const i of [3,0,1,2,4,5,6])dispatch(cars,i,home);
  }
  return cars.sort((a,b)=>a.road-b.road);
}
function pickYard(map,used,wrecks=[]){
  const candidates=map.yards.filter(y=>!used.has(y.id)&&wrecks.every(w=>!w.scored||Wrecks.clearExit(y,w)));
  const yard=candidates[Math.floor(Math.random()*candidates.length)];
  if(!yard)throw Error('Не найден свободный двор');
  used.add(yard.id);return {...yard};
}
const liftTime=1.65;
function takeoff(p,origin,t){
  const u=clamp(t/liftTime,0,1),dist=speed*liftTime*u*u*u/3;
  p.x=origin.x+Math.sin(origin.yaw)*dist;
  p.z=origin.z+Math.cos(origin.yaw)*dist;
  p.y=origin.y+(3.65-origin.y)*u*u*(3-2*u);
  return u*u*speed;
}
function advance(cars,dt,player){
  const fleet=fleets.get(cars);
  if(!fleet||dt<=0)return;
  fleet.clock+=dt;
  if(cars.air&&!AirTraffic.advance(cars.air,dt,player))cars.air=null;
  for(const c of cars){
    c.waiting=Math.max(0,c.waiting-dt);
    if(fleet.map){
      if(!c.planned){
        c.planned=true;Drivers.schedule(c,fleet);
      }
      c.limit=c.waiting?0:Math.max(0,c.stop-c.travelled);
      Drivers.prepare(c,dt,cars,player,fleet);
      c.unshared=c.limit;
    }else c.limit=c.waiting?0:Math.max(0,Math.min(c.trip,c.stop)-c.travelled);
  }
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
    const a=cars[i],b=cars[j];
    if(fleet.map&&Drivers.share(a,b))continue;
    const da=approach(a,b);
    if(da>30)continue;
    const db=approach(b,a);if(db>30)continue;
    const yieldToOther=da<=db?b:a;
    yieldToOther.limit=Math.min(yieldToOther.limit,Math.max(0,Math.max(da,db)-1));
  }
  for(const c of cars){
    if(fleet.map){
      // A yielding driver keeps rolling at a walking pace. Authored holds
      // and the physical distance to a blockage still take precedence.
      if(c.limit<.11&&c.unshared>c.limit){
        c.limit=Math.min(.11,c.unshared);
        c.slow=(c.slow||0)+dt;
        if(c.slow>1.3&&!c.special&&!c.lower)c.retiring=true;
      }else c.slow=0;
      Drivers.drive(c,dt,fleet);
      // A short world-space track keeps the wake on the road through bends.
      // Record an immutable window on each new sample. Both eyes and all
      // intervening replay frames can share this same short array.
      // Let the old trail disperse during the tracked stop and pivot.
      // Fresh dust and exhaust follow the first movement out of the turn.
      if(!c.pivot&&fleet.clock>=(c.nextPuff||0)){
        const old=c.trail,n=old?Math.min(21,old.length):0;
        const trail=c.trail=new Array(n+1);
        for(let i=0;i<n;i++)trail[i]=old[old.length-n+i];
        trail[n]={x:c.x,z:c.z,yaw:c.yaw,time:fleet.clock,speed:c.speed,
          ground:Terrain.level(c.x,c.z)+(c.lower?Terrain.cut(c.x,c.z):0)};
        c.nextPuff=fleet.clock+.064;
      }
      c.clock=fleet.clock;
      continue;
    }
    const v=Math.min(types[c.type][2],Math.sqrt(2*brake*c.limit));
    c.speed=Math.min(v,c.speed+3.4*dt);
    const d=Math.min(c.limit,c.speed*dt);
    if(!d)continue;
    c.travelled+=d;c.s=c.reverse?c.s-d:(c.s+d)%c.route.length;
    placeCar(c);
    if(c.travelled>=c.stop){c.waiting=c.duration;c.stop=Infinity;c.speed=0;}
    if(c.travelled>=c.trip){c.speed=0;c.retiring=true;}
  }
  if(!player)return;
  // The trip is independent of the camera. Only a driver who has finished
  // or abandoned the route can leave, always off screen and clear of the player.
  const p=player.pos;
  for(let i=cars.length-1;i>=0;i--){
    const c=cars[i];
    if(!c.retiring||(p.x-c.x)**2+(p.z-c.z)**2<=24**2||G.Race.inView(player,c))continue;
    // The independent bonus appearance cannot free a road slot.
    if(c.special==='cameo'){cars.splice(i,1);continue;}
    if(fleet.vacant.length<(fleet.map?6:4)){
      if(!fleet.vacant.length)fleet.next=(2+2*fleet.rnd())*(fleet.map?1/3:1);
      fleet.vacant.push(c.slot??c.road);cars.splice(i,1);
    }
  }
  if(fleet.vacant.length&&(fleet.next-=dt)<=0){
    const road=fleet.vacant.shift();
    if(dispatch(cars,road,p,player))fleet.next=(3+3*fleet.rnd())*(fleet.map?1/3:1);
    else{fleet.vacant.push(road);fleet.next=.65;}
  }
}
function tag(p,cars){return Contact.tag(p,cars);}
// Reduce cruise speed by the angular distance actually travelled in the
// view, not by the size of the sensor offset. Roll alone changes no speed.
function turnSpeed(current,deltaYaw,deltaPitch,pitch,dt){
  if(!(dt>0))return current;
  const rate=Math.hypot(wrap(deltaYaw)*Math.cos(pitch),deltaPitch)/dt;
  const maxLoss=10,loss=rate<.045?0:.1+(maxLoss-.1)*clamp((rate-.045)/2.75,0,1);
  const target=speed-loss/3.6;
  const v=target+(clamp(current,speed-maxLoss/3.6,speed)-target)*Math.exp(-dt*(target<current?22:6.5));
  return Math.abs(v-target)<.002?target:v;
}
function flight(p,yaw,pitch,dt,cars,map,player){
  // Substeps also keep the narrow wire collisions reliable at low frame rates.
  let steps=Math.ceil(dt*120);
  if(!steps)return;
  const drift=player?.cloud&&Aftershock.drift(player.cloud,dt);
  // Keep the wire collision sweeps short through a gust.
  if(drift)steps+=Math.ceil(Math.hypot(drift.x,drift.y,drift.z)*6);
  dt/=steps;
  for(let i=0;i<steps;i++){
    const probe=Contact.begin(p,cars,yaw,pitch);
    advance(cars,dt,player);
    const step=(player?.speed??speed)*dt,absolute=p.y+Terrain.level(p.x,p.z);
    p.x+=Math.sin(yaw)*Math.cos(pitch)*step;
    p.z+=Math.cos(yaw)*Math.cos(pitch)*step;
    if(drift){p.x+=drift.x/steps;p.z+=drift.z/steps;}
    // Hold world height on a level flight. The ground falls away over gullies.
    p.y=absolute+Math.sin(pitch)*step+(drift?drift.y/steps:0)-Terrain.level(p.x,p.z);
    const floor=Terrain.floor(p.x,p.y,p.z);
    if(pitch>-.38 && p.y<floor+1.38)p.y=floor+1.38;
    p.y=Math.min(48,p.y);
    if(player?.wrecks&&Wrecks.hit(player.wrecks,p))return {reason:'Остов'};
    const touch=Contact.finish(probe,p,cars);
    if(touch){
      const {car,fraction}=touch;
      if(touch.guard)return {reason:'Защитная решётка',guard:true,contactTime:(i+fraction)*dt};
      const result=car.friendly?{reason:'Своя машина',friendly:true}:{reason:types[car.type][0],points:types[car.type][3]};
      return {...result,car,contactTime:(i+fraction)*dt};
    }
    if(p.y<floor+.3)return {reason:floor>0?'Вода':'Земля'};
    if(Math.max(Math.abs(p.x),Math.abs(p.z))>350)return {reason:'За границей карты'};
    const label=map.hit(p);if(label)return {reason:label};
  }
}
function noise(p,launch){
  const low=Math.exp(-Math.max(0,Terrain.altitude(p))/5.5), far=Math.min(1,Math.hypot(p.x-launch.x,p.z-launch.z)/520);
  return clamp(.015+low*.34+far*.41+far*low*.25,0,.92);
}
G.Race={world,path,types,regular,weight,wrap,clamp,speed,turnSpeed,routes,streets,segments,clearance,pickYard,takeoff,liftTime,traffic,advance,flight,tag,noise};
})(window);
