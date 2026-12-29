/* Observation during the assault. The opening camera observes the real
   traffic clock. Later inserts borrow the operation's aircraft, batteries
   and optical camera, without issuing a support order or simulating a hit. */
(function(G){
'use strict';
const {min,max,sin,cos,hypot,atan2,PI}=Math;
const sat=x=>min(1,max(0,x)),ease=x=>(x=sat(x),x*x*(3-2*x)),mix=(x,y,k)=>x+(y-x)*k;
const heading=(a,b)=>atan2(b.x-a.x,a.z-b.z);
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
function between(a,b,k){
 return {x:mix(a.x,b.x,k),z:mix(a.z,b.z,k),y:mix(a.y,b.y,k)}
}
function look(cam,q,angle,height,radius,fov){
 const x=q.x+sin(angle)*radius,z=q.z+cos(angle)*radius;
 Object.assign(cam,{x,y:q.y+height,z,yaw:-angle,pitch:-atan2(height,radius),roll:0,
  fov:fov*(cam.vr?1.13:1)})
}
const message='Командир: пробейте путь для наступающих частей сквозь засады техники противника, не дайте дронам противника вам помешать';
function subtitle(g,W,H,a,shot){
 const bank=shot.assault==='bank';
 const t=shot.t-(bank?shot.advance+6.85:0),end=bank?3.65:11.8;
 if(t<.42||t>end)return;
 const vr=a.vr,n=vr?2:1,w=W/n,k=min(w,H)/640;
 const lines=bank?[shot.message]:vr?['Командир: пробейте путь для','наступающих частей сквозь','засады техники противника,','не дайте дронам противника','вам помешать']:
 ['Командир: пробейте путь для наступающих частей','сквозь засады техники противника,','не дайте дронам противника вам помешать'];
 g.save();g.setTransform(1,0,0,1,0,0);
 const fs=k*(vr?20:22);
 g.font='700 '+fs+'px system-ui, sans-serif';g.lineJoin='round';
 g.textBaseline='middle';g.textAlign='left';g.lineWidth=k*4;
 g.strokeStyle='#0c100feb';g.fillStyle='#fffbec';
 g.globalAlpha=sat((end-t)/(bank?.42:.8));
 const fit=min(1,(vr?354*k:min(.91*w,650*k))/max(...lines.map(s=>g.measureText(s).width)));
 let index=1+Math.floor((t-.42)*21);
 for(let j=0;j<lines.length&&index>0;j++){
  const line=lines[j],part=line.slice(0,index),width=g.measureText(line).width;
  for(let eye=0;eye<n;eye++){
   g.save();g.translate((eye+.5)*w,H*.5+(bank?(vr?99:129)*k:vr?27*k:123*k)+j*fs*1.22);g.scale(fit,fit);
   g.strokeText(part,-width/2,0);g.fillText(part,-width/2,0);g.restore()
  }
  index-=line.length+1
 }
 g.restore()
}
function opening(r,night){
 const roads=r.assault,cam={vr:r.cam.vr,cinema:true,hour:r.cam.hour,grain:0,optic:night?2:0};
 const shot={assault:'entry',live:true,t:0,cam,panEnd:0,duration:29,items:[],lights:[],result:{},message,subtitle};
 let pair=null,fired=false,at=0;
 // First centre the ambush while the vehicle is still pulling out.
 // The actual shot overrides a candidate that broke contact.
 shot.contact=(a,b,fire)=>{
  if(fired||!a||!b||a.friendly||pair&&!fire)return;
  if(!pair||pair.a!==a||pair.b!==b)at=shot.t;
  pair={a,b,angle:-heading(a,b)+1.2};
  if(fire){fired=true;shot.duration=min(29,max(11.9,shot.t+4.1))}
 };
 shot.step=dt=>{
  const t=shot.t+=dt;
  if(pair&&!fired&&t-at>5)pair=null;
  if(pair){
   const {a,b,angle}=pair,d=dist(a,b);
   const target=between(a,b,.48);
   look(cam,target,angle+.04*(t-at),169,83,max(.40,2*Math.atan((d+26)/330)));
   shot.stage='contact'
  }else{
   // Editorial cuts between actual lead vehicles. No third camera clock
   // and no duplicate column that would remain after the briefing.
   const i=Math.floor(t/3.45),gate=roads.entries[(1+i)%roads.entries.length];
   const lead=roads.cars.find(c=>c.entry===gate&&c.friendly&&c.role==='advance')||roads.pickup;
   const rear=roads.cars.find(c=>c.entry===gate&&c.friendly&&c.role==='logistics');
   const target=rear&&dist(rear,lead)<61?between(lead,rear,.42):lead;
   if(shot.gate!==gate){shot.gate=gate;shot.angle=-lead.yaw+(i%2?.83:-.83)}
   look(cam,target,shot.angle+.045*(t%3.45),152,87,.415+.04*cos(1.13*t));
   shot.stage='column'
  }
  cam.cloudTime=t*.82;cam.time=r.total;return t>=shot.duration
 };
 shot.step(0);return shot
}
function onRoad(r,road,s,kind,speed){
 const pos=r.traffic.ride(road,s,.85,kind);
 return {...pos,kind,speed,phase:s,wheelTravel:s,friendly:false,cage:kind===7||kind===5,flare:9}
}
// Drive the two surviving hulls along their respective street centrelines,
// brake at the surveyed bay mouth, then back into the real gameplay pose.
function retreat(r,world,unit,i){
 const {road,middle,car}=unit,kind=car.kind,cruise=9.6;
 const start=middle+29-i*12.5,length=road.total-start;
 const brake=min(1.48,length/cruise*1.6),stop=length/cruise+brake*.5;
 const drive=s=>onRoad(r,road,s,kind,cruise);
 const mouth=drive(road.total),gap=dist(mouth,car);
 const delta=atan2(sin(car.yaw-mouth.yaw),cos(car.yaw-mouth.yaw));
 const pivot=.38+Math.abs(delta)*.64,reverse=max(1.65,gap/4.7);
 const end=stop+pivot+reverse;
 function at(age){
  if(age>=end)return car;
  if(age<stop){
   const u=sat((age-stop+brake)/brake);
   const s=min(road.total,start+age*cruise-.5*cruise*brake*u*u);
   const q=drive(s),a=drive(s-1.6),b=drive(s+1.6);
   q.pitch=atan2(b.y-a.y,3.2)*(1-u);q.speed*=1-u;
   return q
  }
  const v=ease((age-stop)/pivot),back=sat((age-stop-pivot)/reverse),k=ease(back);
  const pos=between(mouth,car,k);
  const y=world.floor(pos.x,pos.z)+.21;
  pos.y=mix(mix(mouth.y,y,ease(k*6)),car.y,ease((k-.84)/.16));
  return {...mouth,...pos,yaw:mouth.yaw+delta*v,pitch:(car.pitch||0)*k,
   roll:(car.roll||0)*k,backing:k>0,wheelTravel:road.total-gap*k,
   wheelTurn:delta*v,speed:gap*6*back*(1-back)/reverse}
 }
 return {at,end}
}
function transfer(p,world,fleet,audio,r,night){
 const plan=r.assault.secureBank();
 if(!plan)return null;
 const {road,middle,units}=plan;
 const deck=onRoad(r,road,middle,5,0);
 const runners=units.map((unit,i)=>retreat(r,world,unit,i));
 const tail=(i,age)=>onRoad(r,road,middle+4-i*13+age*9.6,i?4:3,9.6);
 const targets=[0,.22].map((delay,i)=>({...tail(i,delay),delay}));
 const hit=targets[0],effect=G.BridgeEffects.create(p,world,fleet,plan,targets);
 const fight=G.BridgeFight.create(p,world,fleet,audio,r,plan);
 const shot=G.DronCinema.create(p,world,fleet,audio,r.cam,'avia',{fail:false},[hit.x,hit.z],night,true);
 const {cam,step,items,lights,impact,panStart,panEnd}=shot;
 // A roof query here could select an overhead truss rather than the road.
 shot.point.y=hit.y+.8;
 const park=impact+max(...runners.map(v=>v.end)),advance=park+4.4;
 const close=advance+fight.duration;
 const group=plan.groups.find(g=>g.bridge.id===plan.bridge.id);
 const longBridge=max(...units.map(v=>dist(v.car,deck)))>74;
 // The last frame includes a high flare over a low vehicle. Accommodate
 // the narrower stereo eyes before the flare leaves the road.
 const room=(cam.vr?.1:0)+(longBridge?.11:0);
 Object.assign(shot,{assault:'bank',plan,park,advance,duration:close,subtitle,
  message:'Уничтожьте оборону переправ'});
 const wrap=x=>atan2(sin(x),cos(x));
 const approachYaw=heading(shot.site,hit)-1.04;
 const side=sin(approachYaw-deck.yaw)>0?1:-1;
 const across=deck.yaw+side*1.26;
 let previous=cam.yaw;
 shot.step=dt=>{
  step(dt);
  const t=shot.t,age=t-impact,f=t-advance;
  const alive=runners.map(v=>v.at(age));
  for(let i=0;i<targets.length;i++){
   if(age<targets[i].delay)fleet.draw(items,tail(i,age),54,t,lights,p)
  }
  // The crossing uses a compact flash. Leave the river and individual
  // fragment splashes visible outside the smoke column.
  if(cam.shock&&age>=0){cam.shock.cloud.size=.32;cam.shock.cloud.slot=0}
  effect(age,items,lights);
  const front=f>=-2.8?fight.draw(f,items,lights,cam):null;
  const pair=front?.defenders||alive;
  for(const c of pair)fleet.draw(items,c,46,t,lights,p);
  if(group?.units[2])fleet.draw(items,group.units[2].car,60,t,lights,p);
  // One continuous optical track. Both blends operate in world space.
  // Never replace the camera or reset the observer clock at a handoff.
  const pan=ease((t-panStart)/(panEnd-panStart)),follow=ease((age-1.9)/2.95);
  const returning=ease((f+3.45)/3.45),battle=ease((f-3.1)/2.35);
  const attention=between(pair[0],pair[1],.43);
  const column=between(deck,attention,.13+follow*.87);
  const duel=between(deck,attention,cam.vr?.54:.72);
  const push=front?between(front,duel,.72*battle):deck;
  const back=between(deck,push,ease((f+2.55)/2.55));
  const focus=between(column,back,returning);
  const wide=ease((f+3.4)/1.9)*(1-ease((f+1.5)/1.7));
  const signals=ease((f-2.85)/1.57),finish=ease((f-8.8)/1.7);
  const spread=dist(pair[0],pair[1]),distance=front?max(dist(front,pair[0]),dist(front,pair[1])):0;
  const framing=max(0,spread-33)*.0045;
  const retreatLens=.408+.079*ease((age+.34)/.75)+follow*(framing-.095);
  const duelLens=.385+signals*(.237+room+max(0,distance-68)*.001)-.018*finish;
  const lens=mix(retreatLens,duelLens,returning)+wide*.155;
  const lift=6*ease((age+.3)/.6)*(1-follow)+signals*(32+5*finish);
  const h=152-32*follow+returning*16+wide*34+signals*49;
  const radius=83-24*follow+returning*16+7*signals;
  const yaw=across+side*(.14*sin(age*.25)+.36*returning);
  const desired={x:focus.x-sin(yaw)*radius,y:focus.y+h,z:focus.z+cos(yaw)*radius};
  const angle=cam.yaw+wrap(yaw-cam.yaw)*pan;
  for(const k of ['x','y','z'])cam[k]=mix(cam[k],desired[k],pan);
  cam.yaw=previous+wrap(angle-previous);previous=cam.yaw;
  cam.pitch=mix(cam.pitch,atan2(lift-h,radius),pan);
  cam.fov=mix(cam.fov,lens*(cam.vr?1.13:1),pan);
  shot.stage=t<panStart?'source':t<panEnd?'pan':age<0?'cross':age<2.8?'strike':
   t<park?'follow':f< -3.45?'cover':f<0?'return':f<5.1?'advance':front.wreck?'loss':'fight';
  shot.focus=focus;shot.column=pair;shot.front=front;
  return t>=close
 };
 shot.step(0);return shot
}
function withdrawal(p,world,fleet,audio,r,night){
 const {road,departures}=r.assault.escapeRoad();
 // No combat credit is generated here. If no vehicle got out, show a
 // separate rear convoy on the outbound road beyond the cleared line.
 const kinds=departures.map(c=>c.kind).reverse();
 while(kinds.length<3)kinds.push([4,3,2][kinds.length]);
 const gap=12,mid=road.total-32;
 const q=onRoad(r,road,mid,3,0);
 const shot=G.DronCinema.create(p,world,fleet,audio,r.cam,'art',{fail:false},[q.x,q.z],night);
 const {items,lights,cam,step,impact}=shot;
 shot.assault='exit';shot.duration=impact+G.DronBattery.gap+3.45;
 shot.convoy=kinds.map((kind,i)=>({kind,s:mid+(1-i)*gap,hit:impact+[.26,0,.68,.89][i]}));
 shot.placeSalvo=(list,wave)=>{
  for(let j=0;j<list.length;j++){
   const car=shot.convoy[[1,0,2,3][j]??j%kinds.length]||shot.convoy[0];
   const v=onRoad(r,road,car.s+(j<kinds.length?0:4*sin(3*j)),car.kind,0);
   const side=j<kinds.length&&!wave?0:(wave?8:5)*sin(j*4+wave);
   Object.assign(list[j],{x:v.x+side*cos(v.yaw),z:v.z+side*sin(v.yaw),y:v.y})
  }
 };
 shot.step=dt=>{
  const ended=step(dt),t=shot.t;
  if(t<shot.panStart)return false;
  // The lens holds the column before the ranging burst. Stop each
  // vehicle at its own flash, leaving the damaged hull under the smoke.
  for(const car of shot.convoy){
   const age=t-car.hit,kind=car.kind;
   const carPos=onRoad(r,road,car.s+min(0,age)*8,kind,8);
   if(age<0)fleet.draw(items,carPos,44,t,lights,p);
   else{
    items.push({...carPos,mesh:fleet.remnant(carPos),hot:true});
    items.push({...carPos,y:carPos.y+1.1+age*1.45,plume:'smoke',alpha:.85,scale:3+age*1.2});
    if(age<2.8)items.push({...carPos,y:carPos.y+1.1,plume:'fire',alpha:.93,scale:3.3+sin(age*18)})
   }
  }
  cam.fov*=1-.15*ease((t-shot.panStart)/(shot.panEnd-shot.panStart));
  return ended
 };
 return shot
}
G.AssaultCinema={opening,transfer,withdrawal}
})(globalThis);
