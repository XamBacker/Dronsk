// The shot is evaluated at clip time, so replaying a scene from a second
// angle shows the same billows and sparks even at a different frame rate.
(function(G){
'use strict';
const {min,max,sin,cos,hypot,exp}=Math;
const echo=.63;
const clamp=t=>max(0,min(1,t));
const fragment=`
precision highp float;
varying lowp vec4 tint;
uniform sampler2D detail;
uniform float age;
vec3 fire(float x){
 vec3 color=mix(vec3(.135,.084,.055),vec3(.85,.165,.015),smoothstep(.0,.43,x));
 color=mix(color,vec3(1.,.62,.103),smoothstep(.34,.73,x));
 return mix(color,vec3(1.,.982,.81),smoothstep(.61,.99,x));
}
void main(){
 vec2 d=tint.xy*2.-1.;
 float id=floor(tint.z*255.+.5),kind=floor(id/16.);
 float seed=mod(id,16.)*.06175;
 float rr=dot(d,d);
 float alpha=tint.w;
 vec3 col;
 if(kind>=7.5&&kind<8.5){
   // Folded, jagged flakes. A different edge is lit during each revolution.
   vec2 q=vec2(d.x+.23*d.y,d.y);
   if(abs(q.x)>.8-.19*q.y || q.y>1.-.52*abs(q.x) || q.y<-.93+.29*q.x)discard;
   float lit=step(.24,q.x+.25*q.y)*(.24+.27*sin(seed+age*18.));
   col=vec3(.118,.095,.075)+vec3(.58,.47,.38)*lit;
   col+=vec3(.99,.31,.05)*smoothstep(.59,.83,abs(q.x))*exp(-age*3.6);
 }else if(kind>=4.&&kind<6.5){
   if(kind<5.){
     // Thin, tapering streaks aligned with the velocity of each ember.
     float f=1.-abs(d.x);
     alpha*=smoothstep(.0,.7,f)*smoothstep(-1.,.74,d.y);
     col=mix(vec3(.97,.235,.023),vec3(1.,.953,.69),f*.84+.15*d.y);
   }else if(kind<6.){
     alpha*=1.-smoothstep(.57,1.08,rr+.31*d.y*d.x);
     col=mix(vec3(.075,.052,.045),vec3(.37,.23,.104),seed);
   }else{
     float halo=exp(-4.3*rr)*(1.-smoothstep(.59,1.,rr));
     col=mix(vec3(1.,.355,.058),vec3(1.,.98,.83),exp(-rr*12.));
     alpha*=halo;
   }
 }else{
   if(rr>1.) discard;
   // A coarse lobe rotates independently from the finer wisps. Reuse
   // the texture's high-frequency alpha instead of a fourth noise fetch.
   vec2 p=d*vec2(.128,.134)+vec2(seed,seed*6.831-age*.075);
   vec2 flow=texture2D(detail,p*.82).ra-.5;
   vec2 curl=p+flow*.058+vec2(age*.017,-age*.037);
   vec2 billow=texture2D(detail,curl).ra;
   float n2=texture2D(detail,curl*2.52+vec2(age*.036,seed)).r;
   float grit=billow.y;
   float n=billow.x;
   float v=.56*n+.29*n2+.15*grit;
   float f=1.-rr+(v-.54)*1.21;
   float mask=(1.-smoothstep(.72,1.,rr))*smoothstep(.035,.55,f);
   float ridge=clamp(1.48*v+.21*d.y-.19*d.x+.15*n2-.29,0.,1.);
   float hot=exp(-max(0.,age-.155)*3.65);
   if(kind<1.){
     // Shaded underside, ash along the sunlit upper rim and warm light
     // from the receding fire underneath. Never turn the whole plume white.
     float rim=smoothstep(.15,.83,rr+.23*d.y-.21*d.x);
     float sun=clamp(ridge*(.55+.36*rim)+.13*d.y+.06*flow.y,0.,1.);
     col=mix(vec3(.037,.035,.034),vec3(.62,.589,.527),sun*(.23+.77*sun));
     col+=vec3(.94,.32,.052)*hot*max(.0,.48-d.y)*(.46+.76*v);
     alpha*=mask*(.81+.41*n);
   }else if(kind<2.||kind>6.5){
     // Bright rising crown with folds in shadow. The outside carbonises
     // first. The secondary burn and grazing tongues have their own age.
     float cooling=kind>8.5?.34:kind>6.5?.2:max(0.,age-.14)*(.86+.76*rr);
     float flame=clamp(.24+f*.42+1.23*(v-.5)+.34*(grit-.5)
         +.145*seed-.26*d.y+.34*exp(-age*8.)-cooling,0.,1.);
     if(kind<2.){
       float top=clamp(.52+.28*d.y-.23*d.x+.22*flow.x,0.,1.);
       flame=clamp(flame+.31*top+.14-.17*rr,0.,1.);
       col=mix(vec3(.054,.051,.048)*(.7+ridge),fire(flame),smoothstep(.07,.34,flame));
       alpha*=mask*(.82+.18*n);
     }else{
       if(kind>8.5)alpha*=smoothstep(.18,.48,f+n2*.76+grit*.43-.86);
       col=fire(flame);
       alpha*=mask*smoothstep(-.04,.28,flame+.18*hot);
     }
   }else if(kind<3.){
     col=mix(vec3(.174,.165,.151),vec3(.68,.651,.607),ridge);
     col+=vec3(.53,.254,.081)*hot*(.46+.47*v);
     alpha*=mask*(.47+.77*v)*smoothstep(-.76,-.07,d.y);
   }else{
     col=mix(vec3(.054,.049,.043),vec3(.37,.32,.256),ridge);
     alpha*=mask*(.78+.22*d.y)*smoothstep(.23,.66,v+.14*d.y);
   }
 }
 gl_FragColor=vec4(col,clamp(alpha,0.,1.));
}`;
function light(t,secondary=false){
  const second=secondary&&t>=echo?2.16*exp((echo-t)*7.9):0;
  return second+2.45*exp(-t*14)+.84*exp(-t*3.12)*(.96+.15*cos(t*33));
}
// Fixed ejecta directions and variation keep the same leading particles
// when the renderer changes LOD mid-replay. No per-frame random stream.
const samples=(()=>{
  let seed=5011;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  return Array.from({length:256},(_,i)=>{
    const angle=i*2.39996323+.36*rand();
    return {angle,dx:cos(angle),dz:sin(angle),a:rand(),b:rand(),c:rand(),d:rand(),e:rand(),f:rand(),g:rand()};
  });
})();
function cloud(hit,pos,cam,lite){
  const t=hit.age,items=[];
  const {right:R,up:U,front:F}=cam;
  function put(x,y,z,w,h,kind,i,a,angle=0,bias=0){
    if(a<.006||w<.001||h<.001)return;
    const depth=(x-pos.x)*F[0]+(y-pos.y)*F[1]+(z-pos.z)*F[2];
    if(depth<.27)return;
    items.push({x,y,z,w,h,k:kind*16+(i&15),a:clamp(a),angle,depth:depth+bias});
  }
  const {x,y,z,ground}=hit;
  const base=(Math.floor(x*3.1+z*2.3)+(hit.touchdown?114:0))&255;
  const sample=i=>samples[(base+i)&255];
  const raise=1-exp(-t*5.7);
  const flash=exp(-t*11.4);
  put(x,y,z,4.27,4.27,6,0,flash,0,-1.7);
  put(x,y,z,7.36,1.52,6,0,flash*.82,0,-1.76);
  // A fast ground-hugging sheet breaks into rolling clumps and lifts
  // slowly at its leading edge. Suppress it entirely in open air.
  if(!hit.high&&t<2.44){
    const spread=1-exp(-t*4.2),alpha=clamp(t*16)*clamp(1.05-t*.43);
    for(let i=0;i<(lite?11:21);i++){
      const s=sample(i),r=(3.1+s.a*5.65)*spread;
      const u=x+r*s.dx,v=z+r*s.dz,level=Terrain.level(u,v);
      const floor=level+Terrain.floor(u,ground-level+.45,v);
      const h=(.38+raise*1.04+.39*t)*(.84+s.b*.64);
      put(u,floor+.37*h,v,h*1.52,h*(.56+.26*s.d),2,i,alpha*.8,
        .15*s.dz+.14*sin(t*2+s.angle));
      if(t<.51&&i<(lite?6:11)){
        const size=(.32+.81*spread)*(.8+s.c*.4);
        put(x+(u-x)*.74,floor+.32*size,z+(v-z)*.74,size*1.42,size*.58,
          9,i,clamp(1.42-t*2.82)*raise,.14*s.dz,-.47);
      }
    }
  }
  // Jets of fine dirt, then heavier, tumbling flecks and fading sparks.
  if(t<.876){
    const speed=1-exp(-t*5.2),alpha=clamp(1.-t*1.14)*.92*clamp(t*10);
    for(let i=0;i<(lite?8:13);i++){
      const s=sample(26+i),side=s.dx*R[0]+s.dz*R[2];
      const l=2.1+s.a*5.8,vy=1.55+s.b*4.95;
      const phi=-Math.atan2(l*side,vy);
      for(let j=1;j<=5;j+=lite?2:1){
        const p=j/5,stretch=speed*p,thick=(.52-.31*p)*(.67+sample(i*5+j).f)+.36*t;
        put(x+s.dx*l*stretch,y+vy*stretch-2*t*t,z+s.dz*l*stretch,thick,
          thick+(lite?.93:.75)*stretch,3,i+j,alpha,phi+.28*(sample(i*5+j).g-.5));
      }
    }
  }
  if(t<2.24){
    const drag=exp(-3.9*t),lift=exp(-2.3*t);
    for(let i=0;i<(lite?61:125);i++){
      const s=sample(i+42),fade=clamp(1.68-t*(.75+s.d*2.5));
      if(!fade)continue;
      const glow=i%4!==0,l=5.1+s.a*25,vy=-3+s.b*24;
      const p=y+vy*(1-lift)*.435-4.9*t*t;
      if(p<ground)continue;
      const r=l*(1-drag)*.256,side=s.dx*R[0]+s.dz*R[2];
      const vel=vy*lift-9.8*t,vh=side*l*drag;
      const len=Math.sqrt(vel*vel+vh*vh),w=.013+s.c*.035;
      put(x+s.dx*r,p,z+s.dz*r,glow?w*.58:w,glow?.04+len*.018:w*1.94,
        glow?4:5,i,fade,glow?-Math.atan2(vh,vel):s.angle+13*t,-.04);
    }
  }
  // A darker stem feeds the expanding crown. The tops roll outwards
  // while smaller billows still form lower down near the wreck.
  const wind=t*(.22+.42*t),drift=hit.touchdown?max(0,t-.27):0;
  for(let i=0;i<(lite?12:21);i++){
    const s=sample(170+i),top=i%3!==0,tau=max(0,t-.12*s.b);
    const roll=tau*(.94+.49*s.d);
    const r=(.43+2.35*s.a)*raise+(top?.45:0)*sin(roll);
    const span=(.34+1.68*raise+.46*t)*(.76+s.c*.54);
    const h=top?(.61+2.81*s.b)*raise+t*(1.39+.65*s.d):s.a*raise+.55*t;
    const alpha=clamp(tau*5.4)*clamp(1.38-.29*t);
    put(x+s.dx*r+wind*(top?1:.25)+drift*.42,y+h+drift*2.7,z+s.dz*r+.22*t,
      span,span*1.07,0,i,alpha*.94*clamp(1.5-.61*drift),.4*s.dz+roll*s.dx*.42);
  }
  if(t<1.11)for(let i=0;i<(lite?11:19);i++){
    const s=sample(192+i),k=s.a,dt=t-.111*k*k;
    if(dt<0)continue;
    const grow=1-exp(-dt*12);
    const r=grow*(.41+2.36*k),h=grow*(-.25+s.b*2.32)+t*2.04;
    const span=(.2+grow*(1.08+s.c*.89))*(1-.26*t);
    const alive=clamp(1.37-(1.4+s.d*.85)*dt);
    put(x+r*s.dx,y+h,z+r*s.dz,span,span*(1+.47*k),1,i,alive,-.38*s.dx+.28*t*s.dz,-1.2);
  }
  // Fast pockets of flame tear away from the core. Their moving
  // silhouettes and the metal flakes are repeatable in both stereo views.
  function shards(dt,bx,by,bz,amount,scale){
    if(dt<0||dt>2)return;
    for(let i=0;i<amount;i+=lite?2:1){
      const s=sample(i+(dt===t?81:144)),u=dt-s.a*.09;
      if(u<=0)continue;
      const run=.65+s.b*1.27,rise=.65+s.c*.96;
      const burn=s.d,size=.054+.115*s.e,spin=s.f*18+8;
      const r=scale*run*(1-exp(-u*3.2))*4.3;
      const {dx,dz}=s;
      const h=by+scale*rise*(1-exp(-u*3.47))*4.6-5.3*u*u;
      const px=bx+r*dx,pz=bz+r*dz;
      if(h<ground+.05)continue;
      const phi=s.angle+u*spin;
      put(px,h,pz,size*(.21+Math.abs(sin(phi))),size*1.35,8,i,clamp((1.87-u)*2),phi,-.16);
      const fade=clamp(1.33-u*(1.7+burn));
      if(!fade)continue;
      const span=(.34+.31*run)*fade*scale;
      const tilt=-Math.atan2(dx*R[0]+dz*R[2],rise-1.6*u);
      put(px,h,pz,span*.7,span,9,i,fade*.9,tilt,-.35);
      for(let j=lite?3:2;j<=3;j++){
        const d=j*.14;
        put(px-d*dx,h+d*(1.5*u-rise),pz-d*dz,span*(.57-.4*d),span*.72,
          j===3?0:9,i+j,fade*(.73-d),tilt,-.31);
      }
    }
  }
  if(hit.touchdown)shards(t,x,y,z,37,1.29);
  else shards(t,x,y,z,29,1);
  const skid=hit.skid;
  const at=time=>{
    const p=Wrecks.pose({type:skid.type,lower:skid.lower,yaw:skid.yaw},skid,time);
    return Contact.ground(p,p);
  };
  if(hit.secondary&&t>=echo&&t<echo+2){
    // The second flash stays at its own ignition point on the road.
    const source=skid&&at(echo);
    const u=t-echo,bx=source?.x??x+hit.dx,bz=source?.z??z+hit.dz,by=(source?.ground??ground)+1.84;
    const glow=exp(-u*7.9);
    put(bx,by,bz,6.1,5.1,6,0,glow,0,-3.3);
    put(bx,by,bz,7.9,1.4,6,0,glow*.92,0,-3.5);
    shards(u,bx,by,bz,31,1.23);
    const spread=1-exp(-u*5),lift=1-exp(-u*3);
    for(let i=0;i<(lite?11:19);i++){
      const s=sample(215+i),r=spread*(.4+s.a*2.9),h=lift*s.b*6.5;
      const size=.44+r*.46+u*.79;
      put(bx+r*s.dz,by+h,bz+r*s.dx,size,size*1.31,0,i,clamp(1.48-u)*.93,s.angle);
      put(bx+r*s.dz,by+h*.74,bz+r*s.dx,size*.86,size*1.2,7,i,clamp(1.36-u*2.29),s.angle,-.66);
    }
  }
  // Sample the slide at fixed time intervals. Each ground contact leaves
  // a lingering dust puff or spark at that position, not on the moving car.
  if(skid){
    const [width,,length]=Salvage.sizes[skid.type];
    const last=Math.floor(min(skid.aftermath.stop,t)/.057);
    for(let i=last;i>=1;i--){
      const time=i*.057,age=t-time;
      if(age>.85)break;
      if(lite&&i%2)continue;
      const p=at(time),intensity=clamp(p.speed/12),alive=1-age/.85;
      const co=cos(p.yaw),si=sin(p.yaw);
      for(const sign of [-1,1]){
        const k=sin(i*4.43+sign*7.33);
        const a=sign*width*.44,b=length*(-.29+.17*k)*(skid.backing?-1:1);
        const px=p.x+a*co+b*si,pz=p.z+b*co-a*si;
        const size=.32+age*(1.13+.28*k);
        put(px+.34*age,p.ground+.14+.47*size,pz,size*1.52,size,2,i,alive*intensity*.65,k);
        if(age<.32&&k>-.5&&time>.19){
          const d=age*(3.46+k);
          put(px+sign*d*co,p.ground+.14+age*(1.43+k-5*age),pz-sign*d*si,.018,.13,
            4,i,intensity*(1-age/.32),-sign*1.14);
        }
      }
    }
  }
  // Local flames on the darkened body keep glowing through holes in the smoke.
  const shell=skid&&at(t);
  if(!hit.high)for(let i=0;i<(lite?7:11);i++){
    const a=2.4*i;
    const burning=clamp((t-.155)*3.2)*clamp(1.24-.39*t);
    const k=.48+sample(237+i).a*.78,span=(.54+.19*sin(i+8*t))*(.64+.58*k);
    const rx=shell?shell.x+sin(shell.yaw)*3*(k-.8):x+hit.dx*k;
    const rz=shell?shell.z+cos(shell.yaw)*3*(k-.8):z+hit.dz*k;
    put(rx+.47*cos(a),(shell?.ground??ground)+1.06+span*.85,rz+.47*sin(a),span,span*1.72,7,i,burning,.14*cos(a),-.25);
  }
  if(t<.94)put(x,y+raise,z,6,5.1,6,0,.56*exp(-t*2.9),0,-3.9);
  items.sort((a,b)=>b.depth-a.depth);
  const buf=new ArrayBuffer(items.length*6*16),arr=new Float32Array(buf),bytes=new Uint8ClampedArray(buf);
  let j=0;
  for(const s of items){
    const c=cos(s.angle),b=sin(s.angle),wx=s.w*c,wy=s.w*b,hx=-s.h*b,hy=s.h*c;
    for(const i of [0,1,3,0,3,2]){
      const u=(i&1)*2-1,v=(i&2)-1;
      const rx=u*wx+v*hx,ry=v*hy+u*wy;
      arr[j]=s.x+R[0]*rx+U[0]*ry;arr[j+1]=s.y+R[1]*rx+U[1]*ry;arr[j+2]=s.z+R[2]*rx+U[2]*ry;
      const k=j*4+12;bytes[k]=u>0?255:0;bytes[k+1]=v>0?255:0;bytes[k+2]=s.k;bytes[k+3]=255*s.a;
      j+=4;
    }
  }
  return {bytes:new Uint8Array(buf),count:j/4};
}
G.Impact={fragment,cloud,light,echo};
})(window);
