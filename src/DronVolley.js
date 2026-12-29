/* Arcade volleys in the travelling pickup. A single simulation feeds both eyes.
   No aiming overlay. A shot retains its own bearing when the view changes. */
(function(G){
'use strict';
const {sin,cos,tan,hypot,max,min,random,PI}=Math;
const sat=x=>max(0,min(1,x)),tau=2*PI;
const ease=x=>{x=sat(x);return x*x*(3-2*x)};
const loadTime=2.50;
// Enlarge the foreground PKP on its sight axis, not about the screen centre.
// The box, receiver, moving handle and flash share this transform in both eyes.
const pkpScale=1.30,pkpPivotX=.247,pkpPivotY=pkpPivotX*.158/.119;
const portX=pkpPivotX+(.171-pkpPivotX)*pkpScale;
const portY=pkpPivotY+(.338-pkpPivotY)*pkpScale;
const pkpSmokeLife=.86;
// Reload only on the encounter boundary. A hidden or circling actor is
// still an active encounter. Never interrupt a shot to refill on a timer.
function between(r){
 if(r.loading||r.incoming||r.result||!r.spent)return;
 const kind=r.pack.weapon,tube=kind===1;
 // Let the already-started PKP burst run out after an intercept. Its
 // remaining rounds are cosmetic and cannot attach to another actor.
 if(kind===3&&r.salvo&&!r.injuryFlash){
  r.salvo.finishing=true;r.salvo.target=null;r.dwell=0;r.tracking=null;return
 }
 r.salvo=null;r.dwell=0;r.tracking=null;
 // Endless belt: no box swap, reload audio or additional input lock.
 // Keep the normal delay between bursts, including after an intercept.
 if(kind===3){r.spent=0;return}
 const count=tube?min(5,r.spent):2;
 const nominal=tube?loadTime-.32*(5-count):kind===2?1.64:1.43;
 // Reserve the last frames for the ready pose. Even the shortest random
 // gap can accommodate the action without stretching the encounter clock.
 const duration=min(nominal,max(.84,r.cool-.06));
 const beats=[];
 for(let i=0;i<count;i++){
  const phase=tube?(count===1?.43:.19+.485*i/(count-1)):(i?.52:.22);
  beats.push({at:phase*duration,tag:tube?'load':i?'insert':'unclip'})
 }
 r.loading={age:0,step:0,close:false,beats,duration,latch:duration*.76};
}
function cycle(r,dt,audio){
 const l=r.loading;
 if(!l||r.frozen)return;
 // Guard against externally restored encounters. Natural spawns are
 // already gated until after the final frame of the animation.
 if(r.incoming){r.loading=null;return}
 const t=l.age+=dt;
 while(l.step<l.beats.length&&t>=l.beats[l.step].at)audio.play(l.beats[l.step++].tag);
 if(t>=l.latch&&!l.close){l.close=true;audio.play('latch')}
 if(t+1e-8>=l.duration){
  r.loading=null;r.spent=0;r.dwell=0;r.tracking=null;r.lag=0
 }
}
function loadingPose(r){
 const l=r.loading;
 if(!l)return {angle:0,x:0,y:0,zoom:1,drop:0};
 const kind=r.pack.weapon,tube=kind===1,heavy=kind===2;
 const u=sat(l.age/l.duration);
 // Bring the receiver up into view after the flash. Hold it across
 // the lower field of view, then settle back before the next approach.
 const turn=ease((u-.025)/(tube?.155:.19))*(1-ease((u-.768)/.232));
 const seat=l.latch/l.duration;
 const lock=ease((u-seat+.045)/.045)*(1-ease((u-seat)/.072));
 let tap=0;
 for(const beat of l.beats){
  const phase=u-beat.at/l.duration;
  const span=tube?.057:.077;
  if(Math.abs(phase)<span)tap+=ease(1-Math.abs(phase)/span)
 }
 // Detachable magazines travel down and return on the insertion sound.
 // The tube has a distinct push for each audible shell instead.
 let drop=0;
 if(!tube){
  const [unclip,insert]=l.beats;
  const phase=(l.age-unclip.at)/(insert.at-unclip.at);
  drop=ease(phase/.37)*(1-ease((phase-.50)/.50))
 }
 const lean=tube?.76:heavy?.66:.61;
 return {
  drop,angle:turn*(-lean-.04*drop+(tube?.086:.047)*tap+.09*lock),
  x:turn*((tube?-.222:-.232)-.037*drop+.023*tap+.034*lock),
  y:turn*((tube?-.195:-.214)+.023*drop-.038*tap+.028*lock),
  zoom:1+turn*((heavy?.175:.14)+.03*drop-.028*tap)
 }
}
function distance(a,b){return b?hypot(b.x-a.x,b.y-a.y,b.z-a.z):Infinity}
// Two concentric angular tests. The outer one starts automatic fire.
// Only the inner one follows the size of the visible quad. In particular,
// neither the shotgun spread nor a car upgrade widens that inner region.
function crosses(a,b,margin=0,dx=0,dy=0){
 if(!b||b.hidden)return false;
 const az=a.yaw+dx,el=a.pitch+dy,x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
 const u=x*sin(az)-z*cos(az),f=u*cos(el)+y*sin(el);
 if(f<=0)return false;
 const halfW=min(.22*f,.82+.003*f)+margin*f,halfH=min(.16*f,.46+.0025*f)+margin*f;
 return ((x*cos(az)+z*sin(az))/halfW)**2+((y*cos(el)-u*sin(el))/halfH)**2<=1
}
function held(r){return crosses(r.cam,r.incoming,r.pack.car?.100:.080)}
// Use simulation time, never per-eye frame time. Turn the same easing curve
// around if a new target enters during lowering. Timings are in seconds.
function readyPose(r,dt){
 if(!r.cam.vr){r.ready=1;return}
 const busy=r.salvo||r.loading||r.recoilAge<.28||held(r);
 r.ready=sat(r.ready+(busy?dt/.08:-dt/.34))
}
function aligned(r){return crosses(r.cam,r.incoming)}
function automatic(r,dt,audio){
 if(r.loading||!held(r)||r.result||r.frozen){r.dwell=0;r.tracking=null;return}
 if(r.tracking!==r.incoming){r.dwell=0;r.tracking=r.incoming}
 r.dwell+=dt;
 // Acquisition 300 ms plus the 100 ms delay must be uninterrupted.
 if(r.dwell+1e-8>=.30+.10)push(r,audio,true)
}
function reset(r){
 r.ready=r.cam?.vr?0:1;
 r.cases=[];r.loading=null;r.spent=0;r.salvo=null;r.vapour=[];r.traces=[];r.tracking=null;r.recoil=0;r.recoilAge=1;r.dwell=0;r.lag=0;r.shot=0;r.flashIndex=0;
}
function push(r,audio,auto=false){
 if(r.loading||r.lag>0||r.salvo||r.result||r.frozen)return;
 const kind=r.pack.weapon,close=distance(r.cam,r.incoming)<18;
 const count=(close?[8,2,4,16]:[3,1,2,9])[kind];
 r.salvo={left:count,count,interval:[.088,.355,.215,.056][kind],next:0,kind,auto,target:r.incoming};
 if(kind===3)r.salvo.drift={x:0,y:0,heading:random()*tau,bend:random()<.5?-1:1,phase:random()*tau};
 r.dwell=0;emit(r,audio)
}
// One path per burst, measured in cone radii relative to the live sight.
// Integrate on discharge only. Curvature increases near the rim, so the
// stream bends inward instead of bouncing or snapping to a new point.
function driftShot(q){
 const p=q.drift,i=q.count-q.left;
 if(i){
  const radius2=p.x*p.x+p.y*p.y;
  p.heading+=p.bend*(.82*radius2+.14*sin(p.phase+.65*i)+.045*sin(.5*p.phase+.91*i));
  const step=.143+.02*sin(p.phase+.72*i);
  p.x+=step*cos(p.heading);p.y+=step*sin(p.heading);
  const radius=hypot(p.x,p.y);
  if(radius>1){p.x/=radius;p.y/=radius}
 }
 return p
}
function emit(r,audio){
 // A manual tap can precede acquisition. Keep it immediate and draw the
 // first flash on the raised axis, just like every subsequent round.
 r.ready=1;
 const a=r.cam,q=r.salvo,kind=q.kind;
 const belt=kind===3,scatter=kind===1||kind===2;
 const n=[1,17,14,1][kind],span=[0,.073,.0595,.071][kind];
 // Snapshot eligibility per discharge, including each round of a burst.
 // A warning tracer can never turn into a delayed hit after the player pans.
 const enemy=r.incoming,eligible=!q.finishing&&(!q.auto||(q.target===enemy&&aligned(r)));
 const drift=belt?driftShot(q):null,angle=belt?0:random()*tau;
 for(let j=0;j<n;j++){
  const t=angle+j*2.399963;
  const reach=j?Math.sqrt((j+random()*.65)/n)*span:0;
  const dx=drift?drift.x*span:cos(t)*reach,dy=drift?drift.y*span:sin(t)*reach;
  const speed=scatter?3.5+random()*1.7:5.7;
  const lock=eligible&&crosses(a,enemy,0,dx,dy);
  r.traces.push({yaw:a.yaw+dx,pitch:a.pitch+dy,t:belt?0:-random()*.012,speed,scatter,belt,
   towards:lock?enemy:null,hitAt:lock?min(.137,.03+distance(a,enemy)*.0019):Infinity})
 }
 r.flashIndex=random()*tau;
 // A single, short-lived wake per discharge, shared by both eyes.
 r.vapour.push({age:0,yaw:a.yaw,pitch:a.pitch,roll:a.roll||0,phase:r.flashIndex,vent:kind!==1});
 if(belt){
  const phase=r.flashIndex;
  r.cases.push({t:-.014,phase,yaw:a.yaw,pitch:a.pitch,fall:.32+.038*cos(phase),
   vx:-1.03-.18*cos(phase),lift:.57+.09*sin(phase),spin:18+7*sin(phase*3)})
 }
 r.shot=belt?.041:.072;r.recoilAge=0;r.recoil=0;audio.play(belt?'pkp':scatter?'scatter':'shot');
 q.left--;q.next+=q.interval;
 // The number of discharges controls the between-encounter sound and
 // motion only. All weapons remain available throughout an attack.
 r.spent++;
 if(!q.left){
  r.salvo=null;r.lag=[.24,.47,.36,.19][kind];
  if(q.finishing)between(r)
 }
}
// The sound follows the case, even when it has left the view. Neither
// eye advances the clock. Pending impacts are discarded at a scene reset.
function fallCases(list,dt,audio){
 for(let i=list.length-1;i>=0;i--){
  const c=list[i];c.t+=dt;
  if(c.t>=c.fall){
   audio.play('brass',-.45-.26*cos(c.phase));
   list.splice(i,1)
  }
 }
}
function tick(r,dt,audio,hit){
 if(r.cases?.length)fallCases(r.cases,dt,audio);
 cycle(r,dt,audio);
 const lifetime=r.pack.weapon===3?pkpSmokeLife:.59;
 for(let i=r.vapour.length-1;i>=0;i--)if((r.vapour[i].age+=dt)>=lifetime)r.vapour.splice(i,1);
 // A quick rearward kick and a slower recovery before the next shot.
 // Timing is shared by both eyes and independent of the frame rate.
 readyPose(r,dt);
 r.recoilAge+=dt;
 const u=sat((r.recoilAge-.012)/[.073,.226,.173,.042][r.pack.weapon]);
 r.recoil=u>0&&u<1?sin(PI*Math.sqrt(u))**1.5:0;
 if(r.salvo&&(r.salvo.next-=dt)<=0)emit(r,audio);
 for(let b of r.traces){
  b.t+=dt;
  if(b.t>=b.hitAt&&b.towards&&r.incoming===b.towards){
   hit(b.towards);b.towards=null
  }
 }
 if(r.traces.length)r.traces=r.traces.filter(b=>b.t*b.speed<1.08)
}

// Projected outer lip along the baked sprite's barrel, as a fraction of f.
// A small clearance keeps the leading flame outside even the wider Saiga cap.
const lip=[.014,.011,.017,.014];
function flare(g,x,y,theta,f,kind,phase,pulse,nv){
 const root=lip[kind]*f,len=f*(kind===3?.101/pkpScale:kind?.101:.081)*(.74+.26*pulse)*(.98+.095*cos(phase));
 g.save();g.translate(x,y);g.rotate(theta);
 // All painted geometry is on the forward side of the muzzle plane.
 const glow=g.createRadialGradient(root+len*.47,0,0,root+len*.47,0,len*.47);
 glow.addColorStop(0,nv?'#e8fff3':'#fffad4');glow.addColorStop(.31,nv?'#8affa5a8':'#ffb03aa8');glow.addColorStop(.69,nv?'#52ff8842':'#ff661442');glow.addColorStop(1,nv?'#47ef8300':'#ff500000');
 g.globalAlpha=pulse*.93;g.fillStyle=glow;g.fillRect(root,-len*.47,len*.94,len*.94);
 const heat=g.createLinearGradient(root,0,len,0);
 heat.addColorStop(0,nv?'#9effa2ae':'#ff9f42ae');heat.addColorStop(.37,nv?'#e3fff4b0':'#fff1c8b0');heat.addColorStop(.65,nv?'#87ffa5c4':'#ffae42c4');heat.addColorStop(1,nv?'#43ff8500':'#fc550700');
 g.fillStyle=heat;
 for(let i=-2;i<=2;i++){
  const t=phase+i*2.39,end=len*(1+.1*sin(t)-.145*Math.abs(i)),dy=len*(i*.14+.092*cos(t));
  g.globalAlpha=pulse*(i===0?1:.72);
  g.beginPath();g.moveTo(root,-len*.035);
  g.lineTo(len*.45,dy*.39-len*.065);g.lineTo(end,dy);
  g.lineTo(len*.44,dy*.37+len*.06);g.lineTo(root,len*.035);g.closePath();g.fill()
 }
 g.restore()
}
// One shared smoke stamp with a few soft-edged, overlapping lobes. No noise
// generation or particle simulation inside the eye loop.
const smokeTiles=[];
function smokeStamp(nv){
 const idx=nv?1:0;
 if(smokeTiles[idx])return smokeTiles[idx];
 let stamp;
 if(G.document)stamp=G.document.createElement('canvas');
 else if(G.OffscreenCanvas)stamp=new G.OffscreenCanvas(80,80);
 else return null;
 stamp.width=stamp.height=80;
 const c=stamp.getContext('2d');
 for(let i=0;i<8;i++){
  const t=i*2.39,x=40+sin(t)*i*2.9,y=40+cos(t)*i*2.9,d=37-i*3.1;
  const shade=c.createRadialGradient(x,y,0,x,y,d);
  shade.addColorStop(0,nv?'#9ffcadd8':i%3?'#eceeead8':'#abb3bdda');
  shade.addColorStop(.46,nv?'#6abd8196':i%3?'#cdd1d896':'#a2abb366');
  shade.addColorStop(1,nv?'#48996500':'#87909900');
  c.fillStyle=shade;c.fillRect(x-d,y-d,d*2,d*2)
 }
 return smokeTiles[idx]=stamp
}
function haze(g,r,f,cx,cy,focus,eye,mx,my){
 if(!r.vapour.length)return;
 const img=smokeStamp(r.cam.optic===1),a=r.cam,s=r.gun,kind=r.pack.weapon,belt=kind===3;
 if(!img)return;
 g.save();
 for(const puff of r.vapour){
  const age=puff.age,dyaw=puff.yaw-a.yaw,dp=puff.pitch-a.pitch;
  // Follow the original shot if the view pans. The cloud drifts clear
  // of recoil, even when the next shot or a reload is already under way.
  const roll=a.roll||0,x=sin(dyaw)*cos(puff.pitch),y=sin(dp);
  if(cos(dyaw)<0||cos(dp)<0)continue;
  const offX=focus*(x*cos(roll)-y*sin(roll)),offY=-focus*(y*cos(roll)+x*sin(roll));
  const spin=roll-puff.roll,cs=cos(spin),sn=sin(spin),phase=puff.phase;
  for(let port=0;port<=+puff.vent;port++){
   const life=belt?(port?.52:pkpSmokeLife):(port?.355:.59),t=(age-(port?.026:0))/life;
   if(t<=0||t>=1)continue;
   const density=belt?(port?.65:.62):(port?.55:kind?.48:.40);
   const alpha=(1-t)**1.35*sat(t*16)*density;
   // Port coordinates come from the projected slot on each receiver.
   // Snapshot the initial lift at release, not the current gun pose.
   const h=port?(eye?.77:1)*(kind?1.14:1):0;
   const ventX=belt?portX:(s.bolt?.x??.33)+.025*h;
   const ventY=belt?portY:(s.bolt?.y??.30)-.007*h;
   const ox=port?ventX:mx-.012*(belt?pkpScale:1);
   const oy=port?ventY:my-.016*(belt?pkpScale:1);
   const wind=belt?(port?-.105:-.125):(port?.098:-.051);
   const X=cx+offX+f*(cs*ox+sn*oy),Y=cy+offY+f*(cs*oy-sn*ox);
   // Reuse the cached tiles. A longer-lived plume need not cost more
   // overdraw for each shot, especially on the two mobile eye buffers.
   for(let i=0;i<(belt?3:4);i++){
    const u=sat(t*1.34-i*.059),drift=1-Math.exp(-4*u);
    if(u<=0)continue;
    const seed=phase+2.42*i+port,radius=f*((port?.014:.022)+u*(port?.048:.081))*(1+.23*sin(seed+u*4))*(belt?1.39:1);
    const dx=f*(drift*wind*(1-.18*i)+u*(.038*sin(seed+u*2)+(port&&!belt?.018:-.018)));
    const dy=f*(-drift*(port?.021:.058)*(1-.22*i)-u*(.091+.029*cos(seed+u*2)));
    // Let the muzzle smoke travel past the centre without whitening
    // the aiming area during a sustained burst or a rapid turn.
    const clear=belt?sat((hypot(X+dx-cx,Y+dy-cy)-.014*f)/(.76*radius)):1;
    g.globalAlpha=alpha*(1-i*.1)*sat(u*25)*clear;
    g.drawImage(img,X+dx-radius,Y+dy-radius,radius*2,radius*2)
   }
  }
 }
 g.restore()
}
function boltPhase(r){
 const age=r.recoilAge;
 if(age<=.006)return 0;
 const end=r.pack.weapon===3?.052:r.pack.weapon===0?.082:r.pack.weapon===1?.146:.131;
 const peak=.4*end,shot=age<peak?ease((age-.006)/(peak-.006)):1-ease((age-peak)/(end-peak));
 const l=r.loading;
 if(!l)return shot;
 // A hit can arrive before the first recoil stroke has finished. Blend
 // that stroke into the reload instead of snapping the bolt forward.
 const t=l.age,open=l.duration*(r.pack.weapon===1?.16:.58);
 const draw=ease((t-open)/min(.1,l.duration*.11));
 return max(shot,draw*(1-ease((t-l.latch)/min(.09,l.duration*.10))))
}
// Quantise the twilight transition. Both eyes and every frame in the same
// light share a single shaded copy. Only the weapon receives this shadow.
function shadowStep(hour){
 const distance=Math.abs((hour+24)%24-13);
 // Use the unmodified artwork from 09:00 to 17:00. Fade into the old
 // twilight curve over 90 minutes on either side, meeting it at step 6.
 if(distance<5.5)return Math.round(max(0,distance-4)*16)/4;
 return Math.round(12*ease((distance-4)/3)+18*ease((distance-6.8)/1.4))
}
function sprite(s,night,step){
 if(night)step=-1;
 if(step===0||!G.document||!s.img.width||!Number.isFinite(step))return s.img;
 if(s.shadeStep===step)return s.shaded;
 const dst=s.shaded??=G.document.createElement('canvas');
 if(dst.width!==s.img.width||dst.height!==s.img.height){
  dst.width=s.img.width;dst.height=s.img.height
 }
 const c=dst.getContext('2d');
 c.clearRect(0,0,dst.width,dst.height);c.drawImage(s.img,0,0);
 if(!night){
  // Match the projected height on the separate moving parts to the
  // receiver. Preserve alpha on the sight glass and silhouetted edges.
  const span=s.extent||s.span||s.scale,top=s.extent?0:s.y-span*.5;
  const y=v=>(v-top)*dst.height/span;
  const shade=c.createLinearGradient(0,y(.12),0,y(.68));
  const warm=Math.round(10*ease(step/12)*ease((30-step)/18));
  const ink=(2+warm)+',5,'+Math.round(9-.35*warm)+',';
  const fade=ease(step/6);
  shade.addColorStop(0,'rgba('+ink+((.23+.64*step/30)*fade)+')');
  shade.addColorStop(1,'rgba('+ink+((.49+.46*step/30)*fade)+')');
  c.globalCompositeOperation='source-atop';c.fillStyle=shade;
  c.fillRect(0,0,dst.width,dst.height);c.globalCompositeOperation='source-over';
 }else{
  // Reuse the same canvas for the green tube, even after sunset.
  const px=c.getImageData(0,0,dst.width,dst.height),d=px.data;
  for(let i=0;i<d.length;i+=4){
   if(!d[i+3])continue;
   const l=d[i]*.32+d[i+1]*.55+d[i+2]*.13;
   d[i]=l*.15;d[i+1]=l*.98+5;d[i+2]=l*.33+2
  }
  c.putImageData(px,0,0)
 }
 s.shadeStep=step;s.night=night?dst:null;return dst
}
// Weapon and pellets live on the foreground canvas. Sample the very
// segments that are painted, including their movement relative to the head.
// The whole fan excites one tube, not a series of independent white frames.
function flareWash(g,w,h,x,y,strength){
 const radius=.83*h;
 const glow=g.createRadialGradient(x,y,0,x,y,radius);
 glow.addColorStop(0,'#e0ffec');glow.addColorStop(.21,'#92ffb6bd');
 glow.addColorStop(.56,'#5aff8870');glow.addColorStop(1,'#44ff7834');
 g.globalCompositeOperation='source-over';g.globalAlpha=strength;
 g.fillStyle=glow;g.fillRect(0,0,w,h)
}
// Tumbling, foreshortened brass catches alternating light as it leaves
// the left edge of the receiver. Its parabolic arc ends below the frame.
function drawCases(g,r,cx,cy,f,eye,night,shade){
 const a=r.cam;
 const lit=night?'#c3ffc0':shade>20?'#926c3d':'#f7cf70';
 const dark=night?'#3e9954':shade>20?'#503723':'#905020';
 for(const c of r.cases){
  const t=c.t;if(t<=0||cos(c.yaw-a.yaw)<0)continue;
  const x=portX+t*c.vx+sin(c.yaw-a.yaw)*.62+eye*.012*t;
  const y=portY-t*c.lift+(.36+c.lift*c.fall)*(t/c.fall)**2+sin(a.pitch-c.pitch)*.62;
  if(y>.7)continue;
  // Twice the original projected length and diameter, in eye-local units.
  // Tip the long axis towards the camera without flattening the end face.
  const turn=c.phase+t*c.spin,tilt=turn*.71;
  const length=f*(.05+t*.062),h=length*.235;
  const w=length*(.38+.62*Math.abs(cos(tilt))),face=sin(tilt);
  const end=face>0?w*.486:-w*.488,rx=h*(.035+.31*Math.abs(face));
  g.save();g.translate(cx+f*x,cy+f*y);g.rotate(turn);
  g.fillStyle=dark;g.fillRect(-w*.5,-h*.5,w*.81,h);
  g.fillRect(w*.30,-h*.36,w*.19,h*.72);
  g.fillStyle=lit;g.fillRect(-w*.47,-h*.42,w*.78,h*.56);
  g.fillRect(w*.30,-h*.29,w*.19,h*.39);
  g.fillRect(-w*.54,-h*.57,w*.09,h*1.14);
  g.beginPath();g.ellipse(end,0,rx,h*(face>0?.36:.57),0,0,tau);g.fill();
  g.fillStyle=night?'#204f32':shade>20?'#2a1c16':'#51331b';
  g.beginPath();g.ellipse(end,0,rx*(face>0?.79:.45),h*(face>0?.27:.20),0,0,tau);g.fill();
  g.fillStyle=night?'#e1ffe4':'#fff1c2';g.globalAlpha=(.45+.41*sin(2*turn))*(shade>20&&!night?.42:1);
  g.fillRect(-w*.37,-h*.44,w*.58,h*.20);
  g.restore()
 }
}
function draw(g,r,w,h,k,eye){
 const f=min(w*.96,h),s=r.gun,cx=w*.5,cy=h*.5;
 // Axis and muzzle are determined by the mesh projection, never by the
 // first opaque pixel (which could be the front sight). Recoil pivots at
 // the shoulder and pushes the receiver back, without changing head pose.
 const kick=r.recoil*(r.pack.weapon===3?.64:r.pack.weapon===1?1.38:r.pack.weapon===2?1.14:1)*(eye?.77:1);
 const low=r.cam.vr?1-ease(r.ready):0;
 const belt=r.pack.weapon===3,scale=belt?pkpScale:1;
 const pose=loadingPose(r),angle=.106*kick+pose.angle-.34*low,cp=cos(angle),sp=sin(angle),zoom=(pose.zoom+.026*kick)*scale;
 const px=belt?pkpPivotX:.300,py=belt?pkpPivotY:.423,ox=px+.012*kick+pose.x+.056*low,oy=py+.006*kick+pose.y+.17*low;
 const X=cx+f*(ox+zoom*(cp*(s.ax-px)-sp*(s.ay-py)));
 const Y=cy+f*(oy+zoom*(sp*(s.ax-px)+cp*(s.ay-py)));
 g.save();g.translate(cx+f*ox,cy+f*oy);g.rotate(angle);g.scale(zoom,zoom);
 const night=r.cam.optic===1,shade=shadowStep(r.cam.hour);
 if(s.magazine){
  // Separate rigid part rendered from the same workshop geometry.
  const part=s.magazine,d=part.span,t=pose.drop;
  if(t<1){
   g.save();
   g.translate(f*(part.x-px-.205*t),f*(part.y-py+.462*t));
   g.rotate(.25*t);
   g.drawImage(sprite(part,night,shade),-f*d/2,-f*d/2,f*d,f*d);
   g.restore()
  }
 }
 if(s.bolt){
  // Move the handle backwards in perspective. Painting it behind the
  // rigid cover keeps the base of its stem occluded at every phase.
  const part=s.bolt,t=boltPhase(r),depth=1+t*(r.pack.weapon===0?.080:.092);
  const x=part.x*depth,y=part.y*depth,d=part.scale*depth;
  g.drawImage(sprite(part,night,shade),f*(x-px-d/2),f*(y-py-d/2),f*d,f*d)
 }
 const side=f*(s.extent||.84);
 g.drawImage(sprite(s,night,shade),-f*px,-f*py,side,side);g.restore();
 if(!r.traces.length&&r.shot<=0&&!r.vapour.length&&!r.cases?.length)return;
 const a=r.cam,focus=h/(2*tan(a.fov*.5));
 const mx=belt?px+scale*(s.ax-px):s.ax,my=belt?py+scale*(s.ay-py):s.ay;
 haze(g,r,f,cx,cy,focus,eye,mx,my);
 if(r.cases?.length)drawCases(g,r,cx,cy,f,eye,night,shade);
 if(!night&&!r.traces.length&&r.shot<=0)return;
 const axis=Math.atan2(-s.ay,-s.ax),lead=lip[r.pack.weapon];
 let energy=0,lightX=0,lightY=0;
 function expose(x,y,power){
  const edge=a.vr?sat((.488*h-hypot(x-cx,y-cy))/(.07*h)):sat(min(x,w-x,y,h-y)/(.07*h));
  const e=power*edge;
  energy+=e;lightX+=x*e;lightY+=y*e
 }
 const x0=cx+f*(mx+scale*lead*cos(axis)),y0=cy+f*(my+scale*lead*sin(axis));
 g.save();g.lineCap='round';g.globalCompositeOperation='lighter';
 for(const b of r.traces){
  const u=sat(b.t*b.speed);if(u<=0||u>=1)continue;
  const rel=b.yaw-a.yaw,cp=cos(b.pitch),U=cos(rel)*cp,V=sin(b.pitch),P=U*cos(a.pitch)+V*sin(a.pitch);
  if(P<=.08)continue;
  const rx=cp*sin(rel)/P,ry=(V*cos(a.pitch)-U*sin(a.pitch))/P,roll=a.roll||0;
  const ex=w*.5+focus*(rx*cos(roll)-ry*sin(roll)),ey=h*.5-focus*(ry*cos(roll)+rx*sin(roll));
  const end=1-(1-u)**2,tail=max(0,end-(b.scatter?.135:.35)*(1-.88*u));
  // Draw each ray on its own firing axis. Once a tracer leaves the
  // muzzle, the following recoil strokes must not tug it sideways.
  const ax=x0+(ex-x0)*tail,ay=y0+(ey-y0)*tail,bx=x0+(ex-x0)*end,by=y0+(ey-y0)*end;
  if(night){
   const strength=(b.scatter?.038:.31)*(1-u)*(1-.4*u);
   expose((ax+bx)*.5,(ay+by)*.5,strength)
  }
  g.beginPath();g.moveTo(ax,ay);g.lineTo(bx,by);
  const thickness=b.belt?1.5:1;
  g.globalAlpha=(1-u*.77)*(b.scatter?.94:.96);
  g.strokeStyle=a.optic===1?'rgba(81,255,124,.35)':b.scatter?'rgba(255,140,51,.23)':'rgba(255,87,18,.4)';g.lineWidth=thickness*k*(b.scatter?4-2*u:7-4*u);g.stroke()
  g.strokeStyle=a.optic===1?'#afffc4':b.scatter?'#ffcd85':'#fff4ae';g.lineWidth=thickness*max(.74,(b.scatter?2.45:2.5)*k*(1-u*.65));g.stroke()
 }
 if(r.shot>0){
  const pulse=sat(r.shot/(r.pack.weapon===3?.041:.072)),dir=axis+angle;
  flare(g,X,Y,dir,f*zoom,r.pack.weapon,r.flashIndex,pulse,night);
  if(night){
   const d=f*zoom*(lead+(r.pack.weapon?.047:.038));
   expose(X+cos(dir)*d,Y+sin(dir)*d,(r.pack.weapon?.75:.56)*pulse)
  }
 }
 // Persistence of the last muzzle flash on the green pickup tube.
 const last=r.vapour[r.vapour.length-1];
 if(night&&last&&last.age>=.072&&last.age<.42&&cos(last.yaw-a.yaw)>.6){
  const tail=1-(last.age-.072)/.348;
  expose(X,Y,.18*tail*tail)
 }
 if(energy>.001)flareWash(g,w,h,lightX/energy,lightY/energy,(a.vr?.39:.57)*(1-Math.exp(-2.2*energy)));
 g.restore()
}
G.DronVolley={fallCases,between,loadingPose,loadTime,held,aligned,automatic,reset,push,tick,draw}
})(globalThis);
