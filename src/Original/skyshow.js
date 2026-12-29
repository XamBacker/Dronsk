// The sky is scenery. Both eyes, the stereo ambience and replays sample a
// common timeline. No animation depends on the frame rate or camera yaw.
(function(G){
'use strict';
const {sin,cos,hypot,min,max}=Math;
const sat=x=>min(1,max(0,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const span=9680,period=17;
const smooth=x=>x*x*(3-2*x);

// These are distant background passes. Use one world-space line per pass,
// including the whole wake. No turn, terrain following or easing at the ends.
function path(origin,key,id,wing){
  let angle=origin.yaw||0;
  let lateral=248*sin(key*2.35+id*1.27);
  if(!id){
    // Put the opening pass across the view from the launch yard. If the
    // yard faces outwards, turn the line just enough to still cross town.
    const x=(origin.x||0)+426*sin(angle),z=(origin.z||0)+426*cos(angle);
    lateral=x*sin(angle)+z*cos(angle);
    if(lateral>286){
      const offset=Math.acos(286/hypot(x,z));
      angle=Math.atan2(x,z)+(x*cos(angle)>z*sin(angle)?-offset:offset);
      lateral=286;
    }
  }else angle+=id*2.39996+.15*sin(key+id);
  const nx=sin(angle),nz=cos(angle),side=sin(key+.71+id*1.79)<0?-1:1;
  const dx=nz*side,dz=-nx*side;
  const y=1.2*((wing?103:124)+12*sin(key+id*4.3));
  return u=>{
    const s=(u-.5)*span;
    return {x:nx*lateral+dx*s,y,z:nz*lateral+dz*s,dx,dz};
  };
}
// The presentation clock advances on real displayed frames. Simulation time
// can be capped on a slow phone. Pauses and the entire countdown hold still.
function clock(state){
  if(Number.isFinite(state.skyClock)){
    if(state.phase==='replay')return state.skyClock+(state.shot?.age??state.age??0);
    if(state.phase==='result')return state.skyClock+(state.elapsed||0);
    return state.skyClock;
  }
  const hold=state.phase==='countdown'||state.phase==='paused'?state.count||0:0;
  return state.t+hold-(state.skyStart||0);
}
function sky(state){
  const t=clock(state),origin=state.origin||{},batch=[];
  if(t<=0||!['flight','paused','controls','replay','result','countdown'].includes(state.phase))return batch;
  const key=(origin.x||0)*.174+(origin.z||0)*.249;
  // Same cadence as before. The two tracks are now twice as fast, with
  // both ends of every pass (including the first) well beyond the fields.
  const epoch=Math.floor(t/period);
  for(let n=max(0,epoch-1);n<=epoch;n++){
    for(let i=0;i<2;i++){
      const id=n*2+i,wing=i===1,duration=wing?17:8;
      const start=n*period+(wing?4:.5);
      const u=(t-start)/duration;
      if(u<=0||u>=1)continue;
      // Only opacity changes beyond the distant horizon.
      const alpha=sat((span*.5-Math.abs(u-.5)*span)/2200);
      const at=path(origin,key,id,wing);
      batch.push({id,wing,u,duration,alpha,at,...at(u)});
    }
  }
  return batch;
}
function rotor(state){
  const cars=state.cars;
  const h=cars?.air;
  return h&&!h.wreck&&!h.soot?h:null;
}
// Both animations are sampled from the encounter clock. No particle state,
// random calls, hit tests or gameplay events to replay or to pause.
function showAge(h){
  if(!h?.plan||h.clock<6)return -1;
  const a=(h.clock-6)%11;
  return a<2.43?a:-1;
}
// Ease the model level during the brief graphic cue. Positions, rotor
// time, replay snapshots and the movement state stay untouched.
function visualPose(air){
  if(!air?.plan||air.wreck||air.soot||air.clock<5.4)return air;
  const phase=(air.clock-5.4)%11;
  if(phase>2.42)return air;
  const stop=air.plan.stop;
  const clear=stop?max(stop.approach-air.clock,air.clock-stop.departure):1;
  const k=sat(min(phase/.6,(2.42-phase)/.82,clear/.48,(air.y-14)/6));
  if(!k)return air;
  return {...air,pitch:lerp(air.pitch||0,-.015,k*k*(3-2*k))};
}
const sparkLife=1.38;
function sparkAge(h){
  if(!h?.plan||h.clock<3)return -1;
  const age=h.clock%3,stop=h.plan.stop;
  // Skip a pair if it would first appear while grounded or on approach.
  if(age>=sparkLife||stop&&h.clock>=stop.approach&&h.clock-age<stop.departure)return -1;
  return age;
}

// Flyovers are small static solids, with +Z along the track. Position,
// surface normal and paint fit the ordinary 16-byte vertex layout. Only
// the propeller spins locally. No axis or dimension is tied to the view.
function airframe(wing){
  const vertices=[];
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  function face(a,b,c,center,paint,d){
    const u=sub(b,a),v=sub(c,a);
    let x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0];
    const out=sub(a,center),k=(x*out[0]+y*out[1]+z*out[2]<0?-1:1)/(hypot(x,y,z)||1);
    const put=p=>vertices.push(...p,x*k,y*k,z*k,paint);
    put(a);put(b);put(c);
    if(d){put(a);put(c);put(d);}
  }
  // Loft convex cross sections, closing both ends with solid caps.
  function loft(rings,paint){
    const n=rings[0].length;
    const centers=rings.map(r=>[0,1,2].map(j=>r.reduce((s,p)=>s+p[j],0)/n));
    for(let i=1;i<rings.length;i++){
      const a=rings[i-1],b=rings[i],center=centers[i].map((p,j)=>(p+centers[i-1][j])*.5);
      for(let j=0;j<n;j++){
        const next=(j+1)%n;
        face(a[j],a[next],b[next],center,paint(i-1,j),b[j]);
      }
    }
    for(const i of [0,rings.length-1]){
      const r=rings[i];
      for(let j=2;j<n;j++)face(r[0],r[j-1],r[j],centers[i?i-1:1],paint(i?i-1:0,0));
    }
  }
  function shell(rows,n=10){
    loft(rows.map(([z,w,h,c,y=0])=>Array.from({length:n},(_,i)=>{
      const a=(i+.5)*Math.PI*2/n;
      return [cos(a)*w,sin(a)*h+y,z];
    })),i=>rows[i][3]);
  }
  // Separate upper and lower surfaces, bevelled edges and trailing flaps.
  function foil(angle,sections,base){
    const x=cos(angle),y=sin(angle);
    const profile=[[0,.22],[.21,.8],[.74,1],[1,.12],[.87,-.57],[.21,-.74],[0,-.17]];
    loft(sections.map(([a,b,back,front,h])=>profile.map(([s,t])=>
      [a-y*t*h,b+x*t*h,lerp(back,front,s)])),(i,j)=>
        base===255?255:base+[-19,0,14,4,-6,-26,-39][j]-(i>0?13:0));
  }
  if(wing){
    // Charcoal delta, shallow centre hump, twin tip plates and pusher.
    shell([[-5.66,.68,.59,49],[-4.5,1.02,.87,84],[-.63,1.21,1.13,94],
      [4.1,1.06,1.02,83],[5.87,.93,.91,66],[6.02,.93,.91,105],
      [7.03,.68,.7,95],[7.54,.35,.37,72],[7.65,.11,.13]]);
    for(const s of [-1,1]){
      foil(0,[[s*.34,0,-4.43,6.42,.84],[s*5.18,.06,-5.24,-.78,.53],[s*7.26,.14,-5.59,-3.66,.27]],83);
      foil(Math.PI*.5,[[s*7.21,-1.29,-5.75,-4.93,.085],[s*7.21,.16,-5.9,-3.38,.14],
        [s*7.23,1.88,-6.14,-5.04,.074]],90);
      foil(0,[[0,0,-6.72,-6.43,.14],[s*1.3,-s*.13,-6.74,-6.45,.25],
        [s*2.15,-s*.38,-6.69,-6.56,.055]],255);
    }
    shell([[-7.14,.14,.14,74],[-6.72,.34,.34,50],[-6.12,.32,.32,76],
      [-5.98,.65,.59,48],[-5.35,.76,.62]],8);
  }else{
    // Ash-grey body with a darker nose, swept wings, three tail surfaces,
    // a ventral fairing and a recessed warm exhaust.
    shell([[-10.93,.87,.87,66],[-10.32,.97,.97,99],[-10.14,.97,.97,145],
      [-7.84,1.16,1.16,131],[-7.65,1.16,1.16,157],[2.25,1.19,1.19,132],
      [2.41,1.19,1.19,164],[7.65,1.15,1.15,103],[7.82,1.15,1.15,122],
      [9.47,.97,.97,124],[11.03,.59,.59,100],[12.15,.095,.095]],12);
    shell([[-7.62,.49,.33,108,-1.01],[-3.72,.78,.62,120,-1.09],
      [-2.7,.74,.56,55,-1.11],[-2.65,.61,.41,39,-1.11]],8);
    for(const s of [-1,1]){
      foil(0,[[s*.47,0,-3.77,1.21,.38],[s*5.46,.06,-4.55,-2.36,.16],
        [s*6.67,.1,-4.74,-3.12,.11]],143);
      foil(0,[[s*.62,0,-10.03,-6.48,.24],[s*3.23,.14,-10.59,-9.38,.09]],130);
    }
    foil(Math.PI*.5,[[0,.61,-10.17,-6.35,.28],[0,3.54,-10.98,-9.79,.105]],154);
    shell([[-11,.66,.66,51],[-10.92,.68,.68]],10);
    shell([[-11.43,.31,.31,248],[-11,.51,.51]],8);
  }
  const bytes=new Uint8Array(vertices.length/7*16),xyz=new Float32Array(bytes.buffer);
  for(let i=0,j=0;i<vertices.length;i+=7,j+=4){
    xyz[j]=vertices[i];xyz[j+1]=vertices[i+1];xyz[j+2]=vertices[i+2];
    for(let a=0;a<3;a++)bytes[4*j+12+a]=Math.round(127.5*(1+vertices[i+3+a]));
    bytes[4*j+15]=vertices[i+6];
  }
  return bytes;
}
const solidVS=`
attribute vec3 aPos;
attribute vec4 aColor;
uniform vec3 front,right,up,offset,eye;
uniform vec2 lens,rot,spin;
uniform float opacity;
varying lowp vec4 shade;
varying mediump vec2 panel;
void main(){
 vec3 p=aPos,n=2.*aColor.xyz-1.;
 panel=vec2(p.x+.72*p.y,p.z-.41*p.y)*.105;
 float paint=aColor.w;
 if(paint>.99){
   mat2 prop=mat2(spin.x,spin.y,-spin.y,spin.x);
   p.xy=prop*p.xy;n.xy=prop*n.xy;paint=.158;
 }
 mat2 yaw=mat2(rot.x,-rot.y,rot.y,rot.x);
 p.xz=yaw*p.xz;n.xz=yaw*n.xz;
 vec3 rel=p+offset-eye;
 float z=dot(rel,front);
 gl_Position=vec4(dot(rel,right)/lens.x,dot(rel,up)/lens.y,min(z*1.00009375-.30,z*.999997),z);
 vec3 sun=vec3(-.84,.29,.49);
 float diffuse=max(0.,dot(n,sun));
 float rim=1.-abs(dot(n,normalize(rel)));
 vec3 light=vec3(.655,.67,.7)+.29*n.y+diffuse*vec3(.52,.46,.39);
 vec3 col=light*paint+.056*rim*rim;
 if(paint>.96)col=vec3(1.,.62,.28);
 float haze=smoothstep(100.,2300.,length(rel));
 shade=vec4(mix(col,vec3(.655,.686,.698),.69*haze),opacity);
}`;
const solidFS=`
precision mediump float;
varying lowp vec4 shade;
varying mediump vec2 panel;
uniform sampler2D detail;
void main(){
 vec2 wear=texture2D(detail,panel).rg-.5;
 gl_FragColor=vec4(shade.rgb*(1.+dot(wear,vec2(.143,.064))),shade.a);
}`;

const fragment=`
precision highp float;
varying lowp vec4 tint;
varying highp vec3 wp;
uniform sampler2D detail;
uniform float time;
void main(){
 vec2 p=tint.xy*2.-1.;
 float x=p.x,y=abs(p.y),k=tint.z;
 vec3 color;
 float alpha=tint.w;
 if(k<.1){
   // A narrow vapour thread fraying into wisps. Sample it in world
   // coordinates, so the pattern stays in place as the head moves on.
   vec2 tc=vec2(wp.x+.41*wp.z,wp.z-.41*wp.x)*.008;
   float n=texture2D(detail,tc+vec2(.014,-.011)*time).r;
   float f=texture2D(detail,tc*2.7+vec2(.043,.029)*time).r;
   float age=tint.x;
   float w=abs(p.y+age*(.66*(n-.5)+.37*(f-.5)));
   float core=1.-smoothstep(.0,.21+.26*age,w);
   float haze=1.-smoothstep(.04,.93,w);
   color=mix(vec3(.576,.572,.55),vec3(.959,.945,.91),.27+.54*n+.17*p.y);
   alpha*=(.48*core+.68*haze)*(.31+.87*n+.23*f);
 }else if(k<.55){
   // Cut the moving edge of the flame out of two scales of noise.
   vec2 tc=tint.xy*.34+vec2(wp.x+wp.z,wp.y)*.048-vec2(0.,time*.51);
   float n=texture2D(detail,tc).r;
   float f=texture2D(detail,tc*2.85).r;
   vec2 q=vec2(p.x*(1.+.27*p.y)+.41*(f-.5),p.y);
   float r=length(q)+.73*(.48-n)+.39*(.48-f);
   float heat=1.-smoothstep(-.21,1.,r+.12*p.y);
   color=mix(vec3(.33,.096,.029),vec3(1.,.32,.014),smoothstep(.0,.51,heat));
   color=mix(color,vec3(1.,.96,.6),smoothstep(.48,.99,heat));
   alpha*=1.-smoothstep(.46,.93,r);
 }else if(k<.635){
   float r=dot(p,p);
   float glow=exp(-5.*r);
   color=mix(vec3(1.,.326,.056),vec3(1.,.974,.76),exp(-14.*r));
   alpha*=min(1.,exp(-29.*r)*1.76+glow*.52);
 }else if(k<.7){
   // Irregular, dark pieces of earth. Vary their outlines and edge light.
   float r=max(abs(p.x)*.89+y*.45,abs(p.y-.19*x)+abs(x)*.24);
   color=mix(vec3(.102,.076,.056),vec3(.39,.283,.171),smoothstep(.15,.83,p.y+.26*x));
   alpha*=1.-smoothstep(.69,.94,r+.15*sin(8.*x+wp.z));
 }else if(k<.8){
   // A narrow ink mark, softened along its edge for subpixel coverage.
   float d=length(vec2(max(0.,abs(x)-.77)*4.,y));
   color=mix(vec3(.042,.049,.051),vec3(.19,.194,.198),smoothstep(.26,.64,p.y));
   alpha*=1.-smoothstep(.44,.9,d);
 }else if(k<.9){
   float n=texture2D(detail,tint.xy*.33+vec2(wp.x+wp.z,wp.y)*.025-vec2(0.,time*.24)).r;
   float r=length(p);
   color=mix(vec3(.189,.163,.147),vec3(.69,.645,.561),n);
   alpha*=(1.-smoothstep(.03,.94,r+.31*(.5-n)))*(.69+n*.5);
 }else{
   // Individual cool grey wisps. World coordinates break up repeated cards.
   vec2 tc=tint.xy*.36+vec2(wp.x+wp.z,wp.y-wp.x)*.087;
   float n=texture2D(detail,tc).r;
   float m=texture2D(detail,tc*2.7).r;
   float r=length(p)+.42*(.5-n)+.21*(.5-m);
   color=mix(vec3(.556,.574,.604),vec3(.89,.904,.912),.27+.58*n+.15*p.y);
   alpha*=(1.-smoothstep(.09,.97,r))*(.36+.44*n+.4*m);
 }
 gl_FragColor=vec4(color,alpha);
}`;

function create(gl,program,sceneVS,bind){
  const fx=program('#define DISTANT_CARDS\n'+sceneVS,fragment,'front right up lens rot offset eye time detail');
  const body=program(solidVS,solidFS,'front right up lens rot offset eye spin opacity detail');
  const shapes=[false,true].map(wing=>{
    const bytes=airframe(wing),buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);
    return {buffer,count:bytes.length/16};
  });
  const visible=[];
  // Rotate small buffers so the GPU can finish both eyes of previous frames.
  const meshes=Array.from({length:3},()=>({buffer:gl.createBuffer()}));
  let mesh=meshes[0],slot=0;
  // One small dynamic batch shared by both eyes.
  // 96 bytes per quad. Up to 27 for the sky, 18 for paired glints
  // and 3 x (44 wisps + 42 end cards). One upload for both eyes.
  const bytes=new Uint8Array(352*96),coords=new Float32Array(bytes.buffer);
  let time=0,count=0;
  function vertex(p,q,d,u,v,kind,alpha){
    const i=count*4,b=i*4+12;
    coords[i]=p.x+q[0]*d;coords[i+1]=p.y+q[1]*d;coords[i+2]=p.z+q[2]*d;
    bytes[b]=Math.round(255*sat(u));bytes[b+1]=v;bytes[b+2]=kind;
    bytes[b+3]=Math.round(sat(alpha)*255);
    count++;
  }
  function update(state,pos,cam,lensX=Infinity,lensY=Infinity){
    count=0;visible.length=0;time=clock(state);
    const right=cam.right,up=cam.up,front=cam.front;
    const depth=p=>(p.x-pos.x)*front[0]+(p.y-pos.y)*front[1]+(p.z-pos.z)*front[2];
    // Project the tangent of the local helicopter streaks.
    function direction(a,x,y,z){
      const d=depth(a),q=d>.2?(x*front[0]+y*front[1]+z*front[2])/d:0;
      x-=(a.x-pos.x)*q;y-=(a.y-pos.y)*q;z-=(a.z-pos.z)*q;
      return [x*right[0]+y*right[1]+z*right[2],x*up[0]+y*up[1]+z*up[2]];
    }
    function card(p,w,h,kind,alpha,dx=1,dy=0){
      if(depth(p)<.18||alpha<.004)return;
      const length=hypot(dx,dy)||1;
      dx/=length;dy/=length;
      const a=right.map((r,i)=>(r*dx+up[i]*dy)*w);
      const b=up.map((u,i)=>(u*dx-right[i]*dy)*h);
      const l={x:p.x-a[0],y:p.y-a[1],z:p.z-a[2]};
      const r={x:p.x+a[0],y:p.y+a[1],z:p.z+a[2]};
      vertex(l,b,-1,0,0,kind,alpha);vertex(r,b,-1,1,0,kind,alpha);vertex(l,b,1,0,255,kind,alpha);
      vertex(r,b,-1,1,0,kind,alpha);vertex(r,b,1,1,255,kind,alpha);vertex(l,b,1,0,255,kind,alpha);
    }
    // A conservative shared frustum covers the entire wake and both eyes.
    // Reject only when the two ends are outside the same plane.
    function culled(f){
      if(!Number.isFinite(lensX))return false;
      const dx=f.x-pos.x,dy=f.y-pos.y,dz=f.z-pos.z,reach=f.wing?178:466;
      const side=dx*right[0]+dy*right[1]+dz*right[2],height=dx*up[0]+dy*up[1]+dz*up[2];
      const d=depth(f),r=depth({x:f.x-f.dx*reach,y:f.y,z:f.z-f.dz*reach});
      const a=side-reach*(right[0]*f.dx+right[2]*f.dz);
      const b=height-reach*(up[0]*f.dx+up[2]*f.dz);
      const x=max(0,d,r)*lensX+36,y=max(0,d,r)*lensY+24;
      return max(d,r)<-14||min(side,a)>x||max(side,a)<-x||min(height,b)>y||max(height,b)<-y;
    }
    // The thin vapour ribbon begins at the tail and follows the same
    // world line. Its normal depends on the viewer's location, never yaw.
    function wake(pass,alpha){
      const wing=pass.wing,steps=wing?5:(state.cfg?.lite?8:14);
      const tail=wing?7.1:11.35,reach=(wing?178:466)-tail;
      const h=pass.y-pos.y,d=(pass.x-pos.x)*pass.dz-(pass.z-pos.z)*pass.dx;
      const norm=max(.00001,hypot(h,d));
      const q=[-pass.dz*h/norm,d/norm,pass.dx*h/norm];
      function section(v){
        const p=pass.at(pass.u-(tail+reach*v)/span);
        const w=wing?.61+v*1.64:1.04+v*8.46;
        const opacity=alpha*(wing?.23:.87)*(1-smooth(v));
        return {p,q,v,w,opacity};
      }
      function corner(s,side){
        vertex(s.p,s.q,s.w*side,s.v,side>0?255:0,0,s.opacity);
      }
      let a=section(0);
      for(let j=1;j<=steps;j++){
        const b=section(j/steps);
        if(max(depth(a.p),depth(b.p))>.2){
          corner(a,-1);corner(b,-1);corner(a,1);
          corner(b,-1);corner(b,1);corner(a,1);
        }
        a=b;
      }
    }
    // A decorative end frame sampled from the same clock as its trail.
    // No effects on the map, traffic, collisions, score or the player.
    function groundBurst(b,r,seed,fade){
      const d=depth(b),lite=!!state.cfg?.lite;
      if(d<.2||r>=1.6)return;
      fade*=sat((d-1)*.38);
      const spread=1-Math.exp(-7*r);
      const point=(a,w,h)=>({x:b.x+w*cos(a),z:b.z+w*sin(a),y:b.y+h});
      const dust=fade*sat(8*r)*sat((1.6-r)*1.5);
      // A low spreading skirt and taller irregular puffs behind the fire.
      for(let j=0;j<(lite?5:10);j++){
        const a=seed+j*2.4,k=.5+.5*sin(a*8.4),t=r*(.85+.22*k);
        const w=.85+spread*(.76+1.24*k)+t*1.35;
        const p=point(a,j%2?spread*1.54:spread*3.71+t,.11+(j%2?2.45+k*2.8:.66)*spread+t*.84);
        card(p,w,w*(j%2?1.37:.7),214,dust*(.86+.13*k),cos(a)*.33,1);
      }
      const heat=fade*sat((.82-r)*1.96);
      if(heat>0){
        const blast=1-Math.exp(-19*r);
        for(let j=0;j<(lite?3:7);j++){
          const a=seed+2.4*j,k=.5+.5*sin(a*6.7);
          const p=point(a,blast*(.55+1.55*k),.36+blast*(.45+1.74*k)+r*2.15);
          const w=(.87+1.68*blast)*(.78+.36*k)*(1-.66*r);
          card(p,w,w*(1.3+.36*k),134,heat*sat((.76+.15*k-r)*3.3),1,-.38*cos(a));
        }
        const shine=fade*Math.exp(-8.1*r);
        card(point(0,0,.61),6.4+blast,5.6,150,shine*1.55);
        card(point(0,0,.34),9.2,1.44,150,shine);
      }
      // Streaks of dark soil split into small rotating, uneven flecks.
      for(let j=0;j<(lite?8:21);j++){
        const a=seed+2.4*j,k=.5+.5*cos(a*3.72),t=r/(.54+.62*k);
        if(t>=1)continue;
        const p=point(a,(.32+(.77+.21*sin(7*a))*9.1*t),(.38+(.92+6.5*k)*4*t*(1-t)));
        const size=(.081+.214*k)*max(1,d*.009);
        const opacity=fade*sat((1-t)*4)*sat(42*r);
        card(p,size*(1+4.1*sat(1-4*t)),size*.74,169,opacity,cos(a+6*t),1-2*t+sin(a+7*t));
      }
    }
    for(const pass of sky(state)){
      if(culled(pass))continue;
      if(depth(pass)>-14)visible.push(pass);
      wake(pass,pass.alpha);
    }
    const h=rotor(state),age=showAge(h),spark=sparkAge(h);
    if(age>=0||spark>=0){
      const distance=hypot(h.x-pos.x,h.z-pos.z);
      // Allow the distant end of the graphic to remain visible as the
      // camera approaches the background. Glints still use the near fade.
      const fade=sat((538-distance)/97);
      if(fade>0&&age>=0)for(let i=0;i<3;i++){
        const t=age-i*.155;
        if(t<0||t>=2.12)continue;
        const pose=visualPose(AirTraffic.sample(h.plan,h.clock-t));
        if(pose.y<=14)continue;
        const a=AirTraffic.point(pose,i===1?-1.8:1.8,1.8,3);
        // A long, straight graphic in the background. Freeze its endpoints
        // for the whole shot, even as the foreground aircraft banks away.
        const b=AirTraffic.point(pose,[-4,1,6][i],0,367+7*i);
        const outer=max(Math.abs(b.x),Math.abs(b.z))>Terrain.edge;
        b.y=.16+(outer&&G.Horizon?.height?G.Horizon.height(b.x,b.z):
          Terrain.level(b.x,b.z)+Terrain.floor(b.x,0,b.z));
        const at=v=>{
          // Hold the opening frames close to the camera before receding.
          const f=v*(.19+.81*v*v);
          return {x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f),z:lerp(a.z,b.z,f)};
        };
        const u=sat(t/.52);
        // Keep the spacing fixed along the drawing as it grows. The
        // wisps expand and drift individually, even in a slow replay.
        const n=state.cfg?.lite?26:44;
        for(let j=0;t<1.13&&j<n*u;j++){
          const v=j/n,dt=t-v*.52;
          if(dt>.74)continue;
          const p=at(v),f=j*23.4+i*8.6;
          p.x+=dt*(.29+sin(f)*.76);
          p.y+=dt*(.74+.66*cos(f*1.82));
          p.z+=dt*.57*cos(f);
          const d=depth(p),[dx,dy]=direction(p,b.x-a.x,b.y-a.y,b.z-a.z);
          const radius=.45+1.53*dt+.15*sin(f)+.003*max(0,d-47);
          const span=min(450,hypot(dx,dy))*(.19+2.43*v*v)/n;
          const alpha=fade*sat((d-1)*.43)*sat(dt*63)*sat((.74-dt)*1.8)*sat((1.13-t)*4);
          card(p,radius+.96*span,radius,244,alpha*(.54+.19*cos(f*1.26)),dx,dy);
        }
        if(u<1){
          const p=at(u),d=depth(p);
          const [dx,dy]=direction(p,b.x-a.x,b.y-a.y,b.z-a.z);
          // Keep the dark fleck legible in a half-width Cardboard view.
          const scale=max(1,d*.014),len=.3+.63*sat(hypot(dx,dy)/52);
          card(p,len*scale,.18*scale,191,fade*sat((d-.55)*.65),dx,dy);
        }else groundBurst(b,t-.52,i*13.9+.43,fade);
      }
      if(distance<334&&spark>=0){
        const pose=visualPose(AirTraffic.sample(h.plan,h.clock-spark));
        const approach=h.plan.stop?.approach??Infinity;
        const alpha=sat((334-distance)/88)*sat((sparkLife-spark)*2.15)*sat(Math.abs(approach-h.clock)*4);
        // Two mirrored sweeps painted with warm glints. The initial pose
        // stays fixed, so the pair separates from the passing airframe.
        for(const side of [-1,1]){
          const at=t=>{
            const u=t/sparkLife;
            return AirTraffic.point(pose,side*(1.85+u*(19-7*u)),
              1.87+sin(u*3.14)*1.44-5.8*u*u,-1.85+7*u);
          };
          const p=at(spark),d=depth(p),s=max(1,.011*d);
          const brightness=alpha*sat((d-.9)*.54);
          if(brightness<=0)continue;
          for(let j=5;j>=1;j--){
            const t=spark-.04*j;
            if(t<0)continue;
            const size=s*(.88-.11*j);
            card(at(t),size,size,150,brightness*(.73-.11*j));
          }
          const radius=s*(2+.19*sin(46*spark)+.85*sat(1-5*spark));
          card(p,radius,radius,150,brightness*.83);
          card(p,radius*.48,radius*.48,150,brightness);
          card(p,radius*1.42,radius*.125,150,brightness*.57);
        }
      }
    }
    if(count){
      slot=(slot+1)%meshes.length;mesh=meshes[slot];
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,bytes.subarray(0,count*16),gl.STREAM_DRAW);
    }
  }
  function draw(common,x,y,z){
    // Write real depth for the opaque models before the translucent
    // wakes, glints and particles. Both eyes reuse the same world pose.
    if(visible.length){
      common(body);
      gl.uniform3f(body.eye,x,y,z);
      gl.uniform2f(body.spin,cos(32*time),sin(32*time));
      for(const f of visible){
        const model=shapes[+f.wing];
        gl.uniform3f(body.offset,f.x,f.y,f.z);
        gl.uniform2f(body.rot,f.dz,f.dx);
        gl.uniform1f(body.opacity,f.alpha);
        if(f.alpha<1){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);}
        bind(model);gl.drawArrays(gl.TRIANGLES,0,model.count);
        if(f.alpha<1)gl.disable(gl.BLEND);
      }
    }
    if(!count)return;
    common(fx);gl.uniform1f(fx.time,time);gl.uniform3f(fx.eye,x,y,z);
    gl.uniform3f(fx.offset,0,0,0);gl.uniform2f(fx.rot,1,0);
    gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    bind(mesh);gl.drawArrays(gl.TRIANGLES,0,count);
    gl.disable(gl.BLEND);gl.depthMask(true);
  }
  return {update,draw};
}
G.SkyShow={sky,rotor,showAge,sparkAge,visualPose,create};
})(window);
