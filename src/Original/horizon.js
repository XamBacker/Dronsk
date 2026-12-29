// Fixed countryside beyond the play area. A sheared survey grid is shared
// by the ground shader, the tree lines and the roadside settlements.
(function(G){
'use strict';
const {sin,cos,min,max,abs,hypot}=Math;
const across=z=>.178*z+32*sin(z*.0042+.4)+4*sin(z*.016);
const along=u=>-.288*u+26*sin(u*.003+.4)+5*sin(u*.009);
const field=(u,v)=>{const z=v-along(u);return [u-across(z),z];};
const smooth=x=>{x=max(0,min(1,x));return x*x*(3-2*x);};

// Project furrows, lanes and field margins onto the rolling ground. Doing
// this procedurally avoids z-fighting on grazing views and large textures.
// Continue the outlet along a sinuous valley. The first section joins
// the last two grid sections of the physically modelled water at x=116.
const channel=t=>116-14*sin(.026*t)+16*sin(.011*t)+8*sin(.049*t);
const fragment=`
precision highp float;
varying highp vec3 wp;
varying lowp vec4 tint;
uniform sampler2D detail;
uniform vec3 eye;
vec2 pairHash(vec2 tile){
  vec3 p=fract(tile.xyx*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.xx+p.yz)*p.zy);
}
vec3 farmland(vec2 p,float d){
  float u=p.x+.178*p.y+32.*sin(p.y*.0042+.4)+4.*sin(p.y*.016);
  float v=p.y-.288*u+26.*sin(u*.003+.4)+5.*sin(u*.009);
  vec2 spot=vec2(u,v);
  vec2 size=vec2(126.,162.);
  vec2 tile=floor(spot/size);
  vec2 inset=abs(mod(spot+size*.5,size)-size*.5);
  vec2 seed=pairHash(tile);
  vec4 ground=texture2D(detail,p*.016);
  vec4 grain=texture2D(detail,p*.21);
  float clouds=texture2D(detail,p*.0022).r;
  // Stubble, bare ploughland, winter crops and irregular fallow strips.
  vec3 tawny=mix(vec3(.29,.215,.146),vec3(.67,.54,.319),seed.y);
  vec3 olive=mix(vec3(.246,.257,.16),vec3(.54,.51,.324),seed.y);
  vec3 a=mix(tawny,olive,step(.49,seed.x));
  float axis=mix(u,v,step(.5,seed.y));
  float row=axis*(.85+.43*seed.x)+.05*ground.r;
  float fine=1.-smoothstep(42.,135.,d);
  float marks=sin(row*4.6)*fine*.049;
  float tire=abs(abs(fract(.068*row)-.5)-.065);
  marks-=.119*(1.-smoothstep(.007,.032,tire))*(1.-smoothstep(115.,375.,d));
  a*=1.+marks+.17*sin(row*.403+.2*seed.y)*(.24+.52*seed.x);
  float dist=min(inset.x,inset.y)+ground.r*.9;
  float hedge=1.-smoothstep(1.7,7.4,dist);
  a=mix(a,vec3(.25,.256,.175),hedge*.7);
  float path=1.-smoothstep(.74,1.43,dist);
  a=mix(a,vec3(.58,.483,.334),path*.82);
  // Long routes follow the fields' contour. The three lanes across the
  // level boundary meet the first east-west route without a hard seam.
  vec2 roads=min(abs(abs(spot)-vec2(504.,486.)),abs(abs(spot)-vec2(1260.,1134.)));
  float r=min(roads.x,roads.y);
  float len=roads.x<roads.y?v:u;
  float y=abs(p.y)-368.;
  float link=abs(p.y)>368. && abs(v)<486.?
      (p.y<0.?abs(p.x-17.-6.*sin(y*.018)):
      min(abs(p.x+222.+12.*sin(y*.015)),abs(p.x-215.-9.*sin(y*.011)))):999.;
  float hw=min(r-5.8,link-2.85);
  float antialias=.078+.001*d;
  float shoulder=1.-smoothstep(.55,2.38,hw+.7*ground.r);
  float tarmac=1.-smoothstep(-antialias,antialias,hw);
  float lines=1.-smoothstep(.088,.13+antialias,min(abs(r-5.18),r+step(.30,fract(len/11.))));
  a=mix(a,vec3(.48,.426,.322),shoulder);
  a=mix(a,vec3(.269,.284,.287)+.31*lines*(1.-smoothstep(60.,285.,d)),tarmac);
  float stripe=abs(link-2.67);
  float dashed=step(.73,fract((y+1.)/7.));
  float lane=1.-smoothstep(.043,.155+antialias,min(stripe,link+1.-dashed));
  a+=.213*lane*(1.-smoothstep(53.,174.,d))*smoothstep(5.8,7.3,r);
  a*=1.+(.5-shoulder*.22)*(ground.r-.49)+.44*(clouds-.5)
    +.51*(grain.a-.5)+.28*(grain.g-.51);
  float border=smoothstep(0.,23.,max(abs(p.x),abs(p.y))-368.);
  if(border<1.){
    vec4 soil=texture2D(detail,p*.032);
    vec4 grit=texture2D(detail,p*.305);
    float field=texture2D(detail,p*.005).r;
    float hollow=1.-smoothstep(-6.,1.,wp.y);
    vec3 base=vec3(.45,.412,.312)*(1.-hollow*vec3(.17,.115,.18));
    float textureLevel=(soil.r-.51)*.26+(grit.r-.5)*.31+(grit.g-.5)*.56+(soil.a-.5)*.28;
    textureLevel+=(field-.5)*.62-.24*soil.b-.13*grit.b+.18*(soil.r-.5);
    base*=1.+textureLevel*(1.02-.37*smoothstep(8.,75.,d));
    vec3 pavement=vec3(.345,.354,.378)+.25*lane;
    pavement*=1.+textureLevel*.86;
    a=mix(mix(base+vec3(.02),pavement,tarmac),a,border);
  }
  // At this distance the wet bank and reflections can share the field
  // shader. Leave a narrow concrete crossing under each existing highway.
  if(p.y< -368. && p.x>56. && p.x<178.){
    float t=-p.y-368.;
    float mid=116.-14.*sin(.026*t)+16.*sin(.011*t)+8.*sin(.049*t);
    float halfWidth=7.8+1.6*sin(.034*t)+.85*sin(.107*t);
    float edge=abs(p.x-mid)-halfWidth;
    if(edge<4.2){
      vec2 wave=texture2D(detail,p*vec2(.035,.252)).rg-.50;
      wave+=.56*(texture2D(detail,p.yx*vec2(.68,.094)).ar-.5);
      float graze=pow(1.-clamp((eye.y-wp.y)/d+.18*wave.x,0.,1.),3.);
      vec3 sky=mix(vec3(.33,.385,.414),vec3(.69,.70,.691),graze);
      vec3 water=mix(vec3(.20,.242,.223),sky,.31+.57*graze)
                +vec3(.086,.098,.113)*(wave.x+wave.y);
      vec3 riparian=mix(water,vec3(.318,.307,.234),smoothstep(-.8,.22,edge));
      float crossLane=smoothstep(5.8,6.6,r);
      vec3 bridge=mix(vec3(.48,.46,.42),a,smoothstep(.22,.8,abs(r-5.8)));
      a=mix(a,mix(bridge,riparian,crossLane),1.-smoothstep(.3,4.,edge));
    }
  }
  return a;
}
void main(){
  vec3 dir=wp-eye;
  float d=length(dir);
  float id=tint.a*255.;
  vec3 c=tint.rgb;
  if(id<2.)c=farmland(wp.xz,d);
  else if(id<180.){
    // Each canopy carries its absolute crown height. Break up both the
    // individual contour and the gaps between neighbouring crowns.
    float fall=max(0.,id-64.-wp.y);
    vec2 p=vec2(wp.x+.768*wp.z,wp.y+.143*wp.x);
    vec4 leaf=texture2D(detail,p*.105);
    vec4 fine=texture2D(detail,p*.38);
    float n=.66*leaf.r+.34*fine.a;
    if(n<.64-.246*smoothstep(0.,3.45,fall))discard;
    c*=.81+.8*(n-.37)+.15*(fine.g-.52)-.22*smoothstep(2.,11.,fall);
  }else if(id>218.){
    vec4 n=texture2D(detail,wp.xz*.078);
    if(n.r<.36)discard;
    c*=.82+.66*n.a;
  }else{
    c*=.89+.21*texture2D(detail,vec2(wp.x+.65*wp.z,wp.y)*.055).r;
  }
  float fog=1.-exp(-.00245*max(0.,d-8.));
  vec3 haze=mix(vec3(.525,.563,.60),vec3(.658,.68,.682),smoothstep(25.,245.,d));
  float glow=max(0.,dot(dir/d,normalize(vec3(-.84,.29,.49))));
  haze+=smoothstep(160.,1320.,d)*(vec3(.007,.011,.015)+vec3(.19,.132,.069)*pow(glow,6.));
  gl_FragColor=vec4(mix(c,haze,fog),1.);
}`;
function build(m,map){
  let seed=0x75b018;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const range=(a,b)=>a+(b-a)*random(),pick=arr=>arr[Math.floor(arr.length*random())];
  const edge=Terrain.edge;
  // The field's inner perimeter follows the exact four-metre edge samples
  // of the playable terrain. Cells become wider towards the horizon.
  const half=[];
  for(let i=16;i<=edge;i+=32)half.push(i);
  for(let i=edge+24;i<840;i+=24)half.push(i);
  half.push(884,954,1034,1126,1232,1364,1530,1748,2048,2476);
  const axis=half.map(v=>-v).reverse().concat(half);
  function hill(x,z){
    const border=max(abs(x),abs(z))-edge;
    const blend=smooth(border/124),scale=smooth(border/840);
    const y=4.2*sin(x*.016+.8)*cos(z*.011)+3.3*sin(z*.019-.7)+
      3.8*cos((x-.51*z)*.015)+1.4*sin((x+1.2*z)*.025);
    const ridge=(6+15*scale)*sin(x*.004+.6)*cos(z*.006-.7)
      +(5+14*scale)*sin(z*.005+x*.003)+scale*18;
    const h=(Terrain.level(x,z)+Terrain.cut(x,z))*(1-blend)+blend*(y+ridge-2.5);
    if(z>=-edge||x<30||x>220)return h;
    const dist=-z-edge,offset=abs(x-channel(dist));
    const a=1-smooth((offset-14)/44);
    const target=-1.24-min(5.7,dist*.008)+.065*max(0,offset-8);
    return h+a*(target-h);
  }
  const grid=axis.map(x=>axis.map(z=>[x,hill(x,z),z]));
  m.material=1;
  for(let i=1;i<axis.length;i++)for(let j=1;j<axis.length;j++){
    const a=grid[i-1][j-1],b=grid[i][j-1],c=grid[i][j],d=grid[i-1][j];
    if(a[0]>=-edge&&c[0]<=edge&&a[2]>=-edge&&c[2]<=edge)continue;
    const edgeX=a[0]===edge||c[0]===-edge,edgeZ=a[2]===edge||c[2]===-edge;
    const xSide=edgeX&&a[2]>=-edge&&c[2]<=edge;
    const zSide=edgeZ&&a[0]>=-edge&&c[0]<=edge;
    if(!xSide&&!zSide){m.quad(a,b,c,d,'#ffffff');continue;}
    const points=a[0]===edge?[d,a,b,c]:c[0]===-edge?[b,c,d,a]:
      a[2]===edge?[a,b,c,d]:[c,d,a,b];
    const [u,v,w,q]=points;
    let prev=u;
    for(let n=1;n<=8;n++){
      const x=u[0]+(v[0]-u[0])*n/8,z=u[2]+(v[2]-u[2])*n/8;
      const next=[x,hill(x,z),z];m.tri(prev,next,w,'#ffffff');prev=next;
    }
    m.tri(u,w,q,'#ffffff');
  }
  // Sample the same diagonal used by Mesh.quad to root props on the hills.
  function cell(x){
    let a=0,b=axis.length-1;
    while(b-a>1){const mid=(a+b)>>1;if(axis[mid]>x)b=mid;else a=mid;}
    return a;
  }
  function base(x,z){
    const i=cell(x),j=cell(z),s=(x-axis[i])/(axis[i+1]-axis[i]),t=(z-axis[j])/(axis[j+1]-axis[j]);
    return (1-max(s,t))*grid[i][j][1]+min(s,t)*grid[i+1][j+1][1]+
      (s>t?grid[i+1][j][1]:grid[i][j+1][1])*abs(s-t);
  }
  // The decorative sky animation must use the same height as the distant fields.
  G.Horizon.height=base;
  // Take the short exposed ends of the local pipes underground beyond
  // the level boundary. Use the same octagonal sections and elbow style.
  if(map&&map.pipes){
    const world=p=>[p[0],p[1]+Terrain.level(p[0],p[2]),p[2]];
    const remote={
      tri:(a,b,c,t)=>m.tri(world(a),world(b),world(c),t),
      quad:(a,b,c,d,t)=>m.quad(world(a),world(b),world(c),world(d),t)
    };
    m.material=201;
    for(const pipe of map.pipes)for(const side of [-1,1]){
      const points=pipe.points,idx=side>0?points.length-1:0;
      const p=points[idx],prev=points[idx-side],slope=(p.z-prev.z)/(p.x-prev.x);
      const at=k=>{
        const x=p.x+k*side,z=p.z+slope*k*side;
        return {x,z,y:base(x,z)+1.62};
      };
      const a=at(10),b=at(20);
      PipeArt.build(remote,{line(){}},{...pipe,points:[p,a,b,{...b,y:b.y-2.35}],supports:[]});
      for(const q of [prev,a]){
        const ground=base(q.x,q.z),h=q.y-ground-pipe.radius+.5;
        if(h>.1)m.box(q.x,ground+h*.5-.42,q.z,.68,h,2*pipe.radius+.19,'#807d72',-Math.atan(slope));
      }
    }
  }
  function shadow(x,z,rx,rz){
    const p=(u,v)=>{
      const a=x+rx*(u-.57*v),b=z+rz*(v+.57*u);
      return [a,base(a,b)+.16,b];
    };
    m.material=225;
    m.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),'#453f2f');
  }
  const crowns=['#434934','#5d5636','#494a37','#3a4236','#4a4833','#353f30','#504334'];
  function tree(x,z,h,w,near){
    if(z< -edge){
      const offset=x-channel(-z-edge);
      if(abs(offset)<11.4)x+=Math.sign(offset||1)*(11.4-abs(offset));
    }
    const y=base(x,z),top=y+h,angle=near?range(0,Math.PI):Math.atan2(-x,z)+range(-.19,.19),col=pick(crowns);
    const lo=range(.13,.31)*h;
    // Keep the near horizon consistent with the mixed bare/leafy rows
    // inside the level. Retain the RNG sequence that places the villages.
    const bare=near&&sin(x*15.51+z*2.7)>.49;
    if(near){
      shadow(x+.34*h,z-.23*h,bare?.17*h:.7*w+.23*h,bare?.2*w:w*.68);
      m.material=201;
      const f=range(.13,.33);
      const trunk=bare?top:y+lo+.55*h;
      m.tri([x-f,y-1,z+f],[x+f,y-1,z-f],[x,trunk,z],'#493e31');
      m.tri([x-f,y-1,z-f],[x+f,y-1,z+f],[x,trunk,z],'#493e31');
      if(bare)for(let j=0;j<4;j++){
        const a=angle+j*2.4,r=h*(.23-.019*j),b=y+h*(.32+.115*j);
        m.tri([x,b-.12,z],[x,b+.28,z],[x+cos(a)*r,b+.25*h,z+sin(a)*r],'#463f34');
      }
    }
    m.material=Math.round(top)+64;
    for(let k=0;k<(near?2:1);k++){
      const a=angle+k*Math.PI*.5,c=cos(a)*w,s=sin(a)*w;
      const p=(u,v)=>[x+c*u,y+h*v,z+s*u];
      const l=p(-1,range(.47,.71)),r=p(1,range(.49,.74)),tilt=range(-.28,.28);
      if(bare)continue;
      m.quad(l,r,p(tilt+.55,1-.28*tilt),p(tilt-.55,1+.28*tilt),col);
      const skirt=near?lo/h:-.036;
      m.quad(l,r,p(.63,skirt-.052),p(-.61,skirt+.027),col);
    }
  }
  // Broken avenues of poplars shelter narrower stands of lower trees.
  // Leave the road branches and village access lanes unobstructed.
  for(const north of [true,false]){
    const unit=north?126:162;
    for(let i=-10;i<=10;i++){
      const central=abs(i)===(north?4:3),outer=abs(i)===(north?10:7);
      if(!central&&!outer&&random()>.71)continue;
      const side=random()<.5?-1:1,offset=(central||outer?15:3)*side;
      const limit=central?1460:1220;
      let gap=0,poplars=false;
      for(let t=-limit;t<limit;t+=range(6.7,12.4)){
        if(t>gap){
          if(random()<(central?.24:.48))t+=range(42,172);
          gap=t+range(75,260);poplars=random()<.39;
        }
        const fixed=unit*i+offset+range(-2.3,2.3);
        const u=north?fixed:t,v=north?t:fixed;
        if(!north&&abs(t)<495&&abs(i)===0)continue;
        if(min(abs(abs(t)-(north?486:504)),abs(abs(t)-(north?1134:1260)))<13)continue;
        const [x,z]=field(u,v),d=max(abs(x),abs(z))-edge;
        if(d<48||hypot(x,z)>1500)continue;
        if(abs(v)<486&&abs(z)>edge&&(z<0?abs(x-17)<15:abs(abs(x)-219)<28))continue;
        const h=poplars?range(11,21):range(7,14),w=poplars?range(2,3.8):range(3.9,7.4);
        tree(x,z,h,w,d<185);
        if(d<250&&random()<.58)tree(x+range(-2,3),z+range(-3,3),range(2,4.7),range(2.7,5.5),false);
      }
    }
  }
  const roofs=['#664739','#693e31','#504844','#5a6062','#824e3f','#48494c'];
  const walls=['#ae9b7f','#c4b397','#987966','#aaa394','#958877'];
  function house(x,z,yaw,w,d,h,kind){
    if(z< -edge){
      const offset=x-channel(-z-edge);
      if(abs(offset)<25)x+=Math.sign(offset||1)*(25-abs(offset));
    }
    const c=cos(yaw),s=sin(yaw),y=base(x,z);
    const pt=(a,b,t)=>[x+a*c+t*s,y+b,z+t*c-a*s];
    const a=w*.5,b=d*.5;
    const wall=pick(walls),roof=pick(roofs),pitch=kind?3.9:range(2.4,4.5);
    shadow(x+3.4,z-1.6,a,b*.87);
    m.material=208;
    const top=side=>pt(0,h+pitch,b*side);
    for(const side of [-1,1]){
      const l=pt(-a,h,side*b),r=pt(a,h,side*b);
      m.quad(l,r,pt(a,-2.6,side*b),pt(-a,-2.6,side*b),wall);
      m.tri(l,r,top(side),wall);
      const q=pt(side*a,h,b),p=pt(side*a,h,-b);
      m.quad(q,p,pt(side*a,-2.6,-b),pt(side*a,-2.6,b),wall);
      m.quad(top(1),top(-1),p,q,roof);
      if(max(abs(x),abs(z))<825){
        for(let i=-1;i<=1;i++){
          const t=b*i*.51,u=side*(a+.06);
          m.quad(pt(u,1.6,t-.75),pt(u,1.6,t+.75),pt(u,3.2,t+.75),pt(u,3.2,t-.75),'#282d30');
        }
      }
    }
    if(kind){
      // A low belfry and pyramidal spire give each hamlet a distinct skyline.
      m.box(x,y+9,z,5,16,5,'#c7bca9',yaw);
      const spire=[pt(-3,17,-3),pt(-3,17,3),pt(3,17,3),pt(3,17,-3)];
      for(let k=0;k<4;k++)m.tri(spire[k],spire[(k+1)%4],pt(0,25,0),'#3c4745');
    }else if(random()<.36){
      m.box(...pt(.22*w,h+pitch*.71,2),1,pitch+1,1,'#774b3a',yaw);
    }
  }
  // Farmhouses front the highways in loose, two-sided ribbons. The same
  // inverse shear as above keeps their roofs parallel to the adjacent lane.
  for(const north of [true,false])for(const side of [-1,1]){
    for(const stop of [-793,range(-348,-180),range(113,325),range(689,869)]){
      const q=north?504:486;
      const home=(t,r)=>north?field(q*side+r,t):field(t,q*side+r);
      const count=Math.floor(range(6,10));
      for(const row of [-1,1])for(let i=0;i<count;i++){
        if(random()<.18)continue;
        const t=stop+25*(i-.5*count)+range(-3,3),r=row*range(24,33);
        const [x,z]=home(t,r),[x1,z1]=home(t+4,r);
        if(max(abs(x),abs(z))-edge<89||abs(abs(t)-(north?486:504))<32)continue;
        if(!north&&(side<0?abs(x-17)<26:abs(abs(x)-218)<40))continue;
        const church=i===2&&row===1&&random()<.71;
        const yaw=Math.atan2(x1-x,z1-z)+range(-.16,.16);
        house(x,z,yaw,range(9,13),range(12,19),church?9:range(4.6,7.2),church);
        if(random()<.69)tree(x+10,z+9,range(7,14),range(3.4,6.3),true);
      }
    }
  }
  m.material=0;
}
G.Horizon={build,fragment};
})(window);
