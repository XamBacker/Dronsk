/* Each encounter plays an authored curve in city coordinates. It does not
   follow the camera when the player looks around, or pivot with the pickup. */
(function(G){
'use strict';
const {sin,cos,hypot,min,max,PI,atan2,ceil,floor,exp}=Math;
const sat=x=>min(1,max(0,x)),wrap=t=>atan2(sin(t),cos(t));
const blend=t=>{t=sat(t);return t*t*(3-2*t)};
const scale=3.1;
// Leave a small margin around the 25° exclusion cone. Use the actual
// line of sight from the pickup bed, irrespective of how the user looks.
const approachSlope=Math.tan(63*PI/180),planningSlope=Math.tan(48*PI/180);
function sample(keys,u,out={}){
 const n=keys.length-1,phase=sat(u)*n,i=min(n-1,floor(phase)),f=phase-i;
 const a=keys[max(0,i-1)],b=keys[i],c=keys[i+1],d=keys[min(i+2,n)];
 function axis(k){
  const first=i?(c[k]-a[k])*.5:c[k]-b[k],last=i+1<n?(d[k]-b[k])*.5:c[k]-b[k];
  return b[k]+f*(first+f*(3*(c[k]-b[k])-2*first-last+f*(first+last+2*(b[k]-c[k]))))
 }
 out.x=axis('x');out.y=axis('y');out.z=axis('z');return out
}
// Respect the same overhead clearances as the flying player. A wall also
// hides a drone from automatic fire and from traces that cross that wall.
function obscured(a,b,world){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,n=ceil(hypot(dx,dy,dz)/.79);
 for(let i=1;i<n;i++){
  const u=i/n;
  if(world.hit(a.x+dx*u,a.y+dy*u,a.z+dz*u))return true
 }
 return false
}
// Treat the curve as scenery for the chase, not as a clock. A distance
// table runs the same turn response as the player's sport frame on the
// unchanging animation. This also keeps both eyes and slow frames in sync.
function clock(keys,duration){
 const count=(keys.length-1)*6,top=72/3.6;
 const track=[{...keys[0],at:0}];
 let heading,slope,v=top;
 for(let j=1;j<=count;j++){
  const p=sample(keys,j/count),a=track[j-1];
  const dx=p.x-a.x,dy=p.y-a.y,dz=p.z-a.z;
  const length=hypot(dx,dy,dz),yaw=atan2(dx,-dz),pitch=atan2(dy,hypot(dx,dz));
  if(j>1)v=G.DronFleet.turnSpeed(v,yaw-heading,pitch-slope,(slope+pitch)*.5,length/v,top);
  p.at=a.at+length/v;track.push(p);heading=yaw;slope=pitch
 }
 // Trim the lead-in only. Never stretch the last metres to fill a timer.
 const start=max(0,track[count].at-duration);
 return {track,start,limit:track[count].at-start}
}
function at(b,t,out){
 const time=b.start+t,T=b.track;
 let i=b.idx;
 while(i+2<T.length&&T[i+1].at<time)i++;
 const a=T[i],c=T[i+1],span=c.at-a.at,u=sat((time-a.at)/span);
 b.idx=i;
 // Interpolate in elapsed time. With linear joins the displayed nose
 // would tick sideways at the track resolution on a 90 Hz display.
 const prev=T[max(i-1,0)],next=T[min(i+2,T.length-1)];
 const left=(1-u)*(1-u)*u*span/(c.at-prev.at),right=-(1-u)*u*u*span/(next.at-a.at),w=blend(u);
 out.x=a.x+(c.x-a.x)*w+(c.x-prev.x)*left+(next.x-a.x)*right;
 out.y=a.y+(c.y-a.y)*w+(c.y-prev.y)*left+(next.y-a.y)*right;
 out.z=a.z+(c.z-a.z)*w+(c.z-prev.z)*left+(next.z-a.z)*right
}
// The normal pickup follows a timed route. In the assault, the same
// sampler uses distance on the current column route and its current lane.
function rideAt(r,time){
 if(!r.assault)return r.traffic.ride(r.route,time);
 const c=r.assault.pickup;
 if(time<=r.t||c.speed<.01)return c;
 // c.s is a lifetime odometer. c.phase is the position on this
 // particular branch and is reset whenever the column extends a route.
 return r.traffic.ride(c.route,(c.phase??0)+(time-r.t)*c.speed*(c.backing?-1:1),1,c.kind)
}
// Evaluate the actual time-trimmed entrance, rather than a keyframe
// that may never reach the display. Head motion cannot steer a live quad.
function entryCost(cam,take,world){
 let cost=0;
 const q={};
 take.idx=0;
 for(let i=0;i<5;i++){
  at(take,i*.22,q);
  const x=q.x-cam.x,z=q.z-cam.z,angle=wrap(atan2(x,-z)-cam.yaw);
  if(Math.abs(angle)>.53||Math.abs(atan2(q.y-cam.y,hypot(x,z))-(cam.pitch||0))>.44||
     world.hit(q.x,q.y,q.z)||obscured(cam,q,world))cost+=i?15:90
 }
 take.idx=0;
 return cost
}
function start(r,world,random=Math.random){
 const first=!r.encounters,rnd=(a,b)=>a+(b-a)*random();
 r.encounters=(r.encounters||0)+1;
 // A slightly longer first entrance gives time to turn around in a headset.
 // A ready FPV waits for an active quad instead of shortening its curve.
 const duration=(r.pack.car?7.55:5.25)+(first?.88:0)+rnd(0,1.13);
 const angle=first?r.cam.yaw+rnd(-.13,.13):rnd(-PI,PI);
 const phase=rnd(0,PI*2),side=random()<.5?1:-1;
 const n=ceil(duration*6),road=[];
 for(let i=0;i<=n;i++)road.push(rideAt(r,r.t+duration*i/n));
 const end=road[n],length=duration*72/3.6*1.004;
 let chosen=null,best=Infinity,chosenTrack;
 // Each take is one continuous sweeping turn, with no hooks at street
 // corners. The pickup's heading never rotates a drone already in the air.
 for(let pass=0;pass<8;pass++){
  const a=angle+(pass?((pass&1)?1:-1)*ceil(pass*.5)*(first?.46:.81):0);
  const k=(pass&2)?-side:side,keys=[],lift=pass>3?4:0;
  const entry=first?47:43+5*cos(phase);
  let sx=r.cam.x+sin(a)*entry,sz=r.cam.z-cos(a)*entry;
  const d=hypot(sx-end.x,sz-end.z),chord=max(.395*length,min(.972*length,d));
  const ux=d>.001?(end.x-sx)/d:sin(a),uz=d>.001?(end.z-sz)/d:-cos(a);
  sx=end.x-ux*chord;sz=end.z-uz*chord;
  let lo=0,hi=PI;
  for(let j=0;j<20;j++){
   const h=(lo+hi)*.5;
   if(sin(h)/h>chord/length)lo=h;else hi=h
  }
  const arc=(lo+hi)*.5,R=.5*chord/sin(arc);
  let cost=pass*.55+Math.abs(d-chord)*.065;
  for(let i=0;i<=n;i++){
   const f=i/n,u=(2*f-1)*arc;
   // An S-shaped bank added to a continuous sweep gives the quad
   // a distinct change of direction without a stop or a sideways slide.
   const sway=sin(PI*f)**2*sin(PI*3.1*f+phase)*min(3.5,length*.022);
   const along=chord*.5+R*sin(u),sideways=k*(R*(cos(u)-cos(arc))+sway);
   const x=sx+ux*along-uz*sideways,z=sz+uz*along+ux*sideways;
   const y=(r.cam.y+9.9+lift)*(1-f)+(end.y+2.25)*f+
     (2.35+2.03*sin(f*PI*3.65+phase))*sin(PI*f);
   let level=max(y,world.floor(x,z)+1.55);
   if(i<n-1&&(world.hit(x,level,z)||world.hit(x,level-.36,z)))level=max(level,world.roof(x,z)+1.55);
   cost+=max(0,level-y)*.34;
   keys.push({x,y:level,z})
  }
  // Round off altitude changes at the crests. Respect low overhead spans.
  keys[n].y=end.y+2.25;
  for(let i=n-1;i>=0;i--)keys[i].y=max(keys[i].y,keys[i+1].y-1.42);
  for(let i=1;i<n;i++)keys[i].y=max(keys[i].y,keys[i-1].y-1.42);
  for(let j=0;j<3;j++){
   let prev=keys[0].y;
   for(let i=1;i<n;i++){
    const y=keys[i].y;
    keys[i].y=(prev+2*y+keys[i+1].y)*.25;prev=y
   }
  }
  if(obscured(r.cam,keys[0],world))cost+=first?42:16;
  // Skip collision scoring for a take that is already out of frame.
  // Compute the real entry only once; clock trims slow turns at the start.
  const entrance=r.assault&&cost<best?clock(keys,duration):null;
  if(entrance)cost+=entryCost(r.cam,entrance,world);
  const pos={};
  for(let i=1;i<=n;i++){
   const p=keys[i],q=keys[i-1];
   cost+=max(0,Math.abs(p.y-q.y)-1.65)*10;
   if(cost>=best)break;
   // An assault convoy can brake or turn at any junction. For an
   // uncertain endpoint, score a coarse arc and sweep the exact, moving
   // trajectory at frame time with the same .105 m clearance as the ride.
   const steps=ceil(hypot(p.x-q.x,p.y-q.y,p.z-q.z)/(r.assault?.55:.15));
   for(let j=1;j<=steps;j++){
    sample(keys,(i-1+j/steps)/n,pos);
    if(world.hit(pos.x,pos.y,pos.z)){cost+=48;break}
   }
   if((i%6)===0&&obscured({...road[i],y:road[i].y+2.38},p,world))cost+=i>n*.65?6:1
  }
  if(cost<best){
   // The sport frame slows in turns and trims the start of the curve.
   // Check the resulting timing against the pickup through each bend.
   const take=entrance||clock(keys,duration);
   take.idx=0;
   for(let i=0;i<n&&cost<best;i++){
    at(take,duration*i/n,pos);
    const c=road[i],h=hypot(pos.x-c.x,pos.z-c.z);
    cost+=max(0,pos.y-c.y-2.2-planningSlope*h)*18
   }
   if(cost<best){chosen=keys;chosenTrack=take;best=cost}
  }
  if(best<1)break
 }
 // One optional fork of the arcade animation. Keep the entrance intact
 // and ease into the alternate ending only after the first portion.
 let ally=null;
 if(!r.assault&&r.traffic.travelling){
  const c=r.traffic.cars.find(v=>v.friendly&&v.lead&&v.age+v.lead+duration+.25<v.route.seconds);
  if(c&&random()<.34){
   const q=r.traffic.ride(c.route,c.age+c.lead+duration,.76,c.kind);
   const shift=hypot(q.x-end.x,q.z-end.z);
   if(shift>9&&shift<55){
    const fork=chosen.map((v,i)=>{
     const g=blend((i/n-.26)/.74);
     return {x:v.x+g*(q.x-end.x),y:v.y+g*(q.y+1.37-end.y-2.25),z:v.z+g*(q.z-end.z)}
    });
    // The full bend must fit the street, including overhead obstacles.
    const preview=clock(fork,duration);
    let ok=preview.limit>=duration-.03&&preview.start<duration*.23;
    for(let i=1;ok&&i<preview.track.length;i++){
     const a=preview.track[i-1],z=preview.track[i];
     const step=hypot(z.x-a.x,z.y-a.y,z.z-a.z);
     ok=step>.18&&!world.hit(z.x,z.y,z.z)&&!obscured(a,z,world)
    }
    if(ok){chosenTrack=preview;ally=c}
   }
  }
 }
 const b={...chosenTrack,t:0,idx:0,phase,visTime:0,roll:0,ally};
 if(r.assault)b.expected=road.map(c=>({x:c.x,z:c.z}));
 if(r.assault&&entryCost(r.cam,b,world)){
  // A narrow street may cut off every wide sweep. Before first draw,
  // place the actor on a clear bearing in the forward half of the lens.
  const a=r.cam;
  entrance:for(const pitch of [.16,.36,-.03])for(const range of [53,39,26,17,11,8]){
   for(const offset of [.08,-.24,.32,-.44,.48,0]){
    const theta=a.yaw+side*offset,angle=pitch+.18*Math.abs(offset);
    const x=a.x+sin(theta)*range,y=a.y+range*angle,z=a.z-cos(theta)*range;
    if(world.hit(x,y,z)||obscured(a,{x,y,z},world)||!clearSegment(a,x,y,z,world))continue;
    Object.assign(b,{x,y,z});rejoin(r,b,world,side);
    break entrance
   }
  }
 }
 at(b,0,b);
 b.a=atan2(b.x-r.cam.x,r.cam.z-b.z);
 if(r.car&&!b.ally)preview(r,b,world,true);
 const delayed=r.clearAt>0&&r.t-r.clearAt<2;
 const a=r.cam,d=hypot(b.x-a.x,b.z-a.z);
 if(!b.ally&&(delayed||b.y-a.y>planningSlope*d)){
  // An entry delayed by cover or lifted over a nearby roof has not been
  // painted yet. Start wider on a clear bearing before drawing frame one.
  const height=max(a.y+7,b.y),slope=delayed?.46:planningSlope;
  const radius=max(28,d,(height-a.y)/slope);
  for(let j=0;j<12;j++){
   const angle=b.a+side*j*PI/6,x=a.x+radius*sin(angle),z=a.z-radius*cos(angle);
   const y=min(a.y+slope*radius,max(height,world.roof(x,z)+1.4));
   if(world.hit(x,y,z)&&j<11)continue;
   Object.assign(b,{x,y,z,a:angle});break
  }
  rejoin(r,b,world,side);
  b.returning=delayed
 }
 const next=b.track[b.idx+1];
 b.yaw=atan2(next.x-b.x,b.z-next.z);
 b.pitch=atan2(next.y-b.y,hypot(next.x-b.x,next.z-b.z));
 b.lean=b.pitch-G.DronFleet.lean;
 b.hidden=obscured(r.cam,b,world);
 return b
}
// The pickup ride is a timed animation. Cache a short lead on the next
// covered shot so the quad banks UP before the vehicle disappears. Never
// start the two-second grace from this look-ahead.
function canopy(world,x,y,z){
 const top=world.roof(x,z);
 return top>y+2.55?top:world.pipeCover?.(x,y+2.55,z)?y+8:0
}
function preview(r,b,world,fresh=false){
 if(!r.route||!r.traffic)return;
 if(b.peekAt>r.t)return;
 b.peekAt=r.t+.16;
 const end=min(r.assault?Infinity:r.route.seconds,r.t+2.2,b.orbit?Infinity:r.t+b.limit-b.t);
 let top=0,when=Infinity;
 for(let t=r.t;t<end;t+=.032){
  const c=rideAt(r,t),roof=canopy(world,c.x,c.y,c.z);
  if(!roof)continue;
  top=max(top,roof);when=min(when,t)
 }
 if(b.orbit){
  // The outside of the bank may pass over a taller adjacent roof.
  const overhead=when<Infinity?max(b.orbit.ceiling,top)+3.4:0;
  const a={...b.orbit},q={},shot={};
  for(let j=1;j<=16;j++){
   const car=rideAt(r,r.t+j*.08);
   shot.cam={x:car.x,y:car.y+2.38,z:car.z};
   shot.underRoof=!!canopy(world,car.x,car.y,car.z);
   circle(shot,a,.08,q);
   top=max(top,world.roof(q.x,q.z));
   if(world.hit(q.x,q.y,q.z))top=max(top,q.y+2)
  }
  // A second crossing can arrive before grace expires. Keep clearance
  // over both roofs even as the drone moves out to the side.
  b.orbit.overhead=overhead;
  b.orbit.top=max(top+3.4,b.orbit.overhead);
  return
 }
 if(!top)return;
 // An appearance immediately before the portal starts in the upper
 // part of the frame. The actor has not been painted at this point.
 // The assault entrance is already visibility-checked against the lens.
 // Use the ordinary progressive lift, never move its first pose behind
 // a roof merely because the convoy might pass under one soon.
 if(fresh&&!r.assault&&!b.returning&&when-r.t<1.6){
  b.y=max(b.y,top+3.4-(when-r.t)*6)
 }
 const lead=b.lift??={time:r.t,base:b.y,top:0,by:Infinity};
 lead.by=min(lead.by,when-.12);lead.top=max(lead.top,top+3.4)
}
// Sample the driven segment, including thin portals between update ticks.
// Only the ride clock owns the two-second grace period, never wall time.
function cover(r,world,car){
 const from=r.car,dx=car.x-from.x,dz=car.z-from.z;
 const steps=max(1,ceil(hypot(dx,dz)/.28));
 let highest=0;
 for(let j=1;j<=steps;j++){
  const u=j/steps,x=from.x+dx*u,z=from.z+dz*u,y=from.y+(car.y-from.y)*u;
  const roof=canopy(world,x,y,z),under=!!roof;
  highest=max(highest,roof);
  if(!under&&r.underRoof)r.clearAt=r.t+2;
  r.underRoof=under
 }
 r.sheltered=r.underRoof||r.t<r.clearAt;
 const b=r.incoming;
 if(!b||b.ally)return r.sheltered;
 if(r.sheltered&&!b.orbit){
  const a=r.cam,x=b.x-a.x,z=b.z-a.z,angle=atan2(x,-z);
  b.orbit={angle,range:hypot(x,z),height:b.y-a.y,side:sin(b.yaw-angle)<0?-1:1,
   ceiling:highest,top:max(b.y,b.lift?.top||0,a.y+11)};
  b.lift=null;b.direct=false;b.avoid=null;b.closing=null;b.peekAt=0
 }
 if(b.orbit){
  b.orbit.ceiling=max(b.orbit.ceiling,highest);
  b.orbit.top=max(b.orbit.top,highest+3.4)
 }
 preview(r,b,world);
 return r.sheltered
}
function circle(r,arc,dt,p){
 const a=r.cam;
 // While the pickup is hidden, fly over the obstruction. As soon as
 // it emerges, use the protected two seconds to bank OUT, trading
 // altitude for horizontal separation. Never close the slant range.
 const h=arc.height,d=hypot(h,arc.range),angle=atan2(h,arc.range);
 const cover=max(0,arc.top-a.y),low=max(min(16,d*.385),cover,7);
 const goal=r.underRoof?max(11,cover):low;
 const rate=min(.87,8/max(1,arc.range));
 arc.angle+=arc.side*rate*dt;
 if(r.underRoof){
  const reach=max(4,cover*1.95-20);
  const next=arc.range+min(11*dt,max(-6*dt,reach-arc.range));
  arc.height=h+min(15*dt,max(0,goal-h));
  arc.range=Math.sqrt(max(next*next,d*d-arc.height*arc.height))
 }else{
  const target=atan2(goal,max(23,goal*2,arc.range));
  const sweep=max(target,angle-15*dt/max(1,d));
  const range=min(max(23,goal*2),arc.range+12*dt);
  // Do not climb a neighbouring tower after leaving a low arch.
  // Obstructions directly on the arc are resolved by outside().
  const lift=max((arc.overhead||0)-a.y,min(goal,max(range,arc.range)*.49));
  arc.height=h+min(14*dt,max(-14*dt,max(lift,d*sin(sweep))-h));
  arc.range=max(range,Math.sqrt(max(0,d*d-arc.height**2)),arc.range)
 }
 p.x=a.x+sin(arc.angle)*arc.range;p.z=a.z-cos(arc.angle)*arc.range;p.y=a.y+arc.height
}
// Rejoin a fresh ending of the animation from the exact last rendered pose.
// The old clip now ends at a place the pickup has already passed.
function rejoin(r,b,world,side=b.orbit.side){
 const a=r.cam;
 const base=atan2(b.x-a.x,a.z-b.z),range=hypot(b.x-a.x,b.z-a.z);
 // At a tight entrance do not stretch a short arc to the whole waiting
 // period. A stopped pickup used to produce an almost stationary drone.
 const duration=max(2.15,b.t||!r.assault?b.limit-b.t:0,range/14),n=ceil(duration*6);
 // Lay out several side entries against the actual road clock, not the
 // final position alone. A pickup turning a corner should never pass
 // directly beneath the last metres of the approach.
 const road=[a];
 let next=Infinity;
 for(let i=1;i<=n;i++){
  const c=rideAt(r,r.t+duration*i/n);
  road.push({x:c.x,y:c.y+2.38,z:c.z});
  if(canopy(world,c.x,c.y,c.z))next=min(next,i)
 }
 let best=Infinity,chosen;
 for(const turn of [.86,.25,1.55,-.58,-1.45,2.4,-2.4,.02]){
  const keys=[{x:b.x,y:b.y,z:b.z}];
  let cost=0;
  for(let i=1;i<=n;i++){
   const f=i/n,u=f*f*(2-f),dist=range*(1-u),t=base+side*turn*f;
   const c=road[i],x=c.x+dist*sin(t),z=c.z-dist*cos(t);
   const y=c.y+(b.y-a.y)*(1-u)*(1-.2*f)+2.5*sin(PI*f);
   const high=world.roof(x,z)+1.4,alt=min(max(y,high),c.y+dist*.50);
   keys.push({x,y:alt,z});
   if(i<next)cost+=max(0,high-alt)*.3
  }
  for(let i=1;i<n;i++)keys[i].y=min(keys[i].y,keys[i-1].y+1.9);
  for(let i=n-1;i>0;i--)keys[i].y=min(keys[i].y,keys[i+1].y+1.9);
  for(let i=1;i<=n&&cost<best&&i<next;i++){
   const p=keys[i],q=keys[i-1],v=hypot(q.x-p.x,q.y-p.y,q.z-p.z)*n/duration;
   cost+=max(0,v-23)+max(0,10-v)*.4;
   if(world.hit(p.x,p.y,p.z)||obscured(q,p,world))cost+=120;
   if(i>n*.65&&obscured(road[i],p,world))cost+=8
  }
  if(cost<best){best=cost;chosen=keys}
  if(best<1)break
 }
 for(let i=0;i<=n;i++)chosen[i].at=duration*i/n;
 if(r.assault){road[0]={x:a.x,z:a.z};b.expected=road;b.closing=null}
 Object.assign(b,{peekAt:0,track:chosen,t:0,limit:duration,start:0,idx:0,orbit:null,returning:true})
}
// A lamp, wire or neighbouring roof can intersect the outer part of
// the bank. Choose a free pose on that same orbit before drawing it.
function outside(r,b,p,world,dt){
 const o=b.orbit,cam=r.cam;
 const free=(x,y,z)=>clearSegment(b,x,y,z,world);
 const length=hypot(p.x-b.x,p.y-b.y,p.z-b.z);
 if(length<=35*dt&&free(p.x,p.y,p.z))return true;
 const distance=hypot(o.range,o.height),phi=atan2(o.height,o.range);
 const step=dt*18/max(3,distance);
 for(const pitch of (r.underRoof?[1,.5,0,-.5,-1]:[-.5,0,-1,.5,1]))for(const turn of [0,-1,1,-1.7,1.7]){
  const h=phi+pitch*step,angle=o.angle+turn*step;
  const q=distance*cos(h),height=distance*sin(h);
  const x=cam.x+q*sin(angle),y=cam.y+height,z=cam.z-q*cos(angle);
  if(q<0||hypot(b.x-x,b.y-y,b.z-z)>35*dt||!free(x,y,z))continue;
  Object.assign(o,{angle,range:q,height});
  Object.assign(p,{x,y,z});return true
 }
}
function clearSegment(b,x,y,z,world,openSky=false){
 const dx=x-b.x,dy=y-b.y,dz=z-b.z,n=max(1,ceil(hypot(dx,dy,dz)/.105));
 for(let j=1;j<=n;j++){
  const t=j/n;
  const X=b.x+dx*t,Y=b.y+dy*t,Z=b.z+dz*t;
  if(world.hit(X,Y,Z)||openSky&&world.roof(X,Z)>Y)return false
 }
 return true
}
// An assault pickup can stop or reverse midway through an authored arc.
// If that brings a roof or wall into the arc, keep the same actor and
// slide along a free edge instead of silently consuming an encounter.
function dodge(r,b,world,p,dt){
 const a=r.cam,distance=hypot(a.x-b.x,a.z-b.z),az=atan2(a.x-b.x,b.z-a.z);
 const step=dt*18,side=sin(b.phase)<0?-1:1;
 const sky=world.roof(b.x,b.z)<=b.y;
 // Keep the chosen slide for a few frames. Re-evaluating the opposite
 // side on each frame produces a vibrating actor at a building corner.
 const slope=b.returning?.577:approachSlope;
 if(!b.orbit&&!(b.checkAt>r.t)&&b.y<=a.y+distance*slope){
  b.checkAt=r.t+.12;
  if(!obscured(b,a,world)&&clearSegment(b,a.x,a.y,a.z,world)){
   b.direct=true;b.avoid=null;
   const k=min(1,step/(hypot(distance,a.y-b.y)||1));
   p.x=b.x+(a.x-b.x)*k;p.y=b.y+(a.y-b.y)*k;p.z=b.z+(a.z-b.z)*k;
   return
  }
 }
 b.direct=false;
 const move=(dx,dy,dz,d)=>{
  const x=b.x+d*dx,y=b.y+d*dy,z=b.z+d*dz;
  if(!r.sheltered&&y>a.y+hypot(x-a.x,z-a.z)*slope)return false;
  return y>=min(b.y,a.y-.55)&&clearSegment(b,x,y,z,world,sky)
 };
 const old=b.avoid;
 if(old&&old.until>r.t&&move(old.x,old.y,old.z,step)){
  p.x=b.x+old.x*step;p.y=b.y+old.y*step;p.z=b.z+old.z*step;
  return
 }
 let best=-Infinity;
 p.x=b.x;p.y=b.y;p.z=b.z;
 for(const turn of [0,.9,-.9,1.57,-1.57,2.4,-2.4,PI])for(const lift of [0,.64,-.64,1]){
  if(lift===1&&turn)continue;
  const angle=az+side*turn,h=Math.sqrt(1-lift*lift),dx=h*sin(angle),dz=-h*cos(angle);
  // Do not reverse into the previous corner when an eave cuts off a slide.
  const forward=old?old.x*dx+old.y*lift+old.z*dz:0;
  const score=1.42*h*cos(turn)+lift*.83+forward*.72;
  if(score<=best||!move(dx,lift,dz,step))continue;
  const long=move(dx,lift,dz,2.5),value=score-(long?0:2);
  if(value<=best)continue;
  best=value;
  p.x=b.x+step*dx;p.y=b.y+step*lift;p.z=b.z+step*dz;
  b.avoid={x:dx,y:lift,z:dz,until:r.t+.18}
 }
}
function advance(r,b,world,dt){
 if(r.assault&&b.scraped){
  b.scraped=false;b.hidden=obscured(r.cam,b,world);
  if(!b.orbit)rejoin(r,b,world,sin(b.phase)<0?-1:1)
 }
 const px=b.x,py=b.y,pz=b.z,point=b.cursor??={};
 let f,checked=false;
 if(r.assault){b.bodyYaw??=b.yaw;b.bodyLean??=b.lean}
 if(b.orbit&&r.sheltered){
  if(dt<=0)return 0;
  circle(r,b.orbit,dt,point);checked=outside(r,b,point,world,dt);f=0
 }else{
  if(b.orbit){b.avoid=null;rejoin(r,b,world)}
  const prior=b.t;
  b.t=min(b.limit,b.t+dt);
  if(b.limit-b.t<1e-9)b.t=b.limit;
  f=b.t/b.limit;
  // Do not keep reusing a fractional last frame after the pickup has
  // moved beyond the old endpoint. That made some approaches almost stall.
  if(!b.returning&&!(r.assault&&(b.extended||b.direct||b.avoid||b.closing)))dt=b.t-prior;
  if(dt<1e-9)return f;
  at(b,b.t,point)
  if(b.lift&&r.t<b.lift.by+.35){
   const h=b.lift,k=blend((r.t-h.time)/max(.15,h.by-h.time));
   point.y=max(point.y,min(py+dt*18,h.base+(h.top-h.base)*k))
  }
 }
 if(!b.orbit&&!b.ally){
  const c=r.cam;
  // An assault convoy can stop or take a different street. A stale
  // endpoint used to send the quad past the pickup, then snap it back
  // with a one-frame reversal. Keep the operation curve on course.
  if(r.assault&&!b.direct&&!b.avoid&&b.expected&&f>.25){
   const path=b.expected,u=sat(f)*(path.length-1),i=min(path.length-2,floor(u)),k=u-i;
   const ex=path[i].x+(path[i+1].x-path[i].x)*k,ez=path[i].z+(path[i+1].z-path[i].z)*k;
   const range=hypot(px-c.x,pz-c.z);
   if(!b.closing&&(f>.68||range<24)&&hypot(ex-c.x,ez-c.z)>min(1.3,.15*range)&&
      py-c.y<=range*(b.returning?.577:planningSlope)&&!(b.checkAt>r.t)){
    b.checkAt=r.t+.12;
    if(clearSegment(b,c.x,c.y,c.z,world))b.closing={age:0,yaw:b.yaw,bearing:b.yaw,pitch:b.pitch,span:max(.01,min(.44,range/42))}
   }
   if(b.closing){
    const arc=b.closing,dist=hypot(range,c.y-py);
    arc.age+=dt;
    // Keep the initial turn side through the ±π seam, even when
    // the pickup crosses behind the visible actor.
    arc.bearing+=wrap(atan2(c.x-px,pz-c.z)-arc.bearing);
    const k=blend(arc.age/arc.span),turn=arc.bearing-arc.yaw;
    const yaw=arc.yaw+turn*k,pitch=arc.pitch+(atan2(c.y-py,range)-arc.pitch)*k;
    const step=19.5*dt;
    if(dist<=step){point.x=c.x;point.y=c.y;point.z=c.z;f=1}
    else{
     point.x=px+step*sin(yaw)*cos(pitch);point.y=py+step*sin(pitch);point.z=pz-step*cos(yaw)*cos(pitch);
     f=min(.99,f)
    }
   }
  }
  if(b.direct){
   const d=hypot(c.x-b.x,c.y-b.y,c.z-b.z),k=min(1,dt*19/(d||1));
   point.x=b.x+(c.x-b.x)*k;point.y=b.y+(c.y-b.y)*k;point.z=b.z+(c.z-b.z)*k;
   f=k===1?1:min(.99,f)
  }
  const h=hypot(point.x-c.x,point.z-c.z),dy=point.y-c.y;
  const slope=b.returning?.577:approachSlope,lead=b.returning?.55:planningSlope;
  // A second span may interrupt the approach before impact. Pull
  // sideways while gaining height, so the climb never becomes a dive.
  if(b.lift&&dy>h*lead&&f<1){
   const old=hypot(px-c.x,pz-c.z),separation=min(dy/lead,max(old+dt*11,h));
   const angle=atan2(px-c.x,c.z-pz);
   point.x=c.x+sin(angle)*separation;point.z=c.z-cos(angle)*separation
  }
  // Measure from the suspended eye, not the road horizon. After cover
  // keep the stricter 30° approach. A flyover under protection is exempt.
  if(f>=1&&(r.assault||b.returning||b.extended)){point.x=c.x;point.z=c.z;point.y=c.y}
  else point.y=min(point.y,c.y+hypot(point.x-c.x,point.z-c.z)*slope)
  const cap=dt*32,d=hypot(point.x-px,point.y-py,point.z-pz);
  if(d>cap){
   point.x=px+(point.x-px)*(cap/d);point.z=pz+(point.z-pz)*(cap/d);
   point.y=py+(point.y-py)*(cap/d);
   // On a bend the pickup may outrun the last sample. Finish the
   // remaining distance on the next ticks instead of snapping to it.
   if(f>=1){b.extended=true;b.limit=b.t+dt;f=b.t/b.limit}
   // A moving truck can put a speed-limited point back inside the cone.
   // In that case glide to the nearest point of its boundary instead.
   const run=hypot(point.x-c.x,point.z-c.z);
   if(point.y-c.y>run*slope){
    const R=hypot(px-c.x,pz-c.z),theta=R>1e-6?atan2(px-c.x,c.z-pz):b.a;
    let wide=max(.01,(R+slope*(py-c.y))/(1+slope*slope));
    // When the convoy brakes after cover the predicted endpoint can
    // be on the far side of the eye. Projection onto the same boundary
    // on every tick used to freeze the actor until the route changed.
    // Slide down that boundary within the remaining distance budget.
    if(r.assault){
     const gap=hypot(wide-R,wide*slope-(py-c.y));
     if(gap<cap)wide=max(0,wide-min(20*dt,Math.sqrt(cap*cap-gap*gap))/hypot(1,slope));
     if(wide===0)f=1
    }
    point.x=c.x+wide*sin(theta);point.z=c.z-wide*cos(theta);point.y=c.y+wide*slope
   }
  }
 }
 if(r.assault&&!checked){
  // The wide approach can hit an open window between keyframes.
  // Keep it outside roofed rooms until the final clear segment.
  const sky=!r.sheltered&&!b.direct&&!b.closing&&world.roof(b.x,b.z)<=b.y;
  if((b.avoid&&!b.orbit)||!clearSegment(b,point.x,point.y,point.z,world,sky)){
   b.closing=null;
   dodge(r,b,world,point,dt);f=min(f,.98)
  }
  if(f<1&&!r.sheltered&&b.t>=b.limit){b.extended=true;b.limit=b.t+dt}
  checked=true
 }
 const vx=point.x-px,vy=point.y-py,vz=point.z-pz;
 const turn=wrap(atan2(vx,-vz)-b.yaw);
 b.yaw+=turn;b.pitch=atan2(vy,hypot(vx,vz));
 b.speed=hypot(vx,vy,vz)/dt;
 // Same forward frame as Vitok. The body tilt is separate from the
 // direction of motion and the audio bearing to the viewer.
 const horizontal=b.speed*cos(b.pitch);
 b.dx=sin(b.yaw)*horizontal;b.dy=sin(b.pitch)*b.speed;b.dz=-cos(b.yaw)*horizontal;
 b.lean=b.pitch-G.DronFleet.lean;
 // Hold the body through an abrupt wall slide or a vertical climb.
 // The position, bearing and hit tests still follow the live actor.
 if(r.assault){
  const yaw=b.bodyYaw,tilt=b.bodyLean;
  b.bodyYaw=yaw+(horizontal>.4?max(-4.3*dt,min(4.3*dt,wrap(b.yaw-yaw))):0);
  b.bodyLean=tilt+max(-3.2*dt,min(3.2*dt,b.lean-tilt))
 }
 b.roll+=(max(-.63,min(.63,.48*turn/dt))-b.roll)*(1-exp(-dt*8.6));
 const dx=b.dx*dt,dy=b.dy*dt,dz=b.dz*dt;
 b.x=px+dx;b.y=py+dy;b.z=pz+dz;
 // Thin gantries, wires and the odd projecting eave can fall between keys.
 // Stop the actor at the obstruction, without crediting a player hit.
 const steps=checked?0:max(1,ceil(hypot(dx,dy,dz)/.105));
 for(let j=1;j<=steps;j++){
  const u=j/steps;
  if(world.hit(px+dx*u,py+dy*u,pz+dz*u)){
   const k=(j-1)/steps;
   b.x=px+dx*k;b.y=py+dy*k;b.z=pz+dz*k;b.scraped=true;b.hidden=true;
   return f
  }
 }
 b.a=atan2(b.x-r.cam.x,r.cam.z-b.z);
 b.visTime-=dt;
 if(b.visTime<=0||f>.94){
  b.hidden=obscured(r.cam,b,world);b.visTime=.048
 }
 r.threat=(.3+.7*f)*(b.hidden?.32:1);
 return f
}
function allyImpact(r,b){
 const c=b.ally;
 if(!c?.friendly||b.scraped||b.t<b.limit||!r.traffic.travelling||
    hypot(c.x-b.x,c.y+1.37-b.y,c.z-b.z)>3||!r.traffic.kill(c))return false;
 const {x,y,z,kind,yaw,edgeId}=c;
 r.wrecks.push({x,y,z,kind,yaw,edgeId,birth:r.total});
 r.pop={x,y:y+1,z,ground:y,dx:0,dz:0,high:false,scale:1,birth:r.total};
 return true
}
function down(r,b,world,audio,random=Math.random){
 // Sample exactly once per intercept, irrespective of pellet or eye count.
 if(random()<.5){
  r.pop={x:b.x,y:b.y,z:b.z,ground:world.floor(b.x,b.z),dx:0,dz:0,high:true,scale:1/1.5,birth:r.total};
  audio.play('blast');return true
 }
 audio.play('hit');
 r.falls.push({x:b.x,y:b.y,z:b.z,dx:b.dx||0,dy:b.dy||0,dz:b.dz||0,
  yaw:b.bodyYaw??b.yaw,lean:b.bodyLean??b.lean,roll:b.roll,time:0,at:r.total,twist:cos(b.phase)<0?-1:1});
 return false
}
function drift(r,dt,world){
 for(let i=r.falls.length-1;i>=0;i--){
  const b=r.falls[i],d=exp(-dt*1.28);
  b.time+=dt;b.dx*=d;b.dz*=d;b.dy=b.dy*d-11.6*dt;
  b.x+=b.dx*dt;b.z+=b.dz*dt;b.y+=b.dy*dt;
  b.lean+=dt*4.68;b.yaw+=dt*1.75;b.roll+=b.twist*dt*7.04;
  if(b.time>3.1||world.hit(b.x,b.y-.18,b.z))r.falls.splice(i,1)
 }
}
function draw(items,r,pool){
 const b=r.incoming;
 if(b)pool.drawQuad(items,{x:b.x,y:b.y,z:b.z,yaw:PI-(b.bodyYaw??b.yaw),lean:b.bodyLean??b.lean,roll:b.roll,beacon:true},r.total,scale);
 for(const q of r.falls){
  const coast=q.at+(1-exp(-q.time*8))*.125;
  pool.drawQuad(items,{x:q.x,y:q.y,z:q.z,yaw:PI-q.yaw,lean:q.lean,roll:q.roll},coast,scale)
 }
 const p=r.pop;
 r.cam.blast=null;
 if(p){
  const age=r.total-p.birth;
  if(age<2.8)r.cam.blast={...p,age,opacity:1-blend((age-1.54)/1.26)};
  else r.pop=null
 }
}
G.DronPursuit={start,advance,cover,draw,down,drift,obscured,sample,allyImpact}
})(globalThis);
