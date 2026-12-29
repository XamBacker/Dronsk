/* Ground vehicle suspension. The travelling pickup integrates its own
   head pose once per simulation tick. Other vehicles only move visually. */
(function(G){
'use strict';
const {min,max,sin,cos,atan2,abs,exp,floor,imul}=Math;
const clip=(x,l,h)=>max(l,min(x,h));
const roughness=[.028,.051,.096,.134],loose=[.24,.42,.88,1];
// Deterministic road texture in world coordinates: the rear tyre reaches the
// very same bump as the front one, even if the speed changed in between.
function field(i,k){
 let n=imul(i,1597334677)^imul(k,3812015801);
 n=imul(n^(n>>>16),2246822507);
 return ((n^(n>>>13))>>>0)/2147483648-1
}
function noise(x,z){
 const i=floor(x),k=floor(z),a=x-i,b=z-k,u=a*a*(3-2*a),v=b*b*(3-2*b);
 return (field(i,k)*(1-u)+field(i+1,k)*u)*(1-v)+(field(i,k+1)*(1-u)+field(i+1,k+1)*u)*v
}
function crossing(p,c){
 if(!p?.rails||!p.rail)return null;
 for(let i=0;i<p.rails.length;i++){
  const q=p.rails[i];
  if(abs(q[0]-c.x)>12||abs(q[1]-c.z)>12||p.cross?.includes(i))continue;
  const [a,b]=p.rail,dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);
  if(d)return {x:q[0],z:q[1],nx:dz/d,nz:-dx/d}
 }
 return null
}
function joint(rail,x,z){
 if(!rail)return 0;
 const r=abs((x-rail.x)*rail.nx+(z-rail.z)*rail.nz);
 // Two track centres with two rail heads each and a raised crossing deck.
 const strip=max(0,1-abs(abs(r-1.85)-.76)/.36);
 return .147*clip((3.93-r)/.83,0,1)+.076*strip*strip
}
function texture(x,z){
 const hollows=max(0,-noise(.365*x,.365*z)-.49);
 return .77*noise(x*.427,z*.427)+.46*noise(x*1.28,z*1.28)-3*hollows*hollows
}
// A spatial response gives both eyes and arbitrary replay seeks the exact same
// body pose. Existing traffic pitch/roll already include road grades and turns.
// The axle locations come from the same model at both levels of detail.
function suspension(c,p,axles){
 const speed=abs(c.speed||0);
 if(!p||!speed||c.kind===8)return null;
 const tracked=c.kind===7||c.kind===9,heavy=c.kind>=3;
 const gain=tracked?.42:c.kind===5?.73:c.cargo?.82:heavy?.95:1;
 const category=p.edges?.[c.edgeId]?.i??3;
 const bridge=p.trusses?.some(b=>b.upper.includes(c.edgeId));
 const strength=bridge?.041:[.068,.091,.132,.163][category]??.132;
 const rail=crossing(p,c),sn=sin(c.yaw),cs=cos(c.yaw);
 const rear=axles?.[0]?.z??-2.24,front=axles?.[axles.length-1]?.z??2.24;
 const track=axles?.[0]?.track??1.32;
 // A laden chassis responds later. Blend the current contact with the same
 // wheel's earlier path, then allow a small rebound after the bump.
 const delay=min(1.42,speed*(c.cargo?.104:heavy?.085:.063))*(c.backing?-1:1);
 const scale=gain*min(1,speed*.32)*(.64+.36*min(1,speed/13));
 function contact(u,v){
  const x=c.x+cs*u+sn*v,z=c.z+sn*u-cs*v;
  const dx=sn*delay,dz=-cs*delay;
  const sample=(a,b)=>strength*texture(a,b)+joint(rail,a,b)*.54;
  return scale*(.38*sample(x,z)+.77*sample(x-dx,z-dz)-.15*sample(x-2*dx,z-2*dz))
 }
 const fl=contact(-track,front),fr=contact(track,front);
 const rl=contact(-track,rear),rr=contact(track,rear);
 const dy=clip((fl+fr+rl+rr)*.25,-.084,.092);
 const pitch=clip((fl+fr-rl-rr)*.5/(front-rear),-.038,.038);
 const roll=clip((fr+rr-fl-rl)*.25/track,-.05,.05);
 // Cap spring travel at the outermost contact, especially for the rigid
 // tracked mesh. Tyres stay at the original road pose in DronFleet.
 const travel=abs(dy)+abs(pitch)*max(front,-rear)+abs(roll)*track;
 const k=min(1,(tracked?.046:heavy?.143:.112)/max(.001,travel));
 return {dy:k*dy,pitch:k*pitch,roll:k*roll}
}
function axis(x=0){return {x,v:0}}
function spring(a,target,dt,w,d){
 // Semi-implicit substeps keep a dropped frame from launching the camera.
 const n=max(1,Math.ceil(dt*120)),h=dt/n;
 for(let i=0;i<n;i++){
  a.v+=(w*w*(target-a.x)-2*d*w*a.v)*h;
  a.x+=a.v*h
 }
 return a.x
}
function start(r){
 const c=r.car;
 return r.chassis={route:r.route,clock:r.t,yaw:c.yaw,speed:c.speed,
  heave:axis(),lean:axis(),pitch:axis(),head:axis(),rollView:axis(),
  trail:[],puffs:[],at:0,stamp:0,previous:c.y,dy:0}
}
function step(r,dt,stabilized,world,p){
 const c=r.car,a=r.cam;
 const reset=!r.chassis||r.chassis.route!==r.route||r.t<r.chassis.clock||r.t===0&&dt===0;
 const s=reset?start(r):r.chassis;
 const sn=sin(c.yaw),cs=cos(c.yaw),id=c.edgeId,category=p?.edges?.[id]?.i??1;
 const rail=crossing(p,c),speed=c.speed;
 const deck=c.y-world.floor(c.x,c.z)>.65,strength=(deck?.018:roughness[category])*(1-exp(-abs(speed)*.23));
 const wet=c.y<0&&world.lakeDepth?.(c.x,c.z)>.21;
 dt=clip(dt,0,.15);
 // DronFleet's pickup is offset by 1.52 m to put the player in the bed.
 // The original axles are at -1.67 and 1.628 m with a .81 m half-track.
 function contact(u,v){
  const x=c.x+cs*u+sn*v,z=c.z+sn*u-cs*v;
  return world.road(x,z,id)-c.y+strength*texture(x,z)+joint(rail,x,z)
 }
 const fl=contact(-.81,3.148),fr=contact(.81,3.148),rl=contact(-.81,-.15),rr=contact(.81,-.15);
 const front=.5*(fl+fr),rear=.5*(rl+rr);
 const grade=clip(atan2(front-rear,3.298),-.292,.292);
 const bank=clip(atan2(fr+rr-fl-rl,3.24),-.15,.15);
 // Body roll appears on the outside of a turn. Low-pass speed before
 // computing acceleration because the arcade route uses piecewise speeds.
 const yawRate=dt>0?atan2(sin(c.yaw-s.yaw),cos(c.yaw-s.yaw))/dt:0;
 const acceleration=clip((speed-s.speed)*5,-8,6);
 const lateral=clip(yawRate*speed,-9,9);
 s.speed+=(speed-s.speed)*(1-exp(-5*dt));s.yaw=c.yaw;s.clock=r.t;
 const targetRoll=bank+lateral*.009;
 const targetPitch=grade+acceleration*.0056;
 // Height relative to the road under the bed, independent of global elevation.
 const centre=clip(rear+(front-rear)*(.15/3.298),-.19,.22);
 if(reset){s.lean.x=bank;s.pitch.x=grade;s.heave.x=centre;s.head.x=centre}
 const lift=spring(s.heave,centre,dt,16,.47);
 const pitch=spring(s.pitch,targetPitch,dt,12,.64);
 const roll=spring(s.lean,targetRoll,dt,11,.59);
 const head=spring(s.head,lift,dt,15,.74);
 s.dy=clip(lift,-.17,.23);
 s.roll=clip(roll,-.19,.19);s.angle=clip(pitch,-.30,.30);
 // Project the suspension into the current view direction. Tilting the body
 // never writes pitch or yaw to input. Aim and the centre ray stay identical.
 const rel=a.yaw-c.yaw,bankView=sin(s.angle)*sin(rel)-sin(s.roll)*cos(rel);
 const view=spring(s.rollView,clip(bankView,-.12,.12),dt,10,.88);
 const movement=a.vr?.20:1;
 a.roll=stabilized?0:(r.headRoll||0)+movement*view*.54;
 a.x=c.x;a.z=c.z;
 a.y=c.y+2.38+clip(head,-.16,.19)*(stabilized?.33:.92)*(a.vr?.42:1);
 // A bounded ring contains pairs of tyre imprints in world space. A pause,
 // a head turn and rendering the second eye never emit extra dust.
 if(dt>0&&speed>1.2&&r.t>=s.at){
  const t=s.trail[s.stamp%26]??={};
  t.time=r.t;t.x=c.x;t.z=c.z;t.sn=sn;t.cs=cs;t.y=wet?0:c.y;t.wet=wet;
  t.mass=clip(speed/10,.12,1)*(wet?.9:deck?.105:loose[category]);
  t.drift=clip(lateral*.029,-.27,.27);t.seed=s.stamp*17.863;
  s.stamp++;s.at=r.t+max(.071,.68/speed)
 }
}
function draw(items,r,mesh){
 const s=r.chassis,c=r.car;
 if(!s)return;
 // Pitch and bank around the loaded chassis, rather than a point in the road.
 const sn=sin(c.yaw),cs=cos(c.yaw),x=.76*sin(s.roll),z=.76*sin(s.angle)*cos(s.roll);
 items.push({mesh,x:c.x+cs*x-sn*z,y:c.y+s.dy+.76*(1-cos(s.roll)*cos(s.angle)),
  z:c.z+sn*x+cs*z,yaw:c.yaw,pitch:s.angle,roll:s.roll});
 let j=0;
 for(const p of s.trail){
  const age=r.t-p.time,u=age/(p.wet?.65:1.75);
  if(u<0||u>=1)continue;
  for(let side=-1;side<=1;side+=2){
   const f=sin(p.seed+side),v=-.25-age*(1.17+.28*f);
   const shift=side*(.81+u*(1.22+.27*f))-p.drift*age;
   const q=s.puffs[j++]??={};
   q.x=p.x+p.cs*shift+p.sn*v+.31*age;
   q.z=p.z+p.sn*shift-p.cs*v;
   q.scale=(.54+3.26*u)*(1+.12*f);
   q.y=p.y+.17+(p.wet?.63*sin(Math.PI*u):u*(1.28+.17*f));
   q.plume=p.wet?'trail':'dust';
   q.alpha=.61*p.mass*(1-u)**1.62*min(1,age*14);
   if(q.alpha>.008)items.push(q)
  }
 }
}
G.DronChassis={step,draw,suspension}
})(globalThis);
