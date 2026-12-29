/* Simulation only. The same turn and axle state is shared by both VR eyes. */
(function(G){
'use strict';
const {min,max,abs,sin,cos,atan2,asin,atan,sqrt,PI}=Math;
const clip=(x,l,h)=>min(h,max(l,x));
const wrap=x=>x-2*PI*Math.round(x/(2*PI));
const bases=[3.09,2.8,2.42,4.52,4.16,4.4,4,4,0,4,4.3];
function tracks(kind){return kind===7||kind===9}
// Integrate the rate with a braking envelope. Clamp only the last fraction
// of a tick, so wrap-around and a low display rate cannot overshoot the mark.
function sweep(error,rate,h,limit,accel){
 if(h<=0||abs(error)<1e-8)return 0;
 const d=abs(error),sign=Math.sign(error),a=accel*h;
 const v=min(limit,sqrt(2*accel*d+.25*a*a)-.5*a);
 return sign*min(d,h*max(0,clip(v,sign*rate-a,sign*rate+a)))
}
function yaw(c,delta,h,limit=1.7){
 const accel=tracks(c.kind)?6.9:c.kind>=3?7.4:9.6;
 return wrap(c.yaw+sweep(delta,c.yawRate||0,h,limit,accel))
}
function wheels(c,h){
 const travel=c.wheelTravel||0,prev=c.axleOdometer;
 c.axleOdometer=travel;
 if(!(h>0)||h>.26||c.lastHeading==null){
  c.steer=0;c.yawRate=0;return
 }
 const diff=wrap(c.yaw-c.lastHeading);
 c.yawRate=diff/h;
 if(c.role)c.wheelTurn=(c.wheelTurn||0)+diff;
 if(tracks(c.kind)){c.steer=0;return}
 // Road curvature uses signed wheel travel, including during a backing arc.
 // Decay at a stop and steer through a gear change before rolling again.
 const dx=travel-(prev??travel),base=bases[c.kind]||3;
 const target=c.preSteer??(abs(dx)>h*.09?clip(atan(base*diff/dx),-.55,.55):0);
 const old=c.steer||0,rate=c.kind>=3?2.45:3.2;
 c.steer=old+clip((target-old)*(1-Math.exp(-h*12)),-rate*h,rate*h)
}
// Three tangent circular arcs. Reverse the middle one with opposite lock.
// The two forward displacements exactly cancel the backing displacement
// for any turn angle. No sideways snap when rejoining the opposite lane.
function shuffle(c,delta){
 const half=abs(delta)*.5,b=asin(.5*sin(half)),a=half-b;
 const radius=c.kind>=3?4.7:3.65,sign=Math.sign(delta);
 const parts=[];
 let x=c.x,z=c.z,heading=c.yaw;
 for(const arc of [a,2*b,a]){
  const gear=parts.length===1?-1:1;
  const r=gear*radius*sign;
  const end=heading+sign*arc;
  parts.push({x,z,heading,arc,sign,gear,r});
  x+=r*(cos(heading)-cos(end));z+=r*(sin(heading)-sin(end));
  heading=end
 }
 return parts
}
function pose(part,travel){
 const {x,z,heading,sign,r}=part,yaw=heading+sign*travel;
 return {x:x+r*(cos(heading)-cos(yaw)),z:z+r*(sin(heading)-sin(yaw)),yaw:wrap(yaw)}
}
G.DronSteering={wheels,sweep,yaw,tracks,shuffle,pose}
})(globalThis);
