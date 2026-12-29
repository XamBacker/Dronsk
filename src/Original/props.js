/* Shared scenery for the ruined town. All geometry is baked once with the map's RNG. */
(function(G){
'use strict';
const tau=2*Math.PI;
const pick=(rnd,palette)=>palette[Math.floor(rnd()*palette.length)];
const ash=['#33312f','#49443e','#403c38','#2e2e2b'];
const masonry=['#857970','#99938b','#9c9488','#77736b','#b0a698','#6c6862'];
const timber=['#715847','#504237','#826751','#5c4b40'];
const brick=['#985f4d','#835441','#694738','#a5765d'];
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const around=(x,y,z,phi,r)=>[x+Math.cos(phi)*r,y,z+Math.sin(phi)*r];
const ring=(o,r,n,a)=>Array.from({length:n},(_,i)=>around(...o,a+i*tau/n,r));
function wrap(m,lower,upper,col){
  for(let i=0;i<lower.length;i++){
    const j=(i+1)%lower.length;
    m.quad(lower[i],lower[j],upper[j],upper[i],typeof col==='string'?col:col[i%col.length]);
  }
}
// Crossed, tapering ribbons have a useful silhouette from both ground level and above.
function twig(m,a,b,r,t,color){
  const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2];
  const d=Math.hypot(u,v,w)||1, l=Math.hypot(u,w);
  const c=l?u/l:1,s=l?w/l:0;
  for(const [x,y,z] of [[-s,0,c],[c*v/d,-l/d,s*v/d]]){
    const shift=(p,k)=>[p[0]+x*k,p[1]+y*k,p[2]+z*k];
    if(!t)m.tri(shift(a,r),shift(a,-r),b,color);
    else m.quad(shift(a,r),shift(a,-r),shift(b,-t),shift(b,t),color);
  }
}
function tree(m,world,rnd,x,z,h,burnt){
  // Keep the street seed: move a stray tree to the nearest vacant bank
  // before making the trunk, branches, crown, and their shared hit volumes.
  const pad=.32*h;
  if(Lake.onDam(x,z,pad)){
    search:for(let r=1;r<24;r++)for(let i=0;i<16;i++){
      const u=x+r*Math.cos(i*tau/16),v=z+r*Math.sin(i*tau/16);
      if(Lake.onDam(u,v,pad)||Lake.depth(u,v)||Race.clearance(u,v)<3.15||
         !Utilities.clear(u,v,1.9)||!Rail.clear(u,v,1.9)||world.hit({x:u,z:v,y:1})||world.hit({x:u,z:v,y:4}))continue;
      x=u;z=v;break search;
    }
  }
  // Let the canopy clear the side walls without consuming more random draws.
  for(const a of world.courts?.hangars||[]){
    const c=Math.cos(a.yaw),s=Math.sin(a.yaw),u=(x-a.x)*c-(z-a.z)*s,v=(x-a.x)*s+(z-a.z)*c;
    if(Math.abs(v)>a.d/2+1)continue;
    const shift=a.w/2+.24*h+.25-Math.abs(u);
    if(shift>0){x+=(Math.sign(u)||1)*shift*c;z-=(Math.sign(u)||1)*shift*s;}
  }
  const brown=pick(rnd,timber),bark=burnt?pick(rnd,ash):pick(rnd,['#675749','#706863','#524b44','#584b41','#8c877e']);
  const twist=tau*rnd(),girth=h*(.017+rnd()*.013);
  const truncated=burnt&&rnd()<.59;
  const reach=truncated ? .53+.31*rnd():.91+.08*rnd();
  const axis=[ [x,0,z],
    around(x,h*.30*reach,z,twist,.016*h),
    around(x,h*.63*reach,z,twist+.8,.036*h),
    around(x,h*reach,z,twist+.37,.059*h) ];
  const radii=[1.43,.88,.62,truncated ? .39:.10].map(v=>girth*v);
  // Preserve the branching and collision paths even where the leafy
  // silhouette conceals the fine twigs. Never reseed the village here.
  (world.trees||(world.trees=[])).push({x,z,h:h*reach,twist,burnt,truncated});
  const body=axis.map((p,i)=>ring(p,radii[i],4,twist));
  Terrain.bury(body[0]);
  axis[0][1]=Terrain.cut(x,z);
  if(truncated){
    for(const p of body[3])p[1]+=(rnd()-.5)*girth*2.7;
    rnd(); // Keep the former fifth bark facet's draw in the district seed.
    for(let i=0;i<4;i++)m.tri(body[3][i],body[3][(i+1)%4],axis[3],brown);
  }
  for(let i=0;i<3;i++){
    wrap(m,body[i],body[i+1],burnt?[bark,'#33302d',bark,'#3b3733']:bark);
    world.line(...axis[i],...axis[i+1],(radii[i]+radii[i+1])*.5,'Ствол');
  }
  const limbs=truncated?3+Math.floor(rnd()*3):5+Math.floor(rnd()*3);
  const spread=burnt ? .56+rnd()*.38:.76+.24*rnd();
  for(let i=0;i<limbs;i++){
    const t=(i+rnd()*.55)/limbs;
    const a=twist+i*2.4+rnd()*.63;
    const k=1+t*1.72,j=Math.floor(k);
    const root=lerp(axis[j],axis[j+1],k-j);
    const reachSide=(.14+rnd()*.10)*(1-.32*t)*spread*h;
    const rise=(h*reach-root[1])*(.28+.47*rnd());
    const elbow=around(root[0],root[1]+rise*.35,root[2],a,reachSide*.55);
    const end=around(elbow[0],root[1]+rise,elbow[2],a+.23,reachSide*.45);
    const width=girth*(.27+.24*rnd())*(1-.5*t);
    const side=burnt?bark:pick(rnd,['#443d38',bark,brown]);
    twig(m,root,elbow,width,width*.58,side);
    world.line(...root,...elbow,width*.76,'Ветка');
    if(truncated&&rnd()<.41){
      twig(m,elbow,lerp(elbow,end,.28),width*.61,0,brown);
      continue;
    }
    twig(m,elbow,end,width*.65,0,side);
    if(width>.063)world.line(...elbow,...end,width*.32,'Ветка');
    const fork=around(elbow[0],elbow[1]+rise*(.47+rnd()*.46),elbow[2],
      a+(i%2?1:-1)*(.51+.82*rnd()),reachSide*.38);
    twig(m,elbow,fork,width*.51,0,side);
    const tip=around(end[0],Math.min(h,end[1]+(.029+rnd()*.06)*h),end[2],a-.53,.029*h);
    if(burnt)twig(m,end,tip,width*.21,0,side);
    if(!burnt||rnd()<.42){
      const bud=lerp(elbow,end,.6);
      const stem=around(bud[0],bud[1]+.057*h,bud[2],a+1.23,.038*h);
      if(burnt)twig(m,bud,stem,width*.26,0,side);
      if(!burnt&&rnd()<.42){
        // These six draws formerly coloured individual leaf triangles.
        // Their replacement crowns are selected once across the district.
        for(let j=0;j<6;j++)rnd();
      }
    }
  }
}

// Street trees have individual twigs. Dense field rows use a narrower
// tapered trunk with four forks so the open crown reads from both eyes.
function beltTree(m,world,rnd,t){
  const {x,z,twist:a,h,crown}=t;
  const r=h*(.011+.008*rnd()),bark=pick(rnd,['#625548','#50483e','#645e51','#746c59','#484239']);
  const broken=!crown&&rnd()<.31;
  const root=[x,-.08,z],mid=around(x,h*.48,z,a,h*.026);
  const tip=around(mid[0],h,mid[2],a+.91,h*(broken?.074:.036));
  const low=ring(root,1.32*r,3,a),knee=ring(mid,r*.72,3,a);
  Terrain.bury(low);
  wrap(m,low,knee,[bark,'#413b34',bark]);
  for(let i=0;i<3;i++)m.tri(knee[i],knee[(i+1)%3],tip,bark);
  world.line(...root,...mid,r,'Ствол');
  world.line(...mid,...tip,r*.48,'Ствол');
  const n=broken?3:crown?4:5;
  for(let j=0;j<n;j++){
    const u=(j+.45*rnd())/n,dir=a+j*2.39+rnd()*.62;
    const start=u*.99-.16;
    const base=start<0?lerp(root,mid,1+start):lerp(mid,tip,start);
    const reach=h*(.16+.085*rnd())*(1-.38*u)*(broken?.49:t.spread);
    const rise=(h-base[1])*(.57+.32*rnd());
    const bend=around(base[0],base[1]+rise*.35,base[2],dir,reach*.57);
    const end=around(bend[0],base[1]+rise,bend[2],dir-.26,reach*.4);
    const w=r*(.37-.14*u);
    twig(m,base,bend,w,w*.6,bark);
    twig(m,bend,end,w*.67,0,bark);
    if(!broken&&(!crown||j%2===0)){
      const fork=around(bend[0],bend[1]+rise*.43,bend[2],dir+1.1,reach*.44);
      twig(m,bend,fork,w*.5,0,bark);
    }
    if(j<2)world.line(...base,...bend,w*.75,'Ветка');
  }
  m.surface.flat(x,.012,z,1.3+r*5,1.5+r*3,'#554c3e',a);
}
function crater(m,world,rnd,x,z,r){
  const n=14,phase=rnd()*tau,lip=Math.min(.38,r*.115);
  const scorch=[],outside=[],ridge=[],inside=[],bed=[];
  // The pit is an optical recess built up from the existing ground, with a raised torn lip.
  for(let i=0;i<n;i++){
    const a=phase+tau*(i+rnd()*.47)/n;
    const p=(dist,y)=>around(x,y,z,a,r*dist);
    scorch.push(p(.85+rnd()*.15,.039));
    outside.push(p(.64+rnd()*.18,.046));
    ridge.push(p(.49+rnd()*.13,.05+lip*(rnd()*.74+.26)));
    inside.push(p(.31+rnd()*.1,.046+lip*.125));
    bed.push(p(.18+rnd()*.1,.044));
  }
  Terrain.bury(scorch);
  wrap(m,scorch,outside,['#595046','#544c44','#504b42']);
  wrap(m,outside,ridge,['#62574a','#706253','#4b4036','#6e6052']);
  wrap(m,ridge,inside,['#392f29','#2e2a26','#423831','#4a4138']);
  wrap(m,inside,bed,['#272623','#312b27']);
  for(let i=0;i<n;i++){
    m.tri(bed[i],bed[(i+1)%n],[x,.043,z],'#262421');
    if(i%2===0){
      const p=lerp(ridge[i],outside[i],.53);p[1]+=.024;
      m.tri(p,ridge[i],ridge[(i+1)%n],pick(rnd,ash));
    }
  }
}

function rubble(m,world,rnd,x,z,r){
  const a=rnd()*tau,h=Math.min(1.48,r*(.31+.17*rnd()));
  const foot=ring([x,.049,z],r,9,a),shoulder=ring([x,h*.58,z],r*.54,9,a+.1);
  shoulder.forEach(p=>{p[1]*=.56+rnd()*.75;});
  Terrain.bury(foot);
  wrap(m,foot,shoulder,['#645d55','#71685f','#594f47','#5e554d']);
  for(let i=0;i<9;i++)m.tri(shoulder[i],shoulder[(i+1)%9],[x,h*.81,z],pick(rnd,masonry));
  if(h>.25)world.solid(x,h*.36,z,r*.91,h*.72,r*.91,'Обломки',a);
  // Pieces sit at the slope of the pile instead of a common horizontal plane.
  for(let i=0;i<7;i++){
    const phi=a+i*2.4;
    const radius=.12+.62*rnd(),w=r*(.14+.145*rnd());
    const p=around(x,(1-radius)*h*.78+.04,z,phi,r*radius);
    if(i%3===0)m.box(...p,w,w*.57,w*1.43,pick(rnd,brick),phi+.6);
    else m.rock(...p,w,w*.74,w*.92,pick(rnd,masonry),4,phi);
  }
  const slab=around(x,h*.83,z,a,.23*r);
  const edge=around(x,.115,z,a+Math.PI,r*.82);
  m.beam(...edge,...slab,r*.093,pick(rnd,timber));
  for(let i=0;i<2;i++){
    const dir=a+1.5+i*.42;
    const foot=around(x,.16*h,z,dir,.18*r);
    const kink=around(x,h*(1.17+i*.24),z,dir,.45*r);
    const tip=around(x,kink[1]+(rnd()-.44)*.3,z,dir-.74,.72*r);
    twig(m,foot,kink,.027,.023,'#4e3b2e');twig(m,kink,tip,.023,.016,'#574033');
  }
}

function pole(m,world,rnd,x,z,yaw,height,broken){
  const color=pick(rnd,['#827b71','#91897c','#756f65','#706458']);
  const len=broken?height*(.29+rnd()*.42):height;
  const lean=broken ? .09+.18*rnd():.009+rnd()*.023;
  const angle=yaw+rnd()*tau;
  const point=(u,y,v=0)=>[
    x+u*Math.cos(yaw)+v*Math.sin(yaw)+y*lean*Math.cos(angle),y,
    z+v*Math.cos(yaw)-u*Math.sin(yaw)+y*lean*Math.sin(angle)];
  const foot=point(0,0),cap=point(0,len);
  const lower=ring(foot,.229,4,yaw*-1+Math.PI/4),upper=ring(cap,.139,4,yaw*-1+Math.PI/4);
  Terrain.bury(lower);
  foot[1]=Terrain.cut(x,z);
  wrap(m,lower,upper,color);world.line(...foot,...cap,.138,'Столб');
  m.beam(...foot,...point(0,Math.min(1.42,len)),.333,'#524e48');
  m.beam(...point(0,.24),...point(0,.29),.35,'#393733');
  if(broken){
    for(let i=0;i<4;i++){
      const p=upper[i],q=upper[(i+1)%4];
      const splinter=lerp(p,q,.54);splinter[1]+=.08+rnd()*.35;
      m.tri(p,q,splinter,color);m.tri(p,q,cap,'#494744');
      const t=lerp(p,cap,.37);
      twig(m,t,[t[0]+rnd()*.23-.1,t[1]+.23+rnd()*.4,t[2]+.16],.015,.009,'#4d3832');
    }
    return [];
  }
  m.quad(...upper,color);
  const beamY=len-.36,slant=rnd()*.12-.06;
  const cross=u=>point(u,beamY+slant*u);
  const ends=[cross(-1.32),cross(1.32)];
  m.beam(...ends[0],...ends[1],.13,'#50473e');
  world.line(...ends[0],...ends[1],.074,'Траверса');
  const anchors=[];
  for(const s of [-1,1]){
    twig(m,point(0,len-1.11),cross(.86*s),.041,.039,'#393a36');
    const u=s*1.12,y=beamY+slant*u;
    const stem=point(u,y+.19);
    m.box(...stem,.145,.27,.15,'#696d68',yaw);
    m.box(...point(u,y+.25),.248,.064,.24,'#858983',yaw);
    anchors.push(point(u,y+.32));
  }
  return anchors;
}

G.Debris={tree,beltTree,crater,rubble,pole};
})(window);
