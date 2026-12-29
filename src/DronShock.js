/* Vitok Aftershock. Carry pending visual events across pickup/flight transitions. */
(function(G){
'use strict';
const {min,max,sin,cos,hypot}=Math;
// The stagger belongs to the film, independent of the operation simulation.
// The first flash opens the centre, then two irregular arcs overlap it.
const delay=[.30,.56,.98,1.19,1.61,2.04,2.30],size=1/6;
function salvo(r,point,world,wave=0){
 const seed=(point.x*.118+point.z*.173+wave*1.13)%91;
 const salvo=delay.map((start,slot)=>{
  const angle=seed+slot*2.39996323;
  const radius=[0,17,23,15,24,16,22][slot];
  const x=point.x+radius*cos(angle),z=point.z+radius*sin(angle);
  const y=slot===0&&point.y!=null?point.y:world.roof?.(x,z)??world.floor(x,z);
  return {x,y,z,seed:seed+slot*1.94,size,slot,start,age:-start,heard:false,span:97}
 });
 (r.strikes??=[]).push({salvo,age:0})
}
// Reuse Vitok's exact fragment shader. During a cluster the top three
// seed bits carry the flash index, keeping a single draw for both eyes.
// A negative clock below -10 is distinct from the original approach phase.
function fragment(src){
 const split=src.indexOf('void main()');
 const offset=delay.map((t,i)=>i===delay.length-1?t.toFixed(2):'slot<'+(i+.5)+'?'+t.toFixed(2)+':').join('');
 const clock=`float seconds=age;
 if(age< -9.){
  float slot=floor(mod(id,32.)*.25);
  seconds=max(0.,-age-10.-(${offset}));
  key=fract(key+mod(id,4.)*.257);
 }
 vec3 col;`;
 return src.slice(0,split)+src.slice(split).replace(/\bage\b/g,'seconds').replace('vec3 col;',clock)
}
function order(r,point,world,approachYaw){
 const a=r.cam,q=G.DronFleet.aftershock;
 const dx=point.x-a.x,dz=point.z-a.z,span=hypot(dx,dz);
 // Aftershock.sprite samples backwards from impact at negative times.
 // Only standalone effects without a carrier use the old camera angle.
 const side=Number.isFinite(approachYaw)?approachYaw+Math.PI:Math.atan2(dx,-dz)+.58;
 (r.strikes??=[]).push({x:point.x,z:point.z,y:point.y??world.roof?.(point.x,point.z)??world.floor(point.x,point.z),age:-q.lead,
  seed:(point.x*.118+point.z*.173)%91,span:min(210,max(50,span)),heard:false,
  incoming:{x:1180*sin(side),y:256,z:-1180*cos(side)}})
}
function step(r,dt,audio){
 const q=G.DronFleet.aftershock,list=r.strikes;
 if(!list?.length||r.playback||r.frozen)return;
 for(let i=list.length-1;i>=0;i--){
  const s=list[i];
  if(s.salvo){
   s.age+=dt;
   for(const hit of s.salvo){
    hit.age=s.age-hit.start;
    if(!hit.heard&&hit.age>=.13){hit.heard=true;audio.play('blast',hit,r.cam)}
   }
   if(s.age>=q.duration+delay[delay.length-1])list.splice(i,1);
   continue
  }
  if(!s.launched){s.launched=true;audio.play('rush',s,r.cam)}
  s.age+=dt;
  if(!s.heard&&s.age>=q.cue){s.heard=true;audio.play('umpk',s,r.cam)}
  if(s.age>=q.duration)list.splice(i,1)
 }
}
function select(r,lights){
 const a=r.cam,q=G.DronFleet.aftershock,natural=r.pilot?.cloud;
 let best=-Infinity,chosen=null;
 const consider=(o,t)=>{
  if(o.salvo){
   if(t<delay[0])return;
   for(const hit of o.salvo){
    const l=q.light(hit,hit.age);
    if(l)lights.unshift({x:l[0],y:hit.y+(l[1]-hit.y)*size,z:l[2],power:-l[3]})
   }
   chosen={cloud:o,t};best=Infinity;return
  }
  if(t< -q.lead||t>=q.duration)return;
  const light=q.light(o,t);
  if(light)lights.unshift({x:light[0],y:light[1],z:light[2],power:-light[3]*1.8});
  const dx=o.x-a.x,dz=o.z-a.z;
  const weight=(dx*sin(a.yaw)-dz*cos(a.yaw))/max(1,hypot(dx,dz));
  const score=(weight<-.2?-50:0)+weight*3-min(t,4)-.002*hypot(dx,dz);
  if(score>best){best=score;chosen={cloud:o,t}}
 };
 if(natural)consider(natural,natural.age+(r.playback?r.playback.t-r.clip.clock:(r.result?.t||0)));
 if(!r.playback&&r.strikes)for(const o of r.strikes)consider(o,o.age);
 a.shock=chosen
}
// The fallback uses one noise lookup supplied by the existing software
// rasterizer. Keep the pressure front flat, and cool the flame from the edge.
const sat=x=>x<=0?0:x>=1?1:x;
function rgba(r,g,b,a){
 return min(255,r)|min(255,g)<<8|min(255,b)<<16|(sat(a)*255)<<24
}
function shade(code,age,alpha,key){
 const heat=Math.exp(-max(0,age-.088)*4.8);
 if(code===5)return (x,y,u,q)=>{
  if(q>=1)return 0;
  const glow=1/(1+q*7);
  return rgba(255,131+122*glow,33+164*glow,alpha*(1-q)*(1-q)*glow)
 };
 if(code===6)return (x,y,u,q)=>q>1?0:rgba(255,198-y*55,104-y*76,alpha*(1-q));
 if(code===7)return (x,y,u,q)=>q>.85?0:rgba(49,39,34,alpha);
 if(!code)return (x,y,u,q)=>{
  if(q>=1)return 0;
  const edge=sat((1-q+(u-.49)*1.17)*2.1)*sat((1-q)*4);
  const k=sat(.64-.46*q+.84*(u-.5)+.46*heat+key*.13-.92*max(0,age-.34));
  return rgba(50+205*sat(2.35*k),16+239*sat(k*1.41-.34),8+221*sat(2.57*k-1.6),alpha*edge*sat(k*2.7))
 };
 const dirt=code===2||code===4,base=dirt?62:code===3?17:24,range=code===3?79:161;
 const warm=code===4?0:heat;
 return (x,y,u,q)=>{
  if(q>=1)return 0;
  const edge=sat((1-q+(u-.5)*1.2)*1.87)*sat((1-q)*3.25);
  const light=sat(.5-.36*y-.26*x+.91*(u-.46)-.08*key);
  const c=base+range*sat(light*light+.20*q);
  return rgba(c+155*warm,c*.98+84*warm,c*(dirt?.88:.95)+23*warm,alpha*edge)
 }
}
function makeBurst(code,age,alpha,key,w,h,f,i,v){
 const hot=age>=0&&(code===0||code===5||code===6);
 // Software quads are axis aligned. Project the streak onto the
 // view basis and retain its orientation inside the bounding box.
 let width=w,height=h,burst;
 if(age>=0){
  burst=shade(code,age,alpha,key);
  if(code===6&&w>0&&h>0){
   const x=f[i+4]-f[i],y=f[i+5]-f[i+1],z=f[i+6]-f[i+2];
   const cs=(x*v.R[0]+y*v.R[1]+z*v.R[2])/w;
   const sn=(x*v.U[0]+y*v.U[1]+z*v.U[2])/w;
   width=Math.abs(cs)*w+Math.abs(sn)*h;
   height=Math.abs(cs)*h+Math.abs(sn)*w;
   const base=burst;
   burst=(x,y,u)=>{
    const s=(cs*x*width-sn*y*height)/w,d=(sn*x*width+cs*y*height)/h;
    return base(s,d,u,s*s+d*d)
   }
  }
 }
 return {scale:age<0?Math.sqrt(w*h)*.68:width,height,alpha,hot,burst,
  plume:hot?'fire':code===2||code===4?'dust':'smoke'}
}
function sampler(){
 let cells;
 return function(a,v,cam,items,software,lite){
  if(!cam.shock)return items;
  const {cloud,t}=cam.shock;
  cells??=G.DronFleet.aftershock.batch();
  const n=cells.sample(cloud,t,cam,{front:v.F,right:v.R,up:v.U,hx:v.hx,hy:v.hy},lite||software);
  if(!n)return items;
  const data=cells.bytes.subarray(0,n*16);
  if(!software){a.shock={n,data,t:cloud.salvo?-10-t:t};return items}
  const out=items.slice(),f=new Float32Array(data.buffer,0,data.byteLength/4);
  for(let i=0;i<f.length;i+=24){
   const idx=data[i*4+14],code=idx>>5,alpha=data[i*4+15]/255;
   if(alpha<.025||code===7&&i%72)continue;
   const w=hypot(f[i]-f[i+4],f[i+1]-f[i+5],f[i+2]-f[i+6]);
   const h=hypot(f[i+4]-f[i+8],f[i+5]-f[i+9],f[i+6]-f[i+10]);
   const age=cloud.salvo?cloud.salvo[(idx&31)>>2].age:t;
   out.push({x:(f[i]+f[i+8])*.5,y:(f[i+1]+f[i+9])*.5,z:(f[i+2]+f[i+10])*.5,
    ...makeBurst(code,age,alpha,(idx&31)/32,w,h,f,i,v)})
  }
  return out
 }
}
G.DronShock={order,salvo,step,select,sampler,fragment,shade,makeBurst}
})(globalThis);
