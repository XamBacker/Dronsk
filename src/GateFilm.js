/* A road-level match cut. The same pavement and vehicle coordinate system
   are used for the last metres of the playable route and the exterior shot. */
(function(G){
'use strict';
const {min,max,sin,cos,hypot,atan2}=Math;
const sat=x=>max(0,min(1,x)),ease=x=>sat(x)**2*(3-2*sat(x));
function create(p,w,fleet,route,leg,view,roofKit=false){
 const end=leg?route.ids.length:0,i=leg?end-1:0,endpoint=route.points[end];
 const gate=p.gates.findIndex(([x,z])=>hypot(endpoint[0]-x,endpoint[1]-z)<.1);
 if(gate<0)return null;
 const node=p.nodesList[p.gids[gate]],q=node.a;
 const inside=node.e.find(e=>e.id===route.ids[i]),outside=node.e.find(e=>e.id!==route.ids[i]);
 if(!inside||!outside)return null;
 const A=p.nodesList[inside.to].a,B=p.nodesList[outside.to].a;
 const ix=(q[0]-A[0])/inside.w,iz=(q[1]-A[1])/inside.w;
 const bx=(B[0]-q[0])/outside.w-ix,bz=(B[1]-q[1])/outside.w-iz;
 // Signed centreline distance, positive towards the edge of town.
 function at(s){
  const k=s<=-3?0:s>=3?s:(s+3)**2/12;
  return {x:q[0]+ix*s+bx*k,z:q[1]+iz*s+bz*k}
 }
 function height(x,z,s){
  const one=id=>PickupExterior.surface(p,w,id,x,z);
  if(s<-.64)return one(inside.id);
  if(s>.64)return one(outside.id);
  return max(one(inside.id),one(outside.id))
 }
 // On unguarded roads stay on the last straight before the junction.
 // At the sixth checkpoint the barriers are offset towards the outer road.
 const near=-min(gate===5?1.6:gate<6?8.5:11,inside.w-4);
 const span=min(46,outside.w-3.8)-near;
 const dt=route.times[i+1]-route.times[i],bed=1.52;
 const offset=dt*max(0,-near+(leg?bed:-bed))/inside.w;
 const cutTime=leg?route.seconds-offset:offset;
 const duration=2.5+.026*span,dir=leg?1:-1;
 const origin=at(near),cam={...origin,showRoads:true,y:height(origin.x,origin.z,near)+.135,
  hour:view.hour,optic:view.optic||0,vr:!!view.vr,roll:0,grain:0,time:0};
 const model=PickupExterior.create(fleet),items=[],lights=[],pose={};
 const shot={cam,pose,items,lights,gate,leg,t:0,duration,cutTime,step};
 function step(delta){
  const t=shot.t=min(duration,shot.t+max(0,delta)),u=leg?t/duration:1-t/duration;
  const distance=span*u*(.48+.52*u),s=near+distance;
  const pt=at(s),tangent=sat((s+3)/6),yaw=atan2(dir*(ix+bx*tangent),-dir*(iz+bz*tangent));
  const sn=sin(yaw),cs=cos(yaw);
  function wheel(u,v){return height(pt.x+cs*u+sn*v,pt.z+sn*u-cs*v,s+dir*v)}
  const fl=wheel(-.81,1.628),fr=wheel(.81,1.628),rl=wheel(-.81,-1.67),rr=wheel(.81,-1.67);
  const front=(fl+fr)*.5,rear=(rl+rr)*.5;
  Object.assign(pose,pt,{yaw,y:rear+(front-rear)*1.67/3.298,
   pitch:atan2(front-rear,3.298),roll:atan2(fr+rr-fl-rl,3.24),
   travel:leg?distance:span-distance,speed:span*(.48+1.04*u)/duration});
  const look=max(7,distance),aim=at(near+look);
  cam.yaw=atan2(aim.x-cam.x,cam.z-aim.z);
  cam.pitch=atan2(height(aim.x,aim.z,near+look)+.69-cam.y,look);
  cam.fov=cam.vr?(view.fov||1.28):1.17-.52*ease((distance-4)/28);
  cam.time=t;
  items.length=lights.length=0;
  model.append(items,pose,roofKit);
  if(cam.hour<6||cam.hour>19){
   lights.push({x:pt.x+sn*3.4,y:pose.y+.62,z:pt.z-cs*3.4,power:.68})
  }
  for(const side of [-1,1])for(let n=0;n<4;n++){
   const k=1.82+n*.86+(pose.travel%.86);
   if(pose.travel<k||distance<4)continue;
   const rear=at(s-dir*k),u=side*(.81+.045*k);
   items.push({x:rear.x+cs*u,z:rear.z+sn*u,y:pose.y+.12+.04*k,plume:'dust',
    scale:.115+.065*k,alpha:.15*ease((distance-4)/5)*(1-(k-1.82)/3.45)})
  }
  shot.cover=max(1-ease(distance/.85),1-ease((duration-(leg?t:duration-t))/.24));
  return t>=duration
 }
 step(0);return shot
}
G.GateFilm={create};
})(globalThis);
