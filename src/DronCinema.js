/* A replayable observer view. Only Campaign.support resolves the order;
   the camera and its sounds consume the frozen result exactly once. */
(function(G){
'use strict';
const {sin,cos,hypot,atan2,min,max,PI}=Math;
const sat=x=>min(1,max(0,x)),ease=x=>(x=sat(x),x*x*(3-2*x)),mix=(x,y,k)=>x+(y-x)*k;
const distress='Расчёт 300. Нужна эвакуация.';
// The local Y axis runs up the risers. Keep the three meshes immutable so
// opening, swinging and the two stereo views all reuse the same GPU buffers.
let rescue;
function rig(){
 if(rescue)return rescue;
 let v=[];
 function tri(a,b,c,rgb,k=1){
  for(const p of [a,b,c])v.push(...p,(rgb>>16)*k,(rgb>>8&255)*k,(rgb&255)*k)
 }
 function quad(a,b,c,d,rgb,k){tri(a,b,c,rgb,k);tri(a,c,d,rgb,k)}
 function finish(){const m=new Float32Array(v);v=[];return m}
 // Round ventilated silk dome. The scallops fall between the seam tapes.
 const n=24;
 function dome(i,j){
  const a=i*PI/n,t=.098+j*(PI*.5-.098)/6;
  const r=sin(t)*(i%2?1:.964);
  return [r*cos(a),cos(t)+(i%2?.054:-.025)*sin(t),r*sin(a)]
 }
 for(let i=0;i<n*2;i++){
  const color=i%12<4?0xf67432:0xfdf6df;
  for(let j=0;j<6;j++){
   const k=(.99-.29*(j/6)**2)*(.89+.095*cos(i*PI/n))*(i%2?1:.88);
   quad(dome(i,j),dome(i+1,j),dome(i+1,j+1),dome(i,j+1),color,k)
  }
  const a=dome(i,6),b=dome(i+1,6);
  quad(a,b,[b[0],b[1]-.038,b[2]],[a[0],a[1]-.038,a[2]],0x883b22)
 }
 const silk=finish();
 // Crossed ribbons read as thin cords in profile and from directly above.
 for(let i=0;i<n;i+=2){
  const a=2*PI*i/n,x=.964*cos(a),z=.964*sin(a);
  for(const [u,w] of [[.013,0],[0,.013]])
   quad([-u,0,-w],[u,0,w],[x+u,1,z+w],[x-u,1,z-w],0xdbd6b7)
 }
 const lines=finish();
 function limb(a,b,r,color){
  const d=b.map((p,i)=>p-a[i]),len=hypot(...d),l=hypot(d[1],d[2])||1;
  const u=[0,d[2]/l,-d[1]/l],w=[-l/len,-u[2]*d[0]/len,u[1]*d[0]/len];
  const pt=(o,j)=>o.map((p,i)=>p+r*(u[i]*sin(j*PI/3)+w[i]*cos(j*PI/3)));
  for(let j=0;j<6;j++){
   quad(pt(a,j),pt(b,j),pt(b,j+1),pt(a,j+1),color,.81+.18*cos(j*PI/3));
   tri(a,pt(a,j+1),pt(a,j),color,.73);tri(b,pt(b,j),pt(b,j+1),color)
  }
 }
 limb([0,-1.03,0],[0,-.49,0],.26,0x353934);
 limb([0,-.86,.19],[0,-.44,.15],.22,0x79735b);
 limb([0,-.64,0],[0,-.44,0],.285,0xd18c28);
 limb([0,-.44,-.02],[0,-.19,-.03],.177,0xf5ebcc);
 limb([0,-.39,-.115],[0,-.30,-.125],.135,0x252731);
 for(const s of [-1,1]){
  const knee=[s*.205,-1.27,-.32],boot=[s*.245,-1.69+.067*s,-.23];
  limb([0,0,0],[s*.21,-.57,.03],.036,0xe6e1d0);
  limb([s*.22,-.52,0],[s*.39,-.64,-.1],.104,0x434630);
  limb([s*.39,-.64,-.1],[s*.16,-.26,-.1],.086,0x565943);
  limb([s*.127,-.97,0],knee,.137,0x535748);limb(knee,boot,.114,0x45473c);
  limb(boot,[boot[0],boot[1]-.045,-.46],.112,0x272626)
 }
 return rescue={silk,lines,pilot:finish()}
}
function eject(t,cross,items){
 const {silk,lines,pilot}=rig(),yaw=cross.yaw;
 const s=sin(yaw),c=cos(yaw);
 const inflate=ease((t-.72)/.66),deploy=ease((t-.41)/.46);
 const v=min(t,.85),u=max(0,t-.85),fall=max(0,t-1.6);
 // Preserve the aircraft's velocity on separation, then bleed horizontal
 // speed as the lines tighten. The vertical speed settles under the canopy.
 const d=3.12+cross.speed*((1-Math.exp(-.32*v))/.32+Math.exp(-.32*v)*(1-Math.exp(-2.2*u))/2.2);
 const side=11.4*(1-Math.exp(-.93*t))+1.68*t;
 const age=t-fall;
 const base={x:cross.x+s*d+c*side,z:cross.z-c*d+s*side,
  y:cross.y+1.68+13.8*age-4.9*age*age-4.8*fall+(4.8+13.8-9.8*age)*(1-Math.exp(-1.39*fall))/1.39};
 const turn=yaw+.28*sin(.95*t);
 const tilt=.49*deploy*Math.exp(-.82*u)*cos(3.21*u)+.074*sin(2.03*t);
 const C=cos(turn),S=sin(turn),h=cos(tilt),k=sin(tilt);
 const height=deploy*(12.3-1.55*inflate),r=deploy*(.50+5.68*inflate);
 // This one transform keeps the skirt, lines and harness connected during
 // the initial swing and the brief overshoot on inflation.
 const matrix=(w,y)=>[C*w,0,S*w,-S*k*y,h*y,C*k*y,-S*h*w,-k*w,C*h*w];
 const body={...base,mesh:pilot,hot:true,tag:'pilot',yaw:turn,pitch:-tilt,scale:1.55};
 items.push(body);
 if(!deploy)return body;
 const canopy={x:base.x-S*k*height,y:base.y+h*height,z:base.z+C*k*height,
  mesh:silk,tag:'chute',matrix:matrix(r,deploy*(6.55-2.25*inflate)),scale:max(r,6.6)};
 items.push({...base,mesh:lines,tag:'lines',matrix:matrix(r,height),scale:height},canopy);
 return {x:mix(base.x,canopy.x,.48),y:mix(base.y,canopy.y,.48),z:mix(base.z,canopy.z,.48)}
}
function farSite(p,world,ground,jet){
 const size=p.size||900,half=size*.5;
 // The opening follows the opposite edge of the city from the marked
 // position, even when the subsequent impact drifts off the pin.
 const across=Math.abs(ground.x-half)>Math.abs(ground.z-half);
 const side=(across?ground.x:ground.z)<half?1:-1;
 const farEdge=side>0?size+49:-49;
 const along=across?ground.z:ground.x;
 const lane=min(size-112,max(112,along+(along<half?135:-135)));
 function place(v){
  const [x,z]=across?[farEdge,v]:[v,farEdge];
  return {x,z,y:world.floor(x,z)}
 }
 let site=place(lane);
 // Fit the visible part of the treeline on dry land. Prefer positions
 // with a long uninterrupted strip, keeping all three pits off the road.
 if(!jet){
  let best=-1;
  for(let j=0;j<55;j++){
   const v=lane+Math.ceil(j/2)*(j%2?-26:26);
   if(v<108||v>size-108)continue;
   const candidate=place(v),loc=[candidate.x,candidate.z];
   if((world.filmRoadNear||world.roadNear)?.(loc,40)||p.rail&&G.Geo?.raildist(p,loc)<42)continue;
   let clear=0;
   for(let d=0;d<=120;d+=12){
    if(place(v+d).y<.4||place(v-d).y<.4)break;
    clear=d
   }
   if(clear<36||clear<=best)continue;
   best=clear;site=candidate;
   if(clear>=120)break
  }
 }
 return site
}
function create(p,world,fleet,audio,source,key,result,mark,night,crossing=false){
 const air=G.DronAir.create(p,world,fleet,audio,{cinema:true});
 const jet=key==='avia',screen=key==='smoke',lost=result.fail,split=jet&&lost;
 const cam={vr:source.vr,cinema:true,hour:source.hour,grain:night?.14:.05,optic:night?2:0,roll:0};
 const ground=result.hit||{x:mark[0],z:mark[1]};
 const q={x:ground.x,z:ground.z,y:result.hit?.type&&G.Campaign?G.Campaign.unitY(result.hit,world):world.roof(ground.x,ground.z)};
 // The cutscene visualises the resolved order and never rolls for damage.
 // A miss follows the pin, never a hidden model or an obsolete map cross.
 if(result.miss){
  const half=(p.size||900)*.5;
  const angle=.45+.65*Math.random(),span=48+12*Math.random();
  q.x+=(q.x<half?1:-1)*cos(angle)*span;
  q.z+=(q.z<half?1:-1)*sin(angle)*span;
  q.y=world.roof(q.x,q.z)
 }
 const site=farSite(p,world,ground,jet),sx=site.x,sz=site.z;
 const yaw=atan2(q.x-sx,sz-q.z);
 const fx=sin(yaw),fz=-cos(yaw),rx=cos(yaw),rz=sin(yaw);
 const at=(d,h,u=0)=>({x:q.x-fx*d+rx*u,y:h,z:q.z-fz*d+rz*u});
 const span=hypot(q.x-sx,q.z-sz);
 const cut=2.38,fireTime=2.75;
 const fire=jet?null:G.DronBattery.cues(lost||screen);
 // A single smoke volley cuts directly back to the driver's view. Its
 // screen is rendered by the moving pickup scene, never as an impact.
 const panStart=screen?2.68:jet?(lost?7.56:2.48):(lost?5.46:fire.at(-1).time+.44);
 const panEnd=panStart+(crossing?2.75:1.68)+.00045*span;
 const impact=lost||screen?Infinity:panEnd+(crossing?2.1:jet?.98:.54);
 const resultAt=screen?1.03:lost?panEnd+.48:impact+(jet?1.32:2.35+G.DronBattery.gap);
 const end=screen?panStart:resultAt+(lost?2.08:1.88);
 const battery=jet?null:G.DronBattery.create(site,yaw,world);
 const cross={...at(span,108),yaw,mesh:fleet.aircraft,hot:true,speed:41,scale:1.45,tag:'jet'};
 const shot={air,cam,jet,split,key,result,point:q,t:0,items:[],lights:[],strikes:[],plane:null,
  site,battery,panStart,panEnd,impact,resultAt,duration:end,msg:result.msg,stage:'source',smoke:screen};
 function planeAt(t){
  const advance=t-cut,bank=split?0:ease(advance/2);
  return {...cross,...at(span-advance*cross.speed,108+bank*13,bank*41),
   yaw:yaw+.53*bank,pitch:.1*bank,roll:.09*sin(t*.95)-.45*bank}
 }
 let wave=0,radio=false,start=false,track=jet?cross:site,shotIndex=0;
 function frame(dt){
  const u=shot.t;shot.t+=dt;
  const t=shot.t,advance=t-cut;
  const items=shot.items,lights=shot.lights;items.length=lights.length=0;
  const k=screen?0:ease((t-panStart)/(panEnd-panStart)),arc=4*k*(1-k);
  shot.stage=screen||t<panStart?'source':t<panEnd?'pan':t<resultAt?'target':'result';
  // Retain the full break-up, fall and secondary explosion before the
  // operator leaves the wreck. No second aircraft appears in a loss.
  if(split&&!start&&t>=.44){
   start=true;
   const origin=at(span-127,6,66);origin.y=world.floor(origin.x,origin.z)+3;
   air.intercept(origin,cross,cut-u,cam)
  }
  if(jet&&(!split||advance< -1e-8)&&t<panEnd+.12){
   shot.plane=planeAt(t);
   items.push(shot.plane);
   G.DronRender?.airTrail?.(items,shot.plane,shot.plane,null)
  }else shot.plane=null;
  if(jet)G.DronRender?.heatFlares?.(items,t,planeAt,.6,split?cut:panStart);
  air.step(dt,null,items,lights,cam);
  const rescueView=split&&advance>=0&&t<panEnd;
  const keep=rescueView?ease(advance/.78)*(1-ease((advance-1.72)/1.92)):0;
  if(jet){
   const pilot=rescueView?eject(advance,cross,items):null;
   if(t<=panStart){
    const target=shot.plane||air.focus;
    if(target){
     track={x:target.x,y:target.y,z:target.z};
     if(keep)for(const axis of ['x','y','z'])track[axis]=mix(target[axis],pilot[axis],.46*keep)
    }
   }
  }else{
   if(t<=panEnd)battery.draw(t,lost,items,lights);
   while(shotIndex<fire.length&&t>=fire[shotIndex].time){
    const gun=battery.guns[fire[shotIndex++].gun];
    audio.play('tank',gun.tip,cam)
   }
   if(lost&&!start&&t>=fireTime){
    start=true;G.DronShock.salvo(shot,site,world);
    const salvo=shot.strikes[0].salvo;
    for(let i=0;i<3;i++){
     const v=battery.guns[fire[i].gun];
     Object.assign(salvo[i],{x:v.x,y:v.y,z:v.z})
    }
    shot.strikes[0].age=u-fireTime
   }
   if(lost&&!radio&&t>=3.55){radio=true;audio.play('alarm')}
  }
  // The chosen impact stays fixed throughout the pan and the salvo.
  // Every burst is visual only. Keep the two impact groups on the same
  // clock as the guns, without issuing another campaign order.
  const due=impact-(jet?G.DronFleet.aftershock.lead:.30);
  while(wave<(jet?1:2)){
   const atTime=due+(wave?G.DronBattery.gap:0);
   if(t<atTime)break;
   if(jet)G.DronShock.order(shot,q,world,cross.yaw);
   else{G.DronShock.salvo(shot,q,world,wave);shot.placeSalvo?.(shot.strikes.at(-1).salvo,wave)}
   shot.strikes.at(-1).age+=u-atTime;
   wave++
  }
  // The GPU renders one high-detail cluster at a time. Let the first
  // wave continue as seven fading smoke columns behind the next wave.
  if(wave===2&&t>=impact+G.DronBattery.gap){
   for(const hit of shot.strikes[0].salvo){
    const age=t-due-hit.start;
    const alpha=.6*sat(1-age/7)*sat(age*2);
    if(alpha>0)items.push({x:hit.x+age*1.1,y:hit.y+3+age*2.35,z:hit.z,
     plume:'smoke',scale:9+age*3.1,alpha})
   }
  }
  G.DronShock.step(shot,dt,audio);
  // A slow lateral drift, with a wider field during the continuous pan.
  // Move with the subject through the long transfer. A fixed camera at
  // mid-span would put the opening beyond the render and fog cutoffs.
  const pos=at(mix(span+(jet?59:-124),86,k)+3*cos(t*.3),286+64*arc+1.6*sin(.27*t),139+6*sin(.35*t));
  const focus={x:mix(track.x,q.x,k),z:mix(track.z,q.z,k),y:mix(track.y,q.y,k)};
  const dx=focus.x-pos.x,dz=focus.z-pos.z;
  const wide=jet?.31+.07*ease(t/2)-.075*ease((advance-2.6)/2.5)-.132*keep*(1-ease((advance-1.32)/1.01)):
    .251-.019*ease(t/2.5)+(lost?.11*ease((t-2.42)/.64):0);
  const lens=jet&&!lost?.46+.23*ease((t-impact+.1)/2.15):
    lost?.245-.072*ease((t-panEnd)/1.9):.302+.078*ease((t-impact)/2.8);
  const tilt=(jet&&!lost?.089:.032)*ease((t-impact+.12)/1.64);
  const targetYaw=atan2(dx,-dz),last=cam.yaw??targetYaw;
  const heading=last+atan2(sin(targetYaw-last),cos(targetYaw-last));
  Object.assign(cam,pos,{yaw:heading,pitch:atan2(focus.y-pos.y,hypot(dx,dz))+tilt,
   fov:(mix(wide,lens,k)+.44*arc)*(cam.vr?1.12:1),time:t,cloudTime:t+span*k/156});
  G.DronShock.select(shot,lights);
  return t>=shot.duration
 }
 shot.step=frame;frame(0);
 return shot
}
function smoke(p,world,fleet,audio,source,origin,night){
 return create(p,world,fleet,audio,source,'smoke',{hit:null,fail:false},[origin.x,origin.z],night)
}
// A separate observer reel. Flight, break-up and smoke share a local clock.
// Nothing here changes the operation, consumes ammunition or rolls the dice.
function escort(p,world,fleet,audio,source,origin,night,intercept){
 const cam={vr:source.vr,cinema:true,hour:source.hour,grain:night?.14:.05,optic:night?2:0,roll:0};
 const yaw=origin.yaw||0,c=cos(yaw),s=sin(yaw);
 const centre=intercept||{x:origin.x-40*c+47*s,z:origin.z-40*s-47*c};
 const anchor=intercept?.y??world.floor(origin.x,origin.z)+88;
 const project=(u,h,v)=>({x:centre.x+u*c+v*s,y:anchor+h,z:centre.z+u*s-v*c});
 const site=farSite(p,world,centre,true),point=project(0,2,0);
 const dir=atan2(point.x-site.x,site.z-point.z);
 const span=hypot(point.x-site.x,point.z-site.z),fx=sin(dir),fz=-cos(dir);
 const launch=1.59,impact=launch+1.46+span*.00055;
 const shot={escort:true,cam,jet:true,result:{hit:null,fail:false},t:0,items:[],lights:[],
  site,impact,panStart:launch,panEnd:impact,plane:null,stage:'source',point};
 const {items,lights}=shot;
 const dip=atan2(-34,span);
 const posPlane=t=>{
  const k=t-launch,b=max(0,k-.18),d=48*k,turn=7*b*b;
  return {x:site.x+d*fx-turn*fz,y:point.y+34+d*Math.tan(dip)+4*b*b,z:site.z+d*fz+turn*fx}
 };
 function jetAt(t){
  const k=max(0,t-launch-.18);
  return {...posPlane(t),mesh:fleet.aircraft,tag:'jet',scale:1.43,hot:true,
   yaw:dir+atan2(14*k,48),pitch:atan2(48*Math.tan(dip)+8*k,hypot(48,14*k)),roll:-.68*ease(k)}
 }
 const from=posPlane(launch);
 const line=u=>({x:mix(from.x,shot.point.x,u),y:mix(from.y,shot.point.y,u),z:mix(from.z,shot.point.z,u)});
 const forward=16.9,drift=4.5;
 const intact=t=>project(forward*t,-t*.56,drift*t);
 const facing=yaw+atan2(forward,drift);
 function heliAt(t){
  const k=ease((t-impact+1.27)/1.29);
  return {...intact(t-impact),kind:8,yaw:facing,
   pitch:-.078+.023*sin(1.65*t)+.154*k,roll:.062*sin(2*t)-.235*k}
 }
 const contact=heliAt(impact);
 const drop=G.DronFleet.heliFall({...contact,yaw:PI-contact.yaw,worldY:anchor,
  speed:hypot(forward,drift)},world,-.56);
 // Find the contact once, including roofs. Scrubbing and different frame
 // rates should produce the same landing, plume and camera path.
 function fragment(mesh,offset,h,vx,vy,vz,drag,spin){
  const atTime=t=>{
   const d=(1-Math.exp(-drag*t))/drag;
   return project(offset+vx*d,h+t*(vy-4.9*t),vz*d)
  };
  let t=0,q;
  do{
   t+=1/90;q=atTime(t)
  }while(t<6&&q.y>world.floor(q.x,q.z)&&!world.hit?.(q.x,q.y,q.z));
  const ground=world.floor(q.x,q.z);
  q.y=max(q.y,ground)+.04;
  const stop=t;
  return {mesh,stop,at:u=>u<0?intact(u):u<stop?atTime(u):{...q},spin}
 }
 const body={mesh:fleet.remnant({kind:8}),stop:drop.time,at:u=>u<0?intact(u):drop.pose(u)};
 const parts=[[1,-6,2,forward-2,4,6,.15,1],[2,-10,3.8,forward-3,2,-5,.19,-1.7],
  [3,-2,5,forward+4,6.6,-6,.32,3.7],[3,3,5,forward+7,3,9,.35,-4.1]].map(([airPart,...args])=>
   fragment(fleet.remnant({airPart}),...args));
 shot.landing=impact+body.stop;shot.resultAt=shot.landing+.27;shot.duration=shot.resultAt+1.36;
 const puff=(q,plume,scale,alpha)=>items.push({...q,plume,scale,alpha});
 function burst(q,age){
  if(age<0||age>2.6)return;
  if(age<.58){
   const f=(1-age/.58)*sat(.27+age*10);
   lights.push({...q,power:4.5*f});
   puff(q,'glow',29*f,.9);puff(q,'fire',19*f,.96)
  }
  for(let i=0;i<10;i++){
   const angle=i*2.39,r=(1-Math.exp(-age*5))*(3+i%4);
   puff({x:q.x+r*cos(angle),y:q.y+age*3.1+(i%3)*1.25,z:q.z+r*sin(angle)},
    age<.19+.045*i?'fire':'smoke',4+6*Math.sqrt(age),.94*(1-(age/2.6)**2))
  }
 }
 function frame(dt){
  const old=shot.t,t=shot.t+=dt,u=t-impact;
  items.length=lights.length=0;
  shot.stage=t<launch?'source':u<0?'pan':u<body.stop?'fall':'result';
  const plane=jetAt(t);
  shot.plane=u<0?plane:null;
  G.DronRender?.heatFlares?.(items,t,jetAt,.42,launch);
  if(shot.plane){
   items.push(shot.plane);
   G.DronRender?.airTrail?.(items,shot.plane,shot.plane,t?cam:null)
  }
  // Follow the missile from the opposite map edge, then settle on the
  // falling body. All positions are sampled from the same clock, so a
  // slower display never drops the handover between aircraft and rocket.
  const target=body.at(u),along=sat((t-launch)/(impact-launch)),pan=ease(along);
  const arc=4*pan*(1-pan),look=t<launch?plane:u<0?line(pan):{...target,y:target.y+2};
  // The final offset is tied to the yard, so the same clear approach
  // over the rooftops is retained regardless of which edge supplied the jet.
  const eye=project(7+3*sin(.37*(u+2.46)),161+51*arc,-157+3*cos(.57*(u+2.46)));
  if(u<0){eye.x+=look.x-point.x;eye.z+=look.z-point.z}
  const x=look.x-eye.x,z=look.z-eye.z,y=look.y-eye.y;
  const a=atan2(x,-z),prev=cam.yaw??a;
  Object.assign(cam,eye,{time:t,yaw:prev+atan2(sin(a-prev),cos(a-prev)),pitch:atan2(y,hypot(x,z)),
   fov:(.315+.47*arc-.096*ease(u/3.5))*(cam.vr?1.12:1),cloudTime:t+span*pan/156});
  if(old<impact-.46&&t>=impact-.46)audio.play('heli',target,cam);
  if(old<launch&&t>=launch)audio.play('rocket',from,cam);
  if(old<impact&&t>=impact)audio.play('blast',shot.point,cam);
  if(old<shot.landing&&t>=shot.landing)audio.play('blast',drop.contact,cam);
  if(t>=launch&&u<1.78){
   if(u<0){
    const head=line(pan);
    items.push({...head,mesh:fleet.interceptor,hot:true,yaw:dir,pitch:dip});
    puff(head,'glow',5+1.2*sin(39*t),.96);
    G.DronRender?.motorTrail?.(items,head.x,head.y,head.z,-fx*cos(dip),-sin(dip),-fz*cos(dip),min(14,pan*span),.8)
   }
   for(let j=0;j<32;j++){
    const sample=min(t,impact)-j*.012,age=t-sample;
    if(age>=1.78||sample<launch)break;
    const q=line(ease((sample-launch)/(impact-launch)));q.y+=age*(1.25+.23*sin(j));
    puff(q,'exhaust',3.3+age*2.7,.57*(1-age/1.78))
   }
  }
  G.DronRender?.heatFlares?.(items,t,heliAt,impact-.52,impact);
  if(u<0){
   shot.heli=heliAt(t);
   fleet.draw(items,shot.heli,80,t,lights)
  }else{
   shot.heli=null;
   items.push({...target,mesh:body.mesh,hot:true,main:true,yaw:PI-target.yaw});
   for(const part of parts){
    const age=min(u,part.stop),settle=ease((age-part.stop+.33)/.33);
    const turn=part.spin*age;
    items.push({...part.at(age),mesh:part.mesh,hot:age<part.stop,main:false,
     yaw:facing+turn*1.5,pitch:(1-settle)*turn,roll:(1-settle)*turn*2.3})
   }
   // Sample past positions at a fixed rate instead of one particle per frame.
   for(let i=max(0,Math.ceil((u-1.96)*16));i<=16*min(u,body.stop);i++){
    const q=body.at(i/16),age=u-i/16;
    q.y+=age*3+1.9;q.x+=age*(1.8+.45*sin(i*3.9));
    puff(q,'smoke',4+age*(4+.41*cos(i)),.91*(1-(age/1.96)**2))
   }
   burst(shot.point,u);burst(drop.contact,u-body.stop);
   puff({...target,y:target.y+2},'fire',5.7+.71*sin(t*24),.92)
  }
  return t>=shot.duration
 }
 shot.step=frame;frame(0);return shot
}
function overlay(g,W,H,a,shot,clock,expose){
 const n=a.vr?2:1,w=W/n,h=H,t=shot.t,unit=min(w,h)/640;
 // The four corners stay within the same 251-unit ring as the flight HUD.
 const k=a.vr?unit*1.23:min(w/590,h/342);
 const pad=a.vr?w*.5-184*unit:.046*w,sy=a.vr?h*.5-165*unit:.075*h;
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);
 const firstLoss=shot.result.fail&&t>=(shot.jet?2.95:3.55)&&t<shot.panStart+.23;
 const hold=!shot.assault&&(firstLoss||t>=shot.resultAt);
 const source=shot.jet?'АВИАЦИЯ':'АРТИЛЛЕРИЯ';
 // The vignette and the fades belong to the optical image. Record them
 // before adding the observer's timecode, labels and report panel.
 const shade=g.createLinearGradient(0,0,0,h);
 shade.addColorStop(0,'#000814bb');shade.addColorStop(.28,'#00081400');shade.addColorStop(.66,'#00081400');shade.addColorStop(1,'#000814bf');
 g.fillStyle=shade;g.fillRect(0,0,W,H);
 const opacity=sat(max(1-t/.27,1-(shot.duration-t)/.32));
 if(opacity>0){g.fillStyle='rgba(4,8,11,'+opacity+')';g.fillRect(0,0,W,H)}
 expose?.();
 for(let i=0;i<n;i++){
  g.save();g.globalAlpha=1-opacity;
  g.translate(w*i,0);g.beginPath();g.rect(0,0,w,h);g.clip();
  function label(msg,x,y,size,align='left',tint='#fff',limit=w-2*pad){
   g.font='bold '+size*k+'px Menlo, monospace';g.fillStyle=tint;g.textAlign=align;g.textBaseline='middle';
   g.shadowColor='#080a10';g.shadowBlur=k*3;g.fillText(msg,x,y,limit);g.shadowBlur=0
  }
  const corner=12*k;
  g.strokeStyle='#ffffffac';g.lineWidth=1.15*k;
  for(const x of [-1,1])for(const y of [-1,1]){
   const X=x<0?pad:w-pad,Y=y<0?sy:h-sy;
   g.beginPath();g.moveTo(X-x*corner,Y);g.lineTo(X,Y);g.lineTo(X,Y-y*corner);g.stroke()
  }
  const L=pad+corner,R=w-L,top=sy+corner,low=h-sy-corner;
  g.fillStyle=t%1<.76?'#ff5445':'#742723';g.beginPath();g.arc(L+4*k,top,3.8*k,0,2*PI);g.fill();
  label('БОРТ 07   /   '+(a.optic===2?'ТЕПЛО':'ДЕНЬ'),L+15*k,top,13,'left','#fff',a.vr?174*unit:w*.45);
  label(clock+'   '+String(Math.round(a.y))+' М',R,top,13,'right','#fff',a.vr?134*unit:w*.29);
  label(t<shot.panEnd?source:'НАБЛЮДЕНИЕ',L,low,13);
  label('00:'+('0'+Math.floor(t)).slice(-2)+'.'+Math.floor(t*10)%10,R,low,13,'right');
  if(hold){
   const alert=!shot.smoke&&!shot.escort&&(shot.result.fail||!shot.result.hit);
   const msg=shot.smoke?'Дымовая завеса · залп':shot.escort?'Перехват подтверждён':firstLoss?(shot.jet?'Самолёт сбит':distress):
    shot.result.fail?'Удар сорван · цель не поражена':
    shot.result.hit?(shot.result.msg||'Цель поражена'):'Промах · цель не поражена';
   g.fillStyle=alert?'#301510dc':'#09141cdc';
   const width=min(a.vr?362*unit:w*.79,(msg.length*9.5+30)*k);
   g.fillRect((w-width)/2,low-45*k,width,28*k);
   label(msg,w/2,low-30*k,14,'center',alert?'#ffbc99':'#efffea',width-18*k)
  }
  g.restore()
 }
 shot.subtitle?.(g,W,H,a,shot)
}
G.DronCinema={create,escort,smoke,overlay,distress}
})(globalThis);
