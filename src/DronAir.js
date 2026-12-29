(function(G){
'use strict';
const {sin,cos,hypot,PI,min,max,atan2}=Math;
const random=(a,b)=>a+(b-a)*Math.random(),sat=x=>min(1,max(0,x));
const point=(x,y,z)=>({x,y,z}),blend=(a,b,t)=>point(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);
// Faceted, reusable smoke and flash shapes for both renderers.
function cloud(rgb,aspect=1){
 const v=[],n=5,ring=Array.from({length:n},(_,i)=>[cos(i*2*PI/n),sin(i*2*PI/n),sin(i*5)*.24*aspect]);
 for(let i=0;i<n;i++)for(let end of [-1,1]){
  const a=ring[i],b=ring[(i+1)%n],t=[0,0,aspect*end];
  for(let q of end>0?[a,b,t]:[b,a,t])v.push(...q,...rgb)
 }
 return new Float32Array(v)
}
const fire=cloud([252,117,43]),light=cloud([255,229,139]);
// The workshop models and both Vitok flyovers retain their original triangle
// strips in geo.json. Detach the actual wings, tail surfaces and engine shells
// as complete parts. Only the fuselage loft is cut, at an existing section.
const partitions=new WeakMap();
function split(m){
 if(partitions.has(m))return partitions.get(m);
 const jet=m.length===780*18,wing=m.length===480*18;
 const seam=jet ? -1 : wing ? .63 : -2.25,body=jet?220:wing?176:284;
 const bins=[],ring=new Map();
 function add(slot,i){(bins[slot]??=[]).push(...m.subarray(i,i+18))}
 for(let i=0;i<m.length;i+=18){
  const tri=i/18;
  if(tri<body){
   const z=(m[i+2]+m[i+8]+m[i+14])/3;
   add(z<seam?0:1,i);
   for(let j=i;j<i+18;j+=6)if(Math.abs(m[j+2]-seam)<.001){
    const x=m[j],y=m[j+1];ring.set(x+':'+y,[x,y,seam])
   }
  }else if(jet){
   if(tri<312){add(0,i);continue} // canopy
   const j=(tri-312)%234,side=tri<546?2:6;
   // Wing & tip, stabiliser, flap, nacelle, rudder and spar.
   add(side+(j<20?0:j<32?1:j<56?0:j<196?2:j<222?3:0),i)
  }else if(wing){
   if(tri>=404){add(6,i);continue}
   const j=(tri-176)%114;
   add(j<38?(tri<290?2:4):j<76?(tri<290?3:5):6,i)
  }else{
   add(tri<344?2:tri<382?3:tri<406?4:tri<444?5:tri<468?6:tri<492?7:1,i)
  }
 }
 const rim=Array.from(ring.values()).sort((a,b)=>atan2(a[1],a[0])-atan2(b[1],b[0]));
 for(let i=0;i<rim.length;i++){
  const a=rim[i],b=rim[(i+1)%rim.length];
  for(let k=0;k<2;k++){
   const shade=i%3===0?[170,87,46]:[56,50,45];
   for(const v of k?[a,b]:[b,a])bins[k].push(...v,...shade);
   bins[k].push(0,0,seam+(k ? .35 : -.35),29,25,24)
  }
 }
 const parts=bins.map((a,id)=>{
  let x=0,y=0,z=0;
  for(let j=0;j<a.length;j+=6){x+=a[j];y+=a[j+1];z+=a[j+2]}
  const n=a.length/6;x/=n;y/=n;z/=n;
  // Soot concentrated around the torn rim. Leave the outside paint legible.
  for(let j=0;j<a.length;j+=6){
   const heat=Math.exp(-1.28*Math.abs(a[j+2]-seam));
   const shade=.77-.48*heat+.12*sin((j/18|0)*7.31);
   a[j]-=x;a[j+1]-=y;a[j+2]-=z;
   a[j+3]*=shade+.09*heat;a[j+4]*=shade;a[j+5]*=shade-.05*heat
  }
  return {x,y,z,mesh:new Float32Array(a),id}
 });
 partitions.set(m,parts);
 return parts
}
// The same world-space ribbon persists after the hit. Puffs are stationed
// along the existing animation, not emitted afresh for every eye or frame.
function exhaust(a,b,life,arc=116,compact=false){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 const distance=hypot(dx,dy,dz),flat=hypot(dx,dz);
 const n=compact?Math.ceil(life*24):min(100,max(42,Math.ceil((distance+34)*.36)));
 const phase=(a.x-b.z)*.18,clouds=[];
 // Keep this whole effect within the shared 128-sprite buffer.
 let veils=0;
 for(let j=0;j<n;j++){
  const h=phase+j*7.61,u=(j+(j ? .17*sin(h*2.326) : 0))/n;
  const stride=hypot(flat,dy+arc*(1-2*u))/n;
  const d=min(6.7,max(1.62,stride));
  const cloud={x:a.x+dx*u,y:a.y+dy*u+arc*u*(1-u),z:a.z+dz*u};
  // Separate sheets break up the outer edge. Their size, curl and
  // lifetime are deterministic, with no visual RNG in the render loop.
  clouds.push({cloud,width:d*(1.46+.22*sin(h)),start:u*life,
   drift:.78+.31*sin(h*.16),rise:.85+.24*cos(h*.13),jitter:sin(h*5.1),
   swirl:cos(h*2.7),ttl:compact?1.32:6.74+.61*sin(h)+.28*cos(h*.3),
   main:{plume:'exhaust'},veil:!compact&&cos(h*2.453)>.807&&veils++<21?{plume:'exhaust'}:null})
 }
 return {a,dx,dy,dz,arc,flat,phase,life,clouds,age:0,
  halo:{plume:'glow'},core:{plume:'glow'},mist:[0,1,2,3].map(()=>({plume:'exhaust'}))}
}
function drawExhaust(track,items,effects,cam,interceptor){
 const {a,dx,dy,dz,arc,flat,age,life}=track;
 const t=sat(age/life),limit=t*life;
 function puff(q,x,y,z,scale,alpha){
  // Let smoke dissipate near the viewer instead of filling the display.
  const X=x-cam.x,Y=y-cam.y,Z=z-cam.z,d=X*X+Y*Y+Z*Z;
  if(d>532*532)return;
  alpha*=sat(d/(scale*scale*3.1));
  if(alpha<.009)return;
  q.x=x;q.y=y;q.z=z;q.scale=scale;q.alpha=alpha;items.push(q)
 }
 for(const v of track.clouds){
  if(v.start>=limit)break;
  const seconds=age-v.start,u=seconds/v.ttl;
  if(u>=1)continue;
  const {cloud:c,width:w,jitter:j,swirl:s}=v;
  const fade=(1-u*u)**2*sat(seconds*8.5);
  const bend=sat(seconds*2)*(.24*w+.48*seconds),phase=v.start*15+track.phase+seconds*1.6;
  const x=c.x+seconds*v.drift+bend*sin(phase),y=c.y+seconds*v.rise+bend*(cos(phase)+.31*s),z=c.z+seconds*.49+bend*sin(phase*.74+.4*j);
  const size=w*(1+.78*u)+seconds*.56;
  puff(v.main,x,y,z,size,(.81+.14*s)*fade);
  if(v.veil)puff(v.veil,x+size*.22*j,y+size*.23*s,z-size*.27*s,size*1.63,fade*.32)
 }
 if(life-age<1e-8)return;
 const x=a.x+dx*t,y=a.y+dy*t+arc*t*(1-t),z=a.z+dz*t;
 const slope=dy+arc*(1-2*t),d=hypot(flat,slope)||1;
 const scale=1.4,yaw=atan2(dx,-dz),pitch=atan2(slope,flat);
 items.push({mesh:interceptor,x,y,z,scale,yaw,pitch,hot:true});
 // The local rear cap of this game asset sits at +1.28. Anchor the
 // white core to it at every scale. The broad halo breathes independently.
 const pulse=.5+.32*sin(age*23+track.phase)+.18*sin(age*41+.6);
 const neck=1.28*scale/d,tx=x-dx*neck,ty=y-slope*neck,tz=z-dz*neck;
 const flightDist=t*d;
 for(let j=0;j<track.mist.length;j++){
  const behind=1.45+j*1.46;
  if(flightDist<behind)break;
  const s=behind/d;
  puff(track.mist[j],tx-dx*s,ty-slope*s,tz-dz*s,1.74+.63*j,(.79-.09*j)*sat((flightDist-behind)/2))
 }
 const p=1.03/d;
 puff(track.halo,tx-dx*p,ty-slope*p,tz-dz*p,6.65+pulse*5.8,.57+pulse*.41);
 puff(track.core,tx,ty,tz,3.55+pulse*1.65,.96);
 G.DronRender?.motorTrail?.(items,tx,ty,tz,-dx/d,-slope/d,-dz/d,min(13,flightDist),pulse);
 effects.push({x:tx,y:ty,z:tz,power:.82+1.62*pulse,
  nvAge:age<.18?age:.018,reach:age<.18?176:95,
  gain:age<.18?.55:.15*pulse*pulse,duration:.18})
}
// The two pusher blades are the third foil of each wing in the imported
// Vitok delta. Preserve the full source for debris and cache just one
// additional draw for both blades, shared by every flyover and replay.
const deltaParts=new WeakMap();
function deltaMeshes(mesh){
 if(mesh?.length!==480*18)return null;
 if(!deltaParts.has(mesh)){
  const body=new Float32Array(404*18),blades=new Float32Array(76*18);
  body.set(mesh.subarray(0,252*18));
  body.set(mesh.subarray(290*18,366*18),252*18);
  body.set(mesh.subarray(404*18),328*18);
  blades.set(mesh.subarray(252*18,290*18));
  blades.set(mesh.subarray(366*18,404*18),38*18);
  deltaParts.set(mesh,{body,blades})
 }
 return deltaParts.get(mesh)
}
// AirTraffic.build uses two cylinders at local X = ±2.4, Y = 1.75.
// Their front caps are at Z = .698 before DronFleet mirrors X and Z.
// Keep the camera, projectile and flash tied to a single animation track.
function rocketPass(position,focus){
 function socket(roll,side){
  return {u:side*2.4*cos(roll)+1.75*sin(roll),v:1.75*cos(roll)-side*2.4*sin(roll)}
 }
 function craft(t){
  const q=position(t),f=focus(t),{u,v}=socket(q.roll,f.side??1);
  // Point one launcher at the focal point. Its twin stays parallel.
  const x=f.x-q.x,z=f.z-q.z,y=f.y-q.y,d=hypot(x,z);
  const ahead=Math.sqrt(d*d-u*u);
  q.yaw=atan2(x,-z)+Math.asin(u/d);
  q.pitch=atan2(y,ahead)-Math.asin(v/hypot(ahead,y));
  return q
 }
 function round(fire,life,side,world){
  // Sample the actual pose at release, even if a frame was skipped.
  const q=craft(fire),{yaw,pitch}=q,{u,v}=socket(q.roll,side);
  const h=.698*cos(pitch)-v*sin(pitch);
  const from=point(q.x+h*sin(yaw)-u*cos(yaw),q.y+v*cos(pitch)+.698*sin(pitch),q.z-h*cos(yaw)-u*sin(yaw));
  const y=focus(fire).y,d=(y-from.y)/Math.tan(pitch);
  let to=point(from.x+d*sin(yaw),y,from.z-d*cos(yaw));
  // On the road, clip this visual ray to the first roof or bank. Never
  // move a flash vertically off the line just to sit on top of a roof.
  if(world){
   const end=blend(from,to,1.3),n=Math.ceil(d*2);
   let lo=0;
   for(let i=1;i<=n;i++){
    let hi=i/n;
    const b=blend(from,end,hi);
    if(b.y>world.roof(b.x,b.z)){lo=hi;continue}
    for(let k=0;k<8;k++){
     const mid=(lo+hi)*.5,p=blend(from,end,mid);
     if(p.y>world.roof(p.x,p.z))lo=mid;else hi=mid
    }
    to=blend(from,end,hi);break
   }
  }
  return {from,to,fire,life,yaw,pitch}
 }
 return {craft,round}
}
function drawRocket(r,t,items,effects,cam,mesh){
 const {from,to,fire,life,yaw,pitch}=r,u=(t-fire)/life;
 if(u<0||u>2)return;
 if(u<1){
  const p=blend(from,to,u);
  items.push({...p,mesh,scale:.66,yaw,pitch,hot:1},{...p,plume:'glow',scale:1.6,alpha:.86});
  G.DronRender?.motorTrail?.(items,p.x,p.y,p.z,-sin(yaw)*cos(pitch),-sin(pitch),cos(yaw)*cos(pitch),min(5,hypot(p.x-from.x,p.y-from.y,p.z-from.z)),.52);
  if(u<.16)effects.push({...from,power:0,nvAge:u,reach:152,gain:.49,duration:.16})
 }
 for(let j=0;j<15&&j/15<u;j++){
  const age=u-j/15;if(age>1)continue;
  const dot=blend(from,to,j/15);
  dot.y+=age*age*1.6;dot.x+=age*age*.62;
  const alpha=.72*(1-age)*sat(hypot(dot.x-cam.x,dot.y-cam.y,dot.z-cam.z)/6);
  if(alpha>.01)items.push({...dot,plume:'exhaust',scale:1.25+age*2,alpha})
 }
}
function create(p,world,fleet,audio,{cinema=false}={}){
 let focus=null,event=null;
 let flight=null,reply=null,trail=null,flyby=null,timer=cinema?Infinity:random(2,7),time=0,kind=0;
 const parts=[],smoke=[],bursts=[];
 const floor=(x,z)=>world.floor(x,z);
 const specs=[['cruise',.42,64.5,73],['delta',.59,32,77]];
 let lastDelta=null;
 function drawDelta(items,f,clock,along){
  const x=f.x+sin(f.yaw)*along,z=f.z-cos(f.yaw)*along,y=f.y,yaw=f.yaw,scale=f.scale;
  const roll=sin(clock*.64)*.065,parts=deltaMeshes(f.mesh);
  items.push({mesh:parts?.body||f.mesh,x,y,z,yaw,pitch:0,scale,roll,hot:true});
  // The original hub is on local Z. The engine mirrors both X and Z on
  // import, hence the negative spin about the aircraft's own roll axis.
  if(parts)items.push({mesh:parts.blades,x,y,z,yaw,pitch:0,scale,roll:roll-32*clock})
 }
 // Reconstruct from the flight clock, without stepping combat, sampling
 // randomness, or moving the live actor. A repeated camera angle stays in sync.
 function replay(items,age){
  const f=lastDelta;
  if(!f||!Number.isFinite(age))return;
  const clock=time+age,along=(clock-f.crossing)*f.speed;
  if(along>=-365&&along<=630&&(!f.shot||along<0)){
   drawDelta(items,f,clock,along);
   G.DronRender?.airTrail?.(items,{x:f.x+sin(f.yaw)*along,z:f.z-cos(f.yaw)*along,y:f.y},f,null,sin(clock*.64)*.065)
  }
 }
 function launch(cam){
  let [tag,scale,speed,alt]=specs[kind];
  kind=(kind+1)%specs.length;
  const heading=cam.yaw||0,yaw=heading+(Math.random()<.5?-1:1)*random(1.34,1.9);
  const city=x=>min((p.size||900)-45,max(45,x));
  const x=city(cam.x+sin(heading)*158),z=city(cam.z-cos(heading)*158);
  flight={tag,x,y:max(cam.y+28,floor(x,z)+alt),z,mesh:fleet[tag],scale,yaw,speed,t:-365/speed,shot:null};
  timer=random(34,54)
 }
 function burst(q,radius,age=0){
  bursts.push({...point(q.x,q.y,q.z),radius,born:time-age});
  if(bursts.length>4)bursts.shift()
 }
 function scatter(f,age){
  const jet=f.mesh===fleet.aircraft,size=jet?1.38:1;
  burst(f,7.8*size,age);
  const c=cos(f.yaw),s=sin(f.yaw);
  // Local variation never advances the game random stream on an impact.
  let seed=(f.x*4711+f.z*1723+f.y*1167)|0;
  const r=(a,b)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const a of split(f.mesh)){
   const main=a.id===0,heavy=a.id<2,sign=main?1:Math.sign(a.x)||-1;
   const lateral=main?0:heavy?r(-2,2):sign*r(3.2,12);
   const v=f.speed*(main ? .993 : heavy ? .95 : r(.76,1.05)),spin=heavy ? .64 : r(1.7,4.2);
   const q={x:f.x+(c*a.x-s*a.z)*f.scale,y:f.y+a.y*f.scale,z:f.z+(s*a.x+c*a.z)*f.scale,
    mesh:a.mesh,yaw:f.yaw,scale:f.scale,vx:v*s+lateral*c,vz:-v*c+lateral*s,vy:main?0:heavy?4.7:r(-5,9),
    pitch:0,roll:f.roll||0,tilt:main?-.35:r(-.85,.85)*spin,bank:main?-1.08:sign*spin,
    twist:main ? .12 : r(-.38,.38)*spin,drag:main ? .064 : heavy ? .128 : r(.23,.48),smoking:heavy,
    main,t:0,advance:age,hot:true,phase:r(0,6),width:size*(main?1:.64),puff:0};
   parts.push(q);if(main)focus=q
  }
  for(let j=0;j<9;j++){
   const a=j*2.39,b=r(8,26),v=f.speed*r(.3,.91);
   parts.push({x:f.x,y:f.y,z:f.z,mesh:j%2?light:fire,scale:r(.11,.29)*size,
    vx:s*v+c*b*sin(a),vz:-c*v+s*b*sin(a),vy:b*cos(a),
    yaw:f.yaw,pitch:0,roll:0,tilt:1,bank:0,twist:0,drag:.93,t:0,advance:age,
    life:r(.38,1.5),hot:true,phase:a})
  }
 }
 // The caller animates the aircraft independently. Freeze the visual hit
 // location now so its mutable pose cannot drag the smoke ribbon afterwards.
 function intercept(from,target,life,cam){
  if(!cinema||event||!(life>0)||!Number.isFinite(life)||!target?.mesh)return false;
  event={...target};trail=exhaust({...from},event,life);
  audio?.play('rocket',from,cam);
  return true
 }
 // The one-shot response is staged in the departing FPV camera. This
 // actor belongs only to the short take-off scene, never to road traffic.
 function retaliate(kind,cam){
  if(kind!=='Вертолёт')return;
  const home=point(cam.x,cam.y,cam.z);
  const tight=p.starts?.[2]?.x===cam.x&&p.starts[2].z===cam.z;
  const a=cam.yaw+(tight?.60:0),length=tight?41:51;
  const pass=rocketPass(t=>{
   const f=sat(t/1.58),d=length-(length-30)*f,side=tight?0:11-18*f;
   return {kind:8,x:home.x+d*sin(a)+side*cos(a),z:home.z-d*cos(a)+side*sin(a),
    y:home.y+19-5.8*f+.42*sin(t*3)+1.85*ease((t-.88)/.76),
    roll:.135-.14*ease(t/.68)-.31*ease((t-.82)/.82)}
  },()=>home);
  const salvo=[.58,.725,.87].map((fire,i)=>pass.round(fire,.71,i===1?-1:1));
  function craft(t){
   const q=pass.craft(t),up=ease((t-.87)/.74);
   q.pitch+=(.16-q.pitch)*up;q.yaw+=.21*up;
   return q
  }
  reply={t:0,a,craftAt:craft,salvo};
  audio?.play('heli',pass.craft(0),cam)
 }
 function approach(cam,t){
  if(!reply)return;
  const {a}=reply,craft=reply.craft=reply.craftAt(t);
  const theta=atan2(craft.x-cam.x,cam.z-craft.z),e=atan2(craft.y+2.55-cam.y,hypot(craft.x-cam.x,craft.z-cam.z));
  const k=sat(t/.6),ease=k*k*(3-2*k);
  cam.yaw=a+atan2(sin(theta-a),cos(theta-a))*.66*ease;
  cam.pitch=(1-ease)*.045+ease*(e-.035);cam.roll=0;
  reply.t=t
 }
 // Mobile events use traffic time. A fired rocket survives the launcher.
 const launched=new WeakMap(),rounds=[];
 // Check again when a round actually leaves. The renderer uses the final
 // suspended pose, which can differ slightly from the road sample.
 function sky(x,y,z){
  return !(world.obstacleHeight?.(x,z,.35)>y||world.roof?.(x,z)>y||world.pipeCover?.(x,y,z))
 }
 function open(c,a){
  return (G.DronTraffic?.launchOpen?.(world,c)??sky(c.x,c.y+2.35,c.z))&&sky(a.x,c.y+2.35,a.z)
 }
 let crossing=null;
 function mobile(dt,cars,items,effects,cam){
  if(crossing){
   const f=crossing;
   f.t+=dt;
   if(f.shot&&f.t>=0){
    scatter(f,f.t);audio?.play('blast',f,cam);crossing=null
   }else if(f.t*f.speed>625)crossing=null;
   else{
    const along=f.t*f.speed;
    const pos=point(f.x+sin(f.yaw)*along,f.y,f.z-cos(f.yaw)*along);
    if(f.tag==='delta')drawDelta(items,f,time,along);
    else items.push({...pos,mesh:f.mesh,scale:f.scale,yaw:f.yaw,pitch:0,roll:0,hot:true});
    G.DronRender?.airTrail?.(items,pos,f,cam,0)
   }
  }
  for(const c of cars||[]){
   if(!c.salvoCycle||c.friendly||c.salvoTime>=5||c.speed>.05)continue;
   const aa=c.kind===9;
   if(!aa&&c.kind!==10)continue;
   let cue=launched.get(c);
   if(!cue||cue.cycle!==c.salvoCycle){
    cue={cycle:c.salvoCycle,count:0};launched.set(c,cue)
   }
   if(cue.cancelled||c.salvoTime>3.4)continue;
   const sx=sin(c.yaw),sz=-cos(c.yaw);
   const mount=(side,h,l)=>{
    const bank=c.roll||0,grade=c.pitch||0;
    const x=side*cos(bank)+h*sin(bank),y=h*cos(bank)-side*sin(bank);
    const f=l*cos(grade)-y*sin(grade);
    return point(c.x+sx*f+sz*x,c.y+y*cos(grade)+l*sin(grade),c.z+sz*f-sx*x)
   };
   if(aa&&cue.count===0){
    const [tag,scale,speed,alt]=specs[c.salvoCycle%2];
    const x=c.x+sx*147,z=c.z+sz*147;
    crossing={tag,x,y:max(c.y,floor(x,z))+alt,z,mesh:fleet[tag],scale,
     yaw:c.yaw+PI/2,speed,t:c.salvoTime-4.1};
    cue.count++;
   }
   if(aa){
    if(cue.count===1&&c.salvoTime>=1.5&&crossing&&crossing.t<0){
     const a=mount(.66,2.614+1.24*sin(.564),-.725+1.24*cos(.564));
     if(!open(c,a)){cue.cancelled=true;continue}
     crossing.shot=true;
     rounds.push(exhaust(a,crossing,-crossing.t));
     audio?.play('rocket',a,cam);cue.count++
    }
   }else while(cue.count<4&&c.salvoTime>=1.6+cue.count*.42){
    const j=cue.count++,angle=.715,side=[-.8,.4,-.4,.8][j];
    // Leave the existing event gate untouched; only the rendered effect changes.
    const gate=mount(side,2.235+4.152*sin(angle),.607-4.152*cos(angle));
    if(!open(c,gate)){cue.cancelled=true;break}
    // Production obtains the decorative mouth and axis from the actual mesh.
    // The fallback is for lightweight render tests without a fleet mesh.
    const aLift=.045+.67*Math.round((c.rackLift??1)*16)/16;
    const mark=fleet.rackMouth?.(c,side)??{
     mouth:[-side,2.235+4.152*sin(aLift),-3.273+4.152*cos(aLift)],
     ahead:[-side,2.235+5.152*sin(aLift),-3.273+5.152*cos(aLift)]
    };
    const a=mount(...mark.mouth),axis=mount(...mark.ahead);
    const flat=hypot(axis.x-a.x,axis.z-a.z)||1;
    const dx=(axis.x-a.x)/flat,dz=(axis.z-a.z)/flat;
    const edge=(x,d)=>Math.abs(d)<1e-6?Infinity:((d>0?(p.size||900):0)-x)/d;
    const distance=min(edge(a.x,dx),edge(a.z,dz))+105+j*15;
    const b=point(a.x+dx*distance,0,a.z+dz*distance);
    // Only the visual streak's initial tangent follows the raised mesh.
    rounds.push(exhaust(a,b,distance/106,distance*(axis.y-a.y)/flat+a.y,true));
    audio?.play('rocket',a,cam)
   }
  }
  for(let i=rounds.length-1;i>=0;i--){
   const track=rounds[i];
   if(track.age>track.life+7.7){rounds.splice(i,1);continue}
   drawExhaust(track,items,effects,cam,fleet.interceptor);
   track.age+=dt
  }
 }
 function step(dt,objects,items,effects,cam,cars){
  if(!cam)return;
  time+=dt;timer-=dt;
  if(!cinema&&cars)mobile(dt,cars,items,effects,cam);
  const put=(mesh,q,scale,yaw=0,pitch=0,roll=0,hot=false)=>items.push({mesh,x:q.x,y:q.y,z:q.z,scale,yaw,pitch,roll,hot});
  if(reply?.craft){
   const r=reply;
   fleet.draw(items,r.craft,50,time,effects);
   G.DronRender?.heatFlares?.(items,r.t,r.craftAt,.32);
   for(const round of r.salvo){
    if(r.t<round.fire)break;
    if(!r.whistle){r.whistle=true;audio?.play('rocket',round.from,cam)}
    drawRocket(round,r.t,items,effects,cam,fleet.interceptor);
    const age=r.t-round.fire-round.life;
    if(age>=-1e-8&&!round.hit){round.hit=true;burst(round.to,4,max(0,age))}
   }
   if(r.t>=1.58)reply=null
  }
  if(trail)trail.age+=dt;
  if(event&&trail.age+1e-8>=trail.life){
   scatter(event,max(0,trail.age-trail.life));audio?.play('blast',event,cam);event=null
  }
  if(!cinema&&!flight&&timer<=0){
   launch(cam);
   if(flight.tag==='delta'){
    flight.crossing=time-dt-flight.t;lastDelta=flight
   }
  }
  if(flight){
   const f=flight;f.t+=dt;
   if(!f.shot&&f.t>=-4&&f.t<0){
    const aa=objects?.find(o=>o.type==='AA'&&o.active&&sky(o.x,floor(o.x,o.z)+2.3,o.z));
    if(aa){
     const origin=point(aa.x,floor(aa.x,aa.z)+2.3,aa.z);
     f.shot=true;trail=exhaust(origin,f,-f.t);
     audio?.play('rocket',origin,cam)
    }
   }
   if(f.t>=-1e-8&&f.shot){
    f.roll=sin(time*.64)*.065;scatter(f,max(0,f.t));audio?.play('blast',point(f.x,f.y,f.z),cam);
    flight=null;flyby=null
   }else if(f.t*f.speed>630){
    flight=null;flyby=null
   }else{
    if(!flyby)flyby={tag:f.tag,y:f.y};
    flyby.x=f.x+sin(f.yaw)*f.t*f.speed;flyby.z=f.z-cos(f.yaw)*f.t*f.speed;
    if(f.tag==='delta')drawDelta(items,f,time,f.t*f.speed);
    else put(f.mesh,flyby,f.scale,f.yaw,0,sin(time*.64)*.065,true);
    G.DronRender?.airTrail?.(items,flyby,f,cam,sin(time*.64)*.065)
   }
  }
  if(trail){
   if(trail.age>trail.life+7.7)trail=null;
   else drawExhaust(trail,items,effects,cam,fleet.interceptor)
  }
  // Integrate over the exact elapsed fraction after a hit. Exponential drag
  // lets the torn wings flutter behind the heavier centre section.
  for(let i=parts.length-1;i>=0;i--){
   const q=parts[i],h=q.advance??dt;
   q.advance=null;q.t+=h;
   if(q.ground!=null){
    if(q.t>q.ground+1.4){focus=null;parts.splice(i,1)}
    else items.push(q);
    continue
   }
   if(q.t>=(q.life||12)){
    if(q.main)focus=null;
    parts.splice(i,1);continue
   }
   const damp=Math.exp(-q.drag*h),u=(1-damp)/q.drag;
   q.x+=q.vx*u;q.z+=q.vz*u;q.vx*=damp;q.vz*=damp;
   q.y+=(q.vy-4.9*h)*h;q.vy-=9.8*h;
   q.pitch+=q.tilt*h;q.roll+=q.bank*h;q.yaw+=q.twist*h;
   const y=floor(q.x,q.z);
   if(q.y<=y||(!q.life&&world.hit?.(q.x,q.y,q.z))){
    if(q.main){
     q.y=max(q.y,y)+.41;q.ground=q.t;q.hot=false;
     burst(point(q.x,q.y+.7,q.z),8.8*q.width);
     audio?.play('blast',q,cam);items.push(q)
    }else{
     if(q.smoking)burst(point(q.x,max(y,q.y)+.4,q.z),3.7);
     parts.splice(i,1)
    }
    continue
   }
   if(q.smoking){
    const flame=4+.9*cos(27*q.t+q.phase);
    items.push({x:q.x,y:q.y,z:q.z,plume:'fire',scale:q.width*flame,alpha:.96});
    q.puff-=h;
    if(q.puff<=0){
     smoke.push({x:q.x,y:q.y,z:q.z,t:0,r:q.width*(2.45+.32*cos(q.t*37)),
      duration:1.75+.23*sin(q.t*11),plume:'smoke',phase:q.phase+q.t*7});
     q.puff+=q.main ? .058 : .109
    }
   }else if(q.life){
    const t=q.t/q.life;
    q.pitch=atan2(q.vy,hypot(q.vx,q.vz));q.yaw=atan2(q.vx,-q.vz);
    items.push({x:q.x,y:q.y,z:q.z,plume:'fire',scale:1.6*(1-t),alpha:1-t})
   }
   items.push(q)
  }
  for(let i=smoke.length-1;i>=0;i--){
   const q=smoke[i];q.t+=dt;const t=q.t/q.duration;
   if(t>=1){smoke.splice(i,1);continue}
   q.x+=dt*(1.2+.63*sin(q.phase));q.y+=dt*2.35;
   q.scale=q.r*(1.86+t*3.1);q.alpha=.94*(1-t*t);items.push(q)
  }
  for(let i=bursts.length-1;i>=0;i--){
   const b=bursts[i],t=time-b.born;
   if(t>2.65){bursts.splice(i,1);continue}
   const size=b.radius;
   if(t<.68){
    const radius=size*sat(t*9+.18)*(1-t/.68);
    items.push({x:b.x,y:b.y,z:b.z,scale:radius*3.5,alpha:.95,plume:'fire'});
    put(light,b,radius*.32,-time,t,.45,true);
    effects.push({...point(b.x,b.y,b.z),power:4*(1-t/.68),nvAge:t,reach:115+16*size,gain:.92})
   }
   for(let j=0;j<10;j++){
    const a=2.4*j,r=size*(.08+sat(t*2.9)*.58+t*.25)*(.5+.18*(j%4));
    const q=point(b.x+cos(a)*r,b.y+size*((j%3-1)*.24+t*(.15+.04*j)),b.z+sin(a)*r);
    const flame=t<.18+.055*j;
    q.plume=flame?'fire':'smoke';q.scale=size*(.6+.62*Math.sqrt(t));
    q.alpha=(flame?1:.92)*(1-(t/2.65)**2);items.push(q)
   }
  }
 }
 return {step,burst,replay,retaliate,approach,intercept,get focus(){return focus},get flyby(){return flyby}}
}
// One pass through a surveyed home-bank corridor. Match the pickup
// operation's quadratic acceleration and smooth descent to the clearing.
const approach=13,turnTime=5,turnEnd=approach+turnTime,landAt=31,takeoff=34,exitAt=47;
const range=u=>(u<1/6?3*u*u:u-1/12)*(12/11);
const ease=u=>(u=sat(u),u*u*(3-2*u));
function sortiePose(pad,time){
 const {x,z,y,yaw,dz,side,radius,cruise,entry,join}=pad;
 let X=x,Y=cruise,Z,air=1,brake=0;
 const landed=time>=landAt&&time<takeoff,out=time>=takeoff;
 const arc=sat((time-approach)/turnTime),a=PI*arc;
 if(time<approach){
  X+=side*radius*2;Z=entry+(join-entry)*time/approach
 }else if(time<turnEnd){
  X+=side*radius*(1+cos(a));Z=join+dz*radius*sin(a)
 }else{
  const u=out?sat((time-takeoff)/(exitAt-takeoff)):sat((landAt-time)/(landAt-turnEnd));
  air=ease(u/(out?pad.up:pad.down));
  Z=z+((out?entry:join)-z)*(range(u)-(out?0:pad.brake*u**4*(1-u)));
  Y=y+(cruise-y)*air;
  brake=4*air*(1-air)
 }
 // A rounded yaw rate at both tangents. The roll leads the turn and
 // eases out while the tail is still coming around. No frame history.
 const ramp=d=>d<=-.34?0:d>=.34?d:(d+.34)**2/1.36;
 const turn=(ramp(time-approach)-ramp(time-turnEnd))/turnTime;
 const heading=yaw-(1-turn)*PI*side*dz;
 const bank=ease((time-approach+.37)/1.82)*(1-ease((time-turnEnd+1.93)/2.12));
 const pull=ease((time-approach+.66)/1.6)*(1-ease((time-approach-1.42)/2.9));
 const settle=ease((time-turnEnd+.7)/1.38)*(1-ease((time-turnEnd-1.1)/3));
 // All vertical excursions are above the surveyed route and vanish
 // with zero slope at touchdown. At cruise the rotor disk breathes.
 Y+=4.65*sin(a)**2+air*(.5+.43*sin(1.21*time+.4));
 const roll=-side*dz*.493*bank+air*(.025*sin(1.53*time)+.014*sin(.71*time));
 const pitch=air*(-.067+.013*sin(1.21*time-.53))+.202*pull+.093*settle+
             (out?-.093:.201)*brake;
 return {kind:8,friendly:true,x:X,y:Y,z:Z,yaw:heading,pitch,roll,landed}
}
function landing(p,w,roads,wrecks){
 const dz=roads.bank==='north'?1:-1,edge=dz===1?0:p.size;
 const X=roads.pickup.x,top=(x,z)=>w.obstacleHeight(x,z,16);
 const clear=(q,v)=>hypot(q.x-v[0],q.z-v[1])>=21;
 // Search from the pickup's column outwards, including the small glades
 // between the tree belts. The nose faces back towards the map edge.
 for(let i=0;i<2*p.size/12;i++){
  const x=28+12*(Math.round((X-28)/12)+(i%2?-(i+1)/2:i/2));
  if(x<24||x>p.size-24)continue;
  for(let d=28;d<180;d+=12){
   const z=edge+d*dz,v=[x,z],y=w.floor(x,z);
   if(top(x,z)>y||!roads.friendlySide(x,z)||w.roadNear(v,18)||
    Geo.bank(p,v)<17||Geo.raildist(p,v)<18||wrecks.some(q=>!clear(q,v))||
    p.beltTrees?.some(a=>Geo.dist(a,v)<19)||p.wildTrees?.some(a=>Geo.dist(a,v)<19)||
    p.groups.some(g=>[g.v,...(g.targets||[])].some(a=>Geo.dist(a,v)<22)))continue;
   const feet=[y,w.floor(x-1.88,z+1.62*dz),w.floor(x+1.88,z+1.62*dz),w.floor(x,z-3.32*dz)];
   const high=max(...feet);
   if(high-min(...feet)>.16)continue;
   // Straight inbound leg, banked half-turn, braking descent, takeoff.
   // Match the arc's tangent and forward speed at the first join.
   const entry=edge-dz*56,reach=d+157;
   const radius=(reach+56)*turnTime/(approach*PI+turnTime);
   const join=edge+dz*(reach-radius);
   const first=x<p.size/2?1:-1;
   nextSide:for(const side of [first,-first]){
    if(x+side*2*radius<18||x+side*2*radius>p.size-18)continue;
    let cruise=high+39;
    for(let j=0;j<turnEnd;j+=.1){
     const q=sortiePose({x,z,dz,yaw:0,join,side,radius,entry,cruise},j);
     if(!roads.friendlySide(q.x,q.z)||Geo.bank(p,[q.x,q.z])<19)continue nextSide;
     const h=top(q.x,q.z);
     if(h>80)continue nextSide;
     cruise=max(cruise,h+9,w.floor(q.x,q.z)+24)
    }
    const padY=high+.02;
    // Keep the 16 m swept rotor disk clear on both legs. Steepen only
    // the vertical part of the curve when a tree approaches the meadow.
    function glide(to){
     let span=.61;
     const dist=Math.abs(to-z);
     for(let j=3;j<dist+3;j+=3){
      const Z=z+(to-z)*min(1,j/dist);
      if(!roads.friendlySide(x,Z)||Geo.bank(p,[x,Z])<19)return 0;
      const h=top(x,Z);
      if(h<=padY-.3)continue;
      if(j===3||h>80)return 0;
      cruise=max(cruise,h+9);
      const f=(j-3)/dist,u=f<1/11?Math.sqrt(f*11/36):f*11/12+1/12;
      // smoothstep(v) >= v² across the whole descent.
      span=min(span,u*Math.sqrt((cruise-padY)/(h+.3-padY)))
     }
     return span
    }
    const down=glide(join),up=glide(entry);
    if(min(down,up)<.31)continue;
    const brake=Math.abs((join-entry)/(join-z))*(landAt-turnEnd)/approach-12/11;
    return {x,z,y:padY,dz,side,cruise,entry,join,radius,yaw:dz===1?0:PI,down,up,brake}
   }
  }
 }
}
function assault(p,world,fleet,audio,air,roads,r){
 const shock=G.DronFleet.aftershock,pad=landing(p,world,roads,r.wrecks||[]);
 let t=0,ambientTime=0,next=random(6,12),smoke=null,pilot=null,heli=null,aim=null;
 const rockets=[],passes=[],position=time=>sortiePose(pad,time);
 // Retain the few firing tracks until the end of this sortie. The
 // decoys must sample the same orientation even after a pass has ended.
 function poseAt(s){
  const q=position(s);
  for(const a of passes){
   if(s<a.fire-1.14||s>a.end+.96)continue;
   const enter=ease((s-a.fire+1.14)/1.14),leave=ease((s-a.end)/.96);
   const pose=a.pass.craft(min(s,a.end)),delta=pose.yaw-q.yaw;
   const k=enter*(1-leave);
   q.yaw+=k*atan2(sin(delta),cos(delta));
   q.pitch+=k*(pose.pitch-q.pitch)+.103*sin(PI*leave);
   q.roll+=k*(pose.roll-q.roll)+.054*a.side*sin(PI*leave);
   break
  }
  return q
 }
 let seek=4,rotor=0;
 // Use the physical crossing anchors, not the midpoint of a long approach.
 // Only the ambient assault events use this distribution. Player orders,
 // smoke, retaliation and the two strike clocks remain unchanged.
 const spans=G.AssaultRoads.crossingSites(p);
 function crossingImpact(){
  if(!spans.length||Math.random()>=.75)return null;
  const {x,z,dx,dz,id}=spans[Math.floor(Math.random()*spans.length)];
  // Centre on the deck or scatter onto the approaches. A road may be
  // several metres above the water, or under the top of a truss.
  if(Math.random()<.54){
   const along=random(-7,7),side=random(-1.6,1.6);
   const X=x+dx*along-dz*side,Z=z+dz*along+dx*side;
   return {x:X,z:Z,y:max(world.road(X,Z,id),world.floor(X,Z)+world.lakeDepth(X,Z))+.08}
  }
  for(let i=0;i<6;i++){
   const along=random(13,27)*(Math.random()<.5?-1:1),side=random(-11,11);
   const X=x+dx*along-dz*side,Z=z+dz*along+dx*side;
   if(world.lakeDepth(X,Z)<.1&&world.roof(X,Z)-world.floor(X,Z)<1)return {x:X,z:Z}
  }
  return {x,z,y:max(world.road(x,z,id),world.floor(x,z)+world.lakeDepth(x,z))+.08}
 }
 function barrage(){
  // One draw per interval, never another roll just because the drone
  // crashed. Each of the three outcomes has Vitok's original probability.
  const roll=Math.random()/shock.chance;
  if(roll>=3)return;
  const a=r.cam;
  let q=roll<2?crossingImpact():null;
  if(!q)for(let i=0;i<9;i++){
   const yaw=a.yaw+random(-.83,.83),d=random(55,273);
   const x=i<6?a.x+d*sin(yaw):random(35,p.size-35),z=i<6?a.z-d*cos(yaw):random(35,p.size-35);
   if(min(x,z,p.size-x,p.size-z)<33||world.lakeDepth(x,z)>0)continue;
   q={x,z};if(world.roof(x,z)-world.floor(x,z)<.5)break
  }
  q??={x:p.size/2,z:p.size/2};
  if(roll<1){
   G.DronShock.order(r,q,world);
   // Render the flash, camera tremor and sound, but never let the
   // shock wave push a drone into the scenery in this sortie.
   r.strikes[r.strikes.length-1].ambient=true;
   if(r.mode!=='ride'&&r.pilot&&r.t>2.5){
    pilot=r.pilot;pilot.cloud=r.strikes.pop();pilot.show={when:0};
    pilot.cloud.launched=true;audio.play('rush',pilot.cloud,a)
   }
  }else if(roll<2)G.DronShock.salvo(r,q,world);
  else{
   // Reuse the battery's seven scattered impact positions without
   // submitting an explosive event to the flash or damage systems.
   const screen={};
   G.DronShock.salvo(screen,q,world);
   smoke={age:0,hits:screen.strikes[0].salvo,puffs:[]}
  }
 }
 function screen(dt){
  smoke.age+=dt;
  if(smoke.age>11){smoke=null;return}
  let n=0;
  for(const h of smoke.hits){
   const age=smoke.age-h.start;
   if(age<0||age>8.7)continue;
   if(!h.heard){h.heard=true;audio.play('smokePop',h,r.cam)}
   const swell=1-Math.exp(-age*2.7),fade=ease((8.7-age)/3.3);
   for(let j=0;j<6;j++){
    const dot=smoke.puffs[n++]??={plume:'exhaust'};
    const u=j/5,theta=h.seed+j*2.4+age*.49,radius=(1.4+u*1.2)*swell;
    dot.x=h.x+cos(theta)*radius+age*.73;dot.z=h.z+sin(theta)*radius;
    dot.y=h.y+.34+swell*(.25+u*4.86)+age*(.13+.45*u);
    dot.scale=(.54+6.6*swell+age*.68)*(1-.24*u);dot.alpha=.92*fade*(1-.28*u)
   }
  }
  smoke.puffs.length=n
 }
 function enemy(c){
  return !c.friendly&&c.kind!==8&&roads.friendlySide(c.x,c.z)
 }
 // The same mesh sockets and sampled aircraft pose as the operation.
 // Lock a short visual sweep, never a reference that can damage a car.
 function attack(){
  if(!aim&&t+1e-9>=seek&&t<approach-1.7){
   seek=t+.46;
   const fire=t+1.14,life=.71,craft=position(fire);
   let best=Infinity;
   for(const c of roads.cars){
    if(!enemy(c))continue;
    const dx=c.x-craft.x,dz=c.z-craft.z,d=hypot(dx,dz);
    const front=dz*pad.dz;
    if(d<60||d>410||front<d*.45)continue;
    const cost=d+Math.abs(dx)*.65;
    if(cost>=best)continue;
    const focus={x:c.x,y:c.y+.1,z:c.z,side:0};
    const side=dx*pad.dz>0?-1:1;
    const pass=rocketPass(s=>{
     const q=position(s);
     q.roll=-side*(.053+.045*sin(PI*sat((s-fire+.89)/1.63)));
     return q
    },()=>focus);
    const rounds=[];
    for(let i=0;i<4;i++){
     const round=pass.round(fire+i*.16,life,i%2?-1:1,world);
     const {from,to}=round;
     if(!roads.friendlySide(to.x,to.z)||!roads.friendlySide(from.x,from.z)||
        hypot(to.x-c.x,to.z-c.z)>12)break;
     rounds.push(round)
    }
    if(rounds.length===4){
     best=cost;aim={pass,side,rounds,count:0,fire,end:rounds[3].fire}
    }
   }
   if(aim)passes.push(aim)
  }
  if(!aim)return;
  // Elapsed-time release events survive short frames and repeated VR draws.
  const {rounds,end}=aim;
  while(aim.count<rounds.length&&t+1e-9>=rounds[aim.count].fire){
   const round=rounds[aim.count++];
   rockets.push(round);audio.play('rocket',round.from,r.cam)
  }
  if(t+1e-9>=end+.96){aim=null;seek=t+.36}
 }
 function sortie(){
  if(!pad||t>exitAt){heli=null;return}
  attack();
  heli=poseAt(t);
  if(t>=rotor){audio.play('heli',heli,r.cam);rotor=t+5.4}
  for(let i=rockets.length-1;i>=0;i--){
   const rocket=rockets[i],age=t-rocket.fire-rocket.life;
   if(!rocket.hit&&age>=0){
    rocket.hit=true;
    air.burst(rocket.to,4,age);audio.play('blast',rocket.to,r.cam)
   }
   if(age>rocket.life)rockets.splice(i,1)
  }
 }
 function step(dt){
  ambientTime+=dt;
  if(pilot&&(pilot!==r.pilot||r.mode==='ride')){
   if(pilot.cloud.age<shock.duration)(r.strikes??=[]).push(pilot.cloud);
   pilot=null
  }
  if(ambientTime>=next){next=ambientTime+random(19,24);barrage()}
  if(smoke)screen(dt);
  // Let the player see the firing pass after the observer hands over.
  // The independent ambient clock keeps running over the live columns.
  if(r.cinema?.live)return;
  t+=dt;
  sortie()
 }
 function flareAt(s){
  if(s>landAt-pad.down*(landAt-turnEnd)&&s<takeoff+pad.up*(exitAt-takeoff))return;
  return poseAt(s)
 }
 function draw(items,lights,cam){
  if(smoke)items.push(...smoke.puffs);
  if(heli){
   fleet.draw(items,heli,hypot(cam.x-heli.x,cam.z-heli.z),t,lights);
   // A new firing pass changes the predicted attitude and invalidates
   // future release poses. The landing corridor itself is immutable.
   G.DronRender?.heatFlares?.(items,t,flareAt,3,Infinity,passes.at(-1)??pad)
  }
  for(const rocket of rockets)drawRocket(rocket,t,items,lights,cam,fleet.interceptor)
 }
 return {step,draw,get helicopter(){return heli}}
}
G.AssaultAir={create:assault};
G.DronAir={create,rocketPass,drawRocket}
})(globalThis);
