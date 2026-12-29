(function(G){
'use strict';
const quadVS=`
attribute vec2 aPos;
varying vec2 uv;
void main(){uv=aPos;gl_Position=vec4(aPos,0.,1.);}
`;
// The same seamless detail texture is reused at different scales on the
// ground, walls, clouds and smoke. No network assets are needed.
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
const skyFS=`
precision highp float;
varying vec2 uv;
uniform vec3 front,right,up;
uniform vec2 lens;
uniform float time;
uniform sampler2D detail;
void main(){
 vec3 d=normalize(front+right*uv.x*lens.x+up*uv.y*lens.y);
 float h=max(0.,d.y);
 vec3 sun=normalize(vec3(-.84,.29,.49));
 float glow=max(0.,dot(d,sun));
 vec3 haze=vec3(.665,.691,.697);
 vec2 p=d.xz/(h+.125)*vec2(.15,.24)+vec2(-time*.0035,time*.0009);
 float n=texture2D(detail,p).r*.72+texture2D(detail,p*2.7).r*.2+texture2D(detail,p*7.6).r*.08;
 vec3 cloud=mix(vec3(.24,.284,.327),vec3(.73,.735,.726),smoothstep(.13,.96,n));
 cloud*=1.-.24*h;
 vec3 col=mix(haze,cloud,smoothstep(.01,.295,h));
 col+=vec3(.19,.132,.069)*pow(glow,6.)+vec3(.16,.15,.13)*pow(glow,49.)*(.28+n);
 gl_FragColor=vec4(col,1.);
}`;
// Bake pavement, yards and tracks into a single colour map. The fourth
// channel distinguishes asphalt and earth for the detail shader.
const surfaceVS=`
attribute vec3 aPos;
attribute vec4 aColor;
varying lowp vec4 paint;
void main(){
 gl_Position=vec4(aPos.xz/368.,.9-32.*aPos.y,1.);
 paint=vec4(aColor.rgb,step(.024,aPos.y)-step(.041,aPos.y)+step(.046,aPos.y));
}`;
const surfaceFS=`
precision mediump float;
varying lowp vec4 paint;
void main(){gl_FragColor=paint;}
`;
// One static orthographic height map. Both eye passes use the same shadows.
const sunVS=`
attribute vec4 aPos;
attribute vec4 aColor;
varying mediump float height;
varying mediump vec2 canopy;
void main(){
 height=clamp((aPos.y+20.)/64.,0.,1.);
 if(aColor.a<.20){gl_Position=vec4(3.,3.,3.,1.);return;}
 // Reuse the two silhouette tiles when baking the tree and hedge shade.
 // Low grass and wires are smaller than one texel in the shadow map.
 float variant=step(.31,aColor.a);
 canopy=vec2(aColor.a<.42?.5*(variant+(aColor.a*255.-54.-28.*variant)/22.):-1.,aPos.w);
 gl_Position=vec4((aPos.xz+aPos.y*vec2(.86,-.51))/368.,.999-height*1.98,1.);
}`;
const sunFS=`
precision mediump float;
varying mediump float height;
varying mediump vec2 canopy;
uniform sampler2D loam;
void main(){
 if(canopy.x>-.5&&texture2D(loam,vec2(canopy.x,.55+.442*canopy.y)).a<.41+.115*canopy.y)discard;
 gl_FragColor=vec4(height,height,height,1.);
}
`;
const sceneVS=`
attribute vec4 aPos;
attribute vec4 aColor;
uniform vec3 front,right,up,eye,offset;
uniform vec2 lens,rot,tilt,swivel;
uniform vec3 tumble,axisX,axisY,axisZ;
uniform vec4 wheels[16];
uniform highp float mobile;
varying lowp vec4 tint;
varying highp vec3 wp;
varying highp vec3 local;
varying mediump float distanceToEye;
void main(){
 vec3 vertex=aPos.xyz;
 if(mobile>.5 && swivel.x>1.5){
   vertex=mat3(axisX,axisY,axisZ)*vertex;
 }else if(mobile>.5){
   // A compact pivot and rotation for each side of up to eight axles.
   // Only the tyre, hub and rim vertices move. Arches and flaps stay fixed.
   if(aColor.a>.001 && aColor.a<.034){
     int axle=int(aColor.a*255.-.5);
     vec4 w=wheels[axle*2+int(step(0.,aPos.x))];
     vertex.yz=w.xy+mat2(w.z,w.w,-w.w,w.z)*(vertex.yz-w.xy);
   }
   vertex.xy=mat2(tumble.x,tumble.y,-tumble.y,tumble.x)*vertex.xy+vec2(0.,tumble.z);
   vertex.xz=vec2(dot(vertex.xz,swivel),dot(vertex.zx,swivel*vec2(1.,-1.)));
   // A rigid tangent frame keeps the body upright relative to its wheels.
   vec3 tangent=normalize(vec3(1.,tilt.x,0.));
   vec3 normal=normalize(vec3(-tilt.x,1.,-tilt.y));
   vertex=mat3(tangent,normal,cross(tangent,normal))*vertex;
 }
 wp=vec3(dot(vertex.xz,rot),vertex.y,dot(vertex.zx,rot*vec2(1.,-1.)))+offset;
 local=vec3(aPos.x,mix(aPos.w,aPos.y,mobile),aPos.z);
 if(aColor.a>.515&&aColor.a<.699){
   float mat=aColor.a*255.,tile=step(155.,mat);
   local.x=(mat-136.-tile*22.)/16.;
   local.z=tile;
 }
 vec3 p=wp-eye;
 float z=dot(p,front);
 gl_Position=vec4(dot(p,right)/lens.x,dot(p,up)/lens.y,z*1.00009375-.30,z);
 #ifdef DISTANT_CARDS
 // Keep the near-plane response of the world shader for local VFX.
 // Only the background flybys extend beyond the normal clip distance.
 gl_Position.z=min(gl_Position.z,z*.999997);
 #endif
 distanceToEye=length(p);
 tint=aColor;
}`;
const sceneFS=`
precision highp float;
varying lowp vec4 tint;
varying highp vec3 wp;
varying highp vec3 local;
varying mediump float distanceToEye;
uniform sampler2D detail,sunDepth,surface,loam,concrete;
uniform vec3 eye;
#ifdef FOLIAGE
const float mobile=0.,soot=0.;
#else
uniform float mobile,soot;
#endif
uniform float waterTime;
uniform vec4 airShade;
uniform float shadeStrength;
uniform vec4 flashLight;
void main(){
 float h=local.y;
#ifdef FOLIAGE
 const bool terrain=false;
#else
 bool terrain=abs(tint.a-.9098)<.015;
#endif
 float viewDist=length(wp-eye);
 vec2 p=tint.a>.87?local.xz:vec2(tint.a>.6?local.x:local.z,local.y);
 bool slab=tint.a>.515&&tint.a<.699;
 if(slab)p=vec2(dot(wp.xz,vec2(.853,.617)),wp.y);
#ifdef FOLIAGE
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
#else
 const bool bush=false,hedge=false;
 const float leaves=1.;
#endif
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
   vec4 layer=texture2D(surface,(wp.xz+weather)/736.+.5);
   if(viewDist<40.)closeSoil=texture2D(loam,(p+vec2(.1,-.07)*soil.a)*.147);
   layer.a=smoothstep(.15,.83,layer.a);
   layer=mix(layer,vec4(.45,.412,.312,0.),smoothstep(351.,366.,max(abs(wp.x),abs(wp.z)))*(1.-layer.a));
   float hollow=1.-smoothstep(-6.,1.,wp.y);
   float bed=smoothstep(.04,1.8,-h);
   paint=mix(layer.rgb,vec3(.29,.259,.195),bed*(1.-layer.a));
   paint*=1.-hollow*vec3(.17,.115,.18)*(1.-layer.a);
   paint+=vec3(.075,.067,.042)*hollow*(soil.r-.53);
   road=layer.a;
   float wild=1.-road;
   float slope=(tint.r-.502);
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
 if(terrain&&shadeStrength>0.){
   vec2 d=wp.xz-airShade.xy;
   vec2 q=vec2(dot(d,airShade.zw*vec2(1.,-1.))*.28,dot(d.yx,airShade.zw)*.155);
   col*=1.-shadeStrength*(1.-smoothstep(.05,1.,dot(q,q)));
 }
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
   vec3 silt=texture2D(surface,wp.xz/736.+.5+wave*.00069).rgb;
   vec3 deep=mix(vec3(.136,.205,.211),vec3(.272,.285,.237),.36+.56*soil.a);
   col=mix(deep,silt*.85,shallows*.68);
   col=mix(col,sky,.31+.57*graze);
   col+=vec3(.086,.098,.113)*(wave.x+wave.y);
   col+=vec3(.35,.38,.38)*smoothstep(.26,.64,wave.x+wave.y)*(.24+.67*graze);
   float fringe=1.-smoothstep(.005,.097,h+.033*wave.x);
   col=mix(col,vec3(.46,.456,.379),fringe*(.29+grit.r*.45));
 }
 vec2 lightUV=(wp.xz+wp.y*vec2(.86,-.51))/736.+.5;
 float height=texture2D(sunDepth,lightUV).r*64.-20.;
 float shade=smoothstep(.6,1.85,height-wp.y);
 float cover=texture2D(sunDepth,lightUV,2.2).r*64.-20.;
 shade=mix(shade,smoothstep(.31,2.1,cover-wp.y),.29);
 shade*=1.-smoothstep(353.,367.,max(abs(wp.x),abs(wp.z)));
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
 if(flashLight.w<0.){
   vec3 rel=wp-flashLight.xyz;
   float light=-flashLight.w/(1.+.0011*dot(rel,rel));
   col+=vec3(1.,.51,.154)*light*(.74+.59*col);
 }else if(flashLight.w>.001){
   vec3 rel=wp-flashLight.xyz;
   float light=flashLight.w/(1.+.117*dot(rel,rel));
   col+=vec3(1.,.51,.138)*light*(.56+.86*col);
 }
 float fog=1.-exp(-.00245*max(0.,viewDist-8.));
 vec3 haze=mix(vec3(.525,.563,.60),vec3(.658,.68,.682),smoothstep(25.,245.,viewDist));
 gl_FragColor=vec4(mix(col,haze,fog),1.);
}`;
const droneVS=`
attribute vec3 aPos;
attribute vec4 aColor;
uniform vec3 front,right,up,eye,offset,axisX,axisY,axisZ;
uniform vec2 lens;
uniform float spin;
varying lowp vec4 tint;
void main(){
 vec3 vertex=aPos.xyz;
 ${Quad.vertex}
 vec3 p=mat3(axisX,axisY,axisZ)*vertex+offset-eye;
 float z=dot(p,front);
 gl_Position=vec4(dot(p,right)/lens.x,dot(p,up)/lens.y,z*1.00009375-.30,z);
 float a=aColor.a>.9?1.:fract(aColor.a*5.+.01)>.1?.085:.81;
 tint=vec4(aColor.rgb*(1.+.27*vertex.y)+.018,a);
}`;
const droneFS=`
precision mediump float;
varying lowp vec4 tint;
void main(){gl_FragColor=tint;}`;
const plumeFS=`
precision highp float;
varying lowp vec4 tint;
varying mediump float distanceToEye;
uniform sampler2D detail;
uniform float time;
void main(){
 vec2 d=tint.xy*2.-1.;
 float dust=step(.52,tint.z)*(1.-step(.565,tint.z));
 float flame=step(.57,tint.z);
 float q=tint.z*7.12;
 vec2 p=d*.247+vec2(q+time*.031,-time*(.063+flame*.39));
 float n=.66*texture2D(detail,p).r+.34*texture2D(detail,p*2.78).r;
 float r=dot(d,d)+(.51-n)*.85;
 float edge=1.-smoothstep(.02,1.02,r);
 vec3 smoke=mix(vec3(.047,.054,.058),vec3(.34,.34,.337),min(1.,tint.z*1.36+n*.32+d.y*.06));
 float heat=clamp((n-.28)*1.6-.42*r+.15,0.,1.);
 vec3 fire=mix(vec3(.79,.165,.018),vec3(1.,.876,.31),heat*heat);
 vec3 color=mix(smoke,fire,flame);
 vec3 loess=mix(vec3(.30,.249,.193),vec3(.76,.67,.54),n);
 color=mix(color,loess,dust);
 if(tint.z>.551&&tint.z<.564)color=vec3(.62,.67,.67)+.27*n;
 float alpha=edge*tint.a*(.46+n)*exp(-.006*distanceToEye);
 gl_FragColor=vec4(color,alpha);
}`;
// Distortion is confined to each eye texture so the lenses never sample the other view.
const postFS=`
precision highp float;
varying vec2 uv;
uniform sampler2D tex;
uniform vec2 center,span;
uniform float warp,grain,clock,shade,vr,flash;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z); }
void main(){
 vec2 p=(uv-center)*span;
 float r=dot(p,p);
 if(vr>.5 && r*(1.+warp*r)*(1.+warp*r)>1.12){gl_FragColor=vec4(0.,0.,0.,1.);return;}
 vec2 u=(p*(1.+warp*r))*.5+.5;
 float g=grain*grain;
 float line=hash(vec2(floor(p.y*96.),clock));
 float streak=step(1.-g*.13,line);
 u.x+=g*(.007*(line-.5)+.028*streak);
 vec3 col=texture2D(tex,clamp(u,0.,1.)).rgb;
 if(grain>.018){
   float n=hash(floor(p*vec2(288.,310.))+clock);
   col+=vec3((n-.50)*grain*.32+streak*.15);
   col*=1.-.065*grain*step(.5,fract(p.y*130.));
 }
 if(flash>=0.){
   float glow=exp(-flash*11.);
   float soot=smoothstep(.04,.31,flash);
   float n=hash(floor(p*vec2(318.,183.))+clock);
   col=mix(col,vec3(1.,.65+.24*glow,.37+.31*glow),glow*(.95-.17*r));
   col=mix(col,vec3(.075,.067,.062)+n*.06,soot);
   col+=vec3(1.,.43,.17)*exp(-r*1.45-flash*13.)*.39;
 }
 float v=mix(.13,.25,vr);
 col*=1.-v*smoothstep(.35,1.7,r);
 col=mix(col,vec3(.044,.053,.062),shade);
 if(vr>.5){
   float mask=1.-smoothstep(.935,1.,max(abs(u.x-.5),abs(u.y-.5))*2.);
   col*=mask*(1.-smoothstep(.89,1.12,r*(1.+warp*r)*(1.+warp*r)));
 }
 gl_FragColor=vec4(col,1.);
}`;
function camera(yaw,pitch,roll){
  const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.sin(pitch),v=Math.cos(pitch);
  const a=Math.cos(roll),b=Math.sin(roll);
  return {front:[s*v,u,c*v],right:[c*a+s*u*b,-v*b,-s*a+c*u*b],up:[c*b-s*u*a,v*a,-s*b-c*u*a]};
}
// Use the very same pose as the mesh for this purely visual cue.
// No projectiles, impact tests or changes to the game state.
function stageLight(c){
  const {sin,cos,hypot}=Math,[x,y,z]=Cameo.flash;
  const a=c.pan||0,dx=x*cos(a)+z*sin(a),dz=z*cos(a)-x*sin(a);
  const u=c.gradeX,v=c.gradeZ,n=hypot(1,u,v),q=hypot(1,u);
  const X=dx/q-y*u/n-dz*u*v/(q*n),Z=dz*q/n-y*v/n;
  return {x:c.x+X*cos(c.yaw)+Z*sin(c.yaw),y:c.ground+dx*u/q+y/n+dz*v/(q*n),
    z:c.z+Z*cos(c.yaw)-X*sin(c.yaw),age:c.flare};
}
function wake(car,lite,put,pos){
  const trail=car.trail;
  if(!trail||car.wreck||car.part||car.soot>0||car.type===8)return;
  const [width,height,length]=vehicleSize[car.type];
  const heavy=car.type>=3,step=lite||Math.hypot(car.x-pos.x,car.z-pos.z)>63?2:1;
  for(let i=trail.length-1;i>=0;i-=step){
    const p=trail[i],age=car.clock-p.time;
    if(age<0||age>1.45)continue;
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),a=age/1.45;
    const seed=p.time*179+car.type*3.1;
    const k=Math.min(1,p.speed/12),alive=(1-a)*(1-a);
    if(p.speed>.8){
      // Dust starts in two narrow bands, then spreads and falls off in the wake.
      for(const side of [-1,1]){
        const u=(width*.4+a*(.85+.37*Math.sin(seed)))*side;
        const v=-length*.345-.72*age;
        const r=(.29+1.48*a)*(.88+.21*Math.sin(seed+side))*(heavy?1.32:1);
        const X=p.x+c*u+s*v,Z=p.z-s*u+c*v;
        if(Lake.depth(X,Z)>.025){
          if(age<.81){
            put(X,Lake.level+.061,Z,r*1.33,.16+r*.13,.558,k*alive*.66);
            put(X+side*c*a,Lake.level+.14+.3*Math.sin(seed+side)*a,Z-side*s*a,
              r*.61,.18+r*.26,.558,k*alive*.61);
          }
        }else put(X+.55*age,p.ground+.13+r*(.25+.13*Math.cos(seed+side)),
            Z,r*1.52,r,.54,k*alive*(heavy?.57:.48)*(step>1?1.18:1));
      }
    }
    if(heavy){
      const u=width*.32,v=-length*.47-age*(.93+.4*k);
      const size=(.19+.86*a)*(.97+.21*Math.sin(seed));
      put(p.x+c*u+s*v+age*.91,p.ground+height*.48+age*(1.15+.23*Math.cos(seed)),
        p.z-s*u+c*v,size*1.27,size*1.07,.009+.06*a,alive*(.43+.4*k));
    }
  }
}
// Render-only smoke stamps are reconstructed from the recorded clock.
// The half-second bloom is shared by the two eyes, including in replay.
function exhaustClouds(cars,put,lite,pos){
  for(const car of cars){
    if(!car.puffs||car.wreck||car.part)continue;
    const [width,height,length]=vehicleSize[car.type];
    for(const p of car.puffs){
      const age=car.clock-p.time;
      if(age<0||age>=Drivers.puffLife||(p.x-pos.x)**2+(p.z-pos.z)**2>213**2)continue;
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
      const t=Math.min(1,2*age),open=t*(2-t),q=age/Drivers.puffLife;
      const alpha=Math.min(1,(p.pivot ? .24 : 0)+age*22,2*(1-q))*(1-.44*q);
      const reach=length*1.5*open;
      const u=width*.32*(1-open),v=-length*.47;
      const x=p.x+c*u+s*v,z=p.z-s*u+c*v;
      const count=lite?15:27;
      for(let j=0;j<count;j++){
        const a=j*2.399963+p.time*.28,f=.5+.5*Math.sin(16.73*j+7.82);
        const k=Math.sqrt((j+.25)/count),r=.75*reach*k;
        const w=.43+reach*(.25+.135*(1-k)+.083*f)+age*.31;
        const X=x+Math.sin(a)*r+age*.64,Z=z+Math.cos(a)*r-.34*age;
        const ground=Terrain.level(X,Z)+Terrain.cut(X,Z);
        const base=p.ground*(1-open)+open*ground;
        const y=base+.51*height+age*(.49+.58*f)+open*(1.9*f-.64);
        put(X,y,Z,w,w*(.72+f*.23),.042+.27*f+.18*q,alpha*(.8+.17*f)*(lite?1.18:1));
      }
    }
  }
}
function particles(fires,bursts,t,pos,cam,glow,traffic,lite,air,all,pool,lensX,lensY){
  // Quads are defined once relative to the midpoint of the two eyes.
  // Alpha order is also shared to keep the volume stable in stereo.
  const sprites=pool.list;
  sprites.length=0;
  function put(x,y,z,w,h,kind,alpha){
    const X=x-pos.x,Y=y-pos.y,Z=z-pos.z;
    const depth=X*cam.front[0]+Y*cam.front[1]+Z*cam.front[2];
    if(depth<=0||depth>=288||alpha<.001)return;
    if(Math.abs(X*cam.right[0]+Y*cam.right[1]+Z*cam.right[2])>(lensX+.16)*depth+w+1.8||
       Math.abs(X*cam.up[0]+Y*cam.up[1]+Z*cam.up[2])>(lensY+.16)*depth+h+1.8)return;
    const i=sprites.length,o=pool.items[i]||(pool.items[i]={});
    o.x=x;o.y=y;o.z=z;o.w=w;o.h=h;o.kind=kind;o.alpha=alpha;o.depth=depth;
    sprites.push(o);
  }
  for(let i=0;i<fires.length;i++){
    const f=fires[i],x=f.x,y=f.y+Terrain.level(x,f.z),z=f.z,u=f.size,dx=x-pos.x,dz=z-pos.z;
    if(dx*dx+dz*dz>255*255||dx*cam.front[0]+dz*cam.front[2]<-39)continue;
    for(let k=0;k<15;k++){
      const a=(t*.064+i*.379+k/15)%1,b=a*a;
      const r=(1.68+5.9*a+1.6*Math.sin(a*3.1))*u;
      put(x+(b*17+Math.sin(k*21+i)*(.52+a*1.8))*u,y+(1.6+a*27)*u,
        z+(b*3.7+Math.sin(a*6.2+i)*1.08)*u,r,r*1.21,.04+a*.46,(1.-b)*.88);
    }
    for(let k=0;k<11;k++){
      const a=(t*1.12+.177*k+i*.352)%1;
      put(x+Math.sin(k*8+i)*.93*u+a*.39,y+(.48+a*2.52)*u,z+Math.cos(k*11)*u,
        (.31+(1-a)*.92)*u,(.83+Math.sin(a*2.83))*u,.59+k*.034,1-a*a);
    }
  }
  for(const f of bursts){
    const a=t-f.start,base=f.y+Terrain.level(f.x,f.z);
    if(a<0||a>2)continue;
    for(let k=0;k<21;k++){
      const r=(1-Math.exp(-a*3.8))*(3+1.16*(k%5)),v=k*2.4;
      const y=base+(k%4+3)*a*3.6-8*a*a;
      if(y<base)continue;
      const w=(k%3?2.54:.52)*(1.-a*.33);
      put(f.x+Math.sin(v)*r,y,f.z+Math.cos(v)*r,w,w*1.4,a<.37 ? .92 : .22,1.-a*.48);
    }
    if(a<.53)put(f.x,base+3,f.z,6,5,.88,1-a/.53);
  }
  if(glow){
    const {x,y,z,age:a}=glow;
    const spread=1.-Math.exp(-a*11);
    for(let i=0;i<16;i++){
      const r=spread*(.48+i%4*.31),d=i*2.399;
      const X=x+Math.sin(d)*r+a*1.76,Z=z+Math.cos(d)*r;
      const Y=y+a*(1.9+.43*(i%3))+.66*r*Math.sin(i*37);
      const size=.38+spread*.63+a*.82;
      put(X,Y,Z,size,size*.89,.09+.13*(i%4),Math.min(1,a*18)*Math.max(0,1-a*.79)*.68);
      if(a<.21)put(X,Y,Z,.52+r*.23,.47+r*.22,.68+i*.018,1-a/.21);
    }
    if(a<.19){
      const size=1.27+spread*.53;
      put(x,y,z,size,size,.97,1.-a/.19);
      put(x,y,z,size*.59,size*.57,.76,1.-a/.19);
    }
  }
  if(air?.trail){
    // Falling smoke is detached from the body. The low dust ring only
    // starts when the model actually touches down, even on a short fall.
    for(let i=0;i<air.trail.length;i+=lite?2:1){
      const p=air.trail[i],a=p.age,size=.96+2.42*a;
      put(p.x+a*.85,p.y+a*2.7,p.z,size,size*1.25,.04+a*.23,.78*(1-a));
      if(a<.29)put(p.x,p.y+a*1.8,p.z,.8,1.26+a,.78,.85-2.6*a);
    }
    const a=air.touch;
    if(air.wreck&&a<1.17){
      for(let i=0;i<(lite?10:19);i++){
        const angle=i*2.4,r=(1-Math.exp(-a*4.4))*(3.25+i%5);
        const x=air.x+Math.sin(angle)*r,z=air.z+Math.cos(angle)*r;
        const size=1.65+a*2.1;
        put(x,Terrain.level(x,z)+.52+a*.81,z,size*1.24,size*.75,.54,
          .82*Math.min(1,.34+a*16)*(1-a/1.17));
      }
    }
  }
  for(const car of traffic)wake(car,lite,put,pos);
  exhaustClouds(all,put,lite,pos);
  sprites.sort((a,b)=>b.depth-a.depth);
  // Reuse the same staging memory. Upload only the live prefix.
  const length=16*6*sprites.length;
  if(!pool.raw||pool.raw.length<length){
    const buf=new ArrayBuffer(Math.max(24576,Math.ceil(length/12288)*12288));
    pool.raw=new Uint8Array(buf);pool.bytes=new Uint8ClampedArray(buf);pool.xyz=new Float32Array(buf);
  }
  const bytes=pool.bytes,p=pool.xyz;
  let j=0;
  for(const s of sprites){
    for(const i of [0,1,3,0,3,2]){
      const x=(i&1)*2-1,y=(i&2)-1;
      p[j]=s.x+x*s.w*cam.right[0]+y*s.h*cam.up[0];
      p[j+1]=s.y+x*s.w*cam.right[1]+y*s.h*cam.up[1];
      p[j+2]=s.z+x*s.w*cam.right[2]+y*s.h*cam.up[2];
      const b=j*4+12;
      bytes[b]=x>0?255:0;bytes[b+1]=y>0?255:0;bytes[b+2]=s.kind*255;bytes[b+3]=s.alpha*255;
      j+=4;
    }
  }
  return {bytes:pool.raw.subarray(0,length),count:j/4};
}
function createRenderer(canvas,map){
  const gl=canvas.getContext('webgl',{antialias:false,alpha:false,depth:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
  if(!gl)throw Error('Для игры нужен WebGL. Обнови Android System WebView.');
  function program(vert,frag,names){
    const p=gl.createProgram();
    function attach(type,src){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p,shader);gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,vert);attach(gl.FRAGMENT_SHADER,frag);
    gl.bindAttribLocation(p,0,'aPos');gl.bindAttribLocation(p,1,'aColor');
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    const o={id:p};for(const k of names.split(' ').filter(Boolean))o[k]=gl.getUniformLocation(p,k);
    // Samplers persist for the lifetime of every linked program, including
    // effect programs created after the scene has been initialised.
    gl.useProgram(p);
    for(const [name,index] of [['detail',1],['sunDepth',2],['surface',3],['loam',4],['concrete',5],['tex',0]])
      if(o[name]!=null)gl.uniform1i(o[name],index);
    return o;
  }
  const sky=program(quadVS.replace('aPos,0.,1.','aPos,1.,1.'),skyFS,'front right up lens time detail');
  const sun=program(sunVS,sunFS,'loam'),paintMap=program(surfaceVS,surfaceFS,'');
  const plume=program(sceneVS,plumeFS,'front right up lens rot offset eye time detail');
  const hl=program(sceneVS,Horizon.fragment,'front right up lens rot offset eye detail');
  const scene=program(sceneVS,sceneFS,'front right up lens rot offset eye detail sunDepth mobile tilt surface soot flashLight loam concrete swivel tumble axisX axisY axisZ airShade shadeStrength waterTime wheels');
  // The main shader has no discard. GPUs can reject occluded city fragments
  // before spending texture samples on them. Cutouts are one separate pass.
  const leaves=program(sceneVS,'#define FOLIAGE\n'+sceneFS,'front right up lens rot offset eye detail sunDepth loam flashLight');
  const drone=program(droneVS,droneFS,'front right up eye lens offset axisX axisY axisZ spin');
  const impact=program(sceneVS,Impact.fragment,'front right up lens rot offset eye detail age');
  const post=program(quadVS,postFS,'tex center span warp grain clock shade vr flash');
  gl.useProgram(leaves.id);gl.uniform2f(leaves.rot,1,0);
  const quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  function fullscreen(){
    gl.disableVertexAttribArray(1);gl.bindBuffer(gl.ARRAY_BUFFER,quad);
    gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function upload(mesh){
    const g=mesh.pack(true),buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,g.bytes,gl.STATIC_DRAW);
    const index=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,g.indices,gl.STATIC_DRAW);
    return {buffer,index,count:g.count,chunks:g.chunks,stride:g.stride,parts:g.parts,axles:mesh.axles,
      ranges:g.chunks.map(()=>({base:0,start:0,count:0})),used:0};
  }
  function attributes(g,base=0){
    const stride=g.stride||16,off=base*stride;
    gl.vertexAttribPointer(0,stride===20?4:3,gl.FLOAT,false,stride,off);
    gl.vertexAttribPointer(1,4,gl.UNSIGNED_BYTE,true,stride,off+stride-4);
  }
  function bind(g){
    gl.bindBuffer(gl.ARRAY_BUFFER,g.buffer);gl.enableVertexAttribArray(1);
    attributes(g);
  }
  function submit(g,culled=false,mask=false){
    const ranges=culled?g.ranges:g.parts;
    const start=mask?g.solid:0,n=culled?(mask?g.used:g.solid):ranges.length;
    if(start===n)return;
    gl.bindBuffer(gl.ARRAY_BUFFER,g.buffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.index);
    gl.enableVertexAttribArray(1);
    let base=-1;
    for(let i=start;i<n;i++){
      const v=ranges[i];
      if(base!==v.base){base=v.base;attributes(g,base);}
      gl.drawElements(gl.TRIANGLES,v.count,gl.UNSIGNED_SHORT,v.start*2);
    }
  }
  // The stereo frustum is the union of both eye volumes. Cull by the
  // extreme corner of the actual 3D bounds, including steep head turns.
  // Merge adjacent sections once and reuse the list for the second eye.
  const planes=Array.from({length:4},()=>new Float64Array(4));
  function frustum(cam,p,X,Y){
    for(let j=0;j<4;j++){
      const n=planes[j],axis=j<2?cam.right:cam.up,k=j<2?X:Y,sign=j%2?1:-1;
      for(let t=0;t<3;t++)n[t]=k*cam.front[t]+sign*axis[t];
      n[3]=p.x*n[0]+p.y*n[1]+p.z*n[2]-.125;
    }
  }
  function select(g,p,limit){
    let n=0,run=null,solid=-1;
    next:for(const c of g.chunks){
      const region=c.range;
      if(region&&(region.x-p.x)**2+(region.z-p.z)**2>(region.radius+limit)**2)continue;
      for(let j=0;j<4;j++){
        const a=planes[j];
        if(a[0]*(a[0]<0?c.xmin:c.xmax)+a[1]*(a[1]<0?c.ymin:c.ymax)+
           a[2]*(a[2]<0?c.zmin:c.zmax)<a[3])continue next;
      }
      if(c.masked&&solid<0){solid=n;run=null;}
      if(run&&run.base===c.base&&run.start+run.count===c.start)run.count+=c.count;
      else{
        run=g.ranges[n++];run.base=c.base;run.start=c.start;run.count=c.count;
      }
    }
    g.used=n;g.solid=solid<0?n:solid;
  }
  const skyShow=SkyShow.create(gl,program,sceneVS,bind);
  const background=Aftershock.create(gl,program,sceneVS,bind);
  const village=new Mesh(true);createVillage(village,map);
  const level=upload(village),shells=Salvage.models(upload);
  // One city, two eyes. All flying meshes share the same world lighting.
  const airframe=(()=>{
    const fuselage=new Mesh(),main=new Mesh(),tail=new Mesh(),hulk=new Mesh();
    AirTraffic.build(fuselage,main,tail);Contact.register(8,fuselage);AirTraffic.hulk(hulk);
    return [fuselage,main,tail,hulk,...(AirTraffic.fragments?.()||[])].map(upload);
  })();
  function drawAir(air,t){
    air=SkyShow.visualPose?SkyShow.visualPose(air):air;
    const axes=camera(air.yaw,air.pitch||0,air.roll||0);
    const X=axes.right,Y=axes.up,Z=axes.front;
    function draw(index,pivot,x,y,z){
      const o=AirTraffic.point(air,...pivot);
      gl.uniform3f(scene.offset,o.x,o.y,o.z);
      gl.uniform3fv(scene.axisX,x);gl.uniform3fv(scene.axisY,y);gl.uniform3fv(scene.axisZ,z);
      submit(airframe[index]);
    }
    const turn=(a,b,k)=>a.map((v,i)=>v*Math.cos(k)+b[i]*Math.sin(k));
    gl.uniform2f(scene.rot,1,0);gl.uniform2f(scene.swivel,2,0);
    gl.uniform1f(scene.soot,air.soot||0);
    draw(0,[0,0,0],X,Y,Z);
    const a=(air.rotorTime??air.clock??t)*17,b=-a*2.35;
    draw(1,AirTraffic.main,turn(X,Z,-a),Y,turn(Z,X,a));
    draw(2,AirTraffic.tail,X,turn(Y,Z,b),turn(Z,Y,-b));
    gl.uniform2f(scene.swivel,1,0);
  }
  // Use one LOD per vehicle in both eyes. The far set omits the small
  // trim, while silhouettes and team stripes are common to both meshes.
  const wheelPoses=[];
  const models=[true,false].map(detail=>{
    const set=[];
    for(let i=0;i<16;i++){
      const m=new Mesh(),type=i>>1,friendly=!!(i%2);
      if(type===6){set.push(null);continue;}
      if(type===7){
        const top=new Mesh();Cameo.build(m,top,friendly,detail);
        if(detail&&!friendly)Contact.register(type,m,top);
        Guards.build(type,top,detail,friendly);
        Guards.hull(m,detail);
        set.push({base:upload(m),top:upload(top)});
      }else{
        buildVehicle(m,type,friendly,detail);
        if(detail&&!friendly)Contact.register(type,m);
        Guards.build(type,m,detail,friendly);
        set.push({base:upload(m)});
      }
    }
    return set;
  });
  const h=new Mesh('horizon');Horizon.build(h,map);const far=upload(h);
  const body=new Mesh(),propellers=new Mesh();
  Quad.build(body,propellers);
  const quadBody=upload(body),blades=upload(propellers);
  // Detail, sunlight and eye buffers occupy separate texture units.
  gl.activeTexture(gl.TEXTURE1);
  const detail=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,detail);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,textureData());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.activeTexture(gl.TEXTURE4);
  const loam=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,loam);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,Soil.size,Soil.size,0,gl.RGBA,gl.UNSIGNED_BYTE,Soil.make());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.activeTexture(gl.TEXTURE5);
  const concrete=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,concrete);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,Precast.size,Precast.size,0,gl.RGBA,gl.UNSIGNED_BYTE,Precast.texture());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const shadow=gl.createTexture(),bake=gl.createFramebuffer(),zbuf=gl.createRenderbuffer();
  const dim=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  gl.activeTexture(gl.TEXTURE3);
  const surface=gl.createTexture(),art=upload(village.surface);
  gl.bindTexture(gl.TEXTURE_2D,surface);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,dim,dim,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER,bake);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,surface,0);
  gl.bindRenderbuffer(gl.RENDERBUFFER,zbuf);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,dim,dim);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,zbuf);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Ошибка текстуры земли');
  gl.viewport(0,0,dim,dim);gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);gl.useProgram(paintMap.id);submit(art);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteBuffer(art.buffer);gl.deleteBuffer(art.index);gl.deleteProgram(paintMap.id);
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,shadow);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,dim,dim,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER,bake);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,shadow,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Ошибка карты освещения');
  gl.viewport(0,0,dim,dim);gl.clearColor(0,0,0,1);gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);gl.useProgram(sun.id);submit(level);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.deleteFramebuffer(bake);gl.deleteRenderbuffer(zbuf);
  gl.activeTexture(gl.TEXTURE0);
  const pool={list:[],items:[]};
  const fx={buffer:gl.createBuffer()},blast={buffer:gl.createBuffer()};
  const target=gl.createFramebuffer(),depth=gl.createRenderbuffer(),tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  let effectView=null;
  let frameId=0,tw=0,th=0,fxStamp=-1,fxBursts=-1;
  function resize(w,h){
    if(w===tw&&h===th)return;
    tw=w;th=h;
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_STENCIL,w,h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,depth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Ошибка буфера стереоизображения');
  }
  function draw(state,views){
    const {yaw,pitch,t,cars,bursts,grain,shade,cfg}=state;
    const pos={...state.pos,y:state.pos.y+Terrain.level(state.pos.x,state.pos.z)};
    const stereo=views.length>1,age=Aftershock.age(state);
    // Keep both eyes aligned. Replay already contains the recorded aircraft roll.
    const roll=state.roll+(state.phase==='replay'||!state.cloud?0:Aftershock.roll(state.cloud,age,stereo&&!cfg.fullRoll));
    // Shake only the scene, with smaller, identical offsets for both VR eyes.
    const nudge=state.phase==='flight'&&age>=0?Aftershock.shake(age,stereo):null;
    const cam=nudge?camera(yaw+nudge[0],pitch+nudge[1],roll):camera(yaw,pitch,roll);
    const lensY=state.phase==='replay'?(stereo?.68:.515):(stereo?.80:.62),lensX=stereo?lensY:lensY*canvas.width/canvas.height;
    const sy=Math.sin(yaw),cy=Math.cos(yaw);
    function visible(x,z,r,far){
      const dx=x-pos.x,dz=z-pos.z;
      if(dx*dx+dz*dz>(r+far)**2)return false;
      const along=dx*sy+dz*cy;
      if(Math.abs(pitch)>.72)return true;
      return along>=-r-7 && Math.abs(dx*cy-dz*sy) <= (lensX+.18+Math.abs(roll)*.42+pitch*pitch*.84)*Math.max(0,along)+r*(1.14+lensX*.55)+16;
    }
    frustum(cam,pos,lensX,lensY);
    select(level,pos,cfg.lite?210:302);select(far,pos,Infinity);
    const wrecks=state.wrecks||[];
    const air=cars.air;
    const traffic=cars.filter(c=>c.type!==8&&visible(c.x,c.z,6,cfg.lite?194:276));
    // Use the same sloped-ground transform in the final shot and on
    // later flights. Draw the airborne mesh only before touchdown.
    if(air?.wreck)traffic.push({...air,scored:true});
    for(const w of wrecks){
      if(visible(w.x,w.z,6,cfg.lite?115:165))traffic.push({...w});
    }
    Wrecks.parts(traffic);
    let activeWheels=0;
    for(const c of traffic){
      Contact.ground(c,c);
      const d2=(c.x-pos.x)**2+(c.z-pos.z)**2+(c.ground-pos.y)**2;
      c.lod=d2>(cfg.lite?33:56)**2 ? 1 : 0;
      if(!c.wreck){
        const axles=models[c.lod][c.type*2+Number(!!c.friendly)].base.axles;
        if(axles){
          const pose=wheelPoses[activeWheels]||(wheelPoses[activeWheels]=new Float32Array(64));
          Mesh.wheelPose(axles,c.wheelTravel??c.travelled??0,c.wheelTurn||0,pose);
          activeWheels++;
        }
      }
    }
    const special=traffic.find(c=>c.type===7&&!c.wreck&&c.flare>=0&&c.flare<1.27);
    const glow=special?stageLight(special):null;
    // Only the distant effects mesh needs rebuilding. Keep head tracking at display cadence.
    const stamp=Math.floor(t*(cfg.lite?15:24));
    const moved=!effectView||Math.abs(effectView.yaw-yaw)+Math.abs(effectView.pitch-pitch)+
      Math.abs(effectView.roll-roll)>.052||Math.abs(effectView.x-pos.x)+Math.abs(effectView.z-pos.z)+
      Math.abs(effectView.y-pos.y)>1.65;
    if(moved||glow||cars.some(a=>a.puffs)||state.phase==='replay'||stamp!==fxStamp||bursts.length!==fxBursts){
      effectView={x:pos.x,y:pos.y,z:pos.z,yaw,pitch,roll};
      const fires=map.fires.slice();
      for(const w of wrecks)if(w.smoke)fires.push({x:w.x,z:w.z,size:w.smoke,
        y:(w.lower?Terrain.cut(w.x,w.z):0)+.5});
      const sparks=particles(fires,bursts,t,pos,cam,glow,traffic,cfg.lite,air,cars,pool,lensX,lensY);
      fx.count=sparks.count;fxStamp=stamp;fxBursts=bursts.length;
      if(fx.count){
        gl.bindBuffer(gl.ARRAY_BUFFER,fx.buffer);gl.bufferData(gl.ARRAY_BUFFER,sparks.bytes,gl.DYNAMIC_DRAW);
      }
    }
    const hit=state.blast,craft=state.drone;
    if(hit){
      const shape=Impact.cloud(hit,pos,cam,cfg.lite);
      blast.count=shape.count;
      gl.bindBuffer(gl.ARRAY_BUFFER,blast.buffer);gl.bufferData(gl.ARRAY_BUFFER,shape.bytes,gl.DYNAMIC_DRAW);
    }
    const modelCam=craft?camera(craft.yaw,craft.pitch-Quad.lean,craft.roll):null;
    const maxSide=cfg.lite?560:900;
    const size=Math.round(Math.min(maxSide,Math.max(384,views[0].diameter)));
    resize(stereo?size:canvas.width,stereo?size:canvas.height);
    const flash=hit?[hit.x,hit.y,hit.z,Impact.light(hit.age,hit.secondary)]:
      Aftershock.light(state.cloud,age)||(glow?[glow.x,glow.y,glow.z,3.8*Math.exp(-glow.age*15)]:[0,0,0,0]);
    const pass=++frameId;
    function common(p){
      gl.useProgram(p.id);
      if(p.frame===pass)return;
      p.frame=pass;
      gl.uniform3fv(p.front,cam.front);gl.uniform3fv(p.right,cam.right);gl.uniform3fv(p.up,cam.up);
      gl.uniform2f(p.lens,lensX,lensY);
      if(p.flashLight!=null)gl.uniform4fv(p.flashLight,flash);
    }
    skyShow.update(state,pos,cam,lensX,lensY);
    background.update(state.cloud,age,pos,cam,cfg.lite);
    for(const eye of views){
      gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,target);
      gl.viewport(0,0,tw,th);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      common(scene);
      gl.uniform1f(scene.waterTime,t);gl.uniform1f(scene.soot,0);gl.uniform2f(scene.swivel,1,0);
      gl.uniform1f(scene.shadeStrength,air && air.y<11 ? .55*(1-Math.max(0,air.y)/11) : 0);
      if(air?.y<11)gl.uniform4f(scene.airShade,air.x,air.z,Math.cos(air.yaw),Math.sin(air.yaw));
      gl.uniform1f(scene.mobile,0);
      const e=eye.side*.032;
      const ex=pos.x+cam.right[0]*e,ey=pos.y+cam.right[1]*e,ez=pos.z+cam.right[2]*e;
      gl.uniform3f(scene.eye,ex,ey,ez);
      gl.uniform3f(scene.offset,0,0,0);gl.uniform2f(scene.rot,1,0);submit(level,true);
      gl.uniform1f(scene.mobile,1);
      let wheel=0;
      for(const c of traffic){
        const item=c.wreck?null:models[c.lod][c.type*2+Number(!!c.friendly)];
        const top=item?.top;
        gl.uniform3f(scene.tumble,Math.cos(c.tumble||0),Math.sin(c.tumble||0),c.rise||0);
        const model=c.wreck?(c.type===8?airframe[3+(c.airPart||0)]:shells[Salvage.index(c)]):item.base;
        gl.uniform1f(scene.soot,c.wreck?(c.scored?-2:-1):c.soot||0);
        gl.uniform2f(scene.tilt,c.gradeX,c.gradeZ);gl.uniform3f(scene.offset,c.x,c.ground,c.z);gl.uniform2f(scene.rot,Math.cos(c.yaw),Math.sin(c.yaw));
        if(item?.base.axles)gl.uniform4fv(scene.wheels,wheelPoses[wheel++]);
        submit(model);
        if(top){
          const pan=c.pan||0;
          gl.uniform2f(scene.swivel,Math.cos(pan),Math.sin(pan));
          submit(top);
          gl.uniform2f(scene.swivel,1,0);
        }
      }
      if(air&&!air.wreck&&visible(air.x,air.z,15,560))drawAir(air,t);
      if(level.solid<level.used){
        common(leaves);gl.uniform3f(leaves.eye,ex,ey,ez);submit(level,true,true);
      }
      // Early depth rejection keeps the field shader off covered pixels.
      common(hl);gl.uniform3f(hl.eye,ex,ey,ez);
      gl.uniform3f(hl.offset,0,0,0);gl.uniform2f(hl.rot,1,0);submit(far,true);
      // Shade only the sky pixels left after opaque city and horizon.
      gl.depthFunc(gl.LEQUAL);gl.depthMask(false);common(sky);gl.uniform1f(sky.time,t);fullscreen();
      gl.depthMask(true);gl.depthFunc(gl.LESS);
      if(craft){
        common(drone);gl.uniform3f(drone.eye,ex,ey,ez);
        gl.uniform3fv(drone.axisX,modelCam.right);gl.uniform3fv(drone.axisY,modelCam.up);
        gl.uniform3fv(drone.axisZ,modelCam.front);
        gl.uniform3f(drone.offset,craft.x,craft.y,craft.z);gl.uniform1f(drone.spin,(t*38)%(Math.PI*2));
        submit(quadBody);
        gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        submit(blades);
        gl.disable(gl.BLEND);gl.depthMask(true);
      }
      skyShow.draw(common,ex,ey,ez);
      background.draw(common,ex,ey,ez);
      if(fx.count){
        common(plume);gl.uniform1f(plume.time,t);
        gl.uniform3f(plume.eye,pos.x+cam.right[0]*e,pos.y+cam.right[1]*e,pos.z+cam.right[2]*e);
        gl.uniform3f(plume.offset,0,0,0);gl.uniform2f(plume.rot,1,0);
        gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        bind(fx);gl.drawArrays(gl.TRIANGLES,0,fx.count);gl.disable(gl.BLEND);gl.depthMask(true);
      }
      if(hit&&blast.count){
        common(impact);gl.uniform1f(impact.age,hit.age);
        gl.uniform3f(impact.eye,ex,ey,ez);gl.uniform3f(impact.offset,0,0,0);gl.uniform2f(impact.rot,1,0);
        gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        bind(blast);gl.drawArrays(gl.TRIANGLES,0,blast.count);
        gl.disable(gl.BLEND);gl.depthMask(true);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);
      gl.viewport(eye.left,0,eye.width,canvas.height);gl.useProgram(post.id);
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.uniform2f(post.center,2*(eye.cx-eye.left)/eye.width-1,1-2*eye.cy/canvas.height);
      gl.uniform2f(post.span,stereo?eye.width/eye.diameter:1,stereo?canvas.height/eye.diameter:1);
      gl.uniform1f(post.warp,stereo?cfg.warp:0);gl.uniform1f(post.grain,grain);
      gl.uniform1f(post.clock,Math.floor(t*28)%4096);gl.uniform1f(post.shade,shade);
      gl.uniform1f(post.flash,state.flash??-1);gl.uniform1f(post.vr,stereo?1:0);fullscreen();
    }
  }
  return {draw,triangles:(level.count+far.count)/3};
}
G.createRenderer=createRenderer;
})(window);
