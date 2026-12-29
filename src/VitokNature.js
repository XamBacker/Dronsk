/* Дронск. Перенос моделей из Витка. Сначала сохраняем исходные формы
   стволов, лапника, лиственных крон и столбов, затем привязываем к новой сети. */
(function(G){
'use strict';
const {cos,sin,abs,hypot,max,min,PI,floor:down}=Math;
const Terrain={cut:()=>0,bury:ring=>{for(const pt of ring)pt[1]-=.18}};
const tau=2*Math.PI;
const pick=(rnd,palette)=>palette[Math.floor(rnd()*palette.length)];
const ash=['#33312f','#49443e','#403c38','#2e2e2b'];
const timber=['#715847','#504237','#826751','#5c4b40'];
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
  m.near=true;
  const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2];
  const d=Math.hypot(u,v,w)||1, l=Math.hypot(u,w);
  const c=l?u/l:1,s=l?w/l:0;
  for(const [x,y,z] of [[-s,0,c],[c*v/d,-l/d,s*v/d]]){
    const shift=(p,k)=>[p[0]+x*k,p[1]+y*k,p[2]+z*k];
    if(!t)m.tri(shift(a,r),shift(a,-r),b,color);
    else m.quad(shift(a,r),shift(a,-r),shift(b,-t),shift(b,t),color);
  }
  m.near=false;
}
function tree(m,world,rnd,x,z,h,burnt){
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

const leaves=['#6c693c','#4f5935','#626738','#6e5f3b','#66663c','#4e5634','#826e43','#735e3d'];
const needles=['#313b2b','#434e37','#4a553c','#37452e','#344236','#475035'];
const point=(x,z,a)=>{
  const c=cos(a),s=sin(a);
  return (u,y,v)=>[x+c*u+s*v,y,z+c*v-s*u];
};
function leaf(m,p,w,y,h,lean,color,variant,scale=1){
  m.material=variant?90:60;
  m.quad(p(-w,y,0),p(w,y,0),p(w*scale,y+h,lean),p(-w*scale,y+h,lean),color);
  m.material=0;
}
function crown(m,rnd,t){
  const {x,z,h,twist:a}=t,shade=rnd()*leaves.length|0;
  const r=h*(.193+.064*rnd())*(t.spread||1),cx=x+.03*h*cos(a),cz=z+.03*h*sin(a);
  // A fan of slanted clusters leaves gaps at the bottom and gives the
  // canopy volume from above without a spherical, solid silhouette.
  for(let i=0;i<5;i++){
    const angle=a+i*2.4,c=cos(angle),s=sin(angle);
    const p=point(cx+s*r*.21,cz+c*r*.21,angle);
    const height=h*(i%2?.41:.32);
    leaf(m,p,r*(.81+rnd()*.18),h*(.34+.13*rnd()),height,r*(.48+rnd()*.37),
      leaves[(shade+i%2)%leaves.length],i%2,.80);
  }
  for(let i=0;i<3;i++){
    const p=point(cx,cz,a+i*1.07);
    leaf(m,p,r*.91,h*(.53+.09*rnd()),h*(.4+rnd()*.11),r*(rnd()-.43),leaves[shade],0,.83);
  }
}
function spruce(m,map,rnd,x,z,h){
  const phase=rnd()*PI,w=h*(.124+.096*rnd()),r=h*(.012+.006*rnd());
  const layers=3+(rnd()*2.68|0),bare=.06+rnd()*.27;
  const slope=w*(rnd()-.5)*.51,dx=cos(phase)*slope,dz=sin(phase)*slope;
  const trunk=[],tip=[x+dx,h*.97,z+dz];
  for(let j=0;j<3;j++){
    const a=phase+j*2*PI/3;
    trunk.push([x+r*cos(a),-.08,z+r*sin(a)]);
  }
  Terrain.bury(trunk);
  for(let j=0;j<3;j++)m.tri(trunk[j],trunk[(j+1)%3],tip,'#514738');
  map.line(x,0,z,tip[0],h*.91,tip[2],r*.77,'Ствол');
  // Dark inner needles join the tiers even at a grazing angle.
  for(let i=0;i<3;i++){
    const a=phase+i*PI/3,q=point(x+dx*.5,z+dz*.5,a);
    leaf(m,q,w*.82,h*(bare+.025),h*(.94-bare),w*.07,needles[3+i%2],i%2,.16);
  }
  // The card base is at the branch joint. Its tips hang down and away
  // from the trunk, interleaving with the next tier's finer branches.
  for(let j=0;j<layers;j++){
    const t=j/(layers-1),n=j===layers-1||layers>4?3:4;
    const start=phase+.68*j+.45*rnd(),width=w*(1-.65*t)*(.88+.25*rnd());
    const y=bare+(1-bare)*(.45+.55*t);
    for(let i=0;i<n;i++){
      const a=i*2*PI/n+start+rnd()*.45,p=point(x+dx*y,z+dz*y,a);
      const shade=needles[(j+(rnd()*3|0))%needles.length];
      const drop=.39-.12*t+.13*rnd()+(layers===3?.078:0);
      leaf(m,p,width*.49,h*(y-.058*rnd()),-h*(1-bare)*drop,
        width*(.84+.43*rnd()),shade,i%2,2.32);
    }
  }
  // Fragments of dead lower boughs and undergrowth within the darker band.
  for(let i=0;i<4;i++){
    const q=point(x,z,phase+i*2.35),y=h*(bare+.12*rnd());
    m.tri(q(0,y,-.02),q(0,y+.116,-.02),q(w*.2,y-.48*rnd(),w*(.35+.46*rnd())),'#514233');
  }
  if(rnd()<.48)leaf(m,point(x,z,phase),w*1.35,-.04,1+rnd()*1.5,.4,'#615a3b',0);
  m.surface.flat(x,.012,z,w*1.41,w*1.05,'#484632',phase);
}
const wiresByCity=new WeakMap();
function gardens(p,mesh,floor,roof,collider,beam,widths,roadNear,road,filmRoadNear){
 const segments=[];wiresByCity.set(p,segments);
 const {dist,runs,project,raildist}=Geo;
 let seed=594347;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const range=(a,b)=>a+(b-a)*rand(),choose=arr=>pick(rand,arr);
 const start=(x,z,r)=>G.VitokStarts?.clear(p,x,z,r)!==false&&
   !(p.starts||[]).some(s=>hypot(s.x-x,s.z-z)<r+4);
 const sites=p.sites.map(s=>({x:s.x,z:s.y,w:s.w*.5,d:s.h*.5,c:cos(s.angle),s:sin(s.angle)}));
 // The new overhead gallery to the hangars follows the service strip at z=577.
 const gallery=[[579,545],[587,577],[646,577],[646,628]];
 const restricted=[...p.spurs,...p.heat,...p.gas,gallery].flatMap(runs).map(([a,b])=>
  ({a,b,l:min(a[0],b[0])-8,r:max(a[0],b[0])+8,t:min(a[1],b[1])-8,bottom:max(a[1],b[1])+8}));
 const byCell=new Map(),index=(x,z)=>down(x/32)+64*down(z/32);
 for(const {a,b,i} of p.raw){
  const u=b[0]-a[0],v=b[1]-a[1],line={x:a[0],z:a[1],u,v,q:1/(u*u+v*v||1),w:widths[i]*.5};
  for(let ix=down((min(a[0],b[0])-12)/32);ix<=down((max(a[0],b[0])+12)/32);ix++)
   for(let iz=down((min(a[1],b[1])-12)/32);iz<=down((max(a[1],b[1])+12)/32);iz++){
    const key=ix+64*iz;
    if(!byCell.has(key))byCell.set(key,[]);
    byCell.get(key).push(line)
   }
 }
 function verge(x,z,r){
  for(const a of byCell.get(index(x,z))||[]){
   const dx=x-a.x,dz=z-a.z,t=min(1,max(0,(dx*a.u+dz*a.v)*a.q));
   if((dx-t*a.u)**2+(dz-t*a.v)**2<(a.w+r)**2)return true
  }
  return false
 }
 const low=(x,z,r)=>sites.some(s=>{
  const X=x-s.x,Z=z-s.z;
  return abs(X*s.c+Z*s.s)<s.w+r&&abs(Z*s.c-X*s.s)<s.d+r
 });
 function free(q,r,court=false){
  const [x,z]=q,h=floor(x,z);
  if(h<.5||(!court&&low(x,z,r))||verge(x,z,r)||!start(x,z,r)||roof(x,z)>h+.3||
    raildist(p,q)<r+3.8||dist(q,p.dam)<r+15||p.gates.some(g=>dist(q,g)<r+7)||
    p.yards.some(y=>dist(y,q)<r+5))return false;
  for(const s of restricted)if(x>=s.l&&x<=s.r&&z>=s.t&&z<=s.bottom&&dist(q,project(q,s.a,s.b))<r+1.9)return false;
  if(r>1.3){
   if(p.power.some(t=>dist(q,t)<r+3.4))return false;
   for(const [a,b] of [[x-r,z],[x+r,z],[x,z-r],[x,z+r]])if(roof(a,b)>floor(a,b)+.46)return false
  }
  return true
 }
 // Object coordinates in the original meshes are relative to the local ground.
 // Keep the tree vertical on a slope. Root collars and clumps follow the grade.
 let base=0;
 const set=(x,z)=>{base=floor(x,z)};
 const world=([x,y,z])=>[x,base+y,z,y];
 const ground=([x,y,z])=>[x,floor(x,z)+y,z,y];
 // The toe of a road cutting can fall away between the two corners of
 // a shrub. Seat its lower edge in the bank without adding any faces.
 function rooted(a,b,c,d,k){
  const n=1+Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.45);
  let sink=0;
  for(let i=1;i<n;i++){
   const t=i/n,x=a[0]+t*(b[0]-a[0]),z=a[2]+t*(b[2]-a[2]);
   sink=max(sink,a[1]+t*(b[1]-a[1])-floor(x,z)+.04)
  }
  a[1]-=sink;b[1]-=sink;
  mesh.quad(a,b,c,d,k)
 }
 const m={
  set near(v){mesh.near=v},set material(v){mesh.material=v},
  tri(a,b,c,k){mesh.tri(world(a),world(b),world(c),k)},
  quad(a,b,c,d,k){
   if(a[1]<0&&b[1]<0)rooted(ground(a),ground(b),world(c),world(d),k);
   else mesh.quad(world(a),world(b),world(c),world(d),k)
  },
  box(x,y,z,w,h,d,k,u){mesh.box(x,base+y,z,w,h,d,k,-u)},
  beam(x,y,z,X,Y,Z,w,k){beam([x,y+base,z],[X,Y+base,Z],w,k)},
  surface:{flat(x,y,z,w,d,col,a){
   const f=point(x,z,a),q=(i,j)=>ground(f(w*i,y+.035,d*j));
   mesh.near=true;mesh.material=232;
   mesh.quad(q(-.5,-.5),q(.5,-.5),q(.5,.5),q(-.5,.5),col);
   mesh.near=false;mesh.material=0
  }}
 };
 const map={trees:[],line(x,y,z,X,Y,Z,r,kind){
  if(kind==='Ветка')return;
  const u=X-x,v=Z-z;
  collider((x+X)*.5,base+(y+Y)*.5,(z+Z)*.5,hypot(u,v)+r*2,abs(Y-y)+r*2,r*2,Math.atan2(v,u))
 }};
 // Preserve the one-sided and open approaches already selected on the map.
 for(const [x,z,w] of p.beltTrees||[]){
  const h=range(6.5,14.9),spread=range(.68,1.17);
  if(!free([x,z],max(1.7,h*.219*spread))||!start(x,z,h*.43))continue;
  const t={x,z,h,spread,twist:rand()*tau,crown:rand()<.5};
  set(x,z);beltTree(m,map,rand,t);if(t.crown)crown(m,rand,t)
 }
 function deciduous(x,z,h,burnt){
  set(x,z);tree(m,map,rand,x,z,h,burnt);
 }
 const row=[];
 for(const [x,z,w] of p.wildTrees||[]){
  const h=min(14.9,max(5.3,w*range(2.1,3.8)));
  if(!free([x,z],max(1.75,h*.23))||!start(x,z,h*.43))continue;
  if(rand()<.15){set(x,z);spruce(m,map,rand,x,z,h)}
  else deciduous(x,z,h,rand()<.46)
 }
 for(const s of p.sites)if(s.type==='court'){
  const loc=point(s.x,s.y,-s.angle);
  for(const a of [-1,1])for(const b of [-1,1]){
   const [x,,z]=loc(a*(s.w*.5-10.12)*.69,0,b*(s.h*.5-10.12)*.73);
   if(free([x,z],2.08,true)&&start(x,z,4)&&p.high.every(h=>(h.targets||[]).every(t=>dist([x,z],t)>4.4)))deciduous(x,z,range(5,9),rand()<.33)
  }
 }
 for(const t of map.trees)row.push({t,score:rand()+Number(t.burnt)+Number(t.truncated)});
 row.sort((a,b)=>a.score-b.score);
 for(let i=0;i<row.length*.5;i++){
  const t=row[i].t;set(t.x,t.z);crown(m,rand,t)
 }
 // Same pair of foliage masks as the large trees. Lower herbs use the grass card.
 const hedges=['#787041','#5d623b','#60623c','#4f5835','#72633c','#656238','#796e48','#60563c'];
 const straw=['#887e58','#b3a073','#766c4a','#a8926a','#625d42'];
 // Advance the same garden random stream even when the station forecourt
 // replaces a stretch of the old roadside verge.
 const apron=G.StationSquare?.frame(p);
 function thicket(x,z,r,h,angle,col){
  const leans=[range(-.29,.29),range(-.29,.29)];
  if(!start(x,z,r*1.52)||apron?.contains(x,z,r*1.4))return;
  mesh.near=true;
  for(let i=0;i<2;i++){
   mesh.material=(down(x*4+z)+i)&1?60:90;
   const yaw=angle+i*1.41,dx=r*cos(yaw),dz=-r*sin(yaw);
   const lean=leans[i],height=h*(i?.86:1);
   const pt=(u,v)=>ground([x+(u+lean*v)*dx,v*height-.06,z+u*dz+lean*dx*v]);
   rooted(pt(-1,0),pt(1,0),pt(1,1),pt(-1,1),col)
  }
  mesh.material=0;mesh.near=false;
  m.surface.flat(x,.0165,z,r*1.43,r*.91,'#454329',angle)
 }
 function brush(x,z,r,h,angle,col){
  if(!start(x,z,r*1.2)||apron?.contains(x,z,r*1.2))return;
  const pt=point(x,z,angle),q=(u,y,v)=>ground(pt(u,y,v)),lean=.14*r;
  mesh.near=true;mesh.material=30;
  rooted(q(-r,-.04,-lean),q(r,-.04,lean),q(r*.71,h*1.04,-lean),q(-r*.53,h*1.32,-lean),col);
  rooted(q(lean,-.04,-r*.77),q(-lean,-.04,r*.71),q(-2*lean,h*1.21,r*.56),q(lean,h*.9,-r*.71),col);
  mesh.material=0;mesh.near=false
 }
 // The street wires from village.js. Advance both the display and the
 // contact sensor between the same five vertices in absolute coordinates.
 // The modern gas main and the paper plan follow different frontages.
 const gas=(G.VitokGas?.routes||p.gas).flatMap(runs);
 const railAndService=[p.rail,...p.spurs.flatMap(runs),...p.heat.flatMap(runs),...p.gas.flatMap(runs),...gas];
 // Sag clearance at a raised bridge is measured from the road deck.
 const approaches=road?p.edges.filter(e=>p.trusses.some(t=>dist(t.q,project(t.q,e.a,e.b))<62)):[];
 function wire(a,b){
  const dx=b[0]-a[0],dz=b[2]-a[2],d=hypot(dx,dz);
  if(d<6||d>44)return;
  const wx=.033*dz/d,wz=-.033*dx/d,edge=[[a[0],a[2]],[b[0],b[2]]];
  if(railAndService.some(s=>Geo.intersect(edge,s)))return;
  const pt=(t,s)=>[a[0]+t*dx+s*wx,a[1]+t*(b[1]-a[1])-3.8*t*(1-t),a[2]+t*dz+s*wz];
  for(let i=1;i<20;i++){
   const [x,y,z]=pt(i/20,0);
   if(y-floor(x,z)<5.22||roof(x,z)>y-.3||!start(x,z,.4))return;
   const q=[x,z];
   for(const e of approaches){
    const r=widths[e.i]*.5+.65;
    if(x<min(e.a[0],e.b[0])-r||x>max(e.a[0],e.b[0])+r||z<min(e.a[1],e.b[1])-r||z>max(e.a[1],e.b[1])+r)continue;
    if(dist(q,project(q,e.a,e.b))<r&&y-road(x,z,e.id)<5.22)return
   }
  }
  mesh.material=9;
  for(let j=0;j<4;j++){
   const s=j/4,t=(j+1)/4,A=pt(s,0),B=pt(t,0);
   mesh.quad(pt(s,1),pt(t,1),pt(t,-1),pt(s,-1),'#2d2b29');
   mesh.quad(A,B,[B[0],B[1]+.049,B[2]],[A[0],A[1]+.049,A[2]],'#242426');
   segments.push([A,B])
  }
  mesh.material=0
 }
 const roads=p.raw;
 for(let index=0;index<roads.length;index++){
  const e=roads[index],length=dist(e.a,e.b),u=Math.atan2(e.b[1]-e.a[1],e.b[0]-e.a[0]);
  if(length<2)continue;
  const yaw=PI/2-u,loc=point(...e.a,yaw);
  const at=(t,v)=>{const [x,,z]=loc(v,0,t);return [x,z]},edge=widths[e.i]/2;
  const nearGate=p.exits.some(exit=>runs(exit.path).some(([a,b])=>dist(project(Geo.mix(e.a,e.b,.5),a,b),Geo.mix(e.a,e.b,.5))<4));
  if(!nearGate){
   const walls=rand(),sides=walls<.2?[]:walls<.7?[rand()<.5?-1:1]:[-1,1];
   for(const side of sides){
    const high=range(2.6,4.52),phase=range(0,6.28),hue=choose(hedges);
    for(let t=2;t<length-2;t+=range(2.35,3.84)){
     const r=range(1.54,2.52),band=sin(phase+.23*t),q=at(t,side*(edge+r+range(.45,1.16)+.35*band));
     if(!free(q,r*.92))continue;
     thicket(...q,r,high*(range(.68,1.1)+.14*band),yaw+PI/2+range(-.37,.37),rand()<.61?hue:choose(hedges))
    }
   }
  }
  for(let t=rand()*4;t<length;t+=range(3.1,7.4)){
   const r=range(.41,1.47),side=rand()<.5?-1:1,q=at(t,side*(edge+range(.95,2.5)));
   if(free(q,r*.83))brush(...q,r,range(.32,1.07),yaw+PI/2,choose(straw))
  }
  if(e.i>2||nearGate||e.i===2&&(index%3!==0||length<46))continue;
  const gardenSeed=seed;
  let previous=null;
  for(let t=8;t<length-4;t+=range(30,40)){
   const offset=(index%2?1:-1)*(edge+1.7);
   let q=at(t,offset);
   if(!free(q,1.24)||Geo.distanceTo(q,gas)<1.9){previous=null;continue}
   // Slide a post out of either flared station entrance before generating
   // the mast or the cable. Keep the same random draws for all other streets.
   if(apron?.contains(...q,1.6)){
    q=[-3,3,-6,6,-9,9,-12,12].filter(d=>t+d>3&&t+d<length-3)
     .map(d=>at(t+d,offset))
     .find(v=>!apron.contains(...v,1.6)&&free(v,1.24)&&Geo.distanceTo(v,gas)>=1.9);
    if(!q){previous=null;continue}
   }
   set(...q);
   const anchors=pole(m,map,rand,...q,yaw,range(7.5,9.1),rand()<.115).map(world);
   if(previous?.length&&anchors.length)for(let k=0;k<2;k++)wire(previous[k],anchors[k]);
   previous=anchors
  }
  if(e.i===2)seed=gardenSeed
 }
 // The horizon uses the same original silhouette in a low-cost two-card stand.
 for(let k=0;k<4;k++)for(let j=0;j<93;j++){
  const [x,,z]=point(450,450,k*PI/2)(range(-570,570),0,range(530,655));
  const h=range(6,18),u=rand()*PI;
  // Sample both colours even for skipped trees to preserve the distant skyline.
  const sides=[choose(needles),choose(needles)];
  if(filmRoadNear?.([x,z],h*.37+1.3))continue;
  set(x,z);base=-.9;
  for(let i=0;i<2;i++)leaf(m,point(x,z,u+i*PI*.5),h*.37,0,h,1.21,sides[i],i,.32)
 }
 mesh.material=0;mesh.near=false
}
G.VitokNature={gardens,wireHits:p=>wiresByCity.get(p)||[]}
})(globalThis);
