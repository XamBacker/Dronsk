/* Counterfire uses the same scene, seven staggered ground effects and
   stereo cameras as the observer. No second damage simulation runs here. */
(function(G){
'use strict';
const {sin,cos,atan2,PI,min,max}=Math;
const sat=x=>min(1,max(0,x)),ease=x=>sat(x)**2*(3-2*sat(x));
function at(p,a,d,b=0){
 return {x:p.x+d*sin(a)+b*cos(a),z:p.z-d*cos(a)+b*sin(a)}
}
function ground(w,q){return {...q,y:w.floor(q.x,q.z)}}
// Look for an open line out of the selected yard, preferring the usual
// launch heading. Test the shoulders as well as the centre of the frame.
function corridor(w,o,heading){
 let best;
 for(let j=0;j<48;j++){
  const a=heading+PI/24*(j%2?-(j+1)/2:j/2);
  let length=0;
  outer:for(let d=1;d<=38;d++){
   for(const b of [0,-.8,.8]){
    const q=at(o,a,d,b);
    if(w.roof(q.x,q.z)>w.floor(q.x,q.z)+.68)break outer
   }
   length=d
  }
  const score=length-j*.22;
  if(!best||score>best.score)best={a,length,score};
  if(length===38)break
 }
 return best
}
function arm(r,origin,w){
 const o=ground(w,origin),line=corridor(w,o,origin.yaw);
 const yaw=line.a,d=max(5,line.length-1);
 const scene=r.counter={o,yaw,initial:origin.yaw,cam:r.cam};
 G.DronShock.salvo(scene,o,w);
 const salvo=scene.strikes[0].salvo;
 for(const [i,h] of salvo.entries()){
  const range=[1,.79,.60,.44,.28,.14,0][i]*d;
  const q=ground(w,at(o,yaw,range,sin(i*2.35)*min(.72,range*.09)));
  Object.assign(h,q,{size:min(1/6,.066+d*.004)})
 }
 scene.salvo=salvo;
 scene.last=salvo.at(-1).start
}
function approach(r,dt,audio){
 const c=r.counter,a=r.cam,t=r.t;
 const turn=atan2(sin(c.yaw-c.initial),cos(c.yaw-c.initial));
 a.yaw=c.initial+turn*ease((t+2.55)/2.45);
 if(t<0)return false;
 const lift=ease(t/1.53);
 a.roll=0;a.y=c.o.y+.25+2.15*lift;
 a.pitch=.045-.105*lift-.204*ease((t-1.42)/.92);
 r.pilot.pos.y=a.y;
 // Advance the clock only by the part of the frame after the countdown.
 G.DronShock.step(c,min(dt,t),audio);
 const age=t-c.last;
 c.flash=age<0?0:ease(age/.115);
 return age>=.21
}
// Pick the closest clear backdrop to the player's rear view. Reuse the
// chosen heading throughout the pass, even around a bend on the way out.
function backdrop(o,heading,w){
 let best=heading,low=Infinity;
 for(let j=0;j<16;j++){
  const a=heading+PI/8*(j%2?-(j+1)/2:j/2);
  let cost=j*.15;
  for(let i=2;i<=34;i+=2){
   const q=at(o,a,-i);
   cost=max(cost,w.roof(q.x,q.z)-o.y-i*.53+j*.15)
  }
  if(cost<low){best=a;low=cost}
  if(low<=(j+1)*.15)break
 }
 return best
}
// Predict along the actual rounded road, including the pickup's detours.
// Each impact stays fixed in world space after it has landed.
function along(r,t){
 return r.traffic.ride(r.route,r.t+t)
}
function verge(w,car,forward,side){
 let best,score=Infinity;
 for(const k of [1,.84,1.14,.68,.55]){
  const pos=at(car,car.yaw,forward*k,side*k);
  const y=w.floor(pos.x,pos.z),top=w.roof(pos.x,pos.z);
  const cost=Math.abs(1-k)*1.5+max(0,top-y-.32);
  if(cost<score){best={...pos,y:top};score=cost}
  if(!cost)break
 }
 return best
}
// Battery smoke hangs over the departure point while new puffs open on
// the verges. A second band frames the lead car, when the trip has one.
function screen(r,origin,w,audio){
 const o=ground(w,origin),items=[],clouds=[],pool=[],duration=9;
 const shot={smoke:true,origin:o,t:0,cam:r.cam,items,lights:[],clouds,step,duration};
 const lead=r.traffic.cars.find(c=>c.friendly&&c.lead);
 function seed(q,time,side){
  clouds.push({x:q.x,y:q.y,z:q.z,start:time,side})
 }
 // All rounds open after control has returned to the truck bed.
 seed(o,.32,1);
 for(const [time,a,b] of [[.42,5,-4.6],[.52,7.5,4.8],[.87,9,-4.8],[1.15,9.5,5],[1.53,8,-4.1],[1.92,10,5.1],[2.29,12,-5.7],[2.61,9,4.6]]){
  const q=along(r,time);
  seed(verge(w,q,a,b),time,Math.sign(b))
 }
 if(lead)for(const side of [-1,1]){
  const q=r.traffic.ride(lead.route,lead.age+lead.lead+.61,.76,lead.kind);
  seed(verge(w,q,2,side*5),.61,side)
 }
 function step(dt){
  const t=shot.t=min(duration,shot.t+dt);
  items.length=0;
  let count=0;
  for(let i=0;i<clouds.length;i++){
   const h=clouds[i],age=t-h.start;
   if(age<0||age>=6.35)continue;
   if(!h.heard){h.heard=true;audio.play('smokePop',h,r.cam)}
   const swell=1-Math.exp(-age*2.7),fade=ease((6.35-age)/2.74);
   for(let j=0;j<7;j++){
    const u=j/6,phase=i*2.13+j*2.4+age*.49,radius=(1.15+u*.85)*swell;
    const p=pool[count++]??={plume:'exhaust'};
    p.x=h.x+cos(phase)*radius+age*.52;
    p.z=h.z+sin(phase)*radius+h.side*.22*age;
    p.y=h.y+.34+swell*(.25+u*3.86)+age*(.13+.34*u);
    p.scale=(.54+5.6*swell+age*.54)*(1-.24*u);
    p.alpha=.92*fade*(1-.28*u);
    items.push(p)
   }
  }
  return t>=duration
 }
 step(0);
 return shot
}
// Ambient counterfire shares the moving pickup camera and the normal
// simulation clock. No car double, camera cut or automatic turn.
function departure(r,origin,w,fleet,audio,kind){
 const o=ground(w,origin),heli=kind==='Вертолёт';
 const heading=atan2(r.car.x-o.x,o.z-r.car.z),a=heli?backdrop(o,heading,w):heading;
 const items=[],lights=[],duration=heli?5.8:5;
 const shot={departure:kind,cam:r.cam,t:0,items,lights,step,duration,origin:o};
 G.DronShock.salvo(shot,o,w);
 const salvo=shot.strikes[0].salvo;
 const start=heli?.95:0,life=.79;
 const pattern=[[13,1],[9,-7],[.5,-8],[-11,-1],[-4,8],[6,9],[14,2]];
 const points=salvo.map(({start:delay},i)=>{
  const car=along(r,start+delay);
  return {...verge(w,car,...pattern[i]),fire:start+delay-life,side:i%2?-1:1}
 });
 let pass;
 if(heli){
  // The aircraft follows one smooth sweep. The firing tube and the
  // animated pod have the same transform at each release.
  function focus(t){
   if(t<=points[0].fire)return points[0];
   for(let i=1;i<points.length;i++){
    const next=points[i],prev=points[i-1];
    if(t>next.fire)continue;
    const u=ease((t-prev.fire)/(next.fire-prev.fire)),q={};
    for(const k of ['x','y','z','side'])q[k]=prev[k]+u*(next[k]-prev[k]);
    return q
   }
   return points.at(-1)
  }
  const position=t=>{
   const q=at(o,a,-47+8.5*t,-12+5.1*t);
   return {...q,y:o.y+29-1.6*t+.75*sin(t*2),kind:8,roll:.13-.07*t}
  };
  pass=G.DronAir.rocketPass(position,focus);
 }
 for(const [i,h] of salvo.entries()){
  const p=points[i];
  if(heli){
   const round=pass.round(p.fire,life,p.side,w);
   Object.assign(h,round.to,{round})
  }else Object.assign(h,{x:p.x,y:p.y,z:p.z})
 }
 function craft(t){
  const last=salvo.at(-1).round.fire,q=pass.craft(min(t,last));
  if(t>last){
   // Join the exact velocity of the sweep, then peel off in a
   // bank. Blend out of the pitch-up without freezing the tail.
   const age=t-last,lift=ease(age/1.16),recover=ease((age-1.12)/2.15);
   const heading=a+atan2(5.1,8.5),rate=.32,rad=9.91/rate;
   Object.assign(q,at(q,heading,rad*sin(rate*age),rad*(1-cos(rate*age))));
   q.yaw+=lift*atan2(sin(heading-q.yaw),cos(heading-q.yaw))+rate*age;
   q.pitch+=(.206-q.pitch)*lift-.248*recover;
   q.roll-=.39*ease(age/.93)-.17*recover;
   q.y+=age*(-1.6+1.5*cos(2*last))*(1-lift)+lift*age*3.08
  }
  return q
 }
 function step(dt){
  const before=shot.t,t=shot.t=min(duration,before+dt);
  items.length=lights.length=0;
  if(heli){
   const q=craft(t);
   if(!before&&t>0)audio.play('heli',q,r.cam);
   fleet.draw(items,q,48,t,lights);
   G.DronRender?.heatFlares?.(items,t,craft,.52);
   for(const {round} of salvo){
    if(before<round.fire&&t>=round.fire&&round===salvo[0].round)audio.play('rocket',round.from,r.cam);
    G.DronAir.drawRocket(round,t,items,lights,r.cam,fleet.interceptor)
   }
  }
  if(t>start)G.DronShock.step(shot,t-max(before,start),audio);
  return t>=duration
 }
 return shot
}
G.DronResponse={arm,approach,departure,screen}
})(globalThis);
