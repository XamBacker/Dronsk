/* The observation camera's last pass over the crossing. The cast, rounds
   and wreck live only on this shot's clock, never in the traffic lists. */
(function(G){
'use strict';
const {min,max,cos,sin,hypot,atan2,atan,abs}=Math;
const wrap=a=>atan2(sin(a),cos(a)),angle=(a,b)=>atan2(b.x-a.x,a.z-b.z);
const sat=x=>min(1,max(0,x)),ease=x=>(x=sat(x),x*x*(3-2*x));
const crossing=3.5,first=5.1,reply=5.85,last=7.9,impact=8.25,duration=10.5;
const kind=5;
function create(p,world,fleet,audio,r,plan){
 const {road,middle,units}=plan,fx=G.AssaultRoads;
 const cast=units.map(({car})=>({...car,flare:9,speed:0}));
 const ride=s=>r.traffic.ride(road,middle+s,.45,kind);
 const bridge=p.trusses?.find(b=>b.upper.includes(plan.bridge.id));
 // The centre mark is not necessarily halfway between the abutments.
 // Wait until the entire chassis is off the elevated deck and its ramp.
 const limit=road.total-middle-3.8;
 let begin=29;
 for(;begin<limit;begin++){
  const q=ride(begin-3.6);
  if(q.y-world.floor(q.x,q.z)<.5&&!(world.lakeDepth?.(q.x,q.z)>.1))break
 }
 const end=min(limit,max(bridge?56:42,begin+11));
 const turn=min(begin,end),span=max(.01,end-turn);
 function point(s,shift){
  const q=ride(s),u=sat((s-turn)/span),side=shift*ease(u);
  if(side){
   q.x+=cos(q.yaw)*side;q.z+=sin(q.yaw)*side;
   q.y=world.road(q.x,q.z,q.edgeId);
   q.yaw+=atan(shift*6*u*(1-u)/span)
  }
  return q
 }
 // Test the footprint throughout the swerve, including the rear corners
 // on the inside of a bend. A narrow or blocked shoulder means a smaller
 // deflection; never place a vehicle beyond a bridge railing.
 function clear(shift){
  if(span<abs(shift)*2.5)return false;
  for(let i=1;i<=16;i++){
   const q=point(turn+span*i/16,shift),c=cos(q.yaw),s=sin(q.yaw);
   if(cast.some(v=>hypot(v.x-q.x,v.z-q.z)<8))return false;
   for(const z of [-3.45,-1.7,0,1.7,3.45]){
    const x=q.x+z*s,Z=q.z-z*c;
    if(q.y-world.floor(x,Z)>.78||world.lakeDepth?.(x,Z)>.1||
       world.obstacleHeight?.(x,Z,1.66,q.y+2.55)>q.y+.5)return false
   }
  }
  return true
 }
 const offset=[3.9,-4.75,3,-3.6,2.1,-2.7,1.25,-1.5].find(clear)??0;
 // Meet the centre mark continuously at 12 m/s. Brake over the final
 // second, ending at the shoulder with zero speed and a level steering rack.
 function distance(t){
  const dt=t-crossing,span=impact-crossing;
  if(dt<=0)return dt*12;
  const u=sat(dt/span);
  return end*ease(u)+12*span*u*(1-u)**2
 }
 function vehicle(t){
  const s=distance(t),q=point(s,offset),before=point(s-1.6,offset),after=point(s+1.6,offset);
  const speed=t>=impact?0:(distance(t+.01)-distance(t-.01))*50;
  return {...q,kind,speed,cage:true,friendly:true,pan:0,flare:9,phase:s+66,wheelTravel:s+66,
   pitch:atan2(after.y-before.y,3.2),roll:0,steer:atan(wrap(after.yaw-before.y)*1.25)}
 }
 function actors(t){
  const car=vehicle(t),tracking=ease((t+2)/2.7)*ease((duration-t)/1.9);
  const defenders=cast.map(d=>{
   const start=d.pan||0,delta=wrap(angle(d,car)-d.yaw-start);
   return {...d,pan:start+delta*tracking}
  });
  car.pan=wrap(angle(car,defenders[0])-car.yaw)*ease((t-3.2)/2);
  return [car,...defenders]
 }
 // Store a firing pose per round. Draws with identical local time (VR)
 // share the same trajectory, burst spacing, muzzle flash and ricochet.
 const sounds=[],shots=[],signals=[];
 function signal(origin,color,at){
  const s=fx.signalAt(origin,color,at);
  signals.push({s,start:at-s.age})
 }
 const mid=vehicle(crossing);
 signal({...mid,x:plan.deck.x,z:plan.deck.z},'green',crossing);
 function salvo(at,from,to,miss){
  const src=actors(at)[from],target=actors(at)[to];
  signal(src,from?'red':'white',at);
  const flight=miss?min(.48,max(.1,hypot(target.x-src.x,target.z-src.z)/285)):impact-at;
  const b=actors(at+flight)[to],axis=angle(src,b);
  for(let n=0;n<(src.kind===5?4:1);n++){
   const fire=at+n*fx.burstInterval,q=actors(fire)[from],yaw=q.yaw+q.pan;
   const reach=q.kind===5?2:5.8,dx=miss+.36*sin(4*n);
   const a={x:q.x+reach*sin(yaw),y:q.y+2.2,z:q.z-reach*cos(yaw)};
   const end={x:b.x+dx*cos(axis),y:b.y+(miss?.16:1.38)+.12*(n%2),z:b.z+dx*sin(axis)};
   shots.push({fire,from,flight,pose:{...q,crossfire:true},a,b:end,n});
   sounds.push({at:fire,tag:q.kind===5?'btr':'tank',point:q})
  }
 }
 salvo(first,1,0,3.9);
 salvo(reply,0,1,-4.1);
 salvo(last,cast.length,0,0);
 const wreck=vehicle(impact),blast={x:wreck.x,y:wreck.y+1.25,z:wreck.z};
 const air=G.DronAir.create(p,world,fleet,null,{cinema:true});
 air.burst(blast,5.6);
 sounds.push({at:impact,tag:'blast',point:blast});
 let played=-Infinity,burstAge=0;
 function draw(t,items,lights,cam){
  const poses=actors(t),[q,...defenders]=poses;
  for(const s of sounds)if(played<s.at&&s.at<=t)audio?.play?.(s.tag,s.point,cam);
  played=max(t,played);
  const shells=[];
  for(const shot of shots){
   const age=t-shot.fire;
   if(age<0||age>shot.flight+.79)continue;
   const c=poses[shot.from];
   c.flare=age;c.shotPose=shot.pose;
   const group=shot.n?shells.at(-1):null;
   if(group&&group.from===shot.from)group.rounds.push(shot);
   else shells.push({rounds:[shot],from:shot.from,age,flight:shot.flight})
  }
  if(t<impact)fleet.draw(items,q,42,t,lights,p);
  else{
   const age=t-impact;
   q.wreck=true;
   items.push({...q,mesh:fleet.remnant(q),hot:1});
   air.step(age-burstAge,[],items,lights,cam);burstAge=age;
   items.push({...blast,plume:'fire',scale:3.3+sin(age*18),alpha:.93})
  }
  fx.drawShells(items,lights,cam,shells);
  fx.drawSignals(items,cam,signals.map(({s,start})=>({...s,age:t-start})));
  q.defenders=defenders;
  return q
 }
 return {duration,draw}
}
G.BridgeFight={create};
})(globalThis);
