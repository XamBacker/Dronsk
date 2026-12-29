/* Дронск. Static triangle cells, indexed by map position. WebGL and the
   software path use the same camera, packed geometry, lighting and fog. */
(function(G){
'use strict';
const {abs,min,max,sqrt,floor,sin,cos,tan,round,PI}=Math;
const NEAR=.12,FAR=2000,CELL=56;
const sat=x=>x<0?0:x>1?1:x;
function view(cam,aspect){
 const yaw=cam.yaw||0,pitch=cam.pitch||0,co=cos(yaw),si=sin(yaw),cp=cos(pitch),sp=sin(pitch);
 const hy=tan((cam.fov||1.18)*.5),hx=hy*aspect;
 const a=cos(cam.roll||0),b=sin(cam.roll||0);
 return {R:[co*a+si*sp*b,-cp*b,si*a-co*sp*b],U:[co*b-si*sp*a,cp*a,si*b+co*sp*a],F:[si*cp,sp,-co*cp],hy,hx,
         yr:sqrt(1+hy*hy),xr:sqrt(1+hx*hx),x:cam.x,y:cam.y,z:cam.z,cinema:!!cam.cinema,showRoads:!!(cam.cinema||cam.showRoads)}
}
function project(cam,aspect,x,y,z){
 const {R,U,F,hy,hx}=view(cam,aspect);
 x-=cam.x;y-=cam.y;z-=cam.z;
 const d=x*F[0]+y*F[1]+z*F[2];
 if(d<NEAR)return null;
 return {u:.5+(x*R[0]+y*R[1]+z*R[2])/(2*hx*d),v:.5-(x*U[0]+y*U[1]+z*U[2])/(2*hy*d),d}
}
// Transient light emitters carry the age of the flash. Headlights,
// smouldering wrecks and other steady lights do not retrigger exposure.
function tubeFlash(cam,aspect,world,effects=[]){
 const blast=cam.blast,shock=cam.shock;
 if((cam.optic!==1&&cam.optic!==3)||(!blast&&!shock&&!effects.length))return null;
 let best=null;
 function pulse(x,y,z,age,reach,energy,duration=.34){
  // Use the animation clock, correcting for the slow-motion replay.
  // Turning back towards an old cloud must not restart its flash.
  const t=age/(cam.replayRate||1);
  if(!(t>=0&&t<duration)||!energy)return;
  const s=project(cam,aspect,x,y,z);
  if(!s||s.u<=0||s.u>=1||s.v<=0||s.v>=1)return;
  // The attention circle only positions controls. Flash exposure follows
  // the full rectangular field of each eye, including its four corners.
  const edge=sat(min(s.u,s.v,1-s.u,1-s.v)*10);
  const dx=x-cam.x,dy=y-cam.y,dz=z-cam.z,d=Math.hypot(dx,dy,dz);
  const fade=sat((duration-t)/(duration*.87));
  const power=(cam.vr?.61:.82)*energy*edge*edge*(3-2*edge)*(.55+.45*sat(t/(duration*.106)))*
    fade*fade/(1+(d/reach)**2);
  if(power<.004||best&&best.power>=power)return;
  // Same static geometry as the pickup's view through arches and bridges.
  // Visibility and exposure are evaluated only once for both eyes.
  if(world.hit&&G.DronPursuit?.obscured(cam,{x,y,z},world))return;
  best={u:s.u,v:s.v,aspect,power}
 }
 if(blast){
  const k=blast.scale??1,opacity=blast.opacity??1;
  pulse(blast.x,blast.y,blast.z,blast.age,82*k,opacity);
  if(blast.secondary)pulse(blast.x+(blast.dx||0),(blast.ground??blast.y)+1.84,
   blast.z+(blast.dz||0),blast.age-G.DronFleet.impact.echo,74*k,opacity*.76)
 }
 if(shock){
  const {cloud,t}=shock;
  // Follow the luminous centre of the original expanding effect.
  const strike=(o,u)=>{
   if(u<0||u>=.34)return;
   const k=o.size||1;
   pulse(o.x,o.y+k*(6+14*(1-Math.exp(-1.52*u))),o.z,u,355*sqrt(k),k<1?.79:1)
  };
  if(cloud.salvo){for(const hit of cloud.salvo)strike(hit,hit.age)}
  else strike(cloud,t)
 }
 // One veil per eye, irrespective of how many rounds cross this frame.
 // Iterate before the scene's point-light budget is applied.
 for(const e of effects){
  if(e?.nvAge!=null)pulse(e.x,e.y,e.z,e.nvAge,e.reach,e.gain,e.duration);
  const b=e?.tracer;
  if(b)pulse(b.x,b.y,b.z,b.age,82,.29,.145)
 }
 return best
}
function pack(r,g,b){
 return (min(255,max(0,r))|0)|((min(255,max(0,g))|0)<<8)|((min(255,max(0,b))|0)<<16)|0xff000000
}
// Color values are bytes packed after three floats, shared with the WebGL buffer.
function rgb(c){
 if(typeof c==='string'){
  if(c.length===4)c='#'+c[1]+c[1]+c[2]+c[2]+c[3]+c[3];
  c=parseInt(c.charAt(0)==='#'?c.slice(1,7):c,16)
 }
 return typeof c==='number'?[c>>>16&255,c>>>8&255,c&255]:c
}
function chunk(size,lod=0){
 const pos=new Float32Array(size);
 return {pos,rgba:new Uint32Array(pos.buffer),n:0,lod,ax:Infinity,ay:Infinity,az:Infinity,
  bx:-Infinity,by:-Infinity,bz:-Infinity,buffer:null}
}
function finish(o){
 if(o.n!==o.pos.length){
  o.pos=o.pos.slice(0,o.n);o.rgba=new Uint32Array(o.pos.buffer)
 }
 o.cx=(o.bx+o.ax)/2;o.cy=(o.by+o.ay)/2;o.cz=(o.bz+o.az)/2;
 o.ex=o.bx-o.cx;o.ey=o.by-o.cy;o.ez=o.bz-o.cz;
 o.r=Math.hypot(o.ex,o.ey,o.ez);
 return o
}
function put(o,x,y,z,col,local=y){
 const n=o.n,a=o.pos;
 a[n]=x;a[n+1]=y;a[n+2]=z;o.rgba[n+3]=col;a[n+4]=local;o.n=n+5;
 if(x<o.ax)o.ax=x;if(x>o.bx)o.bx=x;
 if(y<o.ay)o.ay=y;if(y>o.by)o.by=y;
 if(z<o.az)o.az=z;if(z>o.bz)o.bz=z
}
function grow(o){
 if(o.n+15>o.pos.length){
  const next=new Float32Array(max(48,o.pos.length*2));next.set(o.pos);
  o.pos=next;o.rgba=new Uint32Array(next.buffer)
 }
}
function face(o,ax,ay,az,bx,by,bz,cx,cy,cz,r,g,b,mat=0,h0=ay,h1=by,h2=cy,side=0,preshaded=false){
 grow(o);
 const u=bx-ax,v=by-ay,w=bz-az,A=cx-ax,B=cy-ay,C=cz-az;
 const nx=v*C-w*B,ny=w*A-u*C,nz=u*B-v*A,len=sqrt(nx*nx+ny*ny+nz*nz);
 if(len<1e-8)return;
 const X=nx/len,Y=ny/len,Z=nz/len;
 const shade=preshaded||mat>200||r+g+b===765?1:.69+.34*abs(Y)+.17*abs(Z)-.035*abs(X)-.15*(X+Z*.7)*Y;
 const color=pack(shade*r,shade*g,(.75*shade+.25)*b)&0xffffff;
 let a=mat||(abs(Y)>.55?255:abs(X)>abs(Z)?120:186),B0=a,C0=a;
 if(mat===237)h0=h1=h2=max(-.17,min(.17,-.37*(X+Z*.7)*Y));
 if(mat===30||mat===60||mat===90||mat===136||mat===158){
   a=mat===30?24:mat===60?54:mat===90?82:mat;
   B0=a+(mat===30?18:mat<100?22:16);C0=side?a:B0;
   if(mat<100){h0=0;h1=side;h2=1}
 }
 put(o,ax,ay,az,color|(a<<24),h0);
 put(o,bx,by,bz,color|(B0<<24),h1);
 put(o,cx,cy,cz,color|(C0<<24),h2)
}
function geometry(p,bake=false){
 const grid=new Map(),lines=[];
 function cell(x,z,r){
  // A small triangle on a graded bank is part of the continuous ground.
  // Keep the water and terrain intact when street furniture is culled.
  const ground=builder.material===206||builder.material===232||builder.material===237;
  const lod=builder.near?1:r<1.6&&!ground?2:r>90?3:0;
  const k=(floor(x/CELL)*65536+floor(z/CELL))*4+lod+(builder.filmOnly?2**40:0);
  let c=grid.get(k);
  if(!c){grid.set(k,c=chunk(192,lod));if(builder.filmOnly)c.filmOnly=true}
  return c
 }
 function tri(a,b,c,k,side=0){
  let x=a[0],y=a[1],z=a[2],r=max(abs(b[0]-x),abs(b[1]-y),abs(b[2]-z),abs(c[0]-x),abs(c[1]-y),abs(c[2]-z));
  const color=rgb(k),mat=builder.material||(k==='#527679'?206:0),water=mat===206;
  face(cell((x+b[0]+c[0])/3,(z+b[2]+c[2])/3,r),x,y,z,b[0],b[1],b[2],c[0],c[1],c[2],color[0],color[1],color[2],mat,a[3]??(water?1:y),b[3]??(water?1:b[1]),c[3]??(water?1:c[1]),side)
 }
 function quad(a,b,c,d,k){
  if(bake&&builder.material===9){
   // Pair the crossing strips of each cable. One camera-facing ribbon follows
   // the same sag, even if its projected diameter is smaller than one pixel.
   if(k==='#25262a'||k==='#242426')return;
   if(k==='#2a2927'||k==='#2d2b29'){
    if(k==='#2d2b29')[b,d]=[d,b];
    const x=(a[0]+b[0])*.5,y=(a[1]+b[1])*.5,z=(a[2]+b[2])*.5;
    const u=(c[0]+d[0])*.5,v=(c[1]+d[1])*.5,w=(c[2]+d[2])*.5;
    const r=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])*.5;
    for(const i of [0,1,3,0,3,2])lines.push(i&2?u:x,i&2?v:y,i&2?w:z,u-x,v-y,w-z,i&1?r:-r);
    return
   }
  }
  tri(a,b,c,k);tri(a,c,d,k,1)
 }
 function box(x,y,z,w,h,d,k,angle=0){
  const rgb0=rgb(k),o=cell(x,z,max(w,h,d)),co=cos(angle),si=sin(angle),u=co*w*.5,v=si*w*.5,U=-si*d*.5,V=co*d*.5;
  const a=x-u-U,b=z-v-V,c=x+u-U,e=z+v-V,f=x+u+U,g=z+v+V,i=x-u+U,j=z-v+V;
  const up=y+h*.5,bot=y-h*.5;
  function q(ax,ay,az,bx,by,bz,cx,cy,cz,dx,dy,dz){
   face(o,ax,ay,az,bx,by,bz,cx,cy,cz,rgb0[0],rgb0[1],rgb0[2],builder.material);
   face(o,ax,ay,az,cx,cy,cz,dx,dy,dz,rgb0[0],rgb0[1],rgb0[2],builder.material)
  }
  q(a,up,b,c,up,e,f,up,g,i,up,j);
  q(a,bot,b,c,bot,e,f,bot,g,i,bot,j);
  q(a,up,b,c,up,e,c,bot,e,a,bot,b);
  q(c,up,e,f,up,g,f,bot,g,c,bot,e);
  q(f,up,g,i,up,j,i,bot,j,f,bot,g);
  q(i,up,j,a,up,b,a,bot,b,i,bot,j)
 }
 function raw(a,b,c,A,B=A,C=A){
  const cell0=cell((a[0]+b[0]+c[0])/3,(a[2]+b[2]+c[2])/3,max(abs(b[0]-a[0]),abs(b[1]-a[1]),abs(b[2]-a[2]),abs(c[0]-a[0]),abs(c[1]-a[1]),abs(c[2]-a[2])));
  grow(cell0);
  const mid=(min(a[1],b[1],c[1])+max(a[1],b[1],c[1]))*.5;
  rawVertex(cell0,a[0],a[1],a[2],A[0],A[1],A[2],A[3],a[3],mid);
  rawVertex(cell0,b[0],b[1],b[2],B[0],B[1],B[2],B[3],b[3],mid);
  rawVertex(cell0,c[0],c[1],c[2],C[0],C[1],C[2],C[3],c[3],mid)
 }
 function rawVertex(o,x,y,z,r,g,b,mat=186,h,mid){
  const k=abs(mat);
  if(k>=24&&k<=104)h=mat<0?0:+(y>mid);
  put(o,x,y,z,(pack(r,g,b)&0xffffff)|(k<<24),h??y)
 }
 function original(d,size=d.length){
  for(let i=0;i+20<size;i+=21){
   const o=cell((d[i]+d[i+7]+d[i+14])/3,(d[i+2]+d[i+9]+d[i+16])/3,
    max(abs(d[i]-d[i+7]),abs(d[i+2]-d[i+9]),abs(d[i]-d[i+14]),abs(d[i+2]-d[i+16]),abs(d[i+1]-d[i+15])));
   grow(o);
   const mid=(min(d[i+1],d[i+8],d[i+15])+max(d[i+1],d[i+8],d[i+15]))*.5;
   for(let j=i;j<i+21;j+=7)rawVertex(o,d[j],d[j+1],d[j+2],d[j+3],d[j+4],d[j+5],d[j+6],undefined,mid)
  }
 }
 const builder={tri,quad,box,bake,near:false,material:0,raw,original,cinemaRoads:true,filmOnly:false};
 const world=G.DronWorld.build(p,builder);
 const cells=[];
 for(const a of grid.values())if(a.n){
  if(bake&&world.floor){
   // Static modelling uses absolute elevations. Local height drives the
   // mortar seams, rising damp, and both rows of the precast concrete atlas.
   const d=a.pos;
   for(let j=0;j<a.n;j+=5){
    const material=a.rgba[j+3]>>>24;
    if(material<106||material===206)continue;
    if(material>=232&&material<=238)continue;
    if(d[j+4]===d[j+1])d[j+4]-=world.floor(d[j],d[j+2])
   }
  }
  cells.push(finish(a))
 }
 grid.clear();cells.lines=new Float32Array(lines);
 return {world,cells}
}
function object(mesh,stride=6){
 const n=stride*3,o=chunk((mesh.length/n|0)*15);
 for(let j=0;j+n<=mesh.length;j+=n){
  const k=j+stride,l=k+stride;
  face(o,mesh[j],mesh[j+1],mesh[j+2],mesh[k],mesh[k+1],mesh[k+2],mesh[l],mesh[l+1],mesh[l+2],
        mesh[j+3],mesh[j+4],mesh[j+5],stride===7?mesh[j+6]:0,mesh[j+1],mesh[k+1],mesh[l+1],0,true)
 }
 return finish(o)
}
const flat=[1,0,0,0,1,0,0,0,1];
function orient(q){
 if(q.matrix)return q.matrix;
 const a=cos(q.yaw||0),b=sin(q.yaw||0),h=cos(q.pitch||0),k=-sin(q.pitch||0),c=cos(q.roll||0),s=sin(q.roll||0),r=q.scale??1;
 // Column-major transform. The local negative Z axis is the vehicle nose.
 return [a*c*r+b*k*s*r,h*s*r,b*c*r-a*k*s*r,
         b*k*c*r-a*s*r,h*c*r,-b*s*r-a*k*c*r,-b*h*r,k*r,a*h*r]
}
function solids(cells,v,list,load,gpu){
 // Under a telephoto lens the smaller rooftops still cover several pixels.
 // Keep the expensive street furniture local on the wide establishing view.
 const cut=gpu?536:516;
 const fine=v.cinema?min(430,max(138,(gpu?91:54)/v.hy)):138;
 const medium=v.cinema?min(460,max(204,(gpu?157:100)/v.hy)):204;
 const jobs=[],R=v.R,U=v.U,F=v.F;
 // A sphere alone passes entire city blocks below the camera or beyond
 // a corner of the viewport. Test their boxes against all four side planes.
 // The eyes share these planes, padded by more than half the eye separation.
 function plane(axis,a,k){
  const x=F[0]*k+axis[0]*a,y=F[1]*k+axis[1]*a,z=F[2]*k+axis[2]*a;
  return {x,y,z,ax:abs(x),ay:abs(y),az:abs(z)}
 }
 const edges=[plane(R,1,v.hx),plane(R,-1,v.hx),plane(U,1,v.hy),plane(U,-1,v.hy)];
 function outside(o,x,y,z){
  for(let i=0;i<4;i++){
   const p=edges[i];
   if(x*p.x+y*p.y+z*p.z+o.ex*p.ax+o.ey*p.ay+o.ez*p.az<-.09)return true
  }
  return false
 }
 function add(o,b,x,y,z,hot,scale,soot=0){
  const dx=b[0]*o.cx+b[3]*o.cy+b[6]*o.cz+x-v.x,
        dy=b[1]*o.cx+b[4]*o.cy+b[7]*o.cz+y-v.y,
        dz=b[2]*o.cx+b[5]*o.cy+b[8]*o.cz+z-v.z;
  const r=o.r*abs(scale),d=dx*F[0]+dy*F[1]+dz*F[2];
  if(d+r<NEAR||d-r>(o.lod===1?fine:o.lod===2?medium:cut))return;
  if(abs(dx*R[0]+dy*R[1]+dz*R[2])>v.hx*d+v.xr*r+.09||
     abs(dx*U[0]+dy*U[1]+dz*U[2])>v.hy*d+v.yr*r)return;
  if(b===flat&&outside(o,dx,dy,dz))return;
  // Off-axis detail near either edge of a wide phone display was retained at
  // up to twice its normal distance. Measure to the nearest point of the
  // actual block. Leave silhouettes, terrain, cables and zoom views intact.
  if(gpu&&b===flat&&!v.cinema&&(o.lod===1||o.lod===2)){
   const X=max(0,abs(dx)-o.ex),Y=max(0,abs(dy)-o.ey),Z=max(0,abs(dz)-o.ez);
   const limit=o.lod===1?150:225;
   if(X*X+Y*Y+Z*Z>limit*limit)return
  }
  jobs.push({o,b,x,y,z,hot,soot,depth:d-r*.6})
 }
 for(const o of cells)if(!o.filmOnly||v.showRoads)add(o,flat,0,0,0,0,1);
 for(const q of list)if(q&&q.mesh&&q.mesh.length>=18){
  const o=load(q.mesh,q.stride);if(o.n)add(o,orient(q),q.x||0,q.y||0,q.z||0,+!!q.hot,q.scale??1,q.soot)
 }
 return jobs.sort((a,b)=>a.depth-b.depth)
}
// Short ribbons share the existing particle upload and depth buffer. Build
// the two vortices analytically so a replay can seek to any frame, without
// a persistent position history or a simulation step per particle.
function motorTrail(items,x,y,z,dx,dy,dz,length,pulse){
 if(!(length>.08))return;
 items.push({x,y,z,dx:dx*length,dy:dy*length,dz:dz*length,scale:.98+.54*pulse,
  alpha:.72+.25*pulse,plume:'motor'})
}
function airTrail(items,p,f,cam,roll=0){
 const co=cos(f.yaw),si=sin(f.yaw),k=f.scale;
 if(cam&&(cam.x-p.x)**2+(cam.y-p.y)**2+(cam.z-p.z)**2>590**2)return;
 const phase=(p.x*si-p.z*co)*.15;
 if(f.tag==='jet'){
  // The workshop mesh has two outlets at (±.65,0,5.65) and swept
  // tips at (±6,.07,3.39). Rotate both origins with the banking jet.
  const b=orient(f);
  for(const s of [-1,1]){
   const pulse=.5+.3*sin(phase*3.1+s)+.2*sin(phase*5.2);
   const nozzle=j=>p['xyz'[j]]+b[j]*s*.65+b[6+j]*5.65;
   const x0=nozzle(0),y0=nozzle(1),z0=nozzle(2);
   items.push({x:x0,y:y0,z:z0,plume:'nozzle',scale:k*(1.59+.47*pulse),alpha:.83+.17*pulse});
   motorTrail(items,x0,y0,z0,b[6]/k,b[7]/k,b[8]/k,k*(5+1.6*pulse),pulse);
   const wing=j=>p['xyz'[j]]+b[j]*s*6+b[j+3]*.07+b[j+6]*3.39;
   let x=wing(0),y=wing(1),z=wing(2);
   for(let j=1;j<=12;j++){
    const u=j/12,t=phase*.53-12*u;
    const side=s*u*(.57*cos(t)-.9)+3.6*u*u*sin(f.roll||0);
    const down=u*(.59*sin(t)-1.21),back=33*u;
    const end=i=>wing(i)+side*b[i]+down*b[i+3]+back*b[i+6];
    const X=end(0),Y=end(1),Z=end(2);
    items.push({x,y,z,dx:X-x,dy:Y-y,dz:Z-z,scale:k*(.42+.86*u),plume:'vortex',alpha:.64*(1.05-u)});
    x=X;y=Y;z=Z
   }
  }
  return
 }
 if(f.tag==='cruise'){
  // Rear of the imported cruise motor is local +11.43 Z.
  const x=p.x-si*11.43*k,z=p.z+co*11.43*k,y=p.y;
  const pulse=.5+.3*sin(phase*3.1)+.2*sin(phase*5.2);
  items.push({x,y,z,plume:'nozzle',scale:3.1+pulse*1.6,alpha:.82+pulse*.18});
  motorTrail(items,x,y,z,-si,0,co,14+pulse*3,pulse);
  return
 }
 if(f.tag!=='delta')return;
 // Local wing-tip coordinates of the delta mesh, including its live bank.
 for(let side=-1;side<=1;side+=2){
  const tip=side*7.30*k,h=.16*k;
  const lateral=tip*cos(roll)-h*sin(roll),height=tip*sin(roll)+h*cos(roll);
  let x=p.x+co*lateral-si*5.35*k,y=p.y+height,z=p.z+si*lateral+co*5.35*k;
  const n=14;
  for(let i=1;i<=n;i++){
   const u=i/n,reach=5.35*k+u*34,turn=phase*.66-u*13;
   const offset=lateral+side*u*(.64*cos(turn)-1.04);
   const X=p.x+co*offset-si*reach,Y=p.y+height+u*(.65*sin(turn)-1.26),Z=p.z+si*offset+co*reach;
   items.push({x,y,z,dx:X-x,dy:Y-y,dz:Z-z,scale:.45+1.12*u,plume:'vortex',alpha:.51*(1.04-u)});
   x=X;y=Y;z=Z
  }
 }
}
// Five pairs, with a different rhythm for each pass. Reconstruct the
// schedule from the release pose so replay seeks and both eyes agree.
const flarePairs=5,flareStep=.12,flareLife=1.38,smokeAge=1.06;
const flareTracks=new WeakMap();
function heatFlares(items,time,at,first=3,stop=Infinity,key=at){
 if(time<first||!Number.isFinite(time))return;
 const start=first+3*floor((time-first+1e-8)/3);
 if(start+.47>=stop||time>=start+.50+flareLife+smokeAge)return;
 // Keep one burst per live flight, never a global particle simulation.
 // Rendering another eye or seeking back cannot accumulate emitters.
 let track=flareTracks.get(key);
 if(!track||track.start!==start||track.stop!==stop){
  track={start,stop,releases:flareSchedule(start,stop,at)};
  flareTracks.set(key,track)
 }
 for(const p of track.releases){
  const age=time-p.release;
  if(age< -1e-8)break;
  if(age<flareLife+smokeAge)heatFlare(items,p,max(0,age))
 }
}
function flareSchedule(start,stop,at){
 const q0=at(start);
 if(!q0||q0.landed||q0.wreck||q0.falling)return [];
 let seed=(round(start*1009)^Math.imul(round(q0.x*16),374761393)^Math.imul(round(q0.z*16),668265263))>>>0;
 const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 // Check the whole burst before keeping any items. The last pair
 // always clears the short 520 ms escort pass before the cut-off.
 const list=[];
 for(let i=0;i<flarePairs;i++){
  const when=start+i*flareStep+(i===0?0:i===4?-.009+.009*noise():.026*noise()-.018);
  const ahead=noise()<.5?1:-1,lag=i===4?.010+.009*noise():.011+.022*noise();
  for(let j=0;j<2;j++){
   const release=when+(j?lag:0),phase=noise()*6.2831853;
   const q=i||j?at(release):q0;
   if(release>=stop||!q||q.landed||q.wreck||q.falling)return [];
   const jet=q.tag==='jet';
   list.push({x:q.x,y:q.y,z:q.z,b:orient(q),release,phase,side:j?-ahead:ahead,
    bias:jet?-.16:1.87,back:jet?3.1:1.85,skew:sin(phase),lift:cos(phase)})
  }
 }
 return list
}
// A ribbon covers the complete arc with at most six segments. The
// aircraft can turn freely after release without pulling on the smoke.
function heatFlare(items,q,age){
 const {b,side,phase,skew,lift,bias,back}=q;
 const end=min(age,flareLife),begin=max(0,age-smokeAge);
 // Sample at fixed ages. At most five interior knots, so only the
 // two ends change length as the ribbon grows and dissipates.
 const interval=.214;
 const first=floor(begin/interval)+1;
 const steps=end>begin?1+max(0,Math.ceil(end/interval)-first):0;
 let x,y,z,flow,previous;
 for(let i=0;i<=steps;i++){
  const t=i===steps?end:i===0?begin:(first+i-1)*interval;
  const u=t/flareLife,lag=age-t,k=lag/smokeAge;
  const ax=side*(1.85+u*(19+skew*1.6-7*u));
  const ay=bias+sin(u*PI)*(1.44+.44*lift)-u*u*(5.8+.95*skew);
  const az=back-u*(7+.86*lift);
  const curl=sin(phase+u*12+lag*1.3);
  const X=q.x+ax*b[0]+ay*b[3]+az*b[6]+lag*(.8+.42*curl);
  const Y=q.y+ax*b[1]+ay*b[4]+az*b[7]+lag*(.74+.39*cos(u*10+phase));
  const Z=q.z+ax*b[2]+ay*b[5]+az*b[8]+lag*(.32-.33*curl);
  const tex=.59*phase+1.51*u;
  if(i){
   const f=min(1,k+(t-previous)/(2*smokeAge)),fade=(1-f*f)*sat((flareLife-t+.08)*2.5);
   const alpha=(.77-.37*f)*fade;
   if(alpha>.008)items.push({x,y,z,dx:X-x,dy:Y-y,dz:Z-z,scale:.29+f*(1.06+.21*curl),
    plume:'decoySmoke',alpha,flow,flowEnd:tex,tip:i===1})
  }
  x=X;y=Y;z=Z;flow=tex;previous=t
 }
 if(age>=flareLife)return;
 // Independent unsteady burn, including a brief ignition peak. One
 // quad combines the hot centre, amber halo and diffraction glint.
 const wave=.47*sin(32*age+phase)+.32*sin(49*age+phase*3.1)+.21*sin(15*age+skew*4);
 const intensity=sat(.89+.21*wave+.15*sat(1-age*6));
 const scale=4.46+wave*.99+1.31*sat(1-age*5.2);
 items.push({x,y,z,plume:'decoy',scale,aspect:.94,alpha:sat((flareLife-age)*2.15)*intensity})
}
function billboards(list,v,software=false){
 const out=[],R=v.R,U=v.U,F=v.F;
 for(const p of list)if(p&&p.plume&&p.alpha!==0){
  const x=p.x-v.x,y=p.y-v.y,z=p.z-v.z,d=x*F[0]+y*F[1]+z*F[2];
  if(p.plume==='decoy'){
   if(d<=.9||d>=334)continue;
   const X=x*R[0]+y*R[1]+z*R[2],Y=x*U[0]+y*U[1]+z*U[2];
   const r=.5*p.scale*max(1,d*.011),h=r*(p.aspect??1);
   const alpha=p.alpha*sat((334-d)/88)*sat((d-.9)*.54);
   if(alpha>.004&&abs(X)<=d*v.hx+r&&abs(Y)<=d*v.hy+h)out.push({x:X,y:Y,d,r,h,t:2.375,alpha});
   continue
  }
  const decoyTrail=p.plume==='decoySmoke',smoke=decoyTrail||p.plume==='signalSmoke';
  const ribbon=smoke||p.plume==='motor'||p.plume==='vortex',glow=p.plume==='glow'||p.plume==='nozzle';
  const tail=glow||p.plume==='exhaust'||ribbon;
  const signal=p.plume==='signalRed'?1.6:p.plume==='signalWhite'?1.7:p.plume==='signalGreen'?1.8:0;
  if(d<NEAR||d>(decoyTrail?334:signal||smoke?720:p.burst&&v.cinema?650:tail||v.cinema?530:380))continue;
  // Bound the apparent size of the star independently of the thin trail.
  // Its core stays legible at range, including at the lower VR resolution.
  const radius=(p.scale||1)*.5;
  const r=signal?min(d*v.hy*.17,max(radius,d*v.hy*(.047+.026*(p.power??1)))):
          smoke?max(radius,d*v.hy*.0044):
          p.windowShot?max(radius,d*v.hy*(glow?.007:.005)):radius;
  const X=x*R[0]+y*R[1]+z*R[2],Y=x*U[0]+y*U[1]+z*U[2];
  if(software&&p.burst){
   const h=p.height*.5;
   if(abs(X)<=d*v.hx+r&&abs(Y)<=d*v.hy+h)out.push({x:X,y:Y,d,r,h,t:.32,alpha:p.alpha,burst:p.burst,hot:p.hot});
   continue
  }
  if(ribbon){
   const motor=p.plume==='motor';
   const dx=p.dx*R[0]+p.dy*R[1]+p.dz*R[2],dy=p.dx*U[0]+p.dy*U[1]+p.dz*U[2];
   const dz=p.dx*F[0]+p.dy*F[1]+p.dz*F[2];
   const alpha=p.alpha*(decoyTrail?sat((334-d)/88):smoke?sat((720-d)/92):sat((530-d)/54));
   if(d+dz<=NEAR||abs(X+dx*.5)>max(d,d+dz)*v.hx+r+abs(dx)*.5||
      abs(Y+dy*.5)>max(d,d+dz)*v.hy+r+abs(dy)*.5)continue;
   const vx=dx-X*dz/d,vy=dy-Y*dz/d,len=Math.hypot(vx,vy);
   if(software){
    const steps=decoyTrail?min(10,max(1,Math.ceil(len/(r*1.35)))):smoke?min(24,max(1,Math.ceil(len/r))):motor?15:3;
    for(let i=0;i<steps;i++){
     const q=smoke?(i+.5)/steps:i/steps;
     out.push({x:X+dx*q,y:Y+dy*q,d:d+dz*q,r:decoyTrail?max(r*1.28,len*.88/steps):r*(smoke?1.18:1.5),t:smoke?1.4:motor?2:1.25,
      alpha:alpha*(smoke?min(1,len/r)*(decoyTrail&&p.tip?q:1):motor?1-q:1)})
    }
    continue
   }
   if(len>.001){
    const e={x:X,y:Y,d,r,dx,dy,dz,nx:-vy/len,ny:vx/len,t:smoke?5:motor?4:3,alpha};
    if(smoke){
     // Share the edge of adjacent quads before sorting by depth so bends
     // in the plume have neither open cracks nor overlapping dark bands.
     e.flow=p.flow;e.flowEnd=p.flowEnd;
     if(decoyTrail&&p.tip)e.startAlpha=0;
     const prev=out[out.length-1];
     if(prev?.t===5&&abs(prev.x+prev.dx-X)+abs(prev.y+prev.dy-Y)+abs(prev.d+prev.dz-d)<.001){
      const k=(prev.r+r)*.25;
      prev.endX=e.startX=k*(prev.nx+e.nx);
      prev.endY=e.startY=k*(prev.ny+e.ny);
      prev.endAlpha=e.startAlpha=(prev.alpha+alpha)*.5
     }
    }
    out.push(e)
   }
   continue
  }
  if(abs(X)>d*v.hx+r||abs(Y)>d*v.hy+r)continue;
  const t=signal||(p.plume==='led'?2.25:p.plume==='dust'?.54:p.plume==='fire'?.72:p.plume==='trail'?.558:glow?2:p.plume==='exhaust'?1.25:.32);
  out.push({x:X,y:Y,d,r,t,alpha:sat(p.alpha??.6)*(signal?sat((720-d)/92):tail||v.cinema?sat((530-d)/54):1)})
 }
 return out.sort((a,b)=>b.d-a.d)
}
// Broken wisps at three depths in the observer camera. Both eyes see
// the same 3D layer, behind the timecode and in front of the ground.
// The film clock also drives parallax during fast camera transfers.
function observerClouds(out,v,cam){
 const t=cam.cloudTime??cam.time??0;
 for(let i=0;i<3;i++){
  const d=36+i*21,u=(t*(.33-i*.064)+i*.357+.09)%1;
  const x=(u*2-1)*(v.hx+1.45*v.hy)*d;
  const y=(i===1?-1:1)*(.69+.19*sin(4*u+i*7)+.09*i)*v.hy*d;
  for(let j=-1;j<=1;j++){
   const w=d*v.hy*(.64+.16*cos(1.7*i+2*j));
   const X=x+j*d*v.hy*.48;
   if(abs(X)>d*v.hx+w+.09)continue;
   out.push({x:X,y:y+.13*d*v.hy*sin(9*i+2*j+u*5),d,r:w,h:w*(.47+.13*cos(i+4*j)),
    t:1.1,alpha:(j?.24:.32)*sat(u*9)*sat((1-u)*9)})
  }
 }
 out.sort((a,b)=>b.d-a.d)
}
function palette(hour,optic,effects){
 const h=((hour??12)%24+24)%24;
 let [top,horizon,sun,storm,edge,ambient]=G.SkyCycle.lighting(h);
 const night=h<5||h>=21;
 const arc=night?((h+3)%24)/8:(h-5)/16,az=(arc-.5)*PI,alt=sin(arc*PI)*(night?.82:1.10)-.037;
 const dir=[sin(az)*cos(alt),sin(alt),-cos(az)*cos(alt)];
 const dark=sat((abs(h-13)-5.8)/2.3);
 let black=0;
 const ir=optic===2;
 const day=ir?0:sat((6.3-abs(h-13))/2.7);
 const fog=horizon.map((z,i)=>[169,175,177][i]*day+(1-day)*(z*(.66-.08*dark)+ambient[i]*.23+5));
 const light=ambient.map((z,i)=>day+(1-day)*(.86*z/255+.21+(.04-.05*dark)*i));
 // The thermal transfer curve runs on unlit material values at every hour.
 // Its sky stays cool at midday. Do not send daylight through the night LUT.
 if(ir){
  const grey=l=>[l,l,l];
  top=grey(10);horizon=grey(52);storm=grey(17);edge=grey(46);sun=grey(9);
  light.fill(1);fog.fill(74)
 }else if(!optic){
  // Dark adaptation only affects moonlit ambient colour. Keep local light
  // sources emissive and let both amplified cameras retain their gain.
  const t=sat((abs(h-13)-6.83)/1.44),k=t*t*(3-2*t);
  // Lower the black point before adding local lights, preserving detail
  // on pale facades. Cut cloud illumination less than the clear sky.
  black=.023*k;
  for(let i=0;i<3;i++){
   light[i]*=1-(.687-.045*i)*k;
   fog[i]*=1-.74*k;
   top[i]*=1-.77*k;horizon[i]*=1-.73*k;
   storm[i]*=1-.624*k;edge[i]*=1-.659*k
  }
 }
 const points=[];
 for(const p of effects||[])if(p&&p.power>0&&points.length<4)points.push([p.x,p.y,p.z,min(4,p.power)]);
 // Both discs cross below the horizon before the other starts to rise.
 const fade=sat((alt+.03)*8);
 return {day,black,top,horizon,sun:sun.map(t=>t*fade),storm,edge,dir,dark,fog,light,points,optic:optic|0}
}
// Deterministic noise texture. Seven octave tiling fBm with blue horizon haze.
let weatherMap=null;
function weather(){
 if(weatherMap)return weatherMap;
 let seed=703117;
 const out=new Float32Array(256*256),tile=new Uint8Array(256*256);
 for(let w=4;w<=256;w*=2){
  const gain=.43*Math.pow(4/w,.7),grain=new Float32Array(w*w);
  for(let i=0;i<grain.length;i++)grain[i]=((seed=seed*16807%2147483647)/2147483647)*gain;
  for(let y=0;y<256;y++){
   let f=y*w/256,j=f|0,b=f-j;b*=b*(3-2*b);
   let v=j*w,u=((j+1)%w)*w;
   for(let x=0;x<256;x++){
    let g=x*w/256,i=g|0,l=(i+1)%w,a=g-i;a*=a*(3-2*a);
    out[y*256+x]+=(grain[v+i]*(1-a)+grain[v+l]*a)*(1-b)+(grain[u+i]*(1-a)+grain[u+l]*a)*b
   }
  }
 }
 for(let i=0;i<out.length;i++)tile[i]=max(0,min(255,round((out[i]-.16)*308)));
 weatherMap=tile;return tile
}
// Ambient occlusion baked once from the static scene. The projection is
// sheared to keep sheltered ground visible even along flat walls.
function cover(cells,leaves,n=1024){
 const map=new Uint8Array(n*n),q=n/1024;
 for(const o of cells){
  if(o.filmOnly||o.lod===1||o.lod===2)continue;
  const m=o.pos;
  for(let i=0;i<o.n;i+=15){
   const H=m[i+1],I=m[i+6],J=m[i+11];
   if(max(H,I,J)<1)continue;
   const a=(m[i]+.86*H+62.5)*q-.5,b=(m[i+2]-.51*H+62.5)*q-.5,c=(m[i+5]+.86*I+62.5)*q-.5,d=(m[i+7]-.51*I+62.5)*q-.5,e=(m[i+10]+.86*J+62.5)*q-.5,f=(m[i+12]-.51*J+62.5)*q-.5;
   const A=c-a,B=d-b,C=e-a,D=f-b,det=A*D-B*C;
   if(abs(det)<.24)continue;
   const x0=max(0,Math.ceil(min(a,c,e))),x1=min(n-1,floor(max(a,c,e))),
         y0=max(0,Math.ceil(min(b,d,f))),y1=min(n-1,floor(max(b,d,f)));
   const ux=D/det,vx=-B/det;
   const mat=o.rgba[i+3]>>>24,leaf=mat>=54&&mat<=104;
   const du=(o.rgba[i+8]>>>24)-mat,dv=(o.rgba[i+13]>>>24)-mat;
   for(let y=y0;y<=y1;y++){
    let u=(x0-a)*ux-(y-b)*C/det,v=(x0-a)*vx+(y-b)*A/det;
    for(let x=x0,i=y*n+x;x<=x1;x++,i++,u+=ux,v+=vx){
     if(u<0||v<0||u+v>1)continue;
     if(leaf){
      const h=m[i+4]*(1-u-v)+m[i+9]*u+m[i+14]*v;
      const x=mat+du*u+dv*v,k=x>79?1:0;
      const j=((floor(256*(k+(x-54-28*k)/22))&511)+floor(281+226*h)*512)*4+3;
      if(leaves[j]<104+29*h)continue;
     }
     const h=(H+(I-H)*u+(J-H)*v)*4;
     if(h>map[i])map[i]=min(255,h)
    }
   }
  }
 }
 return map
}
function backdrop(canvas,w,h){
 if(!canvas.clientWidth||!canvas.clientHeight)return [w,h];
 return [canvas.clientWidth,canvas.clientHeight]
}
const sources={};
// A repeatable, tileable close-up material. R = directional relief of grit
// and stones, G = straw and dead leaves, B = fractures, A = upright grass.
// Generated once, then filtered by the GPU for the entire district.
(function(G){
'use strict';
const size=512,mask=size-1;
function make(){
  const data=new Uint8ClampedArray(size*size*4);
  let seed=298159;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const at=(x,y)=>4*((x&mask)+size*(y&mask));
  for(let i=0;i<data.length;i+=4)data[i]=125+(rand()+rand()-1)*88;
  function dot(x,y,k,ink){
    const j=at(x,y)+k;
    data[j]=Math.max(ink,data[j]);
  }
  function line(a,b,c,d,k,amount){
    const n=Math.max(Math.abs(c-a),Math.abs(d-b),1);
    for(let i=0;i<=n;i++){
      const x=a+(c-a)*i/n,y=b+(d-b)*i/n,X=Math.floor(x),Y=Math.floor(y),u=x-X,v=y-Y;
      dot(X,Y,k,(1-u)*(1-v)*amount);dot(X+1,Y,k,u*(1-v)*amount);
      dot(X,Y+1,k,(1-u)*v*amount);dot(X+1,Y+1,k,u*v*amount);
    }
  }
  function crack(x,y,a,n,depth){
    for(let i=0;i<n;i++){
      a+=rand()*.83-.415;
      const length=2+rand()*5;
      const u=x+Math.sin(a)*length,v=y+Math.cos(a)*length;
      line(x,y,u,v,2,330*(1-i/(n+2))**.45);
      if(depth&&rand()<.13)crack(u,v,a+(rand()<.5?1:-1)*1.23,3+rand()*7,depth-1);
      x=u;y=v;
    }
  }
  for(let i=0;i<32;i++)crack(rand()*size,rand()*size,6.28*rand(),7+rand()*28,2);
  // A stone has a shaded side, a small cast shadow and a glint on its lip.
  for(let i=0;i<6750;i++){
    const x=rand()*size,y=rand()*size,r=.49+4.7*rand()**7,b=r*(.43+.64*rand());
    const albedo=rand()*95+86;
    for(let z=Math.floor(y-b-1);z<y+b+1;z++)for(let u=Math.floor(x-r-1);u<x+r+2;u++){
      const px=(u-x)/r,py=(z-y)/b,rr=px*px+py*py;
      const j=at(u,z);
      if(rr<1)data[j]=albedo-px*71+py*48-rr*32;
      else if((px-.42)**2+(py+.21)**2<1.38)data[j]*=.49;
    }
  }
  for(let i=0;i<460;i++){
    const x=rand()*size,y=rand()*size,dir=rand()*6.28;
    for(let j=0;j<20;j++){
      const a=dir+rand()*2.9,l=2+rand()*14;
      const u=x+(rand()-.5)*34,v=y+(rand()-.5)*34;
      line(u,v,u+Math.cos(a)*l,v+Math.sin(a)*l,1,80+rand()*320);
    }
  }
  // Fine, split silhouettes prevent the crossed grass cards from forming
  // a solid wall when the headset is close to the verge.
  for(let i=0;i<64;i++){
    const x=rand()*size,h=30+rand()**2*248;
    for(let j=0;j<14;j++){
      const length=h*(.41+rand()*.58);
      let u=x+rand()*19,v=0;
      const lean=(rand()-.47)*length*.77;
      for(let k=1;k<=8;k++){
        const a=k/8,c=x+lean*a*(.43+a*.57),d=a*length;
        line(u,v,c,d,3,420-k*18);
        if(k<6)line(u+1,v,c+1,d,3,350-k*21);
        if(k===6&&j%3===0)line(c,d,c+lean*.19+2,d+15,3,305);
        u=c;v=d;
      }
    }
  }
  // Two additional silhouettes in the unused upper half of the alpha
  // channel. Stems bifurcate into fans with small, uneven leaf clusters.
  for(let atlas=0;atlas<2;atlas++){
    const base=atlas*256+128;
    for(let i=0;i<31;i++){
      const side=rand()*2-1;
      const age=.38+Math.pow(rand(),.72)*.61;
      const h=185*age*(1-(atlas?.21:.50)*side*side);
      const width=(atlas?86:95)*side;
      let x=base+side*25,y=281;
      for(let j=1;j<=7;j++){
        const t=j/7;
        const a=base+width*(.23+.77*t)+(rand()-.5)*8,b=281+t*h;
        for(let k=0;k<3-t*2;k++)line(x+k,y,a+k,b,3,300);
        const tips=j<2?1:3;
        for(let f=0;f<tips;f++){
          const dx=(rand()-.5)*47,dy=rand()*25+5;
          line(a,b,a+dx,b+dy,3,260);
          for(let l=0;l<24;l++){
            const u=rand(),px=Math.floor(a+dx*u+(rand()+rand()-1)*18);
            const py=Math.floor(b+dy*u+(rand()+rand()-1)*14);
            if(Math.abs(px-base)>119||py>503||py<282)continue;
            const ink=141+rand()*120;
            const s=rand()<.5?1:-1;
            for(let k=-2;k<=2;k++)for(let v=-1;v<=1;v++){
              dot(px+k,py+v+Math.round(k*.62*s),3,ink*(1-.09*Math.abs(k)));
            }
          }
        }
        x=a;y=b;
      }
    }
  }
  return new Uint8Array(data.buffer);
}
G.Soil={size,make};})(sources);
// The relief of each ПО-2 slab is painted once into a two-tile atlas.
// Both eyes use the same mip chain. No per-diamond geometry or draw calls.
(function(G){
'use strict';
const {floor,abs,cos,sin,hypot,min,max,PI}=Math;
const size=512;
function texture(){
  const pixels=new Uint8ClampedArray(size*size*4);
  let seed=12764;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const fract=x=>x-floor(x),sat=x=>min(1,max(0,x));
  for(let tile=0;tile<2;tile++){
    const offset=tile*size*256;
    const mark=new Float32Array(size*256),streak=new Float32Array(size);
    for(let i=0;i<145;i++){
      const origin=rand()*size,w=2+rand()**3*23,value=rand()-.34;
      for(let x=max(0,floor(origin-w));x<min(size,origin+w);x++)streak[x]+=value*(1-abs(x-origin)/w);
    }
    function nick(x,y,k){
      if(x>=0&&x<size&&y>=0&&y<256)mark[floor(x)+floor(y)*size]+=k;
    }
    // Chipped aggregate and thin, branching hairline fractures.
    for(let i=0;i<2100;i++){
      const x=rand()*size,y=rand()*256,r=.38+rand()**10*(tile?3:1.75);
      for(let j=-floor(r);j<=r;j++)for(let u=-floor(r);u<=r;u++)
        if(j*j+u*u<=r*r)nick(x+u,y+j,j<0?19:-28);
    }
    function crack(x,y,t,n,branch){
      for(let i=0;i<n;i++){
        if((i%5)===0)t+=(rand()-.5)*.84;
        const u=(rand()-.5)*.99;
        x+=cos(t)+u;y+=sin(t)-u;
        nick(x,y,-52);nick(x-1,y,16);nick(x+1,y,-16);
        if(branch&&rand()<.026)crack(x,y,t+1.12,26,false);
      }
    }
    if(tile){crack(371,264,-1.47,167,true);crack(93,1,.97,73,true);}
    for(let y=0;y<256;y++)for(let x=0;x<size;x++){
      const id=x+y*size,at=(id+offset)*4;
      const edgeX=min(x,511-x),edgeY=min(y,255-y);
      const noise=rand()+rand()-1;
      const erosion=mark[id]+noise*21;
      const wet=streak[x]*sat((y-109)/146);
      let value=163+erosion-wet*23;
      const edge=min(edgeX-20,y-29,237-y);
      if(edge>0){
        // A square lattice on the diagonal. Each tile has four faces
        // with a light top and a shaded lower slope under overcast light.
        const u=(x-20)*7/471,v=(y-29)*3/208;
        const a=2*fract(u+v)-1,b=2*fract(u-v)-1;
        const d=max(abs(a),abs(b)),upper=abs(a)>abs(b)?a:-b;
        value+=sat((.97-d)*6)*(upper<0?-29:30)+11*(a+b);
        value-=38*sat((d-.93)*14);
        if(edge<4)value-=42-7*edge;
      }else{
        value+=edge>-5?20:edge>-10?-27:0;
        if(edgeY<5||edgeX<6)value-=61;
        if(y<16)value-=22;
      }
      const stain=sat((64-y)/54+streak[x]*.17+noise*.09);
      const oxide=tile?sat((y-60)*.007)*max(0,wet-.39)*17:0;
      value-=26*stain;
      pixels[at]=value+2+oxide;
      pixels[at+1]=value+1+stain*2-oxide*.76;
      pixels[at+2]=value-1-8*stain-oxide;
      pixels[at+3]=255;
    }
  }
  return new Uint8Array(pixels.buffer);
}
G.Precast={size,texture};})(sources);
function textureData(){
  const n=256,bytes=new Uint8ClampedArray(n*n*4);
  let seed=712312;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const a=Float32Array.from({length:n*n},rand);
  function noise(x,z,step){
    const u=x/step,v=z/step,i=u|0,j=v|0,mask=(n/step)-1;
    let s=u-i,t=v-j;s=s*s*(3-2*s);t=t*t*(3-2*t);
    const l=a[j*n+i]*(1-s)+a[j*n+((i+1)&mask)]*s;
    const r=a[((j+1)&mask)*n+i]*(1-s)+a[((j+1)&mask)*n+((i+1)&mask)]*s;
    return l*(1-t)+r*t;
  }
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const i=(z*n+x)*4;
    const b=noise(x,z,32),c=noise(x,z,16),d=noise(x,z,8),e=noise(x,z,4),f=noise(x,z,2),g=rand();
    bytes[i]=(b*.37+c*.26+d*.17+e*.11+f*.06+g*.03-.5)*410+127;
    bytes[i+1]=(g*.58+f*.26+e*.16)*255;
    bytes[i+2]=Math.max(0,1-Math.abs(.5-(c*.67+d*.22+f*.11))*24)*255;
    bytes[i+3]=255*(.45*d+.33*e+.22*g);
  }
  return new Uint8Array(bytes.buffer);
}

