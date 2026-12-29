// The same two foliage masks are used at street level, in the deciduous
// crowns and on the drooping, overlapping boughs along the field margins.
(function(G){
'use strict';
const {cos,sin,abs,hypot,max,PI}=Math;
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
const entries=Race.lower.filter(r=>[1,5,6].includes(r.id)).map(r=>{
  const q={road:r.id};
  r.sample(q,r.length-({1:22.3,5:27.5,6:31.3})[r.id]);
  return q;
});
function atEntry(x,z,r=0){
  return entries.some(a=>abs(x-a.x)<11+r&&abs(z-a.z)<7+r);
}
function outpost(m,map,a){
  const p=point(a.x,a.z,a.yaw),side=a.road===6?-1:1;
  const masonry=['#b4aea2','#a49c91','#9f998e','#89857f'];
  const sand=['#c5ba9f','#cbc7b5','#8f795c','#afa18a'];
  function block(u,y,v,w,h,d,id,turn=0){
    const c=p(u,y,v);
    m.box(...c,w,h-.014,d,masonry[id%4],a.yaw+turn,true);
    map.solid(...c,w,h,d,'Бетонный блок',a.yaw+turn);
    if(w<2.5||h>.9||turn!==0)return;
    for(const s of [-1,1]){
      const z=v+s*(d*.5+.013),edge=y-h*.5;
      m.quad(p(u-w*.5,edge,z),p(u+w*.5,edge,z),p(u+w*.5,edge+.036,z),p(u-w*.5,edge+.026,z),'#545049');
      const x=u+sin(id*1.52)*.94;
      m.tri(p(x,edge+.02,z),p(x+.59,edge+.031,z),p(x+.39,edge+.09,z),'#6b6154');
      for(const b of [-1,1]){
        const x=u+b*w*.485;
        m.tri(p(x,edge,z),p(x-.16*b,edge+h,z),p(x-.04*b,edge+h,z),'#746f68');
        m.tri(p(x-.07*b,edge+h*.4,z),p(x-.41*b,edge+h*.87,z),p(x-.1*b,edge+h*.48,z),'#625744');
      }
    }
  }
  function sack(u,y,v,id){
    const c=sand[id%4],a=id*1.7;
    const upper=[],lower=[];
    for(let i=0;i<8;i++){
      const s=PI*i/4,dx=.427*cos(s),dz=.28*sin(s);
      lower.push(p(u+dx,y-.096+dx*.06,v+dz+dx*.16*cos(a)));
      upper.push(p(u+.93*dx,y+.097+.034*sin(3.5*s+a),v+.89*dz+dx*.16*cos(a)));
    }
    if(y<.2)Terrain.bury(lower);
    const up=p(u-.05,.138+y,v);
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      m.quad(lower[i],lower[j],upper[j],upper[i],c);
      m.tri(up,upper[i],upper[j],c);
    }
  }
  function scrap(u,v,turn){
    const [x,,z]=p(u,0,v),q=point(x,z,a.yaw+turn);
    const steel=['#875137','#553a2a','#664330'];
    for(const [i,[start,end]] of [
      [[-.87,-.08,-.26],[.86,1.67,.24]],[[.71,-.07,-.39],[-.69,1.56,.36]],
      [[.08,.24,-1.08],[-.09,1.24,1.02]]
    ].entries()){
      const from=q(...start),to=q(...end);
      if(start[1]<0)from[1]=Terrain.cut(from[0],from[2])-.235;
      m.beam(...from,...to,.17,steel[i]);
      map.line(...from,...to,.118,'Металлолом');
      const shift=w=>[w[0],w[1]+.077,w[2]];
      m.beam(...shift(from),...shift(to),.066,'#ad7550');
    }
    m.surface.flat(x,.019,z,2.1,1.23,'#4e4236',a.yaw+turn);
  }
  // Faded chevrons, chipped edges and a skewed enamel STOP sign.
  const k=-side*5.25;
  block(k,.46,.12,3,.98,.84,a.road+1);
  for(const s of [-1,1]){
    const v=.12+s*.43;
    for(let j=0;j<7;j++){
      const u=k-1.42+.4*j;
      m.quad(p(u,.034,v),p(u+.19,.034,v),p(u+.44,.92,v),p(u+.25,.92,v),'#a34f42');
      m.tri(p(u+.17,.46,v+s*.009),p(u+.39,.51,v+s*.009),p(u+.14,.58,v+s*.009),'#968e80');
    }
  }
  for(let i=0;i<5;i++)sack(k+(i-2)*.55,1.02,.09+cos(i)*.07,i);
  for(let i=0;i<3;i++)sack(k+(i-1)*.52,1.205,.09,i+1);
  map.solid(...p(k,1.096,.11),2.68,.37,.62,'Мешки',a.yaw);
  const sx=k+side*.84,sign=(x,y,v)=>p(sx-x+.06*y,1.5+y+.06*x,.81+v);
  m.beam(...p(sx,0,.78),...sign(0,-.32,-.03),.07,'#54493f');
  for(const [r,v,c] of [[.545,-.02,'#ded9ca'],[.496,0,'#a93428']]){
    const oct=i=>sign(cos((i+.5)*PI/4)*r,sin((i+.5)*PI/4)*r,v);
    for(let i=1;i<7;i++)m.tri(oct(0),oct(i),oct(i+1),c);
  }
  for(const [j,glyph] of [
      ['111','100','111','001','111'],['111','010','010','010','010'],
      ['111','101','101','101','111'],['111','101','111','100','100']
    ].entries()){
    for(const [i,row] of glyph.entries())for(const item of row.matchAll(/1+/g)){
      const x=(j*4+item.index-7.5)*.045,y=.117-i*.047,b=x+.045*item[0].length;
      m.quad(sign(x,y,.012),sign(b,y,.012),sign(b,y-.048,.012),sign(x,y-.048,.012),'#fff9ec');
    }
  }
  const u=side*5.85;
  // A damaged stack of precast blocks. Leave genuine daylight in gaps.
  for(let i=0;i<2;i++){
    block(u+.03*i,.34+i*.74,1.21,3.45,.75,.73,i+a.road);
    block(u,.34+i*.74,-1.21,3.34,.74,.72,i+1);
    block(u+side*1.33,.34+i*.74,0,.72,.74,1.76,3-i);
  }
  block(u+side*1.28,1.79,-.08,.68,.73,3.1,1);
  block(u-side*1.29,1.79,1.15,.85,.73,.77,2);
  if(a.road!==5){
    block(u-.09,2.49,.07,3.6,.67,3.35,1,.031);
    block(u+side*.42,1.78,-1.23,.85,.73,.79,3);
  }else{
    block(u+side*.22,1.79,-1.27,2.91,.73,.65,2,-.057);
    m.beam(...p(u-1.5,1.43,1.33),...p(u+.7,2.35,-1.56),.117,'#40352c');
  }
  for(let i=0;i<6;i++)sack(u+(i%3-1)*.64,.13+.18*(i/3|0),1.81,i);
  for(let i=0;i<2;i++)sack(u+side*(i-.54)*.6,1.5,1.21,i+1);
  for(let i=0;i<9;i++){
    const q=p(u+1.65*sin(i*1.1),.077,2.45+.52*cos(2*i));
    m.rock(...q,.29,.16,.15,masonry[i%4],4,i);
  }
  scrap(k-side*.29,2.61,-.3);
  scrap(k+side*.06,-2.16,.5);
  scrap(u-side*1.14,-3.15,-.68);
  m.surface.flat(...p(u,.018,0),4.3,4.9,'#544e42',a.yaw);
  m.surface.flat(...p(k,.018,.1),3.7,1.34,'#5d584a',a.yaw);
}
function build(m,map){
  let seed=314331;
  function rnd(){return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;}
  const stats=map.outskirts={entries,eligible:0,lined:0,spruces:0,belts:[],deciduous:map.trees.length,crowns:0};
  for(const a of entries)outpost(m,map,a);
  // Leave the most damaged and broken trees bare. Preserve an exact
  // half-sample for the deciduous canopy even if the street layout changes.
  const ranked=map.trees.map(t=>({t,score:rnd()+(t.burnt?1:0)+(t.truncated?1:0)}));
  ranked.sort((a,b)=>a.score-b.score);
  for(let j=0;j<Math.round(ranked.length/2);j++){
    const t=ranked[j].t;
    t.crown=true;
    crown(m,rnd,t);stats.crowns++;
  }
  const trails=Backlots.lanes();
  function clear(q){
    if(Lake.depth(q.x,q.z)||Lake.onDam(q.x,q.z,3.8)||Station.reserved(q.x,q.z,3))return false;
    const {x,z}=q;
    if(max(abs(x),abs(z))>357||atEntry(x,z,1.5)||Terrain.cut(x,z)<-.03||
       (x>=307&&z>=-93&&z<=-40)||!Utilities.clear(x,z,2.45)||
       (G.Rail&&!Rail.clear(x,z,2.7))||Race.clearance(x,z)<6.4)return false;
    if(map.yards.some(y=>!Wrecks.clearExit(y,q))||
       map.plant.routes.some(a=>Drivers.nearRoute(a,q,5.1))||
       trails.some(a=>Drivers.nearRoute(a,q,5.8)))return false;
    for(const [dx,dz] of [[0,0],[1.22,0],[-1.22,0],[0,1.22],[0,-1.22]]){
      const p={x:x+dx,z:z+dz,y:.88};
      if(map.hit(p))return false;
      p.y=3.56;if(map.hit(p))return false;
    }
    return true;
  }
  const trees=map.trees.slice(),spaced=q=>!trees.some(t=>(t.x-q.x)**2+(t.z-q.z)**2<6.45);
  // Measure just the outer stretches of each frontage, including short
  // cross streets. Only choose sections with room for an actual tree line.
  const candidates=[];
  for(const b of map.verges.sections){
    const r=Race.streets[b.road],n=Math.ceil(b.span/3.5),step=b.span/n;
    const grove={road:b.road,span:0,pairs:[]};
    for(let i=0;i<n;i++){
      const p={};r.sample(p,b.left+(i+.5)*step);
      const edge=max(abs(p.x),abs(p.z));if(edge<250||edge>350)continue;
      grove.span+=step;stats.eligible+=step;
      const c=cos(p.yaw),s=sin(p.yaw),side=p.x*c-p.z*s>0?1:-1;
      const pair=[];
      for(let j=0;j<6;j++){
        const d=side*(r.width*.5+7.27+j*3.48+sin(i*.28)*.58+rnd()*1.95),v=1.32*(rnd()-.5);
        const q={x:p.x+d*c+s*v,z:p.z-d*s+c*v};
        if(spaced(q)&&clear(q))pair.push(q);
        if(pair.length===2)break;
      }
      if(pair.length)grove.pairs.push(pair);
    }
    if(!grove.span)continue;
    grove.score=grove.pairs.length*step/grove.span+.32*rnd();
    candidates.push(grove);
  }
  candidates.sort((a,b)=>b.score-a.score);
  // Separate the choice of sites from mesh detail, so changing a branch
  // never moves the next row. Alternate rounding for odd-sized rows.
  const beltTrees=[];
  for(const grove of candidates){
    if(stats.lined+grove.span*.5>stats.eligible*.5||stats.lined+grove.span>stats.eligible*.505||grove.pairs.length<3)continue;
    const row=[];
    for(const pair of grove.pairs)for(const [i,q] of pair.entries()){
      if(!spaced(q)||i&&rnd()<.56)continue;
      const h=(i?4.6:6.5)+rnd()*8.4;
      const t={...q,h,twist:rnd()*2*PI,spread:.68+rnd()*.49,crown:false};
      row.push(t);trees.push(t);
    }
    if(row.length){
      const count=Math.round((stats.deciduous+row.length)/2)-stats.crowns;
      let left=count;
      for(let j=0;j<row.length;j++){
        row[j].crown=rnd()*(row.length-j)<left;
        if(row[j].crown)left--;
      }
      stats.crowns+=count;stats.deciduous+=row.length;
      beltTrees.push(...row);
      stats.belts.push({road:grove.road,span:grove.span,row});
      stats.lined+=grove.span;
    }
  }
  map.trees.push(...beltTrees);
  for(const t of beltTrees){
    Debris.beltTree(m,map,rnd,t);
    if(t.crown)crown(m,rnd,t);
  }
  // Place independent stands and solitary spruces in the developed area.
  // Reserve a margin along every belt and around both campus courtyards.
  const sites=[],groups=stats.groups=[],singles=stats.singles=[];
  const pads=Civic.pads.concat(map.courts.hangars);
  function suitable(q){
    if(!spaced(q)||sites.some(p=>hypot(p.x-q.x,p.z-q.z)<22)||
       beltTrees.some(t=>hypot(t.x-q.x,t.z-q.z)<18))return false;
    for(const a of pads){
      const c=cos(a.yaw),s=sin(a.yaw),dx=q.x-a.x,dz=q.z-a.z;
      if(abs(dx*c-dz*s)<a.w/2+4.8&&abs(dx*s+dz*c)<a.d/2+5.4)return false;
    }
    return clear(q);
  }
  // Jittered patches avoid rows of conifers parallel to streets. Plan the
  // full stand first, so an obstructed patch cannot become a stray pair.
  const patches=[];
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)patches.push([i*83,j*83,rnd()]);
  patches.sort((a,b)=>a[2]-b[2]);
  for(const [x,z,key] of patches){
    const group=key<.46;
    for(let i=0;i<24;i++){
      const centre={x:x+(rnd()-.5)*79,z:z+(rnd()-.5)*79};
      if(!suitable(centre))continue;
      const stand=[centre];
      if(group){
        const n=3+Math.floor(3*rnd()),angle=rnd()*2*PI;
        for(let k=0;k<12&&stand.length<n;k++){
          const a=angle+k*2.4,r=3.1+rnd()*3.8;
          const q={x:centre.x+r*cos(a),z:centre.z+r*sin(a)};
          if(stand.some(p=>hypot(p.x-q.x,p.z-q.z)<3)||!suitable(q))continue;
          stand.push(q);
        }
        if(stand.length<3)continue;
        groups.push(stand);
      }else singles.push(centre);
      for(const [index,q] of stand.entries()){
        q.h=index?5.4+5.8*rnd():8.7+5.9*rnd();
        trees.push(q);sites.push(q);
      }
      break;
    }
  }
  for(const q of sites)spruce(m,map,rnd,q.x,q.z,q.h);
  stats.spruces=sites.length;
}
G.Outskirts={build,atEntry};
})(window);
