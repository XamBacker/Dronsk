'use strict';
// Inspect actual rail faces and pipe sections, plus physical clearance on both roads.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./DronWorld');
let net;
const impl=VitokGrid.build,faces=[],palette=new Set(['#948f86','#918e85','#8d8981','#97938b']);
VitokGrid.build=(city,m,c)=>impl(city,m,{...c,inspect:r=>{net=r.world}});
const w=DronWorld.build(p,{tri(){},box(){},original(){},quad(a,b,c,d,k){
 if(palette.has(k)&&Math.abs(Math.hypot(a[0]-b[0],a[2]-b[2])-.128)<1e-6)faces.push([a,b,c,d])
}});
VitokGrid.build=impl;
const [north,south]=p.cross.map(i=>p.rails[i]),origin=Geo.project(p.span,...p.rail);
const axis=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const yaw=axis(...p.rail),along=([x,z])=>(x-origin[0])*Math.cos(yaw)+(z-origin[1])*Math.sin(yaw);
const road=p.raw.find(e=>e.i===0&&Geo.dist(north,Geo.project(north,e.a,e.b))<.2);
const alpha=axis(road.a,road.b),cs=Math.cos(alpha),sn=Math.sin(alpha);
const pos=(u,v=0)=>[north[0]+u*cs-v*sn,north[1]+u*sn+v*cs];
function checkRun(a,b){
 const bars=faces.flat().map(([x,y,z])=>[along([x,z]),y]).filter(([t])=>t>=a-1e-6&&t<=b+1e-6);
 const heights=bars.map(q=>q[1]),ts=bars.map(q=>q[0]);
 assert(bars.length>(b-a<16?20:100)&&Math.max(...ts)-Math.min(...ts)>b-a-6,'Missing rail faces');
 assert(Math.max(...heights)-Math.min(...heights)<1e-5,'Uneven rail heads');
 return heights[0]
}
const northRail=checkRun(along(north)-7,along(north)+7);
const stationRail=checkRun(along(north)+27,along(north)+72);
assert(Math.abs(northRail-stationRail-1.65)<1e-5);
const local=faces.flat().map(([x,y,z])=>[along([x,z])-along(north),y])
 .filter(([t])=>t>=-43.001&&t<=26.001).sort((a,b)=>a[0]-b[0]);
for(let i=1;i<local.length;i++){
 const [a,y]=local[i-1],[b,z]=local[i];
 assert(Math.abs(z-y)<=.1*(b-a)+1e-5,'Jump on the north rail approach '+[a,b,y,z])
}
const southRail=checkRun(-53,-24);
const start=along(south)-30;
const profile=faces.flat().map(([x,y,z])=>[along([x,z]),y])
 .filter(([t])=>t>=start-.001&&t<=-23+.001).sort((a,b)=>a[0]-b[0]);
