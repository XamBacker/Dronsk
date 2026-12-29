/* Travelling grit. Particles live in a small world-oriented volume around
   the pickup. Head rotations only change the projection, never the drift. */
(function(G){
'use strict';
const {sin,cos,min,max,hypot,tan,imul,PI}=Math;
const paint=[
 ['#e1cf9e','#bcab8c','#ab9f83','#fff0c7','#c1ab60','#958455','#88753f','#5b552f','#775335','#8a6734'],
 ['#699a65','#6e9456','#74af5b','#9fde85','#75a854','#579b51','#407943','#19321e','#315024','#416734'],
 ['#8a806e','#aba69b','#988951','#8f846e','#766855','#655450','#413e30','#373127','#56402f','#55422f']
];
function spawn(o,r,index,fill){
 // A reproducible seed independent of the encounter and traffic generators.
 let seed=imul(index+33,0x73207b35)^imul((o.generation=(o.generation||0)+1),0x51e57ad3);
 function roll(){
  seed=(imul(1664525,seed)+1013904223)>>>0;
  let x=imul(seed^(seed>>>16),0x7feb352d);x=imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296
 }
 const car=r.car,s=sin(car.yaw),c=cos(car.yaw);
 const z=fill?roll()*20-7:11+4*roll();
 const x=(roll()-.5)*8.9,y=(roll()-.44)*4.3;
 o.x=c*x+s*z;o.y=y;o.z=s*x-c*z;
 o.kind=index%12===0?2:(index%6===1?1:0);
 o.p=(o.kind?o.kind===1?4:6:0)+Math.floor(roll()*(o.kind===1?2:4));
 o.size=(.7+.6*roll())*[.0095,.078,.054][o.kind];
 o.phase=roll()*PI*2;o.spin=roll()*13-5;
 o.wind=.6+1.6*roll();o.rate=.46+.64*roll()
}
function step(r,dt){
 const a=r.cam;
 if(!r.wind||r.wind.route!==r.route){
  const pool=Array.from({length:94},(_,i)=>{const o={};spawn(o,r,i,true);return o});
  r.wind={pool,x:a.x,y:a.y,z:a.z,route:r.route}
 }
 const w=r.wind,dx=a.x-w.x,dy=a.y-w.y,dz=a.z-w.z;
 w.x=a.x;w.y=a.y;w.z=a.z;
 const car=r.car,s=sin(car.yaw),c=cos(car.yaw);
 const budget=a.vr?67:w.pool.length;
 for(let i=0;i<budget;i++){
  const o=w.pool[i],flutter=o.kind?sin(r.t*o.spin+o.phase)*.72:0;
  o.x+=dt*(.31+flutter-s*o.wind)-dx;o.z+=dt*(.1+flutter*.4+c*o.wind)-dz;
  o.y+=dt*(flutter*.67-o.rate*(o.kind?.35:.08))-dy;
  const along=o.x*s-o.z*c,side=o.x*c+o.z*s;
  if(along< -8||along>16||Math.abs(side)>7.8||o.y< -2.35||o.y>4.5)spawn(o,r,i,false)
 }
}
function draw(g,r,w,h,eye){
 if(!r.wind||r.speed<6)return;
 const a=r.cam,c=r.car,cs=cos(a.yaw),sn=sin(a.yaw),ct=cos(a.pitch),st=sin(a.pitch);
 const co=cos(a.roll||0),si=sin(a.roll||0),f=h/(2*tan(.5*a.fov)),clip=min(1,r.speed/42);
 const vx=sin(c.yaw),vz=-cos(c.yaw),xv=vx*cs+vz*sn,zv=vx*sn-vz*cs;
 const color=paint[a.optic===1?1:a.hour<5||a.hour>21?2:0];
 const pool=r.wind.pool,budget=a.vr?67:pool.length;
 g.save();
 for(let i=0;i<budget;i++){
  const o=pool[i],X=o.x*cs+o.z*sn,Z=o.x*sn-o.z*cs,depth=Z*ct+o.y*st;
  if(depth<.74||depth>=12)continue;
  const Y=o.y*ct-Z*st,k=f/depth,u=(X*co-Y*si-eye*.064)*k,v=-(Y*co+X*si)*k;
  if(u< -w*.54||u>w*.54||v< -h*.54||v>h*.55)continue;
  const x=w*.5+u,y=h*.5+v;
  const r0=max(.64,min(o.kind?13:2.1,o.size*k)),angle=o.phase+r.t*o.spin;
  const a0=(o.kind?.72:.38)*clip*min(1,(12-depth)*.3,(depth-.74)*1.1);
  if(a0<=.01)continue;
  g.globalAlpha=a0;g.fillStyle=color[o.p];
  if(o.kind){
   const b=cos(angle)*r0,t=sin(angle)*r0,q=o.kind===1?.085:.48*cos(o.phase+r.t*7);
   g.beginPath();g.moveTo(x-b,y-t);g.lineTo(x+t*q,y-b*q);
   g.lineTo(x+b,y+t);g.lineTo(x-t*q*.8,y+b*q*.8);g.closePath();g.fill();
   if(o.kind===2){
    g.fillStyle=color[4];g.globalAlpha=a0*.38;
    g.beginPath();g.moveTo(x-b,y-t);g.lineTo(x+t*q,y-b*q);g.lineTo(x+b,y+t);g.fill()
   }
  }else{
   const blur=min(.18,carSpeed(c)*.009)*k;
   const ex=blur*(xv*co+zv*st*si-u/f*zv*ct),ey=blur*(zv*st*co-xv*si-v/f*zv*ct);
   const length=hypot(ex,ey),limit=length>9?9/length:1;
   g.fillRect(x,y,r0*1.25,r0*1.25);
   if(length>1.3){g.globalAlpha=a0*.49;g.strokeStyle=color[o.p];g.lineWidth=r0;g.beginPath();g.moveTo(x,y);g.lineTo(x+ex*limit,y+ey*limit);g.stroke()}
  }
 }
 g.restore()
}
const carSpeed=c=>c.speed||0;
G.DronWind={step,draw}
})(globalThis);
