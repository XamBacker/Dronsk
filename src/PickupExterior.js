/* Close-up pickup for the checkpoint camera. All vertices use the same metre
   scale and local -Z nose as DronFleet. The traffic model remains untouched. */
(function(G){
'use strict';
const {cos,sin,PI,abs,hypot}=Math;
const sides=[-1,1],axles=[-1.628,1.67],rideHeight=.445,tyre=.442;
const diff=(a,b)=>a.map((u,i)=>u-b[i]);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const normal=v=>{const n=hypot(...v)||1;return v.map(t=>t/n)};
const point=(p,a,t,b,r)=>p.map((u,i)=>u+a[i]*t+b[i]*r);
const metal=0x5c5b51, iron=0x42443e, rust=0x805a40, dark=0x292a27, rubber=0x242421;
const cache=new WeakMap();
function bake(fleet){
 // Extract existing cabin, detailed lights, open bed, mudguards and rims.
 // The generic solid belly pan and the two square axle bars obscure the
 // prop shaft at road level. Replace them only in this close-up copy.
 const source=[];
 fleet.draw(source,{kind:0,friendly:true,x:0,y:0,z:0,yaw:0},1,0);
 const body=[],shadow=[];
 const src=source[0].mesh;
 for(let j=0;j<src.length;j+=18){
  const y=Math.min(src[j+1],src[j+7],src[j+13]);
  if(abs(y-.32)<.0001||abs(y-.518)<.0001&&abs(abs(src[j])-.84539)<.001||
     abs(y-.37)<.0001||abs(y-.52)<.0001&&abs(abs(src[j])-.8715)<.001)continue;
  const shade=y<.09,arr=shade?shadow:body;
  for(let k=j;k<j+18;k+=6){
   const [x,h,z,r,g,b]=src.subarray(k,k+6);
   const glass=h>1.18&&h<1.78&&z> -1.44&&z<.45&&b>=g*.95&&g>r;
   const f=glass?.68:1;
   arr.push(x,shade?h*.40:h,z,r*f,g*f,b*f)
  }
 }
 let out=body;
 function tri(a,b,c,color,shade=1){
  const k=normal(cross(diff(b,a),diff(c,a)));
  const f=(.69+.22*abs(k[1])+.11*abs(k[2])-.15*k[0]*k[1])*shade;
  const r=f*(color>>16),g=f*(color>>8&255),d=f*(color&255);
  for(const p of [a,b,c])out.push(...p,r,g,d)
 }
 function quad(a,b,c,d,color,f){tri(a,b,c,color,f);tri(a,c,d,color,f)}
 function box(x,y,z,w,h,d,col){
  const a=[[-1,-1],[1,-1],[1,1],[-1,1]];
  const ring=s=>a.map(([i,j])=>[x+i*w/2,y+s*h/2,z+j*d/2]);
  const l=ring(-1),u=ring(1);
  quad(...l,col);quad(...u,col);
  for(let i=0;i<4;i++){const j=(i+1)%4;quad(l[i],u[i],u[j],l[j],col)}
 }
 function tube(a,b,r,col,n=8,r2=r,caps=false){
  const t=normal(diff(b,a)),u=normal(cross(t,abs(t[1])>.85?[0,0,1]:[0,1,0])),v=cross(t,u);
  const mark=(p,i,r)=>point(p,u,r*cos(2*PI*i/n),v,r*sin(2*PI*i/n));
  for(let i=0;i<n;i++){
   const A=mark(a,i,r),B=mark(a,i+1,r),C=mark(b,i+1,r2),D=mark(b,i,r2);
   quad(A,B,C,D,col,.93+.16*cos((i+.5)*2*PI/n));
   if(caps){tri(A,B,a,col);tri(C,D,b,col)}
  }
 }
 const pipe=(q,r,c,n)=>{for(let i=1;i<q.length;i++)tube(q[i-1],q[i],r,c,n)};
 const along=(x,y,z,w,r,c,n=8)=>tube([x,y,z-w/2],[x,y,z+w/2],r,c,n,r,true);
 // Stepped floor, two boxed longitudinal rails and pressed crossmembers.
 box(0,.558,0,1.65,.075,4.92,0x353934);
 for(let i=-5;i<=5;i++)box(i*.122,.514,.3,.042,.022,2.4,i%2?iron:dark);
 for(const side of sides){
  const u=side*.51;
  box(u,.45,0,.112,.156,4.92,iron);
  box(u,.376,0,.123,.022,4.85,metal);
  for(let j=-5;j<=5;j++){
   const z=j*.433;
   box(u,.36,z,.052,.013,.046,j%3?rust:0x9a8b70);
   box(u-.036*side,.36,z-.082,.012,.008,.163,0x574737)
  }
  for(const x of [.63,.687,.742])box(side*x,.491,0,.024,.054,2.18,0x48463d);
 }
 for(const z of [-2.26,-1.03,-.52,.38,1.08,2.29]){
  box(0,.456,z,1.446,.068,.098,0x393834);
  box(0,.416,z,1.224,.022,.114,metal)
 }
 // Radiator guard, sump ribs, rear live axle and differential bell.
 box(0,.375,-2.05,.78,.062,.61,0x656055);
 for(let i=-4;i<=4;i++)box(i*.079,.338,-2.06,.027,.014,.366,0x393a34);
 for(const s of sides)for(const z of [-2.30,-1.80])box(s*.333,.334,z,.031,.019,.032,0x9c8b74);
 for(const z of axles){
  tube([-.801,rideHeight,z],[.801,rideHeight,z],.068,iron,10);
  for(const s of sides){
   tube([s*.595,.445,z],[s*.707,.445,z],.112,dark,10,.16,true);
   tube([s*.62,.445,z],[s*.63,.445,z],.148,metal,12,.148,true);
   tube([s*.474,.445,z],[s*.515,.445,z],.092,rust,8);
   box(s*.487,.373,z,.118,.053,.155,0x504d43);
   for(const k of sides){
    tube([s*.487,.505,z+k*.077],[s*.487,.326,z+k*.077],.015,0x8c816b,6);
    tube([s*.377,.375,z],[s*.632,.545,z+k*.271],.028,dark,6)
   }
   tube([s*.562,.352,z],[s*.626,.454,z+.148],.04,rust,7);
   tube([s*.626,.454,z+.148],[s*.715,.612,z+.35],.027,0x96917d,7);
  }
  tube([0,.447,z-.218],[0,.447,z-.046],.068,0x625e52,12,.15);
  tube([0,.447,z-.046],[0,.447,z+.062],.15,iron,12);
  tube([0,.447,z+.062],[0,.447,z+.096],.159,metal,12);
  tube([0,.447,z+.096],[0,.447,z+.152],.145,dark,12,.081,true);
  for(let i=0;i<10;i++){
   const a=2*PI*i/10;
   box(.142*sin(a),.447+.142*cos(a),z+.098,.015,.015,.021,0xb19c79)
  }
 }
 // Rear leaf packs curve up towards the two hangers.
 for(const s of sides){
  for(const sign of sides)for(let k=0;k<3;k++){
   const uv=t=>[s*.566,.345+k*.022+.149*t*t,1.67+sign*t*.619];
   pipe([uv(0),uv(.35),uv(.67),uv(1-k*.13)],.021,k===0?metal:iron,5)
  }
  for(const sign of sides)box(s*.566,.435,1.67+sign*.596,.082,.14,.071,0x6d5f52)
 }
 // Gearbox flanges and spinning prop shaft. A subtle longitudinal stripe
 // provides a rotation cue even when the centre line is directly overhead.
 along(0,.425,-1.104,.62,.126,iron,10);
 for(let i=0;i<6;i++)along(0,.425,-1.4+i*.102,.019,.134,metal,12);
 tube([0,.425,-.795],[0,.422,-.47],.119,metal,9,.067);
 for(const z of [-.448,.653,1.406])along(0,.422,z,.079,.081,0x594d3e);
 // Fuel tank with retaining bands and the offset exhaust / silencer.
 box(-.321,.439,.163,.298,.188,1.201,0x4a4b41);
 for(const z of [-.29,.62])box(-.32,.428,z,.31,.191,.058,0x827761);
 pipe([[.23,.465,-1.529],[.32,.372,-1.086],[.32,.372,.97],
       [.33,.438,1.28],[.343,.532,1.727],[.45,.363,2.15],[.611,.341,2.536]],.031,0x937961,9);
 along(.321,.388,.429,.73,.081,0x918576,10);
 for(const z of [.074,.78])along(.321,.388,z,.021,.089,0x53463c,10);
 for(const z of [-1.017,-.498,.922])along(.32,.372,z,.024,.045,rust);
 tube([.598,.343,2.506],[.644,.335,2.63],.044,metal,10,.054,true);
 tube([.644,.335,2.63],[.645,.335,2.633],.041,0x141512,10,.041,true);
 const shaft=[];out=shaft;
 along(0,0,.48,1.935,.046,0x5c5b51,10);
 box(.044,0,.48,.005,.009,1.91,0x968363);
 for(const z of [-.398,1.376])box(0,0,z,.113,.077,.038,0x786952);
 // Retain original rims and tyre sidewalls, with three rows of raised
 // alternating blocks across each tread and an inner brake hub.
 const wheels=source.slice(1).map(w=>{
  out=Array.from(w.mesh);
  const s=Math.sign(w.mesh[0]),step=2*PI/24;
  tube([s*.608,0,0],[s*.673,0,0],.168,iron,12,.203,true);
  tube([s*.652,0,0],[s*.675,0,0],.26,0x393a34,14,.30,true);
  for(let i=0;i<24;i++)for(let lane=0;lane<3;lane++){
   const a=step*(i+(lane===1?.4:0)),b=a+step*.74;
   const x=.678+lane*.09;
   const mark=(u,k,r)=>[s*(x+.082*u),cos(k+u*(lane===1?-.036:.043))*r,sin(k+u*(lane===1?-.036:.043))*r];
   const band=r=>[mark(0,a,r),mark(1,a,r),mark(1,b,r),mark(0,b,r)];
   const top=band(tyre),inner=band(.402);
   quad(...top,(i+lane)%5?0x49453a:0x585043);
   for(let j=0;j<4;j++){const k=(j+1)%4;quad(top[j],top[k],inner[k],inner[j],j%2?0x322f2a:rubber)}
  }
  return {mesh:new Float32Array(out),z:w.z}
 });
 return {body:new Float32Array(body),shadow:new Float32Array(shadow),shaft:new Float32Array(shaft),wheels}
}
function create(fleet){
 if(cache.has(fleet))return cache.get(fleet);
 const model=bake(fleet);
 let equipped;
 function append(items,pose,roofKit=false){
  const {x,y,z,yaw=0,pitch=0,roll=0,travel=0}=pose;
  const a=cos(yaw),b=sin(yaw),h=cos(pitch),k=-sin(pitch),c=cos(roll),s=sin(roll);
  const B=[a*c+b*k*s,h*s,b*c-a*k*s,b*k*c-a*s,h*c,-b*s-a*k*c,-b*h,k,a*h];
  const push=(mesh,v,d,matrix,hot=1)=>items.push({mesh,x:x+B[3]*v+B[6]*d,y:y+B[4]*v+B[7]*d,z:z+B[5]*v+B[8]*d,matrix,hot});
  if(roofKit&&!equipped){
   const kit=fleet.fixture({kind:0,jam:true});
   equipped=new Float32Array(model.body.length+kit.length);
   equipped.set(model.body);equipped.set(kit,model.body.length)
  }
  push(model.shadow,0,0,B,0);push(roofKit?equipped:model.body,0,0,B);
  // Compose in the chassis frame, so banking never displaces a hub.
  const phi=-travel/tyre,C=cos(phi),S=sin(phi);
  const W=B.slice(),A=B.slice(),U=cos(phi*3.4),V=sin(phi*3.4);
  for(let i=0;i<3;i++){
   W[3+i]=B[3+i]*C+B[6+i]*S;W[6+i]=-B[3+i]*S+B[6+i]*C;
   A[i]=B[i]*U+B[3+i]*V;A[3+i]=-B[i]*V+B[3+i]*U
  }
  for(const wheel of model.wheels)push(wheel.mesh,rideHeight,wheel.z,W);
  push(model.shaft,.422,0,A)
 }
 const player={append};cache.set(fleet,player);return player
}
// A low camera can see the difference between the terrain sampler and a
// 7 m road triangle. Each pavement face splits on the A-C diagonal.
// A junction may split the approach inside the shot. Include the next
// stretch of the same road, leaving crossing lanes out of the wheel track.
const decks=new WeakMap();
function approaches(p){
 const roads=new Map();
 for(const gate of p.gids)for(const e of p.nodesList[gate].e){
  if(roads.has(e.id))continue;
  const path=[e.id];
  if(e.w<14){
   const q=p.nodesList[e.to].a,A=p.nodesList[gate].a;
   for(const next of p.nodesList[e.to].e){
    if(next.i!==e.i||next.id===e.id)continue;
    const B=p.nodesList[next.to].a;
    if((q[0]-A[0])*(B[0]-q[0])+(q[1]-A[1])*(B[1]-q[1])>.9*e.w*next.w)path.push(next.id)
   }
  }
  roads.set(e.id,{path,faces:new Map()})
 }
 for(const {path} of roads.values())for(const id of path){
  if(!roads.has(id))roads.set(id,{path:[id],faces:new Map()})
 }
 decks.set(p,roads);
 return roads
}
function record(p,id,a,b,c,d){
 if(!p.gids||!p.edges[id])return;
 const roads=decks.get(p)||approaches(p),strips=roads.get(id)?.faces;
 if(!strips)return;
 const dx=b[0]-a[0],dz=b[2]-a[2],ux=d[0]-a[0],uz=d[2]-a[2];
 // Rebuilding a WebGL context replaces the same face without appending it.
 const length=dx*dx+dz*dz,width=ux*ux+uz*uz;
 if(length>1e-8&&width>1e-8)strips.set(a[0]+','+a[2],{
  x:a[0],z:a[2],h:a[1],dx:dx/length,dz:dz/length,ux:ux/width,uz:uz/width,
  ab:b[1]-a[1],bc:c[1]-b[1],ad:d[1]-a[1],dc:c[1]-d[1]})
}
function surface(p,w,id,x,z){
 const roads=decks.get(p),path=roads?.get(id)?.path;
 let surface=-Infinity;
 if(path)for(const section of path)for(const f of roads.get(section).faces.values()){
  const dx=x-f.x,dz=z-f.z,t=dx*f.dx+dz*f.dz,u=dx*f.ux+dz*f.uz;
  if(t<-.00001||t>1.00001||u<-.00001||u>1.00001)continue;
  // Adjacent strips overlap at their common end. The higher face is visible.
  surface=Math.max(surface,f.h+(t>=u?f.ab*t+f.bc*u:f.dc*t+f.ad*u))
 }
 return surface===-Infinity?w.road(x,z,id)+.018:surface
}
G.PickupExterior={create,record,surface};
})(globalThis);