assert(profile.length>200);
let grade=0;
for(let i=1;i<profile.length;i++){
 const [a,y]=profile[i-1],[b,z]=profile[i];
 assert(z>=y-1e-5&&z-y<=(b-a)*.133+1e-5,'Jump on the station approach '+[a,b,y,z]);
 if(b-a>.001)grade=Math.max(grade,(z-y)/(b-a))
}
assert(grade>.1&&Math.abs(profile[0][1]-stationRail)<1e-5);
function trackAt(t){
 if(t>=profile.at(-1)[0]){assert(t-profile.at(-1)[0]<.09);return southRail}
 const i=profile.findIndex(p=>p[0]>=t-1e-6);
 assert(i>0,[i,t,profile[0],profile.at(-1)].join(' '));
 const [a,y]=profile[i-1],[b,z]=profile[i];
 return y+(t-a)*(z-y)/(b-a)
}
assert(southRail>northRail&&southRail-w.floor(...south)>6);
const pipes=net.pipes.filter(r=>r.branch===1&&r.kind==='heat');
assert.equal(pipes.length,2);
for(const line of pipes){
 const bank=line.pieces[2].map(q=>[along([q.x,q.z]),q.y]).filter(q=>q[0]<-22.99);
 assert(bank.length>=16&&bank[0][0]>-23.1&&bank.at(-1)[0]<-94.95);
 for(const [t,h] of bank)assert(Math.abs(trackAt(t)+.11-h)<.033,'Pipe step at '+[t,h,trackAt(t)]);
 const taps=line.sections.flatMap(s=>s.points).filter(q=>Geo.dist([q.x,q.z],north)<20);
 const span=taps.map(q=>(q.z-north[1])*cs-(q.x-north[0])*sn);
 assert(Math.min(...span)<-6&&Math.max(...span)>6&&taps.every(q=>q.y===taps[0].y));
 assert(taps[0].y-w.road(...north,10)>6)
}
let steepest=0,probes=0;
for(const sign of [-1,1]){
 let y=w.road(...north,10);
 for(let d=.25;d<=(sign<0?62:80);d+=.25){
  const u=d*sign,q=pos(u),z=w.road(...q,10);
  assert(z>=y-.0001&&z-y<.025,'Unsmoothed ramp at '+u);
  steepest=Math.max(steepest,(z-y)*4);
  y=z;
  if(d>12)continue;
  for(let v=-3;v<=3;v+=.5){
   const [x,t]=pos(u,v);
   assert.equal(w.lakeDepth(x,t),0);
   for(let h=.3;h<=4.85;h+=.1){
    assert(!w.hit(x,w.road(x,t,10)+h,t),'Obstruction at '+[u,v,h]);
    probes++
   }
  }
 }
 assert(y-w.road(...north,10)>3.2)
}
// The highway and turning lanes share a single, gently graded surface.
// Sample both kerbs and the two wheel tracks through the side-road bends.
let laneGrade=0;
for(const id of [7,8,9,10,11,12,13,154,155,158,159,160,242,243,268,269,482,485,486]){
 const e=p.edges[id],dx=(e.b[0]-e.a[0])/e.w,dz=(e.b[1]-e.a[1])/e.w;
 const half=[4.5,3.3,2.3,1.9][e.i];
 for(const v of [-half,-1,0,1,half]){
  const n=Math.ceil(e.w*4);let last;
  for(let i=0;i<=n;i++){
   const x=e.a[0]+dx*e.w*i/n-dz*v,z=e.a[1]+dz*e.w*i/n+dx*v;
   const h=w.road(x,z,id);
   if(i)laneGrade=Math.max(laneGrade,Math.abs(h-last)*n/e.w);
   assert.equal(w.lakeDepth(x,z),0);
   last=h
  }
 }
}
assert(laneGrade<.1,'Abrupt approach to the railway cutting '+laneGrade);
// Sample the cuttings under the station and goods line in both directions.
// Include shoulders and the narrowest passages under the girders.
const e=p.edges[72],spur=Geo.intersect([e.a,e.b],p.spurs[1].slice(4,6));
let roadGrade=0;
for(const [q,theta,id] of [[south,axis(p.edges[102].a,p.edges[102].b),102],[spur,axis(e.a,e.b),72]]){
 const c=Math.cos(theta),s=Math.sin(theta);
 assert(w.road(...q,id)<-.85&&w.roof(...q)>5);
 for(let v=-2.75;v<=2.75;v+=.25){
  for(const sign of [-1,1]){
   let h=w.road(q[0]-s*v,q[1]+c*v,id);
   for(let j=1;j<=176;j++){
    const u=j*.25*sign,off=v+(id===102?Math.max(0,u-15.65)*.19048:0);
    const x=q[0]+c*u-s*off,z=q[1]+s*u+c*off,y=w.road(x,z,id);
    roadGrade=Math.max(roadGrade,Math.abs(y-h)*4);
    assert(Math.abs(y-h)<.0375,'Road grade '+[id,u,v,h,y]);
    assert(!w.lakeDepth(x,z),'Wet tunnel at '+[x,z]);
    if(j<=50)for(let dy=.25;dy<=4.85;dy+=.1){
     assert(!w.hit(x,y+dy,z),'Low beam at '+[id,u,v,dy]);probes++
    }
    h=y
   }
   assert(h-w.road(...q,id)>2.25)
  }
 }
}
console.log({northRail,southRail,grade,roadGrade,invert:w.road(...north,10),steepest,laneGrade,probes});
