// The incoming silhouette, flash, sound and arcade tumble share the flight
// clock. Render sampling has no side effects on the simulation or replay.
(function(G){
'use strict';
const {sin,cos,min,max,hypot,exp,abs}=Math;
const sat=x=>min(1,max(x,0));
const smooth=x=>{x=sat(x);return x*x*(3-2*x);};
const chance=.288, duration=16, cue=.68, lead=.85, tumble=1.08, closeRange=78;
function plan(seed,sortie){
  let h=(seed^Math.imul(sortie+11,0x6219a913))>>>0;
  function roll(){
    h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
    h=(h^(h>>>16))>>>0;return h/4294967296;
  }
  if(roll()>=chance)return null;
  const near=roll()<.25;
  return {when:4.2+roll()*11,side:(roll()<.5?-1:1)*(.11+.25*roll()),
    range:near?57+roll()*11:150+roll()*53,seed:roll()*91};
}
function ground(x,z){
  return max(abs(x),abs(z))>Terrain.edge&&G.Horizon?.height?Horizon.height(x,z):Terrain.level(x,z);
}
function start(q,state,age){
  // Favour a clear patch of scenery in the forward panorama.
  const {pos:p,yaw}=state;
  let best=-Infinity,x,z,y;
  for(let i=0;i<8;i++){
    const a=yaw+q.side*(i%2?-1:1)+(i%3-1)*.067;
    const d=q.range+(q.range<closeRange?4:14)*(i>>1);
    const tx=p.x+sin(a)*d,tz=p.z+cos(a)*d,ty=ground(tx,tz);
    const dry=!G.Lake||Lake.depth(tx,tz)<=0;
    const score=(dry?20:0)+ty*.24-i*.9;
    if(score>best){best=score;x=tx;y=ty;z=tz;}
  }
  // Lock the whole scene in world space before it enters view. The arrival
  // crosses from one side of the composition to the other, independent of
  // subsequent head turns. Negative ages run up to the exact flash point.
  const side=(x-p.x)*cos(yaw)-(z-p.z)*sin(yaw);
  const a=yaw+(side<0?1:-1)*(.53+.09*sin(q.seed)),tilt=.215+.024*cos(q.seed);
  const run=1210*cos(tilt);
  const incoming={x:run*sin(a),y:1210*sin(tilt),z:run*cos(a)};
  return {x,y,z,age,seed:q.seed,span:hypot(x-p.x,z-p.z),heard:false,incoming};
}
function sprite(c,t){
  if(!c?.incoming||t< -lead||t>0)return null;
  return {x:c.x-c.incoming.x*t,y:c.y-c.incoming.y*t,z:c.z-c.incoming.z*t};
}
function impulse(c,state){
  const p=state.pos,dx=p.x-c.x,dz=p.z-c.z,dy=p.y+ground(p.x,p.z)-c.y;
  const distance=hypot(dx,dy,dz);
  if(distance>=closeRange)return null;
  const strength=smooth((closeRange-distance)/58);
  const len=hypot(dx,dz),push=8+12*strength;
  // Freeze the outward direction once, even if the player steers mid-roll.
  return {at:c.age,sign:(dx*cos(state.yaw)-dz*sin(state.yaw)<0?-1:1),
    x:push*(len>.001?dx/len:-sin(state.yaw)),
    z:push*(len>.001?dz/len:-cos(state.yaw)),
    y:min(max(0,48-p.y),1.6+2.6*strength)};
}
// Return the exact difference over a frame. Race.flight applies it through
// the same swept collision substeps as ordinary flight, including low FPS.
function drift(c,dt){
  const k=c?.kick;
  if(!k||c.age<k.at||c.age>=k.at+tumble)return null;
  const a=(c.age-k.at)/tumble,b=min(1,a+dt/tumble);
  const out=(1-a)**3-(1-b)**3;
  return {x:k.x*out,z:k.z*out,y:k.y*4*(b*(1-b)-a*(1-a))};
}
function roll(c,t,vr){
  const k=c?.kick;
  if(!k||t<=k.at||t>=k.at+tumble)return 0;
  const q=(t-k.at)/tumble;
  // The spectator and flat screen see a barrel roll. In a headset only
  // bank briefly, by the same small amount in both eyes.
  return k.sign*(vr?.095*sin(2*Math.PI*q)*sin(Math.PI*q):2*Math.PI*smooth(q));
}
function advance(state,elapsed,dt){
  if(!state.show)return;
  let scene=state.cloud;
  if(scene)scene.age+=dt;
  else if(elapsed>=state.show.when-lead)scene=state.cloud=start(state.show,state,elapsed-state.show.when);
  else return;
  if(scene.age>=0&&!scene.ring){
    // By the first flash the camera may already have travelled across
    // part of the foreground. Match the dust ring to its expected viewing
    // distance at the audio cue, then leave that circle fixed for replay.
    const d=(state.speed||0)*cos(state.pitch||0)*max(0,cue-scene.age);
    scene.span=hypot(scene.x-state.pos.x-d*sin(state.yaw),scene.z-state.pos.z-d*cos(state.yaw));
    scene.ring=true;
  }
  if(!scene.heard&&scene.age>=cue){
    scene.heard=true;scene.kick=impulse(scene,state);
    const x=scene.x-state.pos.x,z=scene.z-state.pos.z;
    Sound.event('bigBlast',.83*(x*cos(state.yaw)-z*sin(state.yaw))/max(1,hypot(x,z)));
  }
}
function age(state){
  if(!state.cloud)return -1;
  let t=state.cloud.age;
  if(state.phase==='replay'&&state.clip)t+=state.t-state.clip.clock;
  else if(state.phase==='result')t+=state.elapsed;
  return t>=-lead&&t<duration?t:-1;
}
function shake(t,vr){
  const u=t-cue;
  if(u<0||u>.78)return null;
  const gain=(vr?.006:.026)*exp(-4.9*u)*smooth((.78-u)/.2);
  return [gain*(sin(82*u)+.32*sin(143*u)),gain*(.88*sin(57*u)+.43*sin(132*u))];
}
function light(c,t){
  if(t<0||t>1.75)return null;
  return [c.x,c.y+7+9*t,c.z,-(1.42*exp(-9*t)+1.08*exp(-2.2*t))];
}
const fragment=`
precision highp float;
varying lowp vec4 tint;
varying mediump float distanceToEye;
uniform sampler2D detail;
uniform float age;
void main(){
 vec2 d=tint.xy*2.-1.;
 float r=dot(d,d);
 float id=floor(tint.z*255.+.5),kind=floor(id/32.),key=mod(id,32.)*.03217;
 float a=tint.w;
 vec3 col;
 if(age<0.){
   // A dark, finned silhouette with a sliver of reflected sky on top.
   float body=.39*sqrt(1.-smoothstep(.34,1.,d.x))*(.48+.52*smoothstep(-.88,-.43,d.x));
   float fin=(1.-smoothstep(-.83,-.44,d.x))*smoothstep(-1.,-.91,d.x);
   float wing=max(0.,1.-abs(d.x+.06+.17*abs(d.y))*5.)*.74;
   if(abs(d.y)>max(body,max(fin,wing)))discard;
   col=mix(vec3(.043,.047,.051),vec3(.243,.25,.237),smoothstep(-.19,.47,d.y));
   col+=vec3(.13,.135,.14)*smoothstep(.20,.38,d.y)*step(abs(d.y),body);
   col=mix(col,vec3(.61,.63,.66),.28*smoothstep(180.,990.,distanceToEye));
 }else if(kind>6.5){
   float rim=abs(d.x+.13*d.y);
   if(rim>.72+.23*d.y||d.y<-.93+.25*d.x||d.y>.96-.43*rim)discard;
   col=mix(vec3(.066,.06,.052),vec3(.29,.215,.156),step(.12,d.x-.26*d.y));
   col+=vec3(.98,.38,.07)*exp(-age*1.94)*step(.36,key);
 }else if(kind>5.5){
   a*=smoothstep(0.,.69,1.-abs(d.x))*smoothstep(-1.,.62,d.y);
   col=mix(vec3(1.,.275,.047),vec3(1.,.978,.745),smoothstep(.2,1.,d.y));
 }else if(kind>4.5){
   a*=exp(-4.4*r)*(1.-smoothstep(.42,1.,r));
   col=mix(vec3(1.,.455,.10),vec3(1.,.966,.698),exp(-r*9.));
 }else{
   if(r>1.)discard;
   // Two packed noise reads. The red channel supplies broad folds and
   // alpha breaks their edges, so a hot front never has a circular rim.
   float hot=exp(-max(0.,age-.088)*4.8);
   float time=age*(kind<1.? .255 : .032);
   vec2 st=d*vec2(.21,.17)+vec2(key-time*.36,2.673*key-time);
   vec2 n=texture2D(detail,st).ra;
   vec2 g=texture2D(detail,st*2.35+(n-.5)*.11+vec2(time*.31,key)).ra;
   float billow=dot(n,vec2(.55,.13))+dot(g,vec2(.24,.08));
   float border=1.-r+(billow-.52)*1.32;
   float density=smoothstep(.04,.57,border)*(1.-smoothstep(.65,1.,r));
   float sun=clamp(.15+.45*d.y-.29*d.x+.92*(billow-.36)+.32*g.x,0.,1.);
   if(kind<1.){
     // Cooling travels from the silhouette inward. Dark creases between
     // rising lobes remain visible even during the first white flash.
     float heat=clamp(.06+.55*border+1.29*(billow-.43)+.13*key-.1*d.y+.49*hot-1.11*max(0.,age-.34),0.,1.);
     col=mix(vec3(.135,.076,.056),vec3(.99,.225,.02),smoothstep(.06,.42,heat));
     col=mix(col,vec3(1.,.717,.125),smoothstep(.33,.73,heat));
     col=mix(col,vec3(1.,1.,.89),smoothstep(.68,.94,heat));
     a*=density*smoothstep(.02,.31,heat);
   }else{
     float haze=smoothstep(42.,565.,distanceToEye)*.29+.28*smoothstep(6.,15.,age);
     vec3 shadow=vec3(.068,.063,.062),lit=vec3(.749,.73,.695);
     if(kind>1.5&&kind<2.5){
       shadow=vec3(.24,.221,.192);lit=vec3(.805,.784,.733);
     }else if(kind>2.5&&kind<3.5){
       shadow=vec3(.047,.046,.048);lit=vec3(.357,.33,.31);
     }else if(kind>3.5){
       shadow=vec3(.35,.34,.32);lit=vec3(.88,.85,.82);
     }
     float edge=smoothstep(.38,.96,r)*(.18+.21*sun);
     float light=clamp(sun*sun*(.95-.17*key)+edge,0.,1.);
     col=mix(shadow,lit,light);
     col=mix(col,vec3(.63,.65,.68),haze);
     if(kind<3.5)col+=vec3(1.,.502,.092)*hot*(.7-.41*d.y+.18*billow);
     a*=density*(.72+.57*billow);
   }
 }
 gl_FragColor=vec4(col,clamp(a,0.,1.));
}`;

// One cached, depth-sorted card batch feeds both eyes. Fixed seeds ensure the
// smoke, the rotating dark pieces and the embers match at every replay angle.
function batch(){
  const raw=new ArrayBuffer(16*6*480),data=new Float32Array(raw),bytes=new Uint8Array(raw);
  const items=[],pool=[];
  // The ten-second cloud reuses the same directions and random samples.
  // Cache by the shot, not by frame, so seeking a replay stays deterministic.
  const table=new WeakMap();
  function pattern(c){
    let shape=table.get(c);
    if(shape&&shape.seed===c.seed)return shape;
    const random=new Float32Array(336),dx=new Float32Array(104),dz=new Float32Array(104);
    for(let i=0;i<random.length;i++){
      const n=sin(17.31*i+c.seed)*5723.48;
      random[i]=n-Math.floor(n);
      if(i<dx.length){const a=i*2.39996323+c.seed;dx[i]=cos(a);dz[i]=sin(a)}
    }
    shape={random,dx,dz,seed:c.seed};
    table.set(c,shape);
    return shape
  }
  const uv=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1];
  function sample(c,t,pos,cam,lite){
    const R=cam.right,U=cam.up,F=cam.front;
    let used=0,k=0;
    const dx=c.x-pos.x,dy=c.y-pos.y,dz=c.z-pos.z;
    const far=dx*F[0]+dy*F[1]+dz*F[2];
    if((far< -165&&t>=0)||t< -lead||t>=duration)return 0;
    const low=lite;
    const hx=cam.hx||2.35,hy=cam.hy||1;
    function put(x,y,z,w,h,kind,a,id,rot=0,bias=0){
      const depth=far+x*F[0]+y*F[1]+z*F[2];
      if(depth<.5||a<=.005||w<=0||h<=0)return;
      // Cull cards outside the combined lens area before sorting. Limit
      // overdraw when the camera travels through the base of the cloud.
      const wx=dx+x,wy=dy+y,wz=dz+z;
      const side=wx*R[0]+wy*R[1]+wz*R[2],up=wx*U[0]+wy*U[1]+wz*U[2];
      const pad=max(w,h)*1.42+.1;
      if(abs(side)>hx*depth+pad || abs(up)>hy*depth+pad)return;
      const fill=max(w,h)/depth;
      if(fill>1.92||(fill>.72&&id%3!==0))return;
      a*=smooth((depth-1)/max(1,max(w,h)*.82));
      if(id%3!==0)a*=smooth((.72-fill)/.24);
      if(a<.013)return;
      const p=pool[used]||(pool[used]={});
      p.x=c.x+x;p.y=c.y+y;p.z=c.z+z;
      p.w=w;p.h=h;p.id=kind*32+(id&31);p.a=sat(a);
      p.sn=sin(rot);p.cs=cos(rot);p.depth=depth-bias;
      items[used++]=p;
    }
    if(t<0){
      const p=sprite(c,t);
      if(!p)return 0;
      const x=p.x-c.x,y=p.y-c.y,z=p.z-c.z;
      const depth=far+x*F[0]+y*F[1]+z*F[2];
      // Rotate the long axis toward the projected flash point, including
      // camera roll. A small screen-space allowance keeps it readable at
      // the horizon on a phone without stretching the path or its timing.
      const dir=A=>(dx*A[0]+dy*A[1]+dz*A[2])*(depth-far)-(x*A[0]+y*A[1]+z*A[2])*far;
      const angle=Math.atan2(dir(U),dir(R)),w=1.28+.011*depth;
      put(x,y,z,w,.42*w,0,smooth((lead+t)/.07),0,angle);
      return flush();
    }
    const {random:noise,dx:cx,dz:sz}=pattern(c);
    const golden=2.39996323;
    const rise=1-exp(-t*1.52),wind=t*(1.55+noise[257]*.94);
    const top=4+29*rise+47*(1-exp(-.23*t))+1.84*t;
    const cap=3+15*rise+27*(1-exp(-.38*t))+t*.56;
    const fade=smooth((duration-t)/9.3)*(1-.51*smooth((t-4)/8));
    // A folded, rolling crown with a denser shadow on its underside.
    const crown=fade*smooth((t-.045)/.58);
    if(crown>0){
      put(wind,top-6,0,cap*.87,cap*.6,3,.94*crown,19);
      for(let i=0;i<(low?11:20);i++){
        const phase=noise[i+1],v=noise[i+190]*2-1;
        const ridge=i%3,loop=.55*t+.83*v;
        const r=cap*(ridge===0?.34:.69+.13*sin(loop))*(.79+.31*phase);
        const h=cap*(ridge===0?.23:-.035+.22*cos(loop)+.22*sz[i]);
        const w=cap*(.35+.175*noise[i+57]);
        put(wind+r*sz[i]+v*t*.76,top+h+v*.23*cap,r*cx[i],w*1.13,w,1,
          crown*(.82+.17*phase),i,.22*v+.12*loop);
      }
    }
    // A twist of rising smoke and a ragged stem left beneath the cap.
    for(let i=0;i<(low?10:19);i++){
      const a=i*golden+c.seed,phase=noise[i+82],q=((i*.411+t*.064)%1);
      const h=q*top,r=(5+10*phase)*rise*(1.13-.72*q);
      const w=4+rise*(6+7*phase)+8*q*q+t*.59;
      put(wind*q*q+r*cos(a+t*.38)+.12*top*sin(q*5.6+t*.43),h,r*sin(a+t*.38),w,w*1.31,q<.45?3:1,
        .93*smooth((t-.04)*3.1)*smooth(q*7)*smooth((1-q)*4.3)*smooth((13.6-t+q*2)/7),
        i+8,.15*sin(a));
    }
    // Ground dust billows linger after the thin, fast front is gone.
    if(t<10.5){
      const thick=1-exp(-2.16*t);
      for(let i=0;i<(low?14:25);i++){
        const f=noise[i+126],n=noise[i+241];
        const r=(24+30*f)*thick+2.7*t;
        const x=cx[i]*r+wind,z=sz[i]*r;
        const h=ground(c.x+x,c.z+z)-c.y;
        const w=2+thick*(10+11*n)+1.4*t;
        put(x,h+w*(.18+.13*f),z,w*1.42,w*(.43+.34*f),i%3?2:4,
          .95*smooth((10.5-t)/7)*smooth(t*8),i+5,.12*sz[i]);
      }
    }
    if(t<1.10){
      const r=c.span*(t/cue),n=low?23:37;
      for(let j=0;j<n;j++){
        const a=6.2831853*j/n;
        const x=r*cos(a),z=r*sin(a),h=ground(c.x+x,c.z+z)-c.y;
        put(x,h+1.04,z,3+5.9*r/n,1.3+noise[j]*2.8,4,
          .39*smooth((t-.085)*6.8)*smooth((1.10-t)*2.5),j);
      }
    }
    if(t<3.6){
      // Asymmetric sprays of dark soil, climbing through the bright middle.
      for(let i=0;i<(low?6:10);i++){
        const extent=18+noise[i+223]*32;
        const spread=(1-exp(-t*5.7))*extent;
        const height=(8+34*noise[i+313])*(1-exp(-t*4.8));
        const count=low?3:4;
        for(let j=0;j<count;j++){
          const q=(j+1)/count,w=(1.03-q*.69)*(5.7+5.6*t);
          const x=cx[i]*spread*q,z=sz[i]*spread*q;
          const lean=cx[i]*R[0]+sz[i]*R[2];
          put(x,height*q*(1-.17*t),z,w*1.16,w*1.82,i%3===0?2:3,
            .89*smooth((3.15-t)*.51)*smooth(t*19),i*4+j,-lean*(.4+q*.4));
        }
      }
      // Scattered hot and cold flecks spin independently along curved arcs.
      for(let j=0;j<(low?44:97);j++){
        const q=noise[j+111],a=golden*j+c.seed,b=noise[j+43];
        // A few very fast embers outrun the bright core. Let them
        // fade down their arcs instead of snapping to dark fragments.
        const hot=j%2===0;
        const v=(t-.05*b)/(hot?.37+.53*q:.64+2.77*q);
        if(v<=0||v>=1)continue;
        const range=hot?34+45*b:12+67*b,apex=hot?49+158*q:42+225*q;
        const r=range*v*(2-v);
        const x=cx[j]*r,z=sz[j]*r;
        const y=1+v*(1-v)*apex;
        const w=hot?.21+.16*b:.17+.54*b;
        // A short streak follows the projected velocity even from above.
        const lateral=range*2*(1-v),vertical=apex*(1-2*v);
        const vx=cx[j]*lateral,vz=sz[j]*lateral;
        const axis=hot?-Math.atan2(vx*R[0]+vertical*R[1]+vz*R[2],vx*U[0]+vertical*U[1]+vz*U[2]):a+t*(4+8*b);
        put(x,y,z,w,hot?(.78+2.55*q)*(1.23-.67*v):w*(1.23+b),hot?6:7,
          .98*smooth((1-v)*6),j,axis,hot?26:5);
      }
    }
    // A flat sheet of low flame precedes the rolling crown. The sides
    // blacken first and loft into the shaded collar below the cap.
    if(t<1.38){
      const size=4.5+21*(1-exp(-t*10));
      const center=4+22*rise;
      const tongues=low?3:5;
      if(t<.58)for(let i=0;i<tongues;i++){
        const d=(1-exp(-t*11))*(18+12*noise[i+159]);
        const w=size*(.49+.13*noise[i+274]);
        put(cx[i]*d,3+2*noise[i],sz[i]*d,w,w*.36,0,
          .94*smooth((.58-t)*2.8)*smooth(t*18),i+14,.16*sz[i],16);
      }
      for(let i=0;i<(low?6:11);i++){
        const f=noise[i+2],r=size*(.25+.54*f);
        const w=size*(.44+.24*noise[i+48]);
        const h=center+size*(.35*sz[i]+.36*noise[i+77]);
        const flame=smooth((1.29-t-.38*f)*1.49);
        put(cx[i]*r,h,sz[i]*r,w,w*(.93+.26*f),0,flame*(.81+.18*f),i,.72*cx[i]+t*.35,21);
      }
      put(0,center,0,size*.94,size*1.03,0,smooth((1.14-t)*1.65),19,0,13);
      put(0,center,0,size*1.29,size*1.35,5,exp(-4.2*t),7,0,56);
      put(0,center,0,size*3.4,size*2.83,5,.88*exp(-5.4*t),1,0,63);
    }
    return flush();
    function flush(){
      items.length=used;
      items.sort((a,b)=>b.depth-a.depth);
      for(const p of items){
        for(let j=0;j<12;j+=2){
          const u=uv[j],v=uv[j+1];
          const w=p.w*u*p.cs-p.h*v*p.sn,h=p.w*u*p.sn+p.h*v*p.cs;
          data[k++]=p.x+R[0]*w+U[0]*h;
          data[k++]=p.y+R[1]*w+U[1]*h;
          data[k++]=p.z+R[2]*w+U[2]*h;
          const i=k++*4;
          bytes[i]=u>0?255:0;bytes[i+1]=v>0?255:0;
          bytes[i+2]=p.id;bytes[i+3]=Math.round(p.a*255);
        }
      }
      return k/4;
    }
  }
  return {sample,bytes};
}
function create(gl,program,vs,bind){
  const fx=program(vs,fragment,'front right up lens rot offset eye age detail');
  const mesh={buffer:gl.createBuffer()},cards=batch();
  let time=0,count=0;
  function update(c,t,pos,cam,lite){
    time=t;
    count=!c||t< -lead?0:cards.sample(c,t,pos,cam,lite);
    if(count){
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,cards.bytes.subarray(0,count*16),gl.DYNAMIC_DRAW);
    }
  }
  function draw(common,x,y,z){
    if(!count)return;
    common(fx);gl.uniform1f(fx.age,time);gl.uniform3f(fx.eye,x,y,z);
    gl.uniform3f(fx.offset,0,0,0);gl.uniform2f(fx.rot,1,0);
    gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    bind(mesh);gl.drawArrays(gl.TRIANGLES,0,count);
    gl.disable(gl.BLEND);gl.depthMask(true);
  }
  return {update,draw};
}
G.Aftershock={plan,advance,age,shake,light,create,batch,chance,duration,cue,
  lead,tumble,closeRange,drift,roll,sprite};
})(window);
