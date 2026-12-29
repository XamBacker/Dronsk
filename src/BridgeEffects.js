/* The observer film owns its clock. A seek or a second eye samples the same
   wreck trajectories, foam and fragment strikes without advancing traffic. */
(function(G){
'use strict';
const {sin,cos,hypot,min,max,abs,PI}=Math;
const sat=x=>min(1,max(0,x)),mix=(a,b,t)=>a+(b-a)*t;
let spray;
function meshes(){
 if(spray)return spray;
 let v=[];
 const tri=(a,b,c,tint)=>{
  for(const p of [a,b,c])v.push(...p,218*tint,239*tint,250*tint)
 };
 const finish=()=>{const m=new Float32Array(v);v=[];return m};
 const radial=(a,r,y)=>[r*cos(a),y,r*sin(a)];
 // A broken edge and shallow relief let successive crests disappear into
 // the river at different times, with no second transparent render pass.
 for(let i=0;i<48;i++){
  const a=i*PI/24,b=a+.108+.022*cos(13*i);
  const height=.6+.35*sin(i*5.2),r=.95+.05*cos(i*2.9);
  const A=radial(a,r-.085,height),B=radial(a,r,-.12),C=radial(b,r+.015,-.1);
  tri(A,B,C,.87);tri(A,C,radial(b,r-.04-.07*cos(i),height*.62),1);
  if(i%3)tri(radial(a,r*.61,height*.33),radial(a,r*.73,.02),radial(b,r*.67,.01),.9)
 }
 const foam=finish();
 // Strands of displaced water and airborne droplets are two batched meshes.
 // The second mesh expands with velocity, then drops under shared gravity.
 for(let i=0;i<21;i++){
  const a=i*2.39996,r=.35+.33*abs(sin(i*1.35)),h=.54+.43*cos(i*4.12);
  const tip=radial(a+.12,r,h),base=radial(a,r*.41,.01);
  tri(base,radial(a+.56,r*.48,0),tip,.82);
  tri(base,radial(a+.18,r*.84,h*.31),tip,1)
 }
 const crown=finish();
 for(let i=0;i<85;i++){
  const a=2.39996*i,r=.18+.811*abs(sin(i*4.1)),h=.29+.58*abs(cos(i*7.7))+.13*(1-r);
  const [x,y,z]=radial(a,r,h),w=.008+.019*abs(cos(i));
  const A=[x-w,y,z],B=[x+w,y,z],C=[x,y,z+1.5*w],D=[x,y+w*1.7,z];
  tri(A,B,D,1);tri(B,C,D,.9);tri(A,C,D,.97);tri(A,B,C,1)
 }
 return spray={foam,crown,drops:finish()}
}
function create(p,world,fleet,plan,targets){
 const {foam,crown,drops}=meshes(),d=plan.deck;
 const near=a=>a&&hypot(d.x-a[0],d.z-a[1])<10;
 const dam=near(p.dam),ford=near(p.ford);
 // On the ordinary river floor() is the water sheet, including the lower
 // stilling basin below the dam. Only the ford has a submerged road bed.
 function surface(x,z){
  const base=world.floor(x,z),bank=G.Geo.bank(p,[x,z]);
  const wet=bank<=0||ford&&base<-.015;
  const y=wet&&ford?0:base;
  return {x,z,y,bank,wet,clear:world.roof(x,z)<y+.35,depth:ford&&base<-.05?-base:3.3}
 }
 const sidePoint=(q,u,v)=>surface(q.x+u*d.dz+v*d.dx,q.z-u*d.dx+v*d.dz);
 // Try both assignments before committing to a side. On the oblique ford
 // the open water is on one side and the opposite shoulder is often dry.
 function landing(q,side){
  let best;
  const offset=(q.x-d.x)*d.dz-(q.z-d.z)*d.dx;
  for(const radius of [dam?17:13,dam?19:15,dam?15:11])for(const forward of [0,2,-2,4,-4,6,-6]){
   const u=side*radius-offset,pt=sidePoint(q,u,forward);
   const score=(pt.clear?0:100)+(pt.wet?0:8)+.22*abs(forward)+.14*abs(radius-(dam?17:13))
     -.25*min(4,-pt.bank);
   if(!best||score<best.score)best={...pt,score}
  }
  return best
 }
 const banks=targets.map(q=>[landing(q,-1),landing(q,1)]);
 const reverse=banks.length===2&&banks[0][1].score+banks[1][0].score<banks[0][0].score+banks[1][1].score;
 const wrecks=targets.map((q,i)=>{
  const hand=reverse?1-i:i,side=hand?1:-1,end=banks[i][hand];
  const flight=(ford?1.19:dam?1.37:1.55)+i*.06,delay=q.delay??i*.22;
  const height=ford?3.9:dam?4.7:8.4;
  const mesh=fleet.remnant(q);
  function pose(t){
   const u=sat(t/flight),arc=4*u*(1-u),v=max(0,t-flight);
   const sink=end.wet?end.depth*(1-Math.exp(-3.5*v)):-.28*abs(sin(v*13))*Math.exp(-5*v);
   return {x:mix(q.x,end.x,u),z:mix(q.z,end.z,u),y:mix(q.y,end.y,u)+height*arc-sink,
    yaw:q.yaw+side*(1.17+.36*i)*u,roll:side*(.57*arc+.16*u+.1*sin(19*v)*Math.exp(-5*v)),
    pitch:(q.pitch||0)*(1-u)+.31*arc-.08*u}
  }
  return {q,side,end,delay,flight,pose,mesh}
 });
 // Short white spouts mark fragment impacts in two broad fans. Searching
 // once here keeps bank tests and bridge collision queries out of the frame.
 const fragments=[];
 for(const w of wrecks){
  for(let i=0;i<12;i++){
   for(let j=0;j<20;j++){
    const a=1.17+i*2.39996+j*1.78+w.side;
    const u=w.side*((dam?14:8)+10*(1+sin(a))),v=sin(9.8*a)*15;
    const pt=sidePoint(d,u,v);
    if(!pt.wet||!pt.clear||fragments.some(f=>hypot(f.x-pt.x,f.z-pt.z)<2.1))continue;
    fragments.push({...pt,start:w.delay+.12+.019*hypot(u,v)+.035*i,h:1.5+2.6*abs(cos(a)),a});break
   }
  }
 }
 function jet(items,pt,mesh,width,height,dy=0,yaw=0){
  const c=width*cos(yaw),s=width*sin(yaw);
  items.push({mesh,x:pt.x,y:pt.y+dy,z:pt.z,scale:max(width,height),
   matrix:[c,0,s,0,height,0,-s,0,c]})
 }
 function ripple(items,pt,t,radius,life){
  if(t<0||t>=life)return;
  const u=t/life;
  jet(items,pt,foam,radius*(.1+1.4*u-.5*u*u),.22,.045-.26*u*u,pt.x)
 }
 function splash(items,pt,t,side){
  ripple(items,pt,t,7,2.65);
  ripple(items,pt,t-.26,4.6,2.13);
  if(t>=2.1)return;
  const u=sat(t/1.48),h=4*u*(1-u),r=1.5+4*u;
  if(u>0&&u<1)jet(items,pt,crown,r,10*h,0,side);
  if(t>.02)jet(items,pt,drops,t*5.55,14*t,-7.55*t*t,side);
  for(let i=0;i<7;i++){
   const a=side+i*2.39996,v=sat((t-.03*i)/(1.46+i*.05));
   if(!v||v===1)continue;
   const x=pt.x+r*.44*cos(a),z=pt.z+r*.44*sin(a),y=pt.y;
   const rise=(6.3+3.1*sin(3.43*i))*4*v*(1-v);
   items.push({x,y,z,plume:'vortex',dx:r*.65*cos(a),dz:r*.65*sin(a),dy:rise,
    scale:1.1+1.8*v,alpha:.96*(1-v*v)});
   items.push({x,y:y+rise*.54,z,plume:'exhaust',scale:2.1+4.4*v,alpha:.86*(1-v)})
  }
 }
 function drawWreck(items,lights,w,t){
  const {q,side,end,flight,pose,mesh}=w,contact=t-flight;
  const body=pose(t);
  items.push({...body,mesh,hot:contact<0||!end.wet,soot:.38});
  const flash=sat(1-t/.24);
  if(flash){
   items.push({x:q.x,y:q.y+2,z:q.z,plume:'glow',scale:21-10*flash,alpha:flash});
   lights.push({x:q.x,y:q.y+2,z:q.z,power:flash*3.3})
  }
  // Blast dust spreads along the deck. Soot rises above it and continues
  // drifting after the burning hull has hit the river.
  for(let i=0;i<10;i++){
   const k=t-i*.047;
   if(k<0||k>4.5)continue;
   const a=i*2.4+side,low=i<5,r=(low?6:3.6)*(1-Math.exp(-3*k));
   items.push({x:q.x+r*cos(a)+k*1.1,z:q.z+r*sin(a),y:max(0,q.y)+1+k*(low?1.2:3.35),
    plume:low?'dust':'smoke',scale:3.1+6*sat(k*2)+k*2.1,
    alpha:low?.95*sat(1-k/2.6):.96*sat((4.5-k)/2)})
  }
  const fire=end.wet?sat(-contact*6):sat((7-t)/3);
  if(fire){
   items.push({x:body.x,y:body.y+1.25,z:body.z,plume:'fire',scale:4.7+.78*sin(31*t),alpha:fire});
   items.push({x:body.x,y:body.y+1.5,z:body.z,plume:'glow',scale:6.4,alpha:fire*.75})
  }
  for(let i=1;i<=5;i++){
   const age=i*.14,k=t-age;
   if(k<0||end.wet&&k>flight||k>6)continue;
   const b=pose(k);
   items.push({x:b.x+.82*age,y:b.y+1.6+age*3,z:b.z+.51*sin(6*i+age),
    plume:i===1?'fire':'smoke',scale:2.5+age*4.1,alpha:.92-age*.95})
  }
  if(contact>=0){
   if(end.wet)splash(items,end,contact,side);
   else if(contact<1.6)items.push({x:end.x,y:end.y+.75,z:end.z,plume:'dust',
    scale:3+contact*6,alpha:.9*(1-contact/1.6)})
  }
 }
 return function draw(age,items,lights){
  if(age<0)return;
  for(const w of wrecks)if(age>=w.delay)drawWreck(items,lights,w,age-w.delay);
  for(const f of fragments){
   const t=age-f.start;
   if(t<0||t>1.91)continue;
   ripple(items,f,t,1.85,1.91);
   if(t<.74){
    const u=t/.74;
    items.push({x:f.x,y:f.y,z:f.z,plume:'vortex',dx:u*cos(f.a),dz:u*sin(f.a),
     dy:4*u*(1-u)*f.h,scale:.64+.68*u,alpha:1-u*u})
   }
  }
 }
}
G.BridgeEffects={create};
})(globalThis);