const glCommon=`
uniform float optic,waterTime;
uniform vec4 channel;
vec3 cameraFilm(vec3 c,float hot){
 // Local coordinates keep both lens centres aligned in stereo.
 vec2 st=fract(gl_FragCoord.xy*channel.xy);
 vec2 p=st*2.-1.;
 float r2=dot(p,p);
 float rim=1.-mix(.13,.25,channel.w)*smoothstep(.35,1.7,r2);
 bool rose=optic>2.5;
 bool tube=rose||(optic>.5&&optic<1.5);
 float l=max(0.,dot(c,vec3(.28,.57,.15)));
 if(tube){
   float radial=1.-smoothstep(.01,1.59,r2);
   // Same phosphor gain and lens falloff for both NV cameras.
   // Increase separation in the middle tones before applying the lens.
   // Roll off bright roofs gently, keeping headroom for actual flashes.
   float raw=.014+1.44*sqrt(l)+.63*l;
   float value=raw*(.60+.412*smoothstep(.22,1.05,raw))*(.29+.865*radial);
   float excess=max(0.,value-.87);
   value-=.66*excess*excess/(.13+excess);
   float high=max(0.,value-.82);
   if(rose){
     // Recover scene colour in the midtones without boosting sensor black.
     // Neutral surfaces retain the pink/violet tint, flashes roll off to white.
     vec3 chroma=clamp((c-l)/(.085+l),vec3(-.8),vec3(.8));
     float colorGain=.94*value*(1.-.75*smoothstep(.72,1.30,value));
     c=max(vec3(0.),vec3(.807,.624,.845)*value+vec3(.55,.45,.12)*high+colorGain*chroma);
   }else{
     float green=max(0.,(value-.45)*1.24+.45);
     c=vec3(.173,1.,.364)*green+vec3(.44,.13,.41)*high;
   }
 }else if(optic>1.5){
   // White-hot. Lift deep shade without destroying facade edges; reserve
   // the upper shoulder for flashes, leaving headroom above metalwork.
   float base=.127+.78*l/(.72+.56*l);
   float warm=.348+.838*l/(.465+.945*l);
   c=vec3(min(1.,mix(base,warm,hot)));
   rim=mix(1.,rim,.42);
 }
 return c*rim;
}`;
// Orthographic paint pass adapted from Original/village.js. All the tiny
// patches, track marks and chipped verges live in a single RGB5_A1 texture.
// A bit of road coverage is enough. Bilinear filtering softens the transition.
function pavement(plan,n){
 const dst=new Uint16Array(n*n),k=n/1024;
 let seed=0x5ca7a9;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const range=(a,b)=>a+(b-a)*rand(),pick=a=>a[floor(rand()*a.length)];
 const ink=(rgb,road=0)=>{
  const R=min(31,round((rgb>>>16)*.125)),G=min(31,round(((rgb>>>8)&255)*.125)),B=min(31,round((rgb&255)*.124));
  return (R<<11)|(G<<6)|(B<<1)|road
 };
 dst.fill(ink(0x81765c));
 const point=(x,z)=>[(x+62)*k-.5,(z+62)*k-.5];
 function paint(p,c){
  // Scan convex and non-convex silhouettes in the same fixed-size buffer.
  let lo=n,hi=0;
  for(let i=0;i<p.length;i++){lo=min(lo,p[i][1]);hi=max(hi,p[i][1])}
  const a0=max(0,Math.ceil(lo)),a1=min(n-1,floor(hi));
  for(let y=a0;y<=a1;y++){
   let l=n,r=-1;
   for(let j=0,i=p.length-1;j<p.length;i=j++){
    const a=p[i],b=p[j];
    if((a[1]<=y)===(b[1]<=y))continue;
    const x=a[0]+(b[0]-a[0])*((y-a[1])/(b[1]-a[1]));
    l=min(x,l);r=max(x,r)
   }
   const x0=max(0,Math.ceil(l)),x1=min(n-1,floor(r));
   if(x1>=x0)dst.fill(c,y*n+x0,y*n+x1+1)
  }
 }
 function oval(x,z,dx,dz,across,along,c,N){
  const pts=[];
  for(let i=0;i<N;i++){
   const a=2*PI*i/N,s=range(.71,1.15),b=across*s*cos(a),t=along*s*sin(a);
   pts.push(point(x+dx*t+dz*b,z+dz*t-dx*b))
  }
  paint(pts,c)
 }
 const palette=[0x7b745c,0x877b5e,0x6a6655,0x756b56,0x928363,0x69664f];
 for(let i=0;i<855;i++){
  const a=range(0,PI);
  oval(range(-62,962),range(-62,962),cos(a),sin(a),range(5,32),range(3,19),ink(pick(palette)),8)
 }
 for(const [i,poly] of (plan?.fields||[]).entries())paint(poly.map(q=>point(...q)),ink(palette[(i*5)%palette.length]));
 const main=new Set((plan?.trusses||[]).flatMap(b=>b.upper));
 const list=(plan?.edges||[]).filter(e=>!main.has(e.id)).sort((a,b)=>b.i-a.i);
 for(const edges of [true,false])for(const e of list){
  const [x,z]=e.a,len=e.w,w=[4.5,3.3,2.3,1.9][e.i],dirt=e.dirt||w<2.5;
  const dx=(e.b[0]-x)/len,dz=(e.b[1]-z)/len;
  const pt=(s,o)=>point(x+dx*s+dz*o,z+dz*s-dx*o);
  const strip=(l,r,s,t,c)=>paint([pt(s,l),pt(s,r),pt(t,r),pt(t,l)],c);
  if(edges){strip(-w-1.42,w+1.12,-.72,len+.72,ink(0x71634f));continue}
  const asphalt=dirt?0x776955:pick([0x505459,0x55575a,0x484e53,0x505357]);
  strip(-w,w,-.78,len+.78,ink(asphalt,1));
  if(dirt){
   for(const u of [-.87,.87]){
    strip(u-.31,u+.31,-.23,len+.14,ink(0x594b3d,1));
    strip(u-.14,u+.18,-.21,len+.12,ink(0x493d32,1))
   }
   for(let d=0;d<len-1;d+=3.8){
    const v=sin(d*.7+x)*.12;
    strip(v-.38,v+.38,d,d+2.9,ink(0x806c52,1))
   }
  }else if(len>5&&rand()<.6){
   const off=rand()<.5?1.6:-1.6;
   for(const u of [off-.78,off+.78])strip(u-.115,u+.115,1,len*.9,ink(0x42464b,1))
  }
  if(len<5)continue;
  for(let j=0;j<len/3.5;j++){
   const d=range(.1,len),sgn=rand()<.5?1:-1,u=x+dx*d,v=z+dz*d,o=sgn*(w+range(-.17,.82));
   oval(u+dz*o,v-dx*o,dx,dz,range(.2,.72),range(.4,2.4),ink(pick([0x76664d,0x5f5a4f,0x676054]),1),6);
   if(rand()<.4){
    const q=range(-.72,.72)*w;
    oval(u+dz*q,v-dx*q,dx,dz,range(.15,.83),range(.3,1.97),ink(dirt?0x615a4b:pick([0x42464a,0x626364,0x41464b,0x4a4b4d]),1),7)
   }
  }
 }
 return dst
}
function webgl(gl,cells,plan){
 const ve=`precision highp float;
 attribute vec3 p;
 attribute float relief;
 attribute vec4 col;
 uniform mat3 basis,cam;
 uniform vec3 delta,eye;
 uniform vec2 lens,clipZ;
 uniform vec4 lights[4];
 varying mediump float flash;
 varying highp vec3 wp,local;
 varying mediump vec4 tint;
 void main(){
  vec3 v=basis*p.xyz+delta;
  vec3 a=cam*v;
  gl_Position=vec4(a.xy*lens,a.z*clipZ.x+clipZ.y,a.z);
  wp=v+eye;local=vec3(p.x,relief,p.z);tint=col;
  if(col.a>.515&&col.a<.699){
    float mat=col.a*255.,tile=step(155.,mat);
    local.x=(mat-136.-tile*22.)/16.;local.z=tile;
  }
  flash=0.;
  for(int j=0;j<4;j++){
   vec3 e=v-lights[j].xyz;
   // Negative intensity flags a low, tightly localised source.
   float falloff=lights[j].w<0.?.048:.009;
   flash+=abs(lights[j].w)/(1.+dot(e,e)*falloff);
  }
 }`;
 const fr=`precision highp float;
 varying highp vec3 wp,local;
 varying mediump vec4 tint;
 varying mediump float flash;
 uniform vec3 eye,light,fog;
 uniform sampler2D detail,sunDepth,loam,concrete,surface;
 uniform float mobile,hot,soot,day,aerial,blackLevel;
 uniform vec4 flashLight;
 `+glCommon+`
 void main(){
 float h=local.y;
 bool mapped=abs(tint.a*255.-237.)<.48;
 bool terrain=mapped||abs(tint.a*255.-233.)<1.45;
 float viewDist=length(wp-eye);
 vec2 p=tint.a>.87?local.xz:vec2(tint.a>.6?local.x:local.z,local.y);
 bool slab=tint.a>.515&&tint.a<.699;
 if(slab)p=vec2(dot(wp.xz,vec2(.853,.617)),wp.y);

 bool bush=tint.a>.08 && tint.a<.18;
 bool hedge=tint.a>.20 && tint.a<.42;
 float leaves=1.;
 if(hedge){
   float variant=step(.31,tint.a);
   float across=(tint.a*255.-54.-28.*variant)/22.;
   vec2 uv=vec2(.5*(variant+across),.55+.442*h);
   leaves=texture2D(loam,uv).a;
   if(leaves<.41+.115*h)discard;
   p=vec2(across*4.55+variant*2.7,h*3.7);
 }else if(bush){
   p=vec2(local.x+.76*local.z,.14*h);
   vec4 blades=texture2D(detail,p*vec2(.101,.34));
   float across=(tint.a*255.-24.)/18.;
   float blade=texture2D(loam,vec2(across*.58+p.x*.042,.008+.442*h)).a;
   if(blade*.71+blades.r*.29<.305+.157*h+.56*smoothstep(.28,.508,abs(across-.5)))discard;
 }
 vec4 soil=texture2D(detail,p*.032);
 vec4 grit=texture2D(detail,p*.305);
 float field=terrain?texture2D(detail,p*.005).r:0.;
 float ground=terrain?1.:0.;
 float road=0.;
 vec3 paint=tint.rgb;
 if(slab){
   vec2 uv=vec2(.005+.99*local.x,.5*(local.z+clamp(.019+h*.387,.012,.984)));
   paint*=texture2D(concrete,uv).rgb*1.04;
 }
 vec4 closeSoil=vec4(0.);
 if(terrain){
   vec2 weather=vec2(soil.r-.5,soil.a-.5)*.51+vec2(grit.r-.5,grit.g-.5)*.23;
   vec4 layer=vec4(tint.rgb,1.-step(.45,abs(tint.a*255.-233.)));
   if(mapped)layer=texture2D(surface,(wp.xz+62.+weather)/1024.);
   if(viewDist<40.)closeSoil=texture2D(loam,(p+vec2(.1,-.07)*soil.a)*.147);
   layer.a=smoothstep(.15,.83,layer.a);

   float hollow=1.-smoothstep(-1.5,2.35,wp.y);
   float bed=0.;
   paint=mix(layer.rgb,vec3(.29,.259,.195),bed*(1.-layer.a));
   paint*=1.-hollow*vec3(.17,.115,.18)*(1.-layer.a);
   paint+=vec3(.075,.067,.042)*hollow*(soil.r-.53);
   road=layer.a;
   float wild=1.-road;
   float slope=mapped?h:0.;
   float green=smoothstep(.445,.68,field*.41+soil.r*.37+grit.r*.22+.09*hollow);
   float wet=smoothstep(.58,.803,soil.a*.63+soil.r*.24+field*.18+.055*hollow);
   // Muted moss in hollows, ochre loam on ridges, darker wet clay at the verge.
   vec3 moss=mix(vec3(.403,.319,.236),vec3(.284,.303,.161),green);
   paint=mix(paint,moss,.54*wild);
   paint*=1.+slope*1.41;
   paint=mix(paint,paint*vec3(.59,.55,.56),wet*(.91-.51*road));
 }
 float far=smoothstep(8.,75.,viewDist);
 float eroded=clamp((soil.r-.46)*2.+(grit.a-.5)*.81,0.,1.);
 float textureLevel=(soil.r-.51)*.26+(grit.r-.5)*.31+(grit.g-.5)*.56+(soil.a-.5)*.28;
 textureLevel+=ground*((field-.5)*(.62-.33*road)-.24*soil.b-.13*grit.b+(.18-.28*road)*(soil.r-.5));
 vec3 col=paint*(1.+textureLevel*(1.02-.37*far)*(1.-.58*mobile));
 if(terrain){
   float localDetail=1.-smoothstep(5.,40.,viewDist);
   float cracks=closeSoil.b*(.35+.65*smoothstep(.32,.68,soil.r));
   float chaff=closeSoil.g*smoothstep(.27,.58,soil.a)*(1.-road);
   float stones=(closeSoil.r-.475)*1.17;
   col=mix(col,paint,.47);
   col*=1.+localDetail*(stones-.72*cracks);
   col+=vec3(.082,.074,.059)*stones*localDetail;
   col=mix(col,vec3(.668,.546,.337)*(.72+grit.a*.52),chaff*.86*localDetail);
   float puddle=smoothstep(.722,.819,soil.r*.58+soil.a*.27+grit.r*.155+.025*(field-.5));
   float graze=1.-clamp((eye.y-wp.y)/max(viewDist,.01),0.,1.);
   col=mix(col,vec3(.19,.178,.152)+vec3(.24,.278,.301)*graze*graze,
     puddle*(.78-.42*road)*(1.-far));
 }
 if(mobile>.5&&h>.085&&soot>=0.){
   // Continuous local-space dust, ochre splash and dried grey mud. The
   // pattern sticks to the vehicle during turns. White tabs stay clean.
   vec2 skin=p*vec2(.143,.118)+local.y*.029+vec2(.16,.33);
   vec4 mudA=texture2D(detail,skin);
   vec4 mudB=texture2D(detail,skin*3.1+vec2(.23,.04));
   float level=1.-smoothstep(.42,2.38,h);
   float mask=(1.-smoothstep(.51,.82,max(paint.r,paint.g)))*smoothstep(.1,.245,paint.g);
   mask*=1.-.82*smoothstep(.001,.036,paint.b-paint.r);
   float irregular=mudA.r*.67+mudB.r*.24+mudB.g*.09;
   float wet=smoothstep(.524,.685,irregular+.064*level);
   vec3 mud=mix(vec3(.325,.236,.153),vec3(.472,.462,.42),smoothstep(.415,.607,mudA.a+.15*(mudB.g-.5)));
   float flicks=smoothstep(.738,.86,mudB.g*.65+grit.r*.35);
   col=mix(col,mud*(.7+mudB.r*.46),mask*(.74*wet+.16*level+.21*flicks*level));
   col*=.92+.135*mudB.r;
 }
 if(bush)col*=(.74+.93*smoothstep(0.,.69,h))*(.64+.65*grit.g);
 if(hedge)col*=(.70+.64*smoothstep(.04,.83,h))*(.42+.71*grit.g+.40*leaves);
 if(!bush&&!hedge&&tint.a<.87&&h>.25){
   float seam=smoothstep(.494,.5,abs(fract(h*.33+.03)-.5));
   col*=1.-.12*seam;
   col*=1.-.17*smoothstep(.54,.89,texture2D(detail,p*vec2(.25,.025)).r)*eroded;
 }
 float rough=step(.09,h)*step(h,1.7);
 col*=1.-rough*.19*eroded;
 col+=ground*vec3(.042,.035,.01)*eroded;
 col+=road*vec3(.035,.044,.057)*smoothstep(.595,.82,soil.r);
 // Aged mortar and weather stains are stronger just above the ground.
 col*=1.-.21*(1.-smoothstep(.11,1.48,h))*(1.-ground)*(1.-mobile);
 // Relative vertex height is the exact water depth above the road mesh.
 // Break up the sky reflection with two moving, anisotropic ripple layers.
 if(abs(tint.a-.80784)<.009){
   vec3 V=normalize(eye-wp);
   vec2 wave=texture2D(detail,wp.xz*vec2(.035,.252)+waterTime*vec2(.009,-.027)).rg-.50;
   wave+=.56*(texture2D(detail,wp.zx*vec2(.68,.094)+vec2(.046,.018)*waterTime).ar-.5);
   float graze=pow(1.-clamp(V.y+.18*wave.x,0.,1.),3.);
   vec3 sky=mix(vec3(.33,.385,.414),vec3(.69,.70,.691),graze);
   float shallows=1.-smoothstep(.0,.54,h);
   vec3 silt=texture2D(surface,(wp.xz+62.)/1024.+wave*.00069).rgb;
   vec3 deep=mix(vec3(.136,.205,.211),vec3(.272,.285,.237),.36+.56*soil.a);
   col=mix(deep,silt*.85,shallows*.68);
   col=mix(col,sky,.31+.57*graze);
   col+=vec3(.086,.098,.113)*(wave.x+wave.y);
   col+=vec3(.35,.38,.38)*smoothstep(.26,.64,wave.x+wave.y)*(.24+.67*graze);
   float fringe=1.-smoothstep(.005,.097,h+.033*wave.x);
   col=mix(col,vec3(.46,.456,.379),fringe*(.29+grit.r*.45));
   // Spillway relief encodes aeration instead of ordinary river depth.
   // Advect the same detail map over the drop and along the foam train.
   if(h>2.9){
     vec2 flow=vec2(dot(wp.xz,vec2(.90,.43))-wp.y*.65,dot(wp.xz,vec2(-.43,.90)));
     vec2 wash=texture2D(detail,flow*vec2(.19,.62)-vec2(waterTime*.53,0.)).rg;
     float foam=smoothstep(.07,.96,h-3.+.73*(wash.g-.5)+.37*wave.x);
     col=mix(col,vec3(.74,.79,.74),foam*(.62+wash.r*.36));
   }
 }
 vec2 lightUV=(wp.xz+wp.y*vec2(.86,-.51)+62.5)/1024.;
 float height=texture2D(sunDepth,lightUV).r*63.75;
 float shade=smoothstep(.6,1.85,height-wp.y);
 float cover=texture2D(sunDepth,lightUV,2.2).r*63.75;
 shade=mix(shade,smoothstep(.31,2.1,cover-wp.y),.29);
 shade*=1.-smoothstep(465.,501.,max(abs(wp.x-450.),abs(wp.z-450.)));
 col*=mix(vec3(1.05,1.03,1.),vec3(.54,.61,.695),shade);
 col=mix(col,vec3(dot(col,vec3(.23,.71,.06))),.112);
 col=clamp((col-.255)*1.12+.252,0.,1.);
 col=col*vec3(.97,.989,1.02)+vec3(.009,.014,.02);
 if(soot<0.){
   // Older shells have exposed rust. Fresh ones retain an ashy carbon skin.
   vec4 flakes=texture2D(detail,p*.251+local.y*.046);
   float dark=smoothstep(.35,.68,flakes.r*.68+.2*soil.r+.12*grit.g);
   vec3 ash=vec3(.058,.055,.051)+vec3(.155,.146,.13)*flakes.a;
   float hot=step(1.5,-soot);
   float charred=clamp(.19+dark*.76+.36*hot,.16,.95);
   col=mix(col,ash,charred*smoothstep(.032,.15,h));
   col+=vec3(.19,.168,.132)*smoothstep(.68,.81,flakes.g)*(.2+dark*.73);
   col*=.81+.37*grit.a;
 }
 if(soot>0.){
   vec3 blackened=vec3(.048,.044,.042)+.113*soil.r+.032*grit.g;
   col=mix(col,blackened,soot*(.92-.13*grit.r));
 }
 bool ir=optic>1.5&&optic<2.5;
 if(ir){
   if(bush||hedge)col*=.695;
   if(abs(tint.a-.80784)<.009)col*=.55;
   // Cooler vegetation and wet soil contrast with sun-warmed roof slabs.
   col*=1.-ground*(.125+.104*field);
   col+=vec3(.069*road+.063*(1.-mobile)*step(.976,tint.a)*smoothstep(2.,6.,local.y));
   if(hot>.5)col*=.72+.35*smoothstep(-.02,1.58,local.y);
 }
 col=max(vec3(0.),col*light-blackLevel)+col*vec3(3.2,1.56,.63)*flash;
 if(flashLight.w>.001){
   vec3 rel=wp-flashLight.xyz;
   float glow=flashLight.w/(1.+.117*dot(rel,rel));
   col+=vec3(1.,.51,.138)*glow*(.56+.86*col);
 }
 // Looking down from the observer, much of the path lies above the haze.
 float falloff=aerial>.5?.000492:(ir?.00153:.00245);
 float density=1.-exp(-falloff*max(0.,viewDist-8.));
 density=mix(density,1.,smoothstep(aerial>.5?428.:272.,530.,viewDist));
 vec3 haze=mix(fog,mix(vec3(.525,.563,.60),vec3(.658,.68,.682),smoothstep(25.,245.,viewDist)),day);
 gl_FragColor=vec4(cameraFilm(mix(col,haze,density),hot*(1.-density)),1.);
}`;
 const skyV=`precision highp float;
 attribute vec2 corner;
 uniform vec2 span;
 uniform vec3 front,right,up;
 varying mediump vec3 ray;
 void main(){ray=front+right*corner.x*span.x+up*corner.y*span.y;gl_Position=vec4(corner,1.,1.);}`;
 const skyF=`precision highp float;
 varying mediump vec3 ray;
 uniform vec3 topSky,horizon,sun,storm,edge,dir,fog;
 uniform sampler2D clouds;
 uniform float dark,day;
 `+glCommon+`
 void main(){
  vec3 d=normalize(ray);
  float h=max(.0,d.y);
  if(d.y<=-.018){gl_FragColor=vec4(cameraFilm(fog,0.),1.);return;}
  // Two wind fields. A sheared low deck rolls below the higher wisps;
  // light catches the side facing the sun or moon. Four reads from the
  // existing mipmapped weather atlas, no extra volume or offscreen pass.
  vec2 sky=d.xz/(h+.138);
  vec2 wind=vec2(-.0083,.00265)*waterTime;
  vec2 upper=sky*vec2(.082,.137)+wind*.39;
  float high=texture2D(clouds,upper).r;
  vec2 uv=sky*vec2(.171,.243)+wind+high*vec2(.046,-.036);
  float body=texture2D(clouds,uv).r;
  float shadow=texture2D(clouds,uv+dir.xz*(.052*smoothstep(-.032,.101,dir.y))+vec2(.015,-.009)).r;
  float curl=texture2D(clouds,uv*3.23+wind*.53).r;
  float n=body*.61+high*.225+curl*.165;
  float cloud=smoothstep(.39-.083*day,.673-.092*day,n);
  float depth=smoothstep(.38,.84,n+.18*(shadow-body));
  float bright=clamp(.17+1.48*(body-shadow),0.,1.)*(1.-depth*.80);
  float halo=length(d-dir);
  float k=1./(1.+halo*halo*19.);
  float phase=smoothstep(.0,.13,h);
  vec3 ambient=mix(horizon,topSky,sqrt(min(1.,h*1.35)));
  ambient=mix(ambient,mix(vec3(.61,.675,.71),vec3(.225,.37,.49),sqrt(h)),day);
  vec3 under=mix(edge,storm,depth);
  under=mix(under,mix(vec3(.733,.743,.744),vec3(.196,.228,.273),depth)*(1.-.145*h),day);
  vec3 rim=sun*bright*(.068+.25*k+.068*(1.-day))*(1.-.69*dark);
  vec3 c=mix(ambient,under+rim,phase*cloud*.964);
  c+=sun*((.43*k+.42*k*k*k)*(1.-.73*dark)+(1.-smoothstep(.026,.029,halo))*.96)*(1.-cloud*.77);
  c=mix(fog,c,smoothstep(-.018,.117,d.y));
  gl_FragColor=vec4(cameraFilm(c,0.),1.);
 }
`;
 const plumeVS=`
 attribute vec3 p;
 attribute vec4 col;
 uniform vec2 lens,clipZ;
 uniform float eyeOffset;
 varying mediump vec4 tint;
 varying mediump float distanceToEye;
 void main(){
  gl_Position=vec4((p.xy-vec2(eyeOffset,0.))*lens,p.z*clipZ.x+clipZ.y,p.z);
  tint=col;distanceToEye=p.z;
 }`;
 const plumeFS=`
precision highp float;
varying mediump vec4 tint;
varying mediump float distanceToEye;
uniform sampler2D detail;
uniform float night;
`+glCommon+`
#define time waterTime
vec4 ember(vec3 c,float a,float hot){
 return vec4(cameraFilm(c,hot),a*tint.a);
}
void main(){
 vec2 d=tint.xy*2.-1.;
 if(tint.z>2.5){
   float edge=1.-smoothstep(.0,1.,abs(d.y));
   if(tint.z>4.5){
    // Break the older ribbon into translucent curls. The noise runs
    // along the ascent, without resetting at each segment or each eye.
    vec2 uv=vec2(tint.x,.053*d.y);
    float wear=1.-smoothstep(.05,.81,tint.a);
    float n=texture2D(detail,uv).r-.5;
    float m=texture2D(detail,uv*2.35+vec2(.73,.41)).r-.5;
    float wave=d.y+wear*(.55*n+.34*m);
    float shape=1.-smoothstep(.0,1.,abs(wave));
    float opacity=shape*mix(1.,clamp(.81+1.6*n+.9*m,.09,1.3),wear);
    vec3 col=mix(vec3(.97,.97,.95),vec3(.29,.32,.38),night);
    gl_FragColor=ember(col,opacity,.01);
   }else if(tint.z>3.5){
    float fade=1.-tint.x;
    vec3 col=mix(vec3(1.,.24,.037),vec3(1.,.98,.7),edge*fade);
    gl_FragColor=ember(col,edge*fade*fade,1.);
   }else gl_FragColor=ember(vec3(.83,.88,.94)*(1.-.78*night),edge,.04);
   return;
 }
 if(tint.z>1.){
   float q=dot(d,d);
   if(q>=1.)discard;
   if(tint.z>2.3125){
    float ray=1./(1.+1560.*d.y*d.y)+.54/(1.+1820.*d.x*d.x+6.*q);
    float hot=1.-smoothstep(.007,.112,q);
    float fall=(1.-q)*(1.-q);
    float glow=fall*(1.42/(.61+10.2*q)+.85*ray);
    vec3 col=mix(vec3(1.,.44,.064),vec3(1.,1.,.935),min(1.,hot+.33*ray));
    gl_FragColor=ember(col,min(1.34,glow),1.);
   }else if(tint.z>2.125){
    float point=1.-smoothstep(.004,.028,q);
    gl_FragColor=ember(vec3(1.,.026+.085*point,.019),4.*(point+.34*exp(-5.*q)*(1.-q)),.22);
   }else if(tint.z<1.17){
    vec2 p=d*.274+vec2(.012*time,-.021*time)+distanceToEye*vec2(.023,.011);
    float n=.62*texture2D(detail,p).r+.27*texture2D(detail,p*3.26).r+.11*texture2D(detail,p*7.8).r;
    float alpha=smoothstep(.04,.79,1.-q+(n-.54)*1.21)*(1.-smoothstep(.43,1.,q));
    vec3 col=mix(vec3(.67,.72,.765),vec3(.98,.985,.99),n);
    gl_FragColor=ember(col*(1.-.49*night),alpha,.0);
   }else if(tint.z>1.5&&tint.z<1.9){
    // A white-hot motor, coloured bloom and tapered diffraction spikes.
    vec3 halo=tint.z<1.65?vec3(1.,.035,.056):tint.z<1.75?vec3(.86,.95,1.):vec3(.033,1.,.15);
    vec2 a=abs(vec2(.995*d.x+.10*d.y,.995*d.y-.10*d.x));
    float b=.7071*(a.x-a.y);
    float beam=1./(1.+1600.*a.y*a.y)+.86/(1.+1750.*a.x*a.x+3.*q)+.64/(1.+2400.*b*b+6.*q);
    float star=beam*(1.-q)*(1.-q);
    float core=1.-smoothstep(.0022,.010,q);
    float bloom=(1.-q)*(1.-q)/(.72+(36.-22.*night)*q);
    float alpha=min(1.,bloom+.89*star);
    gl_FragColor=ember(mix(halo,vec3(1.),min(1.,core+.49*star)),alpha,1.);
   }else if(tint.z>1.5){
    float core=1.-smoothstep(.003,.128,q);
    vec3 col=mix(vec3(1.,.36,.055),vec3(1.,.995,.871),core);
    gl_FragColor=ember(col,(1.-q)*(1.-q)/(.72+3.46*q),1.);
   }else{
    vec2 p=d*.298+vec2(.035*time,-.091*time)+distanceToEye*vec2(.0041,.0026);
    float n=.66*texture2D(detail,p).r+.34*texture2D(detail,p*3.57+time*.084).r;
    float edge=(1.-smoothstep(.03,1.,q))*(.86+.31*n);
    vec3 col=mix(vec3(.46,.456,.415),vec3(.961,.946,.906),n)*(.97-.56*night);
    gl_FragColor=ember(col,edge*(1.-.36*smoothstep(82.,505.,distanceToEye)),.06);
   }
   return;
 }
 // Tags in the gaps of the compact plume palette carry the phase of a
 // burning ruin. Soot sheets turn in the wind while flames rise faster.
 if(tint.z<.24){
   float rr=dot(d,d);
   if(rr>=1.) discard;
   float seed=tint.z*6.831;
   vec2 p=d*.216+vec2(seed+time*.013,seed*4.68-time*.049);
   // The texture already carries fine noise in A. Keep the billows
   // legible over distant buildings with only two texture reads.
   vec2 flow=texture2D(detail,p).ra;
   vec2 n=texture2D(detail,p+.079*(flow-.5)).ra;
   float v=.53*n.x+.28*flow.x+.19*n.y;
   float edge=(1.-smoothstep(.59,1.,rr))*smoothstep(.17,.95,1.-rr+(v-.48)*1.13);
   float rim=smoothstep(.22,.91,rr+.25*d.y-.19*d.x);
   float shade=clamp(.08+.51*v+.26*n.x+.16*d.y-.23*d.x+.17*rim,0.,1.);
   vec3 col=mix(vec3(.049,.047,.045),vec3(.405,.391,.369),shade*shade);
   col*=1.-.72*night;
   gl_FragColor=ember(col,edge*exp(-.0022*distanceToEye),.0);
   return;
 }
 if(tint.z>.84){
   float phase=tint.z*10.;
   float y=tint.y;
   float drift=time*.44;
   vec2 uv=vec2(d.x*.27+phase,y*.46-drift);
   float fold=texture2D(detail,uv*.84).r;
   vec2 p=uv+vec2(.13*(fold-.5),-.18*drift);
   float f=texture2D(detail,p).r;
   float n=.53*f+.30*texture2D(detail,p*2.86+phase).r+.17*texture2D(detail,p*7.9+time*.09).r;
   float axis=d.x+(fold-.5)*y*.77;
   float shape=axis*axis*1.1+(.54+y)*y;
   float body=.94-shape+(n-.49)*1.43;
   float soft=(1.-smoothstep(.72,1.,abs(d.x)))*smoothstep(.00,.235,y)*(1.-smoothstep(.82,1.,y));
   float heat=clamp(body*.76+.36*n-.061,0.,1.);
   vec3 col=mix(vec3(.81,.125,.003),vec3(1.,.462,.019),smoothstep(.11,.55,heat));
   col=mix(col,vec3(1.,.984,.69),smoothstep(.54,.99,heat));
   gl_FragColor=ember(col,smoothstep(.03,.46,body)*soft*exp(-.00167*distanceToEye),.95);
   return;
 }
 if((tint.z>.63&&tint.z<.67)||(tint.z>.78&&tint.z<.81)){
   float q=dot(d,d);
   gl_FragColor=ember(mix(vec3(1.,.326,.024),vec3(1.,.83,.24),step(.77,tint.z)),
                      exp(-3.87*q)*(1.-smoothstep(.63,.99,q)),.86);
   return;
 }
 float dust=step(.52,tint.z)*(1.-step(.565,tint.z));
 float flame=step(.57,tint.z);
 float rr=dot(d,d);
 if(rr>=1.)discard;
 float q=tint.z*7.12;
 vec2 p=d*.247+vec2(q+time*.031,-time*(.063+flame*.39));
 float n=.66*texture2D(detail,p).r+.34*texture2D(detail,p*2.78).r;
 float r=rr+(.51-n)*.96;
 float edge=(1.-smoothstep(.12,1.02,r))*(1.-smoothstep(.78,1.,rr));
 float ridge=clamp(.07+1.05*n+.2*d.y-.19*d.x,0.,1.);
 vec3 smoke=mix(vec3(.059,.053,.05),vec3(.54,.534,.50),ridge*ridge);
 float heat=clamp((n-.27)*1.72-.43*r+.25,0.,1.);
 vec3 fire=mix(vec3(.43,.076,.008),vec3(1.,.51,.059),smoothstep(.0,.63,heat));
 fire=mix(fire,vec3(1.,.974,.787),smoothstep(.58,.98,heat));
 vec3 color=mix(smoke,fire,flame);
 vec3 loess=mix(vec3(.30,.249,.193),vec3(.76,.67,.54),n);
 color=mix(color,loess,dust);
 if(tint.z>.551&&tint.z<.564)color=vec3(.62,.67,.67)+.27*n;
 float alpha=edge*tint.a*(.46+n)*exp(-.006*distanceToEye);
 gl_FragColor=vec4(cameraFilm(color,flame),alpha);
}`;

 const buffers=new Set(),progs=[],arrays=new Set();
 const ext=gl.getExtension?.('OES_vertex_array_object');
 const vao=ext?.createVertexArrayOES?ext:null;
 const multi=gl.getExtension?.('WEBGL_multi_draw');
 function program(vs,fs){
  const prog=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
   const shader=gl.createShader(type);
   gl.shaderSource(shader,src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(prog,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  const result={prog};progs.push(prog);
  for(const s of (vs+fs).matchAll(/uniform\s+\w+\s+([^;]+);/g))for(let k of s[1].split(',')){
   k=k.trim().split('[')[0];result[k]=gl.getUniformLocation(prog,k==='lights'?'lights[0]':k)
  }
  for(const s of vs.matchAll(/attribute\s+\w+\s+(\w+);/g))result[s[1]]=gl.getAttribLocation(prog,s[1]);
  return result
 }
 function push(arr,target=gl.ARRAY_BUFFER){
  const b=gl.createBuffer();buffers.add(b);gl.bindBuffer(target,b);
  gl.bufferData(target,arr,gl.STATIC_DRAW);return b
 }
 function remove(o){
  if(o.array){vao.deleteVertexArrayOES(o.array);arrays.delete(o.array);o.array=null}
  for(const key of ['buffer','index'])if(o[key]){gl.deleteBuffer(o[key]);buffers.delete(o[key]);o[key]=null}
 }
 // Adjacent faces of a building often share vertices. Reuse them only
 // when position, packed material, tint AND height are byte-identical.
 // Compact on first upload, retaining the original CPU mesh for shadows
 // and context restoration. One scratch area serves all visible blocks.
 let table=new Uint32Array(0),verts=new Uint32Array(0),indices=new Uint16Array(0);
 function compactBlock(o){
  const n=o.n/5;
  if(n<36||n>65535)return false;
  const span=1<<(33-Math.clz32(n-1)),mask=span-1;
  if(table.length<span){
   table=new Uint32Array(span);verts=new Uint32Array(span/2*5);indices=new Uint16Array(span/2)
  }else table.fill(0,0,span);
  const a=o.rgba;
  let m=0;
  for(let i=0,k=0;i<o.n;i+=5,k++){
   const hash=Math.imul(a[i]^a[i+2],199)^Math.imul(a[i+1]^a[i+3],3182093)^a[i+4];
   let h=(hash^(hash>>>14))&mask;
   for(;;){
    const j=table[h]-1;
    if(j<0){
     table[h]=m+1;indices[k]=m/5;
     verts[m++]=a[i];verts[m++]=a[i+1];verts[m++]=a[i+2];verts[m++]=a[i+3];verts[m++]=a[i+4];
     break
    }
    if(a[i]===verts[j]&&a[i+1]===verts[j+1]&&a[i+2]===verts[j+2]&&a[i+3]===verts[j+3]&&a[i+4]===verts[j+4]){
     indices[k]=j/5;break
    }
    h=(h+1)&mask
   }
  }
  if(m*4+n*2>=o.n*4)return false;
  return m
 }
 function uploadBlock(o){
  const m=compactBlock(o);if(!m)return false;
  o.buffer=push(verts.subarray(0,m));o.index=push(indices.subarray(0,o.n/5),gl.ELEMENT_ARRAY_BUFFER);
  return true
 }
 function bindMesh(o,isBlock){
  if(vao){
   if(o.array){vao.bindVertexArrayOES(o.array);return}
   o.array=vao.createVertexArrayOES();arrays.add(o.array);vao.bindVertexArrayOES(o.array);
   gl.enableVertexAttribArray(obj.relief);gl.enableVertexAttribArray(obj.p);gl.enableVertexAttribArray(obj.col)
  }
  if(!o.buffer){
   if(!isBlock||!uploadBlock(o))o.buffer=push(o.pos)
  }else{
   gl.bindBuffer(gl.ARRAY_BUFFER,o.buffer);
   if(o.index)gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,o.index)
  }
  gl.vertexAttribPointer(obj.p,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(obj.relief,1,gl.FLOAT,false,20,16);
  gl.vertexAttribPointer(obj.col,4,gl.UNSIGNED_BYTE,true,20,12)
 }
 // Nearby cells share two buffers, but keep independent visibility. Each
 // page fits WebGL 1's unsigned-short indices, including on mobile WebViews.
 // Build once before play, so a turn never uploads an entire new district.
 const pages=[],visible=[],actors=[];
 if(typeof multi?.multiDrawElementsWEBGL==='function'&&cells.length&&cells.every(o=>o.n/5<=65535)){
  const ordered=cells.slice().sort((a,b)=>floor(a.cx/112)-floor(b.cx/112)||
    floor(a.cz/112)-floor(b.cz/112)||a.cx-b.cx);
  const V=new Uint32Array(65535*5),I=new Uint16Array(65535);
  for(let first=0;first<ordered.length;){
   const page={used:0};
   let end=first,vi=0,ii=0;
   while(end<ordered.length&&ii+ordered[end].n/5<=65535){
    const o=ordered[end++],n=o.n/5,m=compactBlock(o),base=vi/5;
    V.set(m?verts.subarray(0,m):o.rgba,vi);
    o.page=page;o.byteOffset=ii*2;
    for(let i=0;i<n;i++)I[ii++]=base+(m?indices[i]:i);
    vi+=m||o.n
   }
   page.buffer=push(V.subarray(0,vi));page.index=push(I.subarray(0,ii),gl.ELEMENT_ARRAY_BUFFER);
   page.counts=new Int32Array(end-first);page.offsets=new Int32Array(end-first);
   pages.push(page);first=end
  }
 }
 function batch(jobs){
  for(const p of visible)p.used=0;
  visible.length=actors.length=0;
  for(const job of jobs){
   const o=job.o,p=o.page;
   if(!p||job.b!==flat){actors.push(job);continue}
   if(!p.used)visible.push(p);
   p.counts[p.used]=o.n/5;p.offsets[p.used++]=o.byteOffset
  }
 }
 const sun=program(skyV,skyF),obj=program(ve,fr),sheet=push(new Float32Array([-1,-1,3,-1,-1,3]));
 // A single blended triangle only during overload. No framebuffer copy
 // or readback. The compass and instruments remain legible above it.
 const veil=program(`attribute vec2 corner;
 varying mediump vec2 uv;
 void main(){uv=vec2(.5,.5)+corner*vec2(.5,-.5);gl_Position=vec4(corner,0.,1.);}`,
 `precision mediump float;
 varying mediump vec2 uv;
 uniform vec4 pulse;
 uniform float rose;
 void main(){
  vec2 q=(uv-pulse.xy)*vec2(pulse.z,1.);
  float core=1./(1.+10.*dot(q,q));
  vec3 tube=mix(vec3(.32,1.,.51),vec3(.91,.70,1.),rose);
  gl_FragColor=vec4(mix(tube,vec3(1.),.78*core),pulse.w*(.45+.55*core));
 }`);
 function overexpose(a){
  const f=a.veil;
  gl.useProgram(veil.prog);gl.bindBuffer(gl.ARRAY_BUFFER,sheet);
  gl.enableVertexAttribArray(veil.corner);gl.vertexAttribPointer(veil.corner,2,gl.FLOAT,false,0,0);
  gl.uniform4f(veil.pulse,f.u,f.v,f.aspect,f.power);gl.uniform1f(veil.rose,a.optic===3?1:0);
  gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.disableVertexAttribArray(veil.corner)
 }
 const fx=program(plumeVS,plumeFS),bill=gl.createBuffer();buffers.add(bill);
 // Impact supplies the original shader and packed world-space vertices.
 const hitVS=`precision highp float;
 attribute vec3 p;
 attribute vec4 col;
 uniform vec2 lens,clipZ;
 uniform mat3 cam;
 uniform vec3 eye;
 varying lowp vec4 tint;
 void main(){
  vec3 v=cam*(p-eye);
  gl_Position=vec4(v.xy*lens,v.z*clipZ.x+clipZ.y,v.z);
  tint=col;
 }`;
 // Particle colours must pass through the same sensor as the world.
 // Apply before blending so translucent edges do not leak warm RGB.
 function sensorEffect(source){
  return source.replace(/void\s+main\s*\(\s*\)/,'void effectMain()')+glCommon+`
   void main(){
    effectMain();
    if(optic>1.5&&optic<2.5){
     vec3 s=gl_FragColor.rgb;
     float l=dot(s,vec3(.28,.57,.15));
     float heat=smoothstep(.12,.68,s.r-s.b);
     gl_FragColor.rgb=vec3(min(1.,.049+l*.895+heat*.218));
    }else if(optic>.5){
     // Under bright flame the tube keeps a phosphor tint. Reduce the
     // warm colour bleed before gain, leaving luminance unchanged.
     if(optic>2.5){
      vec3 src=gl_FragColor.rgb;
      float bleed=clamp((src.r-src.b)*2.,0.,1.);
      gl_FragColor.rgb=mix(src,vec3(dot(src,vec3(.28,.57,.15))),.36*bleed);
     }
     gl_FragColor.rgb=cameraFilm(gl_FragColor.rgb,1.);
    }
   }`
 }
 const impact=G.DronFleet?.impact,burst=impact?.fragment&&program(hitVS,sensorEffect(impact.fragment));
 const debris=burst&&gl.createBuffer();if(debris)buffers.add(debris);
 const original=G.DronFleet?.aftershock?.fragment;
 const shader=original&&(G.DronShock?.fragment?.(original)??original);
 const shock=shader&&program(hitVS.replace('void main(){','varying mediump float distanceToEye;\nvoid main(){').replace('tint=col;','tint=col;distanceToEye=length(v);'),sensorEffect(shader));
 const shockBuffer=shock&&gl.createBuffer();if(shockBuffer)buffers.add(shockBuffer);
 function drawBlast(a,v,burst,debris,num,age,w,h){
  if(!burst||!num)return;
  gl.useProgram(burst.prog);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.bindBuffer(gl.ARRAY_BUFFER,debris);gl.enableVertexAttribArray(burst.p);gl.enableVertexAttribArray(burst.col);
  gl.vertexAttribPointer(burst.p,3,gl.FLOAT,false,16,0);gl.vertexAttribPointer(burst.col,4,gl.UNSIGNED_BYTE,true,16,12);
  gl.uniformMatrix3fv(burst.cam,false,matrix);
  gl.uniform3f(burst.eye,v.x,v.y,v.z);
  gl.uniform2f(burst.lens,1/v.hx,1/v.hy);gl.uniform2f(burst.clipZ,(FAR+NEAR)/(FAR-NEAR),-2*FAR*NEAR/(FAR-NEAR));
  gl.uniform1f(burst.optic,a.optic);gl.uniform1f(burst.waterTime,a.time);
  gl.uniform4f(burst.channel,1/w,1/h,0,a.vr);
  gl.uniform1f(burst.age,age);gl.uniform1i(burst.detail,0);gl.drawArrays(gl.TRIANGLES,0,num);
  gl.disableVertexAttribArray(burst.p);gl.disableVertexAttribArray(burst.col);
  gl.depthMask(true);gl.disable(gl.BLEND)
 }
 // One static draw per eye. Integrating a one-pixel footprint avoids
 // dashed silhouettes without multisampling the rest of the world.
 const wire=program(`precision highp float;
 attribute vec3 p;
 attribute vec4 tang;
 uniform mat3 cam;
 uniform vec3 eye;
 uniform vec2 lens,clipZ;
 uniform float px;
 varying mediump vec3 strip;
 void main(){
  vec3 v=cam*(p-eye),d=cam*tang.xyz;
  vec2 u=d.xy*v.z-v.xy*d.z;
  vec2 n=vec2(-u.y,u.x)*inversesqrt(max(.0000001,dot(u,u)));
  float pixel=px*max(.12,v.z);
  float r=abs(tang.w)/pixel;
  float e=sign(tang.w)*(r+.95);
  v.xy+=n*(pixel*e);
  strip=vec3(e,r,1.-smoothstep(80.,415.,length(v)));
  gl_Position=vec4(v.xy*lens,v.z*clipZ.x+clipZ.y,v.z);
 }`,`precision mediump float;
 varying mediump vec3 strip;
 uniform vec3 ink;
 void main(){
  float a=abs(strip.x),r=strip.y;
  float coverage=min(min(1.,2.*r),max(0.,r+.63-a));
  gl_FragColor=vec4(ink,coverage*strip.z*.92);
 }`);
 const cables=cells.lines?.length&&push(cells.lines);
 function drawWires(a,v,h){
  if(!cables)return;
  gl.useProgram(wire.prog);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.bindBuffer(gl.ARRAY_BUFFER,cables);gl.enableVertexAttribArray(wire.p);gl.enableVertexAttribArray(wire.tang);
  gl.vertexAttribPointer(wire.p,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(wire.tang,4,gl.FLOAT,false,28,12);
  gl.uniformMatrix3fv(wire.cam,false,matrix);
  gl.uniform3f(wire.eye,v.x,v.y,v.z);gl.uniform1f(wire.px,2*v.hy/h);
  gl.uniform2f(wire.lens,1/v.hx,1/v.hy);gl.uniform2f(wire.clipZ,(FAR+NEAR)/(FAR-NEAR),-2*FAR*NEAR/(FAR-NEAR));
  if(a.optic===1)gl.uniform3f(wire.ink,.039,.266,.096);
  else if(a.optic===2)gl.uniform3f(wire.ink,.137,.137,.137);
  else if(a.optic===3)gl.uniform3f(wire.ink,.23,.17,.266);
  else gl.uniform3f(wire.ink,.124*a.light[0],.13*a.light[1],.13*a.light[2]);
  gl.drawArrays(gl.TRIANGLES,0,cells.lines.length/7);
  gl.disableVertexAttribArray(wire.p);gl.disableVertexAttribArray(wire.tang);
  gl.depthMask(true);gl.disable(gl.BLEND)
 }
 const corners=[0,0,1,0,1,1,0,0,1,1,0,1];
 let particles=new Float32Array(128*42);
 // Particle depth is identical for both eyes. Pack and upload once per
 // scene, then offset the existing quad vertices in each eye's projection.
 function prepareEffects(a){
  const count=a.clouds.length;
  if(!count)return;
  if(count*42>particles.length)particles=new Float32Array(42*max(count,particles.length/21));
  let i=0;
  for(const e of a.clouds){
   for(let j=0;j<12;j+=2){
    let u=corners[j],w=corners[j+1];
    if(e.t===5){
     const sx=(u?e.endX:e.startX)??e.nx*e.r,sy=(u?e.endY:e.startY)??e.ny*e.r;
     particles[i++]=e.x+e.dx*u+sx*(2*w-1);particles[i++]=e.y+e.dy*u+sy*(2*w-1);particles[i++]=e.d+e.dz*u
    }else if(e.t>2.5){
     const offset=e.r*(2*w-1)*(e.t===4?1-.7*u:1);
     particles[i++]=e.x+e.dx*u+e.nx*offset;particles[i++]=e.y+e.dy*u+e.ny*offset;particles[i++]=e.d+e.dz*u
    }else{
     particles[i++]=e.x+e.r*(u*2-1);particles[i++]=e.y+(e.h||e.r)*(w*2-1);particles[i++]=e.d
    }
    particles[i++]=e.t===5?(u?e.flowEnd:e.flow):u;particles[i++]=w;particles[i++]=e.t;
    particles[i++]=e.t===5?((u?e.endAlpha:e.startAlpha)??e.alpha):e.alpha
   }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,bill);gl.bufferData(gl.ARRAY_BUFFER,particles.subarray(0,i),gl.DYNAMIC_DRAW);
 }
 function effects(a,v,w,h){
  if(!a.clouds.length)return;
  gl.useProgram(fx.prog);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.bindBuffer(gl.ARRAY_BUFFER,bill);gl.uniform1f(fx.eyeOffset,v.off);
  gl.enableVertexAttribArray(fx.p);gl.enableVertexAttribArray(fx.col);
  gl.vertexAttribPointer(fx.p,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(fx.col,4,gl.FLOAT,false,28,12);
  gl.uniform2f(fx.lens,1/v.hx,1/v.hy);gl.uniform2f(fx.clipZ,(FAR+NEAR)/(FAR-NEAR),-2*FAR*NEAR/(FAR-NEAR));
  gl.uniform1f(fx.night,a.dark);gl.uniform1f(fx.optic,a.optic);gl.uniform1f(fx.waterTime,a.time);
  gl.uniform4f(fx.channel,1/w,1/h,0,a.vr);gl.drawArrays(gl.TRIANGLES,0,a.clouds.length*6);
  gl.disableVertexAttribArray(fx.p);gl.disableVertexAttribArray(fx.col);
  gl.depthMask(true);gl.disable(gl.BLEND)
 }
 const textures=[];
 function upload(unit,size,data,alpha=true){
  const t=gl.createTexture();textures.push(t);gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
  const fmt=alpha?gl.RGBA:gl.LUMINANCE;
  gl.texImage2D(gl.TEXTURE_2D,0,fmt,size,size,0,fmt,data instanceof Uint16Array?gl.UNSIGNED_SHORT_5_5_5_1:gl.UNSIGNED_BYTE,data);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
 }
 upload(0,256,textureData());
 const leaves=sources.Soil.make();
 const shadowDim=(gl.getParameter(gl.MAX_TEXTURE_SIZE)||2048)>=2048?2048:1024;
 upload(1,shadowDim,cover(cells,leaves,shadowDim),false);
 upload(2,sources.Soil.size,leaves);
 upload(3,sources.Precast.size,sources.Precast.texture());
 const dim=(gl.getParameter(gl.MAX_TEXTURE_SIZE)||2048)>=2048?2048:1024;
 upload(4,dim,pavement(plan,dim));
 gl.activeTexture(gl.TEXTURE0);
 gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.depthFunc(gl.LEQUAL);gl.clearDepth(1);
 // These sampler assignments only change if the GL context is restored.
 gl.useProgram(obj.prog);
 gl.uniform1i(obj.sunDepth,1);gl.uniform1i(obj.detail,0);
 gl.uniform1i(obj.loam,2);gl.uniform1i(obj.concrete,3);gl.uniform1i(obj.surface,4);
 gl.useProgram(sun.prog);gl.uniform1i(sun.clouds,0);
 gl.useProgram(fx.prog);gl.uniform1i(fx.detail,0);
 const lights=new Float32Array(16),matrix=new Float32Array(9);
 function color(u,a){gl.uniform3f(u,a[0]/255,a[1]/255,a[2]/255)}
 function begin(w,h,v,a){
  gl.clear(gl.DEPTH_BUFFER_BIT);
  prepareEffects(a);
  if(shockBuffer&&a.shock){gl.bindBuffer(gl.ARRAY_BUFFER,shockBuffer);gl.bufferData(gl.ARRAY_BUFFER,a.shock.data,gl.DYNAMIC_DRAW)}
  if(debris&&a.blast?.count){
   gl.bindBuffer(gl.ARRAY_BUFFER,debris);gl.bufferData(gl.ARRAY_BUFFER,a.blast.bytes,gl.DYNAMIC_DRAW)
  }
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(sun.prog);
  gl.uniform2f(sun.span,v.hx,v.hy);
  gl.uniform3fv(sun.front,v.F);gl.uniform3fv(sun.right,v.R);gl.uniform3fv(sun.up,v.U);
  gl.uniform3fv(sun.dir,a.dir);
  for(const k of ['horizon','sun','storm','edge','fog'])color(sun[k],a[k]);
  color(sun.topSky,a.top);gl.uniform1f(sun.dark,a.dark);
  // Only projection origins and view-relative light positions differ
  // between eyes. The scene clock, exposure and rotation are shared.
  const invW=(a.vr+1)/w;
  function camera(prog){
   gl.uniform1f(prog.optic,a.optic);gl.uniform1f(prog.day,a.day);
   gl.uniform1f(prog.waterTime,a.time);gl.uniform4f(prog.channel,invW,1/h,0,a.vr)
  }
  camera(sun);
  gl.useProgram(obj.prog);camera(obj);
  gl.uniform2f(obj.lens,1/v.hx,1/v.hy);gl.uniform2f(obj.clipZ,(FAR+NEAR)/(FAR-NEAR),-2*FAR*NEAR/(FAR-NEAR));
  for(let k=0;k<3;k++){
   matrix[3*k]=v.R[k];matrix[3*k+1]=v.U[k];matrix[3*k+2]=v.F[k]
  }
  gl.uniformMatrix3fv(obj.cam,false,matrix);
  gl.uniform1f(obj.blackLevel,a.black);gl.uniform3fv(obj.light,a.light);color(obj.fog,a.fog);gl.uniform1f(obj.aerial,v.cinema?1:0);
  if(a.hit)gl.uniform4f(obj.flashLight,a.hit.x,a.hit.y,a.hit.z,a.illum);
  else gl.uniform4f(obj.flashLight,0,0,0,0)
 }
 function eye(x,w,h,v,a,jobs){
  gl.viewport(x,0,w,h);
  if(x)gl.useProgram(obj.prog);
  if(!vao){gl.enableVertexAttribArray(obj.relief);gl.enableVertexAttribArray(obj.p);gl.enableVertexAttribArray(obj.col)}
  lights.fill(0);
  for(let j=0;j<a.points.length;j++){
   const pt=a.points[j],i=j*4;
   lights[i]=pt[0]-v.x;lights[i+1]=pt[1]-v.y;lights[i+2]=pt[2]-v.z;lights[i+3]=pt[4]===undefined?pt[3]:-pt[3]
  }
  gl.uniform4fv(obj.lights,lights);gl.uniform3f(obj.eye,v.x,v.y,v.z);
  let fixed=false;
  if(pages.length){
   // Share the centre-view culling and command arrays across both eyes.
   if(!x)batch(jobs);
   gl.uniformMatrix3fv(obj.basis,false,flat);gl.uniform3f(obj.delta,-v.x,-v.y,-v.z);
   gl.uniform1f(obj.hot,0);gl.uniform1f(obj.mobile,0);gl.uniform1f(obj.soot,0);
   for(const p of visible){
    bindMesh(p,true);
    multi.multiDrawElementsWEBGL(gl.TRIANGLES,p.counts,0,gl.UNSIGNED_SHORT,p.offsets,0,p.used)
   }
   jobs=actors
  }
  for(const q of jobs){
   const o=q.o;
   bindMesh(o,q.b===flat);
   if(!fixed||q.b!==flat){
    fixed=q.b===flat;
    gl.uniformMatrix3fv(obj.basis,false,q.b);gl.uniform3f(obj.delta,q.x-v.x,q.y-v.y,q.z-v.z);
    gl.uniform1f(obj.hot,q.hot);gl.uniform1f(obj.mobile,fixed?0:1);gl.uniform1f(obj.soot,q.soot||0)
   }
   if(o.index)gl.drawElements(gl.TRIANGLES,o.n/5,gl.UNSIGNED_SHORT,0);
   else gl.drawArrays(gl.TRIANGLES,0,o.n/5)
  }
  if(vao)vao.bindVertexArrayOES(null);
  else{gl.disableVertexAttribArray(obj.relief);gl.disableVertexAttribArray(obj.p);gl.disableVertexAttribArray(obj.col)}
  gl.useProgram(sun.prog);
  gl.bindBuffer(gl.ARRAY_BUFFER,sheet);gl.enableVertexAttribArray(sun.corner);
  gl.vertexAttribPointer(sun.corner,2,gl.FLOAT,false,0,0);
  gl.depthMask(false);gl.drawArrays(gl.TRIANGLES,0,3);gl.depthMask(true);
  gl.disableVertexAttribArray(sun.corner);
  drawWires(a,v,h);
  if(a.shock)drawBlast(a,v,shock,shockBuffer,a.shock.n,a.shock.t,w,h);
  effects(a,v,w,h);if(a.blast)drawBlast(a,v,burst,debris,a.blast.count,a.hit.age,w,h);
  if(a.veil)overexpose(a)
 }
 function dispose(){
  for(const a of arrays)vao.deleteVertexArrayOES(a);arrays.clear();
  for(const b of buffers)gl.deleteBuffer(b);for(const p of progs)gl.deleteProgram(p);
  for(const c of cells)c.buffer=c.array=c.index=c.page=null;
  for(const t of textures)gl.deleteTexture(t);buffers.clear()
 }
 return {begin,eye,remove,end(){},dispose}
}
function film(r,g,b,mode,hot,r2=0,dim=1){
 if(!mode)return pack(r,g,b);
 const l=max(0,r*.28+g*.57+b*.15);
 if(mode===1||mode===3){
  const t=sat((r2-.01)/1.58),radial=1-t*t*(3-2*t);
  const raw=3.57+1.44*sqrt(255*l)+.63*l,u=sat((raw-56.1)/211.65);
  const gain=raw*(.60+.412*u*u*(3-2*u))*(.29+.865*radial);
  const excess=max(0,gain-221.85),value=gain-.66*excess*excess/(33.15+excess);
  const top=max(0,value-209.1);
  if(mode===3){
   const t=sat((value-183.6)/147.9),w=.94*value*(1-.75*t*t*(3-2*t)),d=1/(21.675+l);
   return pack((value*.807+.55*top+w*max(-.8,min(.8,(r-l)*d)))*dim,
               (value*.624+.45*top+w*max(-.8,min(.8,(g-l)*d)))*dim,
               (value*.845+.12*top+w*max(-.8,min(.8,(b-l)*d)))*dim)
  }
  const green=max(0,(value-114.75)*1.24+114.75);
  return pack((green*.173+.44*top)*dim,(green+.13*top)*dim,(green*.364+.41*top)*dim)
 }
 const x=l/255;
 const base=.127+.78*x/(.72+.56*x),warm=.348+.838*x/(.465+.945*x);
 const v=255*(base+(warm-base)*hot)*(1-.42*(1-dim));
 return pack(v,v,v)
}
// The camera grain is composited behind optical effects and before UI.
// Reuse a small tile and shift both eyes together. Never advance gameplay RNG.
const noisePatterns=new WeakMap();
// Analogue horizontal dropout. Build a single sheet of bright/dark streak
// pairs, then roll one crop of it per eye, synchronised with the game clock.
// No readback of WebGL pixels, no per-line work on the frame loop.
let tracking;
function trackingLines(g,W,H,cam,grain){
 if(!g.drawImage)return false;
 if(!tracking){
  const tile=G.OffscreenCanvas?new G.OffscreenCanvas(1024,1024):G.document?.createElement('canvas');
  if(!tile)return false;
  tile.width=tile.height=1024;
  const c=tile.getContext('2d');
  if(!c?.fillRect)return false;
  let seed=437;
  function noise(){return (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296}
  c.fillStyle='#06101b';
  c.globalAlpha=.12;
  for(let y=0;y<1024;y+=3)c.fillRect(0,y,1024,1);
  for(let i=0;i<176;i++){
   const x=noise()*1160-200,y=Math.floor(noise()*1022),w=8+noise()**3*420;
   c.globalAlpha=.18+noise()*.72;
   c.fillStyle='#f8fbff';c.fillRect(x,y,w,1);
   c.fillStyle='#111621';c.fillRect(x+w*.16,y+1,w*.72,1)
  }
  tracking=tile
 }
 const tick=floor((cam.time??performance.now()*.001)*23);
 const eyes=cam.vr?2:1,half=W/eyes;
 g.save();g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='destination-over';
 g.globalAlpha=(.082+.35*grain)*(.85+.15*sin(tick*2.7));
 for(let e=0;e<eyes;e++)g.drawImage(tracking,(tick*59)&255,(tick*131)&511,768,512,e*half,0,half,H);
 g.restore();return true
}
function sensorNoise(g,W,H,cam,flight=false){
 if(!cam||cam.cleanReplay||!g?.createPattern)return;
 const mode=cam.optic===1?1:cam.optic===3?3:0,grain=sat(cam.grain??.07);
 const lines=flight&&grain>0&&trackingLines(g,W,H,cam,grain);
 if(!mode&&grain<=.018)return lines;
 let patterns=noisePatterns.get(g);
 if(!patterns)noisePatterns.set(g,patterns=[]);
 if(!patterns[mode]){
  const n=256,tile=G.OffscreenCanvas?new G.OffscreenCanvas(n,n):G.document?.createElement('canvas');
  if(!tile)return;
  tile.width=tile.height=n;
  const ctx=tile.getContext('2d');
  if(!ctx?.createImageData||!ctx.putImageData)return;
  const img=ctx.createImageData(n,n),d=img.data;
  const light=mode===1?[132,255,164]:mode===3?[251,216,255]:[255,255,255];
  const dark=mode===1?[0,14,0]:mode===3?[17,3,20]:[0,0,0];
  let seed=15371;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let y=0,i=0;y<n;y++){
   const line=.065*(rng()-.5);
   for(let x=0;x<n;x++,i+=4){
    const sample=rng()+rng()-1+line,c=sample>0?light:dark;
    d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];d[i+3]=abs(sample)*153
   }
  }
  ctx.putImageData(img,0,0);
  patterns[mode]=g.createPattern(tile,'repeat')
 }
 const tick=floor((cam.time??performance.now()*.001)*29),x=tick*71&255,y=tick*113&255;
 const eyes=cam.vr?2:1,half=floor(W/eyes);
 g.save();g.setTransform(1,0,0,1,-x,-y);
 g.globalCompositeOperation='destination-over';
 g.globalAlpha=mode ? .48+.26*grain : .55*grain;
 g.imageSmoothingEnabled=false;g.fillStyle=patterns[mode];
 g.fillRect(x,y,half,H);
 if(eyes===2){g.translate(half,0);g.fillRect(x,y,W-half,H)}
 g.restore();return true
}
// Perspective-correct inverse depth scan conversion. Pixel centers are at
// integral coordinates in this path. A single RGBA page serves both eyes.
function raster(ctx,cells){
 let w,h,pix,depth,image,minX,maxX,midX,midY,zoom;
 const cloud=weather(),leaves=sources.Soil.make(),shade=cover(cells,leaves),tile=textureData();
 let mask=0,u0,u1,u2,v0,v1,v2;
 function begin(W,H){
  if(image&&w===W&&h===H){depth.fill(0);return}
  w=W;h=H;image=ctx.createImageData(w,h);
  pix=new Uint32Array(image.data.buffer);depth=new Float32Array(w*h)
 }
 function triangle(x0,y0,z0,x1,y1,z1,x2,y2,z2,col){
  const zi=1/z0,zj=1/z1,zk=1/z2;
  x0=midX+x0*zoom*zi;y0=midY-y0*zoom*zi;
  x1=midX+x1*zoom*zj;y1=midY-y1*zoom*zj;
  x2=midX+x2*zoom*zk;y2=midY-y2*zoom*zk;
  if((x0<minX&&x1<minX&&x2<minX)||(x0>maxX&&x1>maxX&&x2>maxX))return;
  const low=max(0,Math.ceil(min(y0,y1,y2))),high=min(h-1,floor(max(y0,y1,y2)));
  if(high<low)return;
  const ax=x1-x0,ay=y1-y0,bx=x2-x0,by=y2-y0,det=ax*by-bx*ay;
  if(abs(det)<.11)return;
  const dz=((zj-zi)*by-(zk-zi)*ay)/det,dh=((zk-zi)*ax-(zj-zi)*bx)/det;
  let ua,ub,uc,va,vb,vc;
  if(mask){
   const A=u1*zj-u0*zi,B=u2*zk-u0*zi,C=v1*zj-v0*zi,D=v2*zk-v0*zi;
   ua=(A*by-B*ay)/det;ub=(B*ax-A*bx)/det;uc=u0*zi-ua*x0-ub*y0;
   va=(C*by-D*ay)/det;vb=(D*ax-C*bx)/det;vc=v0*zi-va*x0-vb*y0
  }
  if(y1<y0){let a=x1;x1=x0;x0=a;a=y1;y1=y0;y0=a}
  if(y2<y1){let a=x2;x2=x1;x1=a;a=y2;y2=y1;y1=a}
  if(y1<y0){let a=x1;x1=x0;x0=a;a=y1;y1=y0;y0=a}
  const slope=(x2-x0)/(y2-y0),top=y1>y0?(x1-x0)/(y1-y0):0,bottom=y2>y1?(x2-x1)/(y2-y1):0;
  const intercept=(zi+zj+zk-(x0+x1+x2)*dz-(y0+y1+y2)*dh)/3;
  for(let y=low;y<=high;y++){
   const a=x0+(y-y0)*slope,b=y<y1?x0+(y-y0)*top:x1+(y-y1)*bottom;
   const l=max(minX,Math.ceil(min(a,b)-.001)),u=min(maxX,floor(max(a,b)+.001));
   let start=intercept+l*dz+y*dh,p=y*w+l,end=y*w+u;
   if(mask){
    let U=ua*l+ub*y+uc,V=va*l+vb*y+vc;
    for(;p<=end;p++,U+=ua,V+=va,start+=dz)if(start>depth[p]){
     const h=V/start,A=U/start,idx=mask===1?((floor((A-24)*15)&511)+(floor(4+226*h)&511)*512):
           ((floor((A>79?256:0)+(A-(A>79?82:54))*11.636)&511)+(floor(281+226*h)&511)*512);
     if(leaves[idx*4+3]>(mask===1?54:101)+29*h){depth[p]=start;pix[p]=col}
    }
   }else while(p<=end){if(start>depth[p]){depth[p]=start;pix[p]=col}p++;start+=dz}
  }
 }
 const clip=new Float64Array(12),source=new Float64Array(9);
 function clipNear(ax,ay,az,bx,by,bz,cx,cy,cz,col){
  source[0]=ax;source[1]=ay;source[2]=az;source[3]=bx;source[4]=by;source[5]=bz;source[6]=cx;source[7]=cy;source[8]=cz;
  let j=0;
  for(let a=6,b=0;b<9;a=b,b+=3){
   const u=source[a+2],v=source[b+2];
   if((v>=NEAR)!==(u>=NEAR)){
    const k=(NEAR-u)/(v-u);
    clip[j++]=source[a]+(source[b]-source[a])*k;
    clip[j++]=source[a+1]+(source[b+1]-source[a+1])*k;
    clip[j++]=NEAR
   }
   if(v>=NEAR){clip[j++]=source[b];clip[j++]=source[b+1];clip[j++]=v}
  }
  for(let i=3;i<j-3;i+=3)triangle(clip[0],clip[1],clip[2],clip[i],clip[i+1],clip[i+2],clip[i+3],clip[i+4],clip[i+5],col)
 }
 function eye(x,width,height,v,a,jobs){
  minX=x;maxX=x+width-1;midX=x+(width-1)*.5;midY=(height-1)*.5;zoom=.5*height/v.hy;
  const {F,R,U}=v;
  const l0=a.light[0],l1=a.light[1],l2=a.light[2],pts=a.points,black=a.black*255;
  for(let j=0;j<jobs.length;j++){
   const q=jobs[j],b=q.b,o=q.o,m=o.pos,color=o.rgba,n=o.n;
   const dx=q.x-v.x,dy=q.y-v.y,dz=q.z-v.z;
   const rx=R[0]*b[0]+R[1]*b[1]+R[2]*b[2],ry=R[0]*b[3]+R[1]*b[4]+R[2]*b[5],rz=R[0]*b[6]+R[1]*b[7]+R[2]*b[8],ro=R[0]*dx+R[1]*dy+R[2]*dz;
   const ux=U[0]*b[0]+U[1]*b[1]+U[2]*b[2],uy=U[0]*b[3]+U[1]*b[4]+U[2]*b[5],uz=U[0]*b[6]+U[1]*b[7]+U[2]*b[8],uo=U[0]*dx+U[1]*dy+U[2]*dz;
   const fx=F[0]*b[0]+F[1]*b[1]+F[2]*b[2],fy=F[0]*b[3]+F[1]*b[4]+F[2]*b[5],fz=F[0]*b[6]+F[1]*b[7]+F[2]*b[8],fo=F[0]*dx+F[1]*dy+F[2]*dz;
   const hot=q.hot?0xff000000:0;
   for(let p=0;p<n;p+=15){
    const x0=m[p],y0=m[p+1],z0=m[p+2],x1=m[p+5],y1=m[p+6],z1=m[p+7],x2=m[p+10],y2=m[p+11],z2=m[p+12];
    const d0=fx*x0+fy*y0+fz*z0+fo,d1=fx*x1+fy*y1+fz*z1+fo,d2=fx*x2+fy*y2+fz*z2+fo;
    if(max(d0,d1,d2)<NEAR)continue;
    const ax=rx*x0+ry*y0+rz*z0+ro,bx=rx*x1+ry*y1+rz*z1+ro,cx=rx*x2+ry*y2+rz*z2+ro;
    if((ax>d0*v.hx&&bx>d1*v.hx&&cx>d2*v.hx)||(ax<-d0*v.hx&&bx<-d1*v.hx&&cx<-d2*v.hx))continue;
    const ay=ux*x0+uy*y0+uz*z0+uo,by=ux*x1+uy*y1+uz*z1+uo,cy=ux*x2+uy*y2+uz*z2+uo;
    if((ay>d0*v.hy&&by>d1*v.hy&&cy>d2*v.hy)||(ay<-d0*v.hy&&by<-d1*v.hy&&cy<-d2*v.hy))continue;
    if(min(d0,d1,d2)>7&&abs((bx*d0-ax*d1)*(cy*d0-ay*d2)-(cx*d0-ax*d2)*(by*d0-ay*d1))*zoom*zoom<.12*d0*d0*d1*d2)continue;
    let lit=0;
    if(pts.length){
     const x=(x0+x1+x2)/3,y=(y0+y1+y2)/3,z=(z0+z1+z2)/3;
     for(let i=0;i<pts.length;i++){
      const e=pts[i],xx=b[0]*x+b[3]*y+b[6]*z+q.x-e[0],yy=b[1]*x+b[4]*y+b[7]*z+q.y-e[1],zz=b[2]*x+b[5]*y+b[8]*z+q.z-e[2];
      lit+=e[3]/(1+(e[4]===undefined?.009:.048)*(xx*xx+yy*yy+zz*zz))
     }
    }
    const rgb=color[p+3],col=(pack(max(0,(rgb&255)*(l0+lit*3.2)-black),max(0,((rgb>>8)&255)*(l1+lit*1.56)-black),max(0,((rgb>>16)&255)*(l2+lit*.63)-black))&0xffffff)|hot;
    const mat=rgb>>>24;
    mask=mat>=24&&mat<=104?(mat<50?1:2):0;
    if(mask){
     if(min(d0,d1,d2)<NEAR)continue;
     u0=mat;u1=color[p+8]>>>24;u2=color[p+13]>>>24;v0=m[p+4];v1=m[p+9];v2=m[p+14]
    }
    if(min(d0,d1,d2)>=NEAR)triangle(ax,ay,d0,bx,by,d1,cx,cy,d2,col);
    else clipNear(ax,ay,d0,bx,by,d1,cx,cy,d2,col)
   }
  }
  const {top,horizon,sun,storm,edge,dir,dark,fog,optic}=a;
  const windX=-2.1248*a.time,windZ=.6784*a.time;
  const sensor=optic>0;
  for(let y=0;y<height;y++){
   const yf=(midY-y)/zoom,u=F[0]+U[0]*yf,Y=F[1]+U[1]*yf,Z=F[2]+U[2]*yf,z=1+yf*yf;
   for(let x=minX,p=y*w+x;x<=maxX;x++,p++){
    const xf=(x-midX)/zoom,rayY=Y+R[1]*xf,l=sqrt(z+xf*xf);
    let r,g,b,hot=0;
    if(depth[p]>0){
     let d=l/depth[p],t=v.cinema?sat((d-428)/102):sat((d-12)/518);t=t*t*(3-2*t);
     if(v.cinema)t+=(1-t)*min(1,d*.00046);
     else if(optic===2)t+=.18*(1-t)*sat(d/380);
     const c=pix[p];let light=1-t;
     const inv=1/depth[p],y0=v.y+rayY*inv,
           xp=v.x+62+(u+R[0]*xf)*inv+.86*y0,zp=v.z+62+(Z+R[2]*xf)*inv-.51*y0;
     const xx=floor(xp),zz=floor(zp),fx=xp-xx,fz=zp-zz,i=zz*1024+xx;
     let block=0;
     if(xx>=0&&xx<1023&&zz>=0&&zz<1023){
      const lo=shade[i]+fx*(shade[i+1]-shade[i]),hi=shade[i+1024]+fx*(shade[i+1025]-shade[i+1024]);
      block=sat((lo+fz*(hi-lo)-4*y0-4)/18)
     }
     hot=(c>>>24)*light/255;
     if(d<145){
      const u=xp-.86*y0-62,w=zp+.51*y0-62;
      const soil=(((floor(u*8.192)&255)+((floor(w*8.192)&255)<<8))<<2);
      const grit=(((floor((u+.32*y0)*78)&255)+((floor((w+.67*y0)*78)&255)<<8))<<2);
      light*=1+((tile[soil]-128)*.0015+(tile[grit+1]-128)*.00135)*(1-d/145)
     }
     r=(c&255)*light*(1-.3*block)+fog[0]*t;g=((c>>8)&255)*light*(1-.26*block)+fog[1]*t;b=((c>>16)&255)*light*(1-.18*block)+fog[2]*t
    }else if(rayY<-.04){r=fog[0];g=fog[1];b=fog[2]}
    else{
     const dx=(u+R[0]*xf)/l,dy=rayY/l,dz=(Z+R[2]*xf)/l;
     const h=max(0,dy),k=256/(h+.138);
     const upper=cloud[(((floor(dz*k*.137+windZ*.39)&255)<<8)+(floor(dx*k*.082+windX*.39)&255))]/255;
     const xp=dx*k*.171+windX+upper*11.78-.5,zp=dz*k*.243+windZ-upper*9.22-.5;
     const xi=floor(xp),zi=floor(zp),fx=xp-xi,fz=zp-zi;
     const a0x=xi&255,a1x=(xi+1)&255,z0=(zi&255)<<8,z1=((zi+1)&255)<<8;
     const lo=cloud[z0+a0x]*(1-fx)+cloud[z0+a1x]*fx,hi=cloud[z1+a0x]*(1-fx)+cloud[z1+a1x]*fx;
     const detail=cloud[((floor(zp*3.23+windZ*.53)&255)<<8)+(floor(xp*3.23+windX*.53)&255)];
     const n=(.61*(lo+fz*(hi-lo))+.165*detail)/255+.225*upper;
     let t=sat((n-.43)/.21),c=t*t*(3-2*t)*sat(h*9.52)*.86;
     let e=sat((n-.47)/.44);e*=e*(3-2*e);
     let haze=sat((dy+.018)/.092);haze*=haze*(3-2*haze);
     const rad=2*(1-(dx*dir[0]+dy*dir[1]+dz*dir[2])),s=1/(1+rad*19),glow=((.43*s+.42*s*s*s)*(1-.73*dark)+sat((.00085-rad)*5600)*.96)*(1-c*.84);
     const v=min(1,h*1.35),high=sqrt(v)*(.62+.38*v),a0=(1-high)*(1-c),a1=high*(1-c),a2=(1-e)*c,a3=e*c;
     r=(horizon[0]*a0+top[0]*a1+edge[0]*a2+storm[0]*a3+sun[0]*glow)*haze+(1-haze)*fog[0];
     g=(horizon[1]*a0+top[1]*a1+edge[1]*a2+storm[1]*a3+sun[1]*glow)*haze+(1-haze)*fog[1];
     b=(horizon[2]*a0+top[2]*a1+edge[2]*a2+storm[2]*a3+sun[2]*glow)*haze+(1-haze)*fog[2]
    }
    if(depth[p]===0&&a.day>0){
     const m=max(0,rayY/l),k=1/(m+.138),sx=(u+R[0]*xf)/l*k*.171+windX/256,sy=(Z+R[2]*xf)/l*k*.243+windZ/256;
     const c=tile[((floor(sx*256)&255)+((floor(sy*256)&255)<<8))*4]/255;
     const t=sat((m-.01)/.285),v=t*t*(3-2*t),b1=sat((c-.13)/.83),shade=b1*b1*(3-2*b1);
     const k1=v*(1-.24*m),k0=1-v;
     r+=(169*k0+k1*(62+124*shade)-r)*a.day;
     g+=(176*k0+k1*(72+115*shade)-g)*a.day;
     b+=(177*k0+k1*(83+102*shade)-b)*a.day
    }
    const r2=xf*xf/(v.hx*v.hx)+yf*yf/(v.hy*v.hy),rim=sat((r2-.35)*.74);
    const dim=1-(a.vr?.25:.13)*rim*rim*(3-2*rim);
    pix[p]=sensor?film(r,g,b,optic,hot,r2,dim):pack(r*dim,g*dim,b*dim)
   }
  }
  for(const e of a.clouds){
   const inv=1/e.d,r=e.r*zoom*inv,rr=(e.h||e.r)*zoom*inv,x=midX+(e.x-v.off)*zoom*inv,y=midY-e.y*zoom*inv;
   const dark=1-.71*a.dark;
   const c=e.t>.57?[255,151,38]:e.t>.55?[172,180,185]:e.t>.52?[160,141,108]:e.t<.24?[43*dark,42*dark,39*dark]:[65,68,70];
   const flame=e.t>.84&&e.t<1.,shine=e.t>.63&&e.t<.67;
   const glow=e.t>1.5,exhaust=e.t>1&&e.t<=1.5;
   const halo=glow&&e.t<1.9?(e.t<1.65?[255,9,14]:e.t<1.75?[219,242,255]:[8,255,38]):null;
   for(let j=max(0,floor(y-rr));j<=min(h-1,y+rr);j++)for(let i=max(minX,floor(x-r));i<=min(maxX,x+r);i++){
    const l=w*j+i;if(depth[l]>=inv)continue;
    const dx=(i-x)/r,dy=(j-y)/rr,u=cloud[((floor(50*dy+a.time*(flame?109:20))&255)<<8)+(floor(50*dx+e.t*124)&255)]/255;
    const q=dx*dx+dy*dy;
    const heat=flame?sat(.68-q*.88+.35*dy+(u-.5)*1.4):0;
    const s=shine?sat((1-2*q)*e.alpha):sat((1-q+(u-.5)*.81+(flame?.32*dy:0))*e.alpha);
    let opacity=s,R=c[0],G=flame?58+heat*174:c[1],B=flame?5+heat*111:c[2];
    if(e.burst){
     const shade=e.burst(dx,dy,u,q);
     if(!shade)continue;
     opacity=(shade>>>24)/255;R=shade&255;G=(shade>>>8)&255;B=(shade>>>16)&255
    }else if(e.t===2.375){
     if(q>=1)continue;
     const ray=1/(1+1560*dy*dy)+.54/(1+1820*dx*dx+6*q);
     const hot=sat((.112-q)/.105),white=sat(hot*hot*(3-2*hot)+.33*ray);
     opacity=sat(min(1.34,(1-q)*(1-q)*(1.42/(.61+10.2*q)+.85*ray))*e.alpha);
     R=255;G=112+143*white;B=16+222*white
    }else if(e.t===2.25){
     const point=sat((.028-q)/.024);
     opacity=sat(4*(point+.34*Math.exp(-5*q)*sat(1-q))*e.alpha);
     R=255;G=7+22*point;B=5
    }else if(e.t===1.1){
     const m=(1-.49*a.dark)*(173+76*u);
     opacity=sat((.96-q+(u-.54)*1.21)/.75)*sat((1-q)/.57)*e.alpha;
     R=m;G=m+6;B=m+11
    }else if(e.t===1.4){
     if(q>=1)continue;
     const edge=sat(1-sqrt(q)+(u-.5)*.49*(1-e.alpha));
     opacity=edge*edge*(3-2*edge)*e.alpha;
     R=247-173*a.dark;G=247-166*a.dark;B=242-145*a.dark
    }else if(halo){
     if(q>=1)continue;
     // Down is positive on the software surface.
     const ax=abs(.995*dx-.10*dy),ay=abs(.995*dy+.10*dx),b=.7071*(ax-ay);
     const beam=1/(1+1600*ay*ay)+.86/(1+1750*ax*ax+3*q)+.64/(1+2400*b*b+6*q);
     const fall=(1-q)*(1-q),star=beam*fall,hot=sat((.010-q)/.0078);
     const core=sat(hot*hot*(3-2*hot)+.49*star);
     opacity=sat(fall/(.72+(36-22*a.dark)*q)+.89*star)*e.alpha;
     R=halo[0]*(1-core)+255*core;G=halo[1]*(1-core)+255*core;B=halo[2]*(1-core)+255*core
    }else if(glow){
     const core=sat((.128-q)*8);
     opacity=sat(sat(1-q)**2/(.72+3.46*q)*e.alpha);
     R=255;G=92+161*core;B=14+208*core
    }else if(exhaust){
     const m=(.97-.56*a.dark)*(117+127*u);
     opacity=sat((1-q)*e.alpha*(.86+.31*u)*(1-.36*sat((e.d-82)/423)));
     R=m;G=m*.989;B=m*.94
    }
    const k=pix[l],t=1-opacity;
    if(optic){
     if(!opacity)continue;
     const r2=((i-midX)/(.5*width))**2+((j-midY)/(.5*height))**2;
     const rim=sat((r2-.35)*.74),dim=1-(a.vr?.25:.13)*rim*rim*(3-2*rim);
     if(optic===3&&e.burst&&R>B){
      const bleed=.36*sat((R-B)*(2/255)),l=.28*R+.57*G+.15*B;
      R+=(l-R)*bleed;G+=(l-G)*bleed;B+=(l-B)*bleed
     }
     const s=film(R,G,B,optic,e.hot||flame||glow||shine||e.t===.72?1:0,r2,dim);
     R=s&255;G=(s>>>8)&255;B=(s>>>16)&255
    }
    pix[l]=pack((k&255)*t+R*opacity,((k>>8)&255)*t+G*opacity,((k>>16)&255)*t+B*opacity)
   }
  }
  if(a.veil){
   const f=a.veil,rose=optic===3;
   const R=rose?.91:.32,G=rose?.70:1,B=rose?1:.51;
   for(let j=0;j<height;j++){
    const dy=(j+.5)/height-f.v;
    for(let i=0;i<width;i++){
     const dx=((i+.5)/width-f.u)*f.aspect,l=j*w+x+i,k=pix[l];
     const core=1/(1+10*(dx*dx+dy*dy)),alpha=f.power*(.45+.55*core),base=1-alpha;
     const white=255*alpha*.78*core,tint=255*alpha-white;
     pix[l]=pack((k&255)*base+R*tint+white,((k>>8)&255)*base+G*tint+white,((k>>16)&255)*base+B*tint+white)
    }
   }
  }
 }
 return {begin,eye,end(){ctx.putImageData(image,0,0)},remove(){},dispose(){pix=depth=image=null}}
}
// A phone may queue a whole frame in JavaScript in a few ms while the GPU
// falls behind. Use sustained display cadence as well as submission time.
// Pause gaps, first-frame uploads and isolated hitches don't resize buffers.
// Recovery requires three calm windows, so the optics never hunt per frame.
function framePace(phone){
 let slow=0,samples=0,mean=0,steady=0,gaps=0;
 return function(quality,dt,submitMs){
  // A single large gap is a resume or upload. On phones consecutive
  // gaps can also be the driver's 150ms frame cap on a saturated GPU.
  if(!(dt>0)||(dt>.105&&(!phone||++gaps<3))){
   slow=samples=mean=steady=0;return quality
  }
  if(dt<=.105)gaps=0;
  mean+=min(52,dt*1000);
  if(dt>.025)slow++;
  if(++samples<32){
   if(!phone||samples!==16||slow<11||mean/samples<29)return quality;
   slow=samples=mean=steady=0;
   return max(.60,quality-.12)
  }
  const late=slow>=15&&mean/samples>27.5,clear=mean/samples<20&&slow<=5;
  slow=samples=mean=0;
  if(late||submitMs>22){
   steady=0;
   return max(.60,quality-.10)
  }
  steady=clear&&submitMs<13?steady+1:0;
  if(steady<3)return quality;
  steady=0;return min(1,quality+.055)
 }
}
// Map impact particle types onto the software cloud palette.
const impactCodes=[1,0,2,3,6,7,5,0,7,0];
function create(canvas,p,options={}){
 const cache=new Map();
 let gl=null,engine,disposed=false,lost=false,age=0,quality=1,avg=0;
 const phone=!!G.Android||/Android|iPhone|iPad|iPod|Mobile/i.test(G.navigator?.userAgent||'')||G.navigator?.userAgentData?.mobile===true;
 const pace=framePace(phone);
 const displayW=canvas.width||640,displayH=canvas.height||360;
 if(!options.software)try{
  // Request native edge multisampling. Avoid a full-screen colour copy or
  // supersampling both eyes. Small-memory devices keep the adaptive path.
  const antialias=options.antialias??(!phone||(G.navigator?.deviceMemory??4)>=4);
  const attrs={alpha:false,antialias,depth:true,stencil:false,preserveDrawingBuffer:false,powerPreference:'high-performance'};
  gl=canvas.getContext('webgl',attrs);
  if(!gl&&antialias)gl=canvas.getContext('webgl',{...attrs,antialias:false});
  if(!gl?.createShader)gl=null
 }catch(e){gl=null}
 const msaa=phone&&gl?.getContextAttributes?.()?.antialias;
 const {world,cells}=geometry(p,!!gl);
 const fires=G.DronFires?.create(p,world);
 if(gl)engine=webgl(gl,cells,p);
 else engine=raster(canvas.getContext('2d',{alpha:false}),cells);
 const onLoss=e=>{e.preventDefault();lost=true};
 const onRestore=()=>{
  for(const a of cells)a.buffer=a.array=a.index=a.page=null;
  cache.clear();engine=webgl(gl,cells,p);lost=false
 };
 if(gl){canvas.addEventListener?.('webglcontextlost',onLoss);canvas.addEventListener?.('webglcontextrestored',onRestore)}
 function load(mesh,stride){
  let a=cache.get(mesh);if(!a){a=object(mesh,stride);cache.set(mesh,a)}
  a.used=age;return a
 }
 const sampleShock=G.DronShock?.sampler();
 let afterglow=null;
 function draw(cam,items=[],effects=[]){
  if(disposed||lost)return;
  const start=performance.now();age++;
  const [ww,hh]=backdrop(canvas,displayW,displayH);
  const views=cam.vr?2:1;
  const displayScale=min(G.devicePixelRatio||1,(cam.vr?2400:2560)/ww,(cam.vr?1200:1440)/hh);
  // Begin large phone displays conservatively while the city is uploaded.
  // Stable cadence can recover the full native budget, including stereo.
  // Only the 3D surface changes. HUD, menus and projection use CSS dimensions.
  if(age===1&&gl&&phone&&options.adaptive!==false&&Number.isFinite(cam.frameDT)){
   const pixels=ww*hh*displayScale*displayScale;
   const target=msaa?(cam.vr?1320000:1660000):(cam.vr?1550000:1950000);
   quality=min(1,max(.72,sqrt(target/pixels)))
  }
  // During an interactive hit replay, render the detail at source, before
  // recording. Leave normal flight, eye projection and the UI unchanged.
  const replay=gl&&(cam.hiResReplay||cam.cleanReplay)&&G.DrinDron?.renderScale;
  const detail=replay?min(displayScale*2,replay(ww/views,hh,views)):0;
  const scale=gl?max(displayScale*quality,detail)
                :min(1,G.devicePixelRatio||1,((views===2?736:640)*quality)/max(ww,hh));
  const w=max(2,round(ww*scale/views))*views,h=max(2,round(hh*scale));
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  const v=view(cam,ww/hh/views),a=palette(cam.hour,cam.optic,effects);
  a.veil=tubeFlash(cam,ww/hh/views,world,effects);
  a.time=cam.time??start*.001;
  // Retain a fading pickup flash even after its short-lived emitter expires.
  if(cam.optic===1){
   const age=afterglow?(a.time-afterglow.time)/(cam.replayRate||1):Infinity;
   const power=age>0&&age<.82?afterglow.power*(1-age/.82)**2:0;
   if(a.veil&&a.veil.power>power)afterglow={...a.veil,time:a.time};
   else if(power>.003)a.veil={...afterglow,power};
   else afterglow=null
  }else afterglow=null;
  a.vr=cam.vr?1:0;
  const impact=G.DronFleet?.impact;
  if(impact?.cloud&&cam.blast?.age>=0){
   const hit=a.hit=cam.blast;
   a.illum=impact.light(hit.age,!!hit.secondary)*(hit.scale??1)*(hit.opacity??1);
   a.blast=impact.cloud(hit,cam,{right:v.R,up:v.U,front:v.F},!gl||views===2||quality<.79);
   if(!gl&&a.blast?.count){
    // Match the hot core, flying sparks, dust and shaded folds of smoke
    // to the common software blast palette, retaining each quad's size.
    items=items.slice();
    const buf=a.blast.bytes,f=new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4);
    for(let j=0;j<f.length;j+=24){
     const i=j*4,k=buf[i+14]>>4;
     const x=.5*(f[j]+f[j+8]),y=.5*(f[j+1]+f[j+9]),z=.5*(f[j+2]+f[j+10]);
     const w=Math.hypot(f[j]-f[j+4],f[j+1]-f[j+5],f[j+2]-f[j+6]);
     const h=Math.hypot(f[j+4]-f[j+8],f[j+5]-f[j+9],f[j+6]-f[j+10]);
     const alpha=buf[i+15]/255;
     if(alpha<.012)continue;
     const code=impactCodes[k]??1;
     const t=k===7||k===9?min(.46,hit.age):hit.age;
     const fx=G.DronShock?.makeBurst?.(code,t,alpha,(buf[i+14]&15)/16,w,h,f,j,v);
     items.push(fx?{x,y,z,...fx}:{x,y,z,scale:sqrt(w*h),alpha,plume:code===1?'smoke':code===2?'dust':'fire'})
    }
    a.points.push([hit.x,hit.y,hit.z,a.illum*.53])
   }
  }
  if(sampleShock&&cam.shock)items=sampleShock(a,v,cam,items,!gl,views===2||quality<.86);
  const streaks=cam.assault?fires?.tracers?.(v,a.time):null;
  a.clouds=billboards(streaks?.length?items.concat(streaks):items,v,!gl);
  if(v.cinema)observerClouds(a.clouds,v,cam);
  fires?.append(v,a,cam.wrecks,!gl||quality<.79,!!(cam.assaultFires??cam.assault));
  const jobs=solids(cells,v,items,load,!!gl);
  engine.begin(w,h,v,a);
  for(let i=0;i<views;i++){
   const off=views===2?(i-.5)*.064:0;
   v.off=off;v.x=cam.x+v.R[0]*off;v.z=cam.z+v.R[2]*off;v.y=cam.y+v.R[1]*off;
   engine.eye(i*w/views,w/views,h,v,a,jobs)
  }
  engine.end();
  // Do not thrash the drive-train / turret mesh cache when turning in a
  // populated street. Discard old, invisible instances periodically.
  if(age%30===0||cache.size>160)for(const [mesh,o] of cache)
   if(age-o.used>60||cache.size>160&&o.used!==age){engine.remove(o);cache.delete(mesh)}
  const time=performance.now()-start;
  avg=age===1?0:avg*.89+time*.11;
  if(!replay&&options.adaptive!==false){
   if(gl&&Number.isFinite(cam.frameDT))quality=pace(quality,cam.frameDT,avg);
   else if(age%32===0){
    if(avg>(gl?23:33))quality=max(.56,quality*.85);
    else if(avg<(gl?10:17))quality=min(1,quality+.08)
   }
  }
 }
 function dispose(){
  if(disposed)return;disposed=true;
  if(gl){canvas.removeEventListener?.('webglcontextlost',onLoss);canvas.removeEventListener?.('webglcontextrestored',onRestore)}
  engine.dispose();cells.length=0;cache.clear()
 }
 return {world,draw,dispose,gl:!!gl}
}
G.DronRender={create,project,sensorNoise,airTrail,motorTrail,heatFlares}
})(globalThis);
