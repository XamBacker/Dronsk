/* Off-map miniatures for the observer shot. Both volleys use the film clock,
   so a paused or repeated frame is identical, including the two VR views. */
(function(G){
'use strict';
const {sin,cos,min,max,PI,exp}=Math;
const times=[.52,.82,1.12,1.42,1.72],indices=[1,0,2,1,0],split=[3.31,3.05,3.73],gap=2.35;
const first=times.map((time,i)=>({time,gun:indices[i]}));
const both=first.concat(first.map(({time,gun})=>({time:time+gap,gun:2-gun})));
const cues=lost=>lost?first:both;
const fade=t=>min(1,max(0,t));
// Pre-shaded flat triangles in the renderer's local -Z forward convention.
function model(){
 const v=[];
 function tri(a,b,c,rgb,k=1){
  for(const p of [a,b,c])v.push(...p,(rgb>>16)*k,(rgb>>8&255)*k,(rgb&255)*k)
 }
 function quad(a,b,c,d,rgb,k){tri(a,b,c,rgb,k);tri(a,c,d,rgb,k)}
 function box(x,y,z,w,h,d,rgb,angle=0){
  const c=cos(angle),s=sin(angle);
  const corners=[-1,1].map(H=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([X,Z])=>
   [x+(X*w*c-Z*d*s)/2,y+H*h/2,z+(X*w*s+Z*d*c)/2]));
  const [lo,hi]=corners;
  quad(...hi,rgb);
  for(let i=0;i<4;i++){const j=(i+1)%4;quad(lo[i],lo[j],hi[j],hi[i],rgb,[.88,.64,.78,.95][i])}
 }
 function wheel(x,r,w,rgb){
  const ring=s=>Array.from({length:10},(_,i)=>[x+w*s/2,.83+r*cos(i*PI*.2),r*sin(i*PI*.2)]);
  const a=ring(-1),b=ring(1);
  for(let i=0;i<a.length;i++){
   const j=(i+1)%10;
   quad(a[i],a[j],b[j],b[i],rgb,.81+.18*cos((i+.5)*PI*.2));
   for(const side of [a,b])tri([side[i][0],.83,0],side[i],side[j],rgb,.68)
  }
 }
 return {box,wheel,tri,quad,mesh:()=>new Float32Array(v)}
}
function models(){
 const body=model(),tube=model(),pad=model(),supply=model();
 const green=0x5d624b,edge=0x818366,dark=0x363b34;
 body.box(0,.82,0,3.4,.51,1.12,dark);
 body.box(0,1.23,.27,2.24,.7,2.26,green);
 body.box(0,1.65,.45,1.34,.4,1.93,0x73765a);
 for(const side of [-1,1]){
  body.wheel(side*1.72,.86,.54,0x252722);
  body.wheel(side*2,.43,.14,green);
  body.box(side*1.47,.54,2.55,.46,.54,4.96,green,-side*.41);
  body.box(side*2.39,.32,4.73,.98,.44,.77,dark,-side*.41);
  body.box(side*1.14,1.6,-.71,1.41,1.24,.52,edge,side*.35);
  body.box(side*.64,1.87,.52,.33,.62,1.54,dark);
  tube.box(side*.35,.04,-1.23,.18,.19,2.88,edge);
  supply.box(side*.53,.36,-.14,.91,.72,1.95,side>0?0x72734e:0x706048);
  for(const z of [-.79,.58])supply.box(side*.53,.75,z,.95,.09,.11,dark)
 }
 tube.box(0,0,.4,.79,.69,2.36,green);
 tube.box(0,.06,-1.83,.56,.52,2.33,0x484e3c);
 tube.box(0,.06,-4.26,.34,.36,3.93,0x41493d);
 tube.box(0,.06,-6.47,.54,.52,.83,0x252925);
 tube.box(0,.06,-6.36,.58,.55,.13,edge);
 // The axle and two struts have short, baked contact shadows.
 for(const s of [-1,1])pad.box(1.45*s+.56,.082,2.49,.62,.03,4.98,0x403829,-s*.41);
 pad.box(.5,.086,.2,4.2,.04,1.65,0x39362b);
 // The mobile software renderer does not apply the GPU's soot shader.
 const shell=body.mesh(),barrel=tube.mesh();
 const char=m=>m.map((v,i)=>i%6<3?v:13+v*.27);
 return {body:shell,tube:barrel,burnt:char(shell),bent:char(barrel),pad:pad.mesh(),supply:supply.mesh(),net:netting()}
}
// A few worn spots and paired tracks follow the actual terrain instead of
// hovering over a slope. Static geometry is generated once per film.
function ground(guns,world,site){
 const m=model();
 for(const [i,g] of guns.entries()){
  const xz=(u,v,h)=>{
   const x=g.x-g.dz*u-g.dx*v,z=g.z+g.dx*u-g.dz*v;
   return [x-site.x,world.floor(x,z)+h,z-site.z]
  };
  surround(m,xz);
  const n=19,p=j=>xz(cos(j*PI*2/n)*(5.7+sin(j*3.1+i)),sin(j*PI*2/n)*(6+cos(j*5.2+i))+.8,.048);
  for(let j=0;j<n;j++)
   m.tri(xz(0,0,.048),p(j),p((j+1)%n),0x6a5942,.93+.06*sin(j*2.7));
  for(const s of [-1,1]){
   const track=(j,offset)=>xz(s*1.53+.058*(1-i*.97)*j*j+sin(i+5+j*.66)*.12+offset,1+j*2.5,.087);
   for(let j=0;j<12;j++){
    if((j+3*i+s)%10===8)continue;
    const r=.27-.013*j+.027*sin(j*3.1+i);
    m.quad(track(j,-r),track(j,r),track(j+1,r),track(j+1,-r),0x655642,.98+.03*j+.06*cos(i+3*j))
   }
  }
 }
 const leaves=grove(m,guns,site,world);
 return [{mesh:m.mesh(),x:site.x,y:0,z:site.z},leaves]
}
// A rough earthen U bank surrounds each position. The local negative Z
// axis is the muzzle. Both banks and the tree rows follow ground level.
function surround(m,xz){
 const bank=[[-6,6],[-6,3],[-6,0],[-5.7,-3.3],[-4.45,-4.95],[-2.2,-5.7],[.3,-5.8],[3.1,-5.7],[5.3,-4.4],[6,-2],[6,1],[6,4],[6,6]];
 const loop=bank.map(([u,v],j)=>{
  const left=bank[max(0,j-1)],right=bank[min(j+1,bank.length-1)];
  const dir=Math.atan2(right[1]-left[1],right[0]-left[0]);
  const top=(j===0||j===bank.length-1?.85:1.75)+.16*sin(j*4);
  return [[-1.6,-.03],[-.42,top],[.35,top-.12],[1.42,-.03]].map(([r,h])=>xz(u-r*sin(dir),v+r*cos(dir),h))
 });
 for(let i=1;i<loop.length;i++)for(let j=0;j<3;j++)
  m.quad(loop[i-1][j],loop[i][j],loop[i][j+1],loop[i-1][j+1],
   [0x76664c,0x94805e,0x544839][j],.92+.11*sin(i*1.76+j));
 for(const end of [loop[0],loop.at(-1)])m.quad(...end,0x6a5941);
 // The long slot at the front keeps the elevated barrel and flash visible.
 for(const side of [-1,1])for(const v of [-2,5.6]){
  const [x,y,z]=xz(side*4.4,v,0);
  m.box(x,y+2.25,z,.15,4.7,.15,0x494435)
 }
}
function netting(){
 const m=model();
 // Sparse torn panels and full length suspension lines share their
 // curved vertices, leaving holes through which the carriage is visible.
 const cloth=(u,v)=>[u,4.57-.54*(1-(u/4.4)**2)-.35*(1-((v-1.8)/3.8)**2)+.08*sin(u*3+v*2),v];
 const colors=[0x747549,0x67684a,0x575637,0x495436,0x948465,0x393e2d];
 for(let j=0;j<9;j++)for(let i=0;i<10;i++){
  const u=-4.4+.88*i,v=-2+7.6*j/9;
  const a=cloth(u,v),b=cloth(u+.88,v),c=cloth(u+.88,v+7.6/9),d=cloth(u,v+7.6/9);
  if(i%3===0)m.quad(a,cloth(u+.085,v),cloth(u+.085,v+7.6/9),d,0x444331);
  if(j%4===0)m.quad(a,b,cloth(u+.88,v+.085),cloth(u,v+.085),0x474530);
  const k=(i*17+j*31+j*i*3)%29;
  if(k<5)continue;
  const mid=cloth(u+.52,v+.49);
  if(k%3!==0)m.tri(a,b,mid,colors[k%6]);
  if(k%4!==0)m.tri(a,d,mid,colors[(k+3)%6]);
  if(k%5!==0)m.tri(c,d,mid,colors[(k*7+1)%6]);
  if(k%3!==0)m.tri(c,b,mid,colors[(k+5)%6])
 }
 return m.mesh()
}
function grove(m,guns,site,world){
 // Seed local variations only. Decorating a scene cannot reroll events.
 let seed=36594;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const {yaw}=guns[1],canopy=[];
 function plant(u,v,h,w){
  const x=u*cos(yaw)-v*sin(yaw),z=u*sin(yaw)+v*cos(yaw);
  const y=world.floor(x+site.x,z+site.z);
  const rgb=[0x67663f,0x535e3c,0x616638,0x6e6136,0x535833][Math.floor(random()*5)];
  m.box(x,y+h*.37,z,.19,h*.8,.18,0x514539);
  // Overlapping leaf fans use the existing foliage masks in both renderers.
  for(let i=0;i<8;i++){
   const a=PI*.77*i+u,co=cos(a),si=sin(a),variant=i%2?60:90;
   const shade=.86+random()*.23;
   const point=(r,t,d)=>[x+r*co-d*si,y+h*t,z+d*co+r*si,
    (rgb>>16)*shade,(rgb>>8&255)*shade,(rgb&255)*shade,variant];
   const r=w*(.71+.28*random()),lift=.28+.38*random(),tilt=.34+.65*random();
   const l=point(-r,lift,w*.37),b=point(r,lift,w*.37),c=point(0,lift+.44,-w*tilt);
   canopy.push(...l,...b,...c);
   // Short ground-contact canopy shadows.
   const shadow=angle=>{
    const X=x+w*cos(angle),Z=z+w*sin(angle);
    return [X+.8,world.floor(X+site.x,Z+site.z)+.066,Z-.15]
   };
   m.tri([x,y+.068,z],shadow(i*PI/4),shadow((i+1)*PI/4),0x4c4938)
  }
 }
 // Carry the treeline beyond both edges of even the wide observer shot.
 // Tall crowns overlap the nets, with only narrow openings for the barrels.
 // Thin out the ends beyond the telephoto frame to limit mobile draw cost.
 for(const v of [-7,-3.5,0,3.5,7]){
  for(let u=-157;u<=157;u+=(Math.abs(u)>65?4.1:2.6)+random()*1.6){
   const offset=v+random()*1.6-.8;
   if(guns.some(g=>Math.abs(u-g.offset)<(v===-7?2.45:v===7?3.5:6.25)))continue;
   const x=site.x+u*cos(yaw)-offset*sin(yaw),z=site.z+u*sin(yaw)+offset*cos(yaw);
   if(world.lakeDepth?.(x,z)>.05||(world.filmRoadNear||world.roadNear)?.([x,z],.7))continue;
   plant(u,offset,10.6+random()*7.8,2.95+random()*2.04);
   if(Math.abs(u)<72&&random()<.58)plant(u+.36,offset-.95,2.5+random()*3.5,1.7+random()*1.8)
  }
 }
 return {mesh:new Float32Array(canopy),stride:7,x:site.x,y:0,z:site.z}
}
let shapes;
function create(site,yaw,world){
 const m=shapes??=models();
 const guns=[[-20,-.08,.43],[0,0,.5],[20,.08,.35]].map(([u,turn,pitch],i)=>{
  const x=site.x+u*cos(yaw),z=site.z+u*sin(yaw);
  const a=yaw+turn,dx=sin(a),dz=-cos(a),y=world.floor(x,z);
  const px=x+dz*4.6-dx*2.3,pz=z-dx*4.6-dz*2.3;
  const forward=6.9*cos(pitch);
  return {x,y,z,yaw:a,offset:u,pitch,dx,dz,tip:{x:x+dx*forward,y:y+2.17+6.9*sin(pitch),z:z+dz*forward},
   supply:{mesh:m.supply,x:px,y:world.floor(px,pz),z:pz,yaw:a+.29*i}}
 });
 const marks=ground(guns,world,site);
 function draw(t,lost,items,lights){
  items.push(...marks);
  const fire=cues(lost);
  const puff=(plume,x,y,z,scale,alpha)=>items.push({plume,x,y,z,scale,alpha});
  for(let i=0;i<3;i++){
   const g=guns[i],{x,y,z,yaw,pitch,dx,dz}=g;
   const age=lost?t-split[i]:-1,broken=age>=0,drop=fade(age*2.7),soot=broken?-2:0;
   let recoil=0;
   for(let j=0;j<fire.length;j++){
    if(fire[j].gun!==i)continue;
    const a=t-fire[j].time;
    if(a<0||a>2.65)continue;
    recoil+=.81*fade(a/.07)*exp(-a*5);
    const tip=g.tip,fx=tip.x+dx,fy=tip.y+.63,fz=tip.z+dz;
    if(a<.23){
     const glow=1-a/.23;
     puff('glow',fx,fy,fz,14+11*glow,min(1,1.45*glow));
     for(const side of [-1,1]){
      puff('glow',fx+.68*dx+side*1.12*dz,fy+.45,fz+.68*dz-side*1.12*dx,7.2,.43*glow)
     }
     lights.push({x:fx,y:fy,z:fz,power:.33*glow*glow,nvAge:a,reach:340,gain:.76,duration:.23})
    }
    const drift=1-exp(-a*3.6),f=1-a/2.65;
    for(let n=-1;n<=1;n++){
     const side=drift*(2.1*n+sin(j*5+n));
     const d=drift*(n===0?6.6:2.9)+a*.88;
     puff('exhaust',fx+dx*d+dz*side+a*1.4,fy+a*1.67+d*.17,fz+dz*d-dx*side,
       2.3+drift*5+a*2.43,fade(a*7)*f*f*1.05);
     if(a<1.38)puff('dust',x+dz*n*drift*4,y+.52+a,z-dx*n*drift*4,4+10*drift,.46*(1-a/1.38))
    }
   }
   items.push({mesh:m.pad,x,y,z,yaw},g.supply,
    {mesh:broken?m.burnt:m.body,x,y:y-.27*drop,z,yaw,roll:(i%2?1:-1)*.52*drop,soot,hot:!broken},
    {mesh:broken?m.bent:m.tube,x:x-dx*recoil,y:y+2.11-1.6*drop-recoil*sin(pitch),z:z-dz*recoil,
     yaw:yaw+drop*(i%2?-.88:.74),pitch:pitch*(1-drop)-drop*.044,soot,hot:true});
   if(!broken)items.push({mesh:m.net,x,y,z,yaw});
   if(broken){
    for(let k=0;k<6;k++){
     const s=age-k*.19;
     if(s<0||s>3.2)continue;
     puff('smoke',x+3.6*s+sin(k*3.6)*1.5,y+1+s*4.8,z+1.7*cos(k*2),3.7+3.8*s,.84*(1-s/3.2))
    }
    if(age<1.7)puff('fire',x,y+1.58,z,4+.74*sin(age*12+i),.86*(1-age/1.7))
   }
  }
 }
 return {guns,draw}
}
G.DronBattery={create,times,indices,cues,gap}
})(globalThis);
