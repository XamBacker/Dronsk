// Short in-memory replay. All samples use world height, not height over the road.
// The playback camera, the flying model and the car snapshots are independent
// of the live session. No physics step or score event runs during a replay.
(function(G){
'use strict';
const {sin,cos,hypot,min,max,abs,atan2,PI}=Math;
const {wrap,clamp}=Race;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const lerp=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)});
const length=(p,q)=>hypot(q.x-p.x,q.y-p.y,q.z-p.z);
const point=(p,yaw,side,up,ahead)=>({x:p.x+side*cos(yaw)+ahead*sin(yaw),y:p.y+up,z:p.z-side*sin(yaw)+ahead*cos(yaw)});
function aim(eye,focus){
  const x=focus.x-eye.x,z=focus.z-eye.z;
  return {pos:{...eye,y:eye.y-Terrain.level(eye.x,eye.z)},yaw:atan2(x,z),pitch:atan2(focus.y-eye.y,hypot(x,z)),roll:0};
}
function blocked(map,a,b){
  const n=Math.ceil(length(a,b)/.32);
  for(let i=1;i<=n;i++){
    const p=lerp(a,b,i/n);
    p.y-=Terrain.level(p.x,p.z);
    if(Terrain.altitude(p)<.29||map.hit(p))return (i-1)/n;
  }
  return 1;
}
function sideView(map,clip,side){
  const {center,actor,last}=clip;
  const heading=last.yaw;
  const size=vehicleSize[actor.type][2],motion=actor.aftermath;
  const radius=8.5+size*.48+(motion?.detach?4.7:Math.min(8,(motion?.travel||0)*.62));
  const preferred=(motion?.travel||motion?.detach) ? 4.6 : 3.1;
  const body=clip.remains;
  const end=body&&actor.type!==8?{x:body.x,z:body.z,
    y:Terrain.level(body.x,body.z)+(actor.lower?Terrain.cut(body.x,body.z):0)+1.2}:null;
  const before=sample(clip,-.34).drone;
  let best=-Infinity,view;
  // Look for a clear, stable position on the visible side of the road.
  // Lower angles and shorter offsets also work beneath decks and arches.
  for(const sign of [side,-side])for(const offset of [1.32,1.76,.86,2.1,.42,2.64]){
    const yaw=heading+sign*offset;
    for(const rise of [2.4,.74,4.6])for(const r of [radius,radius*.7,radius*.44]){
      const target=point(center,heading,0,.49,0);
      const eye=point(center,yaw,0,rise,-r);
      const line=blocked(map,center,eye);
      if(line<.99)continue;
      const d=length(eye,before),q=length(eye,center),spread=length(center,before);
      const turn=Math.acos(clamp((d*d+q*q-spread*spread)/(2*d*q),-1,1));
      // A clear centre ray alone can put a post across one half of the shot.
      const flank=point(center,yaw,1.5,.4,0),other=point(center,yaw,-1.5,.4,0);
      const visibility=blocked(map,flank,eye)+blocked(map,other,eye);
      const clearance=eye.y-Terrain.level(eye.x,eye.z);
      let mark=4*blocked(map,before,eye)+r/radius+abs(sin(offset))*.85+
        (sign===side?.63:0)-abs(rise-preferred)*.17-max(0,turn-.65)*4+
        .8*visibility+(end?1.4*blocked(map,end,eye):0)-.52*max(0,3.8-clearance);
      if(end&&motion?.range&&motion.travel>2){
        // Avoid putting the observer in the path of a sliding car.
        // Favour a clear broadside view over a foreshortened one.
        const x=end.x-actor.x,z=end.z-actor.z;
        const vx=eye.x-actor.x,vz=eye.z-actor.z;
        const k=clamp((vx*x+vz*z)/(x*x+z*z),0,1);
        const pass=hypot(vx-x*k,vz-z*k);
        mark+=3*abs(vx*z-vz*x)/(hypot(vx,vz)*hypot(x,z)+.01)+
          2*blocked(map,lerp(center,end,.5),eye)+2*blocked(map,end,eye)-
          2*max(0,7+size*.34-pass);
      }
      if(mark>best){best=mark;view={eye,target};}
    }
  }
  if(view)return view;
  // The recorded incoming path is a safe fallback in unusually tight spaces.
  return {eye:before,target:center};
}
// All aftermath choices are made once. Repeating the clip or skipping it
// publishes the same final pose, never a new random outcome.
// The forward drift slows while the drop steepens. Use absolute elevations
// throughout the path so terrain relief does not bob the falling airframe.
function drift(c,drop,u){
  const k=u*(2-u),t=u*u;
  return {x:mix(c.x,drop.body.x,k),z:mix(c.z,drop.body.z,k),
    y:mix(c.worldY,drop.ground,t),yaw:c.yaw+drop.spin*ease(u)};
}
function descent(c,map,wrecks){
  const sign=c.roll<0?-1:1,amount=clamp(c.y/13,0,1);
  const duration=h=>max(.16,Math.sqrt(max(0,h)/5.7));
  const run=c.speed*duration(c.y)*.54;
  const [width,,length]=Salvage.sizes[8];
  function path(forward,side,height=0){
    const p=point(c,c.yaw,side,0,forward),ground=Terrain.level(p.x,p.z)+height;
    const spin=amount*(sign*1.21+atan2(side,abs(forward)+1)*.52);
    const body={x:p.x,y:height,z:p.z,type:8,yaw:c.yaw+spin,lower:false,wreck:true,scored:true,smoke:.8};
    return {body,sign,spin,amount,ground,height,settled:height===0,time:duration(c.worldY-ground)};
  }
  function clear(drop){
    const {body,ground}=drop;
    if(max(abs(body.x),abs(body.z))>352||abs(Terrain.cut(body.x,body.z))>.02)return false;
    if(wrecks.some(w=>hypot(w.x-body.x,w.z-body.z)<10))return false;
    // Check the whole final footprint, then trace the visible cabin back
    // up its arc. Never store an airborne wreck over a street or a roof.
    for(const v of [0,-.34,.34]){
      const p=point(body,body.yaw,0,0,v*length);
      if(abs(Terrain.cut(p.x,p.z))>.02||Lake.depth(p.x,p.z)>.17||abs(Terrain.level(p.x,p.z)-ground)>1.4||
        AirTraffic.roof(map,p.x,p.z,width*.61)>ground+.07)return false;
    }
    for(let i=19;i>0;i--){
      const p=drift(c,drop,i/20);
      if(p.y<Terrain.level(p.x,p.z)+Lake.depth(p.x,p.z)||AirTraffic.roof(map,p.x,p.z,2.1)>p.y)return false;
    }
    return true;
  }
  // Prefer a continuation of the incoming motion, then a shorter curve
  // or lateral drift if the scenery would cut through the fuselage.
  for(const distance of [run,run*.68,run*1.23,run*.35,0]){
    for(const offset of [0,.28,-.28,.6,-.6,.94,-.94]){
      const d=path(distance,offset*run*sign);
      if(clear(d))return d;
    }
  }
  // In an unusually dense block the main arc can end on a roof for
  // every choice above. Try a wider arc around the same point first.
  if(run>1)for(const radius of [1.32,.82,1.67,.42]){
    for(let i=0;i<24;i++){
      const d=path(radius*run*cos(i*2.4),radius*run*sin(i*2.4));
      if(clear(d))return d;
    }
  }
  // A low stationary aircraft can already be resting on the ground.
  // If hemmed in by rooftops, stop the intact mesh at the supporting
  // surface and keep the street underneath clear on subsequent flights.
  const height=max(0,Lake.depth(c.x,c.z),AirTraffic.roof(map,c.x,c.z,width/2)-Terrain.level(c.x,c.z));
  const d=path(0,0,min(height,c.y));
  d.settled=height===0&&abs(Terrain.cut(c.x,c.z))<.02&&!Wrecks.hit(wrecks,{x:c.x,y:.5,z:c.z});
  return d;
}
// Use the last intact attitude to separate the tail into two sections.
// The third piece is the torn end of one of the folded main blades.
function breakUp(drop,map,wrecks){
  const {body,sign,ground}=drop;
  const parts=[];
  const seeds=[
    // initial along, height, final side, along, vertical arc, spin, flight time
    [-6.65,2.54, 2.92,-7.33,1.31, .75,.88],
    [-9.97,3.04,-2.62,-9.6,1.84,-1.23,1.03],
    [ .54,4.96,-6.11, 1.7,1.02, .87,1.17]
  ];
  for(const [j,[rear,height,side,along,rise,spin,duration]] of seeds.entries()){
    const a=point(body,body.yaw,j===2?-2.17*sign:0,0,rear);
    // Prefer a gap on either side of the main body. In a narrow yard,
    // allow the pieces to rest in a tighter, partially overlapping heap.
    let best=-Infinity,finish;
    for(const k of [1,-1,.46,-.46,0,.2,-.2]){
      const end=point(body,body.yaw,side*sign*k,0,along*(abs(k)===.2?.59:1));
      const level=Terrain.level(end.x,end.z);
      const r=j===2?1.1:1.75;
      if(abs(Terrain.cut(end.x,end.z))>.03||Lake.depth(end.x,end.z)>.17||
          AirTraffic.roof(map,end.x,end.z,r)>level+.1||
          !map.yards.every(y=>Wrecks.clearExit(y,end))||
          wrecks.some(w=>hypot(w.x-end.x,w.z-end.z)<6))continue;
      const score=abs(k)-abs(level-ground)*.26-
        (parts.some(q=>hypot(q.end.x-end.x,q.end.z-end.z)<3.05)?2:0);
      if(score>best){best=score;finish=end;}
      if(best>.93)break;
    }
    if(!finish){
      // Try the side of the fuselage when the entire rear sector is
      // under water or occupied by buildings. Pack tightly only as a
      // last resort, keeping any new obstruction away from takeoff runs.
      for(const radius of [5.9,4.71,3.54,2.4]){
        for(let i=0;i<12;i++){
          const angle=body.yaw+PI+sign*(j%2?1:-1)*.52*i;
          const end=point(body,angle,0,0,radius);
          if(Lake.depth(end.x,end.z)>.1||abs(Terrain.cut(end.x,end.z))>.03||
            AirTraffic.roof(map,end.x,end.z,1.12)>Terrain.level(end.x,end.z)+.1||
            parts.some(q=>hypot(q.end.x-end.x,q.end.z-end.z)<2.57)||
            wrecks.some(w=>hypot(w.x-end.x,w.z-end.z)<5.4)||
            map.yards.some(y=>!Wrecks.clearExit(y,end)))continue;
          finish=end;break;
        }
        if(finish)break;
      }
    }
    if(!finish)finish=point(body,body.yaw,0,0,(j-1)*3.24);
    const end={x:finish.x,z:finish.z,yaw:body.yaw+spin*sign,type:8,airPart:j+1,
      wreck:true,scored:true,lower:false,rise:0,tumble:0};
    parts.push({a,end,height,rise,spin:spin*sign,duration});
  }
  drop.pieces=parts;
  body.fragments=parts.map(p=>p.end);
}
function scatter(drop,t){
  if(t>1.5)return drop.body.fragments;
  return drop.pieces.map(({a,end,height,rise,spin,duration})=>{
    const u=min(1,t/duration),k=u*(2-u),bounce=clamp((t-duration)/.29,0,1);
    if(bounce===1)return end;
    const turn=2*PI*k*(spin<0?-1:1);
    const p={...end,x:mix(a.x,end.x,k),z:mix(a.z,end.z,k),yaw:end.yaw-spin*(1-k),tumble:turn};
    const altitude=mix(drop.ground+height,Terrain.level(end.x,end.z),u*u)+4*rise*u*(1-u);
    p.rise=max(0,altitude-Terrain.level(p.x,p.z))+abs(sin(turn))*.57+.91*bounce*(1-bounce);
    return p;
  });
}
function replayAir(clip,age,frame){
  if(!frame)return;
  const {plan,clock}=frame;
  const dt=clock+age+clip.end-frame.time;
  if(dt<0||dt>plan.duration&&!clip.drop)return;
  if(!clip.drop||age<=0)return AirTraffic.sample(plan,dt);
  const c=clip.actor,d=clip.drop,u=min(1,age/d.time);
  const p=drift(c,d,u),lean=d.amount*sin(PI*u);
  const landed=age>=d.time;
  // Slow both rotors continuously, retaining their phase at contact.
  const air={...c,x:p.x,z:p.z,worldY:p.y,y:landed?d.height:p.y-Terrain.level(p.x,p.z),
    yaw:p.yaw,roll:c.roll*(1-u)+lean*(d.sign*.68+.13*sin(8*u)),
    pitch:c.pitch*(1-u)-lean*(.27+.1*sin(6*u)),speed:c.speed*(1-u),
    clock:c.clock+age,rotorTime:c.clock+d.time*u*(1-.38*u),
    soot:.61*(1-Math.exp(-age*3)),wreck:landed&&d.settled,touch:age-d.time};
  // Reconstruct the short plume from the same clock, including when seeking.
  if(air.wreck)air.fragments=scatter(d,air.touch);
  air.trail=[];
  for(let i=0;i<15;i++){
    const t=age-i*.061;
    if(t<0)break;
    const q=drift(c,d,min(1,t/d.time));
    q.age=age-t;q.y+=t>=d.time?1.5:3.26;
    air.trail.push(q);
  }
  return air;
}
// A side-on tracking shot, with a collision-free camera rail for each
// angle. A higher stationary vantage is available in dense development.
function fallView(map,clip,side){
  const c=clip.actor,d=clip.drop;
  const start={x:c.x,y:c.worldY+2.6,z:c.z};
  const end={x:d.body.x,y:d.ground+1.6,z:d.body.z};
  const heading=hypot(end.x-c.x,end.z-c.z)>1?atan2(end.x-c.x,end.z-c.z):c.yaw;
  // Reserve a little space around both eyes, including overhead wires
  // and narrow corners which a single line of sight can miss.
  function freeRail(a,b){
    const n=max(1,Math.ceil(length(a,b)/.68));
    for(let i=0;i<=n;i++){
      const p=lerp(a,b,i/n);
      if(p.y<Terrain.level(p.x,p.z)+.6||AirTraffic.roof(map,p.x,p.z,.46)>p.y-.39)return false;
    }
    return true;
  }
  // Both endpoints can be visible even when the middle of the rail looks
  // straight into a façade. Trace the sight line along the fall as well.
  function occlusion(eye,finish){
    let penalty=0;
    for(let i=1;i<=8;i++){
      const u=i/8,p=drift(c,d,u),v=ease(u*d.time/(d.time+.32));
      const cam=lerp(eye,finish,v);
      p.y+=2.61-u*u;
      if(blocked(map,p,cam)<1)penalty+=.93;
    }
    return penalty;
  }
  let best=-Infinity,view;
  for(const sign of [side,-side])for(const offset of [1.32,1.82,.83,2.33,.44,2.81]){
    const yaw=heading+sign*offset;
    const eye=point(start,yaw,0,4.2,-19);
    if(blocked(map,start,eye)<1)continue;
    for(const h of [6.8,14,24,36,48]){
      const finish=point(end,yaw,0,min(h,start.y-end.y+5),-17);
      if(!freeRail(eye,finish))continue;
      let mark=blocked(map,end,finish)*6+sin(offset)+(sign===side?.58:0)-h*.025;
      if(mark<=best)continue;
      mark-=occlusion(eye,finish);
      if(mark>best){best=mark;view={eye,finish,target:start};}
      if(mark>7.34)return view;
    }
  }
  return view||sideView(map,clip,side);
}
function create(){
  let time=0;
  const frames=[];
  function reset(){frames.length=0;time=0;}
  function record(s,dt,force=false){
    time+=dt;
    const prev=frames[frames.length-1];
    if(!force&&prev&&time-prev.time<1/50-.00001)return;
    const {x,y,z}=s.pos;
    const drone={x,y:y+Terrain.level(x,z),z,yaw:s.yaw,pitch:s.pitch,
      roll:s.roll+(s.cloud?Aftershock.roll(s.cloud,s.cloud.age,false):0)};
    if(force&&prev&&prev.time===time)frames.pop();
    // Never interpolate across a discontinuity in the simulation.
    // A close event can briefly carry the aircraft faster than cruise speed.
    const kick=s.cloud?.kick;
    const extra=kick&&s.cloud.age-kick.at<=Aftershock.tumble+.1 ? 64 : 0;
    if(prev&&length(drone,prev.drone)>(Race.speed+extra)*(time-prev.time)+1.2)frames.length=0;
    const cars=s.cars.map(c=>({ref:c,x:c.x,z:c.z,yaw:c.yaw,type:c.type,
      friendly:c.friendly,lower:c.lower,speed:c.speed,pan:c.pan,flare:c.flare,
      clock:c.clock,trail:c.trail,puffs:c.puffs,wheelTravel:c.wheelTravel,wheelTurn:c.wheelTurn}));
    const air=s.cars.air?{plan:s.cars.air.plan,clock:s.cars.air.clock,time}:null;
    frames.push({time,drone,cars,air});
    while(frames.length>2&&time-frames[1].time>1.8)frames.shift();
  }
  function finish(state,car,map){
    const last=frames[frames.length-1].drone;
    const flying=car.type===8;
    const tip=Contact.front(last.yaw,last.pitch);
    const center={x:last.x+tip.x,y:last.y+tip.y,z:last.z+tip.z};
    center.dx=car.x-center.x;center.dz=car.z-center.z;
    center.ground=Terrain.level(center.x,center.z)+(car.lower?Terrain.cut(center.x,center.z):0);
    if(!flying){
      // Use the last recorded motion, including a sideslip or a reversing
      // manoeuvre. A discontinuous sample must not create artificial drift.
      let incoming;
      for(let i=frames.length-2;i>=0&&time-frames[i].time<.15;i--){
        const prev=frames[i].cars.find(q=>q.ref===car);
        if(!prev)break;
        const dx=car.x-prev.x,dz=car.z-prev.z,d=hypot(dx,dz);
        if(d<.21)continue;
        if(d<.25+25*(time-frames[i].time))incoming=atan2(dx,dz);
        break;
      }
      Wrecks.plan(car,map,state.wrecks||[],Math.random,incoming);
    }
    center.secondary=!!car.aftermath?.secondary;
    center.high=flying&&car.y>6;
    if(flying)center.ground=Terrain.level(car.x,car.z);
    const duration=min(1.65,time-frames[0].time);
    const start=max(0,duration-.38)/.88,contact=start+min(duration,.38)/.32;
    const clip={frames:frames.slice(),end:time,clock:state.t,actor:car,center,last,duration,start,contact,
      total:contact+1+2.18/.9+.38,views:[]};
    if(flying){
      clip.drop=descent(car,map,state.wrecks||[]);
      if(clip.drop.settled)breakUp(clip.drop,map,state.wrecks||[]);
      // The second flash needs enough screen time for the fragments
      // to finish bouncing and the broken rotor to emerge from the dust.
      clip.total=max(clip.total,contact+1+(clip.drop.time-.32)/.9+2.42);
    }
    clip.remains=flying?(clip.drop.settled?clip.drop.body:null):Wrecks.fromCar(car);
    const choose=flying?fallView:sideView;
    clip.views=[choose(map,clip,1),choose(map,clip,-1)];
    return clip;
  }
  return {record,finish,reset};
}
function sample(clip,age){
  const frames=clip.frames,t=clip.end+min(age,0);
  let b=frames.findIndex(f=>f.time>=t);
  if(b<0)b=frames.length-1;
  const l=frames[max(0,b-1)],r=frames[b],u=l===r?1:clamp((t-l.time)/(r.time-l.time),0,1);
  const a=l.drone,d=r.drone;
  const drone={...lerp(a,d,u),yaw:a.yaw+wrap(d.yaw-a.yaw)*u,pitch:mix(a.pitch,d.pitch,u),roll:a.roll+wrap(d.roll-a.roll)*u};
  const cars=r.cars.map(c=>{
    const v=l.cars.find(o=>o.ref===c.ref)||c;
    const p={x:mix(v.x,c.x,u),z:mix(v.z,c.z,u),yaw:v.yaw+wrap(c.yaw-v.yaw)*u,type:c.type,friendly:c.friendly,lower:c.lower};
    p.speed=mix(v.speed,c.speed,u);p.trail=v.trail;
    p.wheelTravel=mix(v.wheelTravel||0,c.wheelTravel||0,u);
    p.wheelTurn=mix(v.wheelTurn||0,c.wheelTurn||0,u);
    p.clock=mix(v.clock||0,c.clock||0,u)+max(0,age);
    // Keep cloud origins in the world while both the vehicle and camera
    // move. Choose the active events at this exact replay time.
    if(v.puffs||c.puffs){
      const events=c.puffs&&c.puffs[c.puffs.length-1].time<=p.clock?c.puffs:v.puffs;
      if(events)p.puffs=events.filter(q=>q.time<=p.clock&&p.clock-q.time<Drivers.puffLife);
    }
    if(c.type===7){
      p.pan=(v.pan||0)+wrap((c.pan||0)-(v.pan||0))*u;
      const left=v.flare??5,right=c.flare??5;
      p.flare=(right<left?(u<1?left:right):mix(left,right,u))+max(0,age);
    }
    if(age>0){
      const struck=c.ref===clip.actor;
      const travel=struck?0:c.speed*age;
      p.wheelTravel+=c.ref.backing?-travel:travel;
      if(!struck&&c.ref.route&&Number.isFinite(c.ref.s)){
        Drivers.project(c.ref,p,travel);
        p.wheelTurn+=wrap(p.yaw-c.yaw);
      }else{
        p.x+=sin(p.yaw)*travel;p.z+=cos(p.yaw)*travel;
      }
      if(struck){
        p.wreck=age>=.42;p.scored=p.wreck;
        p.soot=p.wreck?0:1-Math.exp(-age*5);
        Wrecks.pose(p,clip.actor,age);
      }
    }
    return p;
  });
  cars.air=replayAir(clip,age,r.air||l.air);
  return {cars,drone};
}
function frame(clip,elapsed,map,angle=0){
  const rel=elapsed-clip.contact;
  const age=elapsed<clip.start?-clip.duration+elapsed*.88:rel<1?rel*.32:.32+(rel-1)*.9;
  const {drone,cars}=sample(clip,age);
  let cam;
  if(elapsed<clip.start){
    // Use the flight path itself as a camera rail on curves. Shorten it
    // smoothly when a nearby wall comes between the lens and the quad.
    const pull=ease(clamp(elapsed/clip.start,0,1));
    const from=sample(clip,age-(.052+.051*pull)).drone;
    const path=length(from,drone)>.75?from:point(drone,drone.yaw,0,0,-2.05);
    const behind=point(path,drone.yaw,(angle?-1:1)*(.87-.17*pull),.42+.2*pull,-.11);
    const clear=blocked(map,drone,behind);
    const eye=lerp(drone,behind,clamp(clear-.035,.27,1));
    const look=point(drone,drone.yaw,0,.13+.5*sin(drone.pitch),.46);
    cam=aim(eye,look);
  }else{
    const {eye,target,finish}=clip.views[angle%2];
    let track=eye;
    const follow=.42*clamp(-age/.38,0,1);
    const focus=lerp(target,drone,follow);
    focus.y+=1.02*ease(clamp(age/1.82,0,1));
    // Ease toward the settling object without ever rolling the headset.
    if(age>0&&clip.drop&&cars.air){
      const a=cars.air,u=min(1,age/clip.drop.time);
      const weight=ease(min(1,age/.34));
      if(finish)track=lerp(eye,finish,ease(min(1,age/(clip.drop.time+.32))));
      focus.x=mix(focus.x,a.x,weight);focus.z=mix(focus.z,a.z,weight);
      focus.y=mix(focus.y,a.worldY+2.61-u*u,weight);
    }else if(age>0&&clip.remains){
      const body=cars.find(c=>c.scored);
      if(body){
        const sliding=clip.actor.aftermath?.range;
        const pan=sliding?ease(clamp(age/.67,0,1))*.95:ease(clamp(age/.84,0,1))*.67;
        focus.x=mix(focus.x,body.x,pan);focus.z=mix(focus.z,body.z,pan);
        if(sliding)focus.y=mix(focus.y,Contact.ground(body,{}).ground+1.68,pan);
      }
    }
    if(clip.actor.aftermath?.detach)focus.y+=1.1*sin(PI*clamp((age-.175)/1.46,0,1));
    cam=aim(track,focus);
    if(age>=0){
      cam.blast={...clip.center,age};
      if(cars.air?.wreck&&clip.drop){
        const a=cars.air;
        cam.blast={x:a.x,y:a.worldY+1.28,z:a.z,ground:a.worldY,dx:0,dz:0,
          age:a.touch,touchdown:true};
      }
      const body=cars.find(c=>c.scored);
      if(body){
        cam.blast.dx=body.x-clip.center.x;cam.blast.dz=body.z-clip.center.z;
        if(clip.actor.aftermath?.range&&clip.actor.aftermath.travel>.25)
          cam.blast.skid=clip.actor;
      }
    }
  }
  return {...cam,cars,drone:age<0?drone:null,age,t:clip.clock+age,bursts:[],grain:0,
    shade:.55*(1-clamp(elapsed/.18,0,1)),rate:elapsed<clip.start?.88:rel<1?.32:.90};
}
G.Replay={create,frame,sample};
})(window);
