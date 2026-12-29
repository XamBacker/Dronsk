/* Виток — ЛЭП, теплотрассы и газопровод. Геометрия взята из power.js,
   pipeart.js и utilities.js. План дворов и абсолютные высотные отметки Дронска. */
(function(G){
'use strict';
const {floor:cell,cos,sin,abs,min,max,sqrt,ceil,hypot,PI,atan2}=Math;
const prism=(m,b,t,c)=>{
 for(let i=0;i<4;i++){const j=(i+1)%4;m.quad(b[i],b[j],t[j],t[i],c)}
 m.quad(...b,c);m.quad(...t,c)
};
// Keep the line's route and tower spacing fixed. All local dimensions,
// including wire sag and collision radii, share one visual scale.
const scale=.8;
const tiers=[[1.35,2.95],[5.6,2.39],[10.45,1.81],[15.4,1.31],[20.1,.88],
             [24.6,.68],[29.1,.55],[33.6,.43]];
const signs=[-1,1],k=Math.SQRT1_2;
const steel='#686862',dark='#383c3b',oxidised='#82503a',light='#919187';
const link='Опора ЛЭП',cable='Провод ЛЭП';
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function drawPower(m,world,level,sites){
  const spans=[],old=m.material;
  const rel=a=>a;
  // Thin, double-sided intersecting strips keep a visible silhouette edge-on.
  // DronWorld vertices and contact tests both use absolute elevation.
  function strip(a,b,axis,col){
    const shift=(p,s)=>rel([p[0]+s*axis[0],p[1]+s*axis[1],p[2]+s*axis[2]]);
    m.quad(shift(a,-1),shift(a,1),shift(b,1),shift(b,-1),col);
  }
  function girder(a,b,w,col){
    w*=scale;
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
    const l=Math.hypot(x,z),c=l?x/l:k,s=l?z/l:k,t=w/Math.hypot(l,y);
    strip(a,b,[-s*w,0,c*w],col);
    strip(a,b,[c*y*t,-l*t,s*y*t],dark);
    world.line(...rel(a),...rel(b),w,link);
  }
  function tower({x,z,angle},index){
    const base=level(x,z),arms=[];
    const co=Math.cos(angle),si=Math.sin(angle);
    const p=(u,h,v=0)=>[x+scale*(si*u+co*v),base+scale*h,z+scale*(si*v-co*u)];
    const ring=(y,r)=>[p(-r,y,-r),p(r,y,-r),p(r,y,r),p(-r,y,r)];
    let last;
    for(const [j,[height,radius]] of tiers.entries()){
      const row=ring(height,radius);
      for(let i=0;i<4;i++){
        const next=(i+1)%4;
        const age=(i*3+j+index)%7;
        if(!last){
          const [fx,fy,fz]=row[i],h=fy-level(fx,fz);
          // Separate plinths step down the hillside under a level frame.
          const pad=(r,y)=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([u,v])=>[fx+r*k*scale*(si*u+co*v),fy+y,fz+r*k*scale*(si*v-co*u)]);
          prism(m,pad(.91,-h-.42*scale),pad(.91,0),'#898479');
          world.solid(fx,fy-h*.5,fz,1.29*scale,h,1.29*scale,link,angle);
          prism(m,pad(.59,0),pad(.59,.13*scale),'#645043');
        }else{
          girder(last[i],row[i],j<4?.147:.11,age===1?oxidised:steel);
          girder(last[i],row[next],.076,age<2?oxidised:light);
          girder(last[next],row[i],.071,age===4?oxidised:steel);
        }
        girder(row[i],row[next],.089,age===0?oxidised:steel);
      }
      last=row;
    }
    // A long middle tier breaks up the outline. Two open trusses per arm
    // leave daylight visible between the upper and lower chords.
    for(const [j,reach] of [5.45,7.17,5.25].entries()){
      const [h,r]=tiers[j+5];
      for(const side of signs){
        const tip=p(side*reach,h),mount=p(side*reach,h-1.6);
        for(const face of signs){
          const [nextH,nextR]=tiers[j+6]||[36.3,0];
          const a=p(side*r,h,face*r);
          const b=blend(a,p(side*nextR,nextH,face*nextR),1.55/(nextH-h));
          const mid=blend(a,tip,.46),high=blend(b,tip,.677);
          girder(a,tip,.11,steel);girder(b,tip,.092,light);
          girder(b,mid,.064,oxidised);girder(mid,high,.064,steel);
        }
        // Ribbed glass suspension strings, in a faded blue-green glaze.
        girder(tip,mount,.057,dark);
        m.near=true;
        for(let l=0;l<5;l++){
          const y=h-.3-l*.239,u=side*reach,co=l%2?'#607976':'#82948a';
          const rim=[p(u-.203,y),p(u,y,.203),p(u+.203,y),p(u,y,-.203)];
          const top=rel(p(u,y+.112));
          for(let i=0;i<4;i++)m.tri(top,rel(rim[i]),rel(rim[(i+1)%4]),co);
        }
        m.near=false;
        arms.push(mount);
      }
    }
    const peak=p(0,36.3);
    for(const from of last)girder(from,peak,.092,steel);
    arms.push(peak);
    return arms;
  }
  m.material=0;
  const anchors=sites.map(tower);
  m.material=9; // Like the village wires, skip the low-resolution shadow pass.
  for(let i=1;i<anchors.length;i++){
    const wires=[];
    for(const [j,b] of anchors[i].entries()){
      const a=anchors[i-1][j],dx=b[0]-a[0],dz=b[2]-a[2];
      const length=Math.hypot(dx,dz),steps=Math.ceil(length/6);
      const sag=scale*length*(j===6?.019:.031),r=scale*(j===6?.043:.064);
      const path=[];
      let prev=a;
      for(let l=0;l<=steps;l++){
        const u=l/steps;
        const cur=[a[0]+dx*u,a[1]+(b[1]-a[1])*u-sag*4*u*(1-u),a[2]+dz*u];
        if(l){
          strip(prev,cur,[dz*r/length,0,-dx*r/length],'#2a2927');
          strip(prev,cur,[0,r,0],'#25262a');
          world.line(...prev,...cur,r,cable);
        }
        const [x,y,z]=rel(cur);path.push({x,y,z});
        prev=cur;
      }
      wires.push(path);
    }
    spans.push({from:sites[i-1],to:sites[i],wires});
  }
  m.material=old;
  world.power={sites,spans};
}

const drawPipe=(()=>{
const {sqrt,abs,hypot,min,max}=Math;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=v=>{const f=1/(hypot(...v)||1);return [v[0]*f,v[1]*f,v[2]*f];};
const local=p=>p;
const circle=Array.from({length:8},(_,i)=>{
  const a=(i+.5)*Math.PI/4;return [Math.cos(a),Math.sin(a)];
});
function rounded(points,r){
  const raw=[];
  for(const p of points){
    const v=[p.x,p.y,p.z];
    if(!raw.length||hypot(...sub(v,raw[raw.length-1]))>.001)raw.push(v);
  }
  if(raw.length<3)return raw;
  const path=[raw[0]];
  for(let i=1;i<raw.length-1;i++){
    const p=raw[i],a=sub(p,raw[i-1]),b=sub(raw[i+1],p),u=norm(a),v=norm(b);
    const cos=dot(u,v);
    if(cos>.84){path.push(p);continue;}
    // Parallel transport a circular elbow across the adjoining tangents.
    // Even two consecutive elbows leave a short straight between them.
    const d=min(.43*hypot(...a),.43*hypot(...b),2.25*r*sqrt((1-cos)/max(.001,1+cos)));
    const L=add(p,u,-d),R=add(p,v,d);
    const weight=sqrt(max(0,(1+cos)*.5));
    path.push(L);
    const chords=cos<.25?4:2;
    for(let k=1;k<chords;k++){
      const t=k/chords,h=(1-t)*(1-t),q=2*t*(1-t)*weight,c=t*t;
      path.push(L.map((x,j)=>(h*x+q*p[j]+c*R[j])/(h+q+c)))
    }
    path.push(R);
  }
  path.push(raw[raw.length-1]);return path;
}
function frames(path,r){
  let axis,previous;
  return path.map((p,i)=>{
    const back=i?norm(sub(p,path[i-1])):[0,0,0];
    const next=i+1<path.length?norm(sub(path[i+1],p)):[0,0,0];
    const sum=add(back,next),t=dot(sum,sum)>.0001?norm(sum):next;
    // Transport the cross section over the bends, including vertical runs,
    // so the pipe has no breaks or twisted facets at the corners.
    if(!previous||dot(t,previous)<-.999){
      axis=abs(t[1])<.98?norm([t[2],0,-t[0]]):norm([0,-t[2],t[1]]);
    }else{
      axis=norm(add(axis,add(t,previous),-dot(axis,t)/(1+dot(t,previous))));
    }
    previous=t;
    const v=cross(t,axis),directions=circle.map(([c,s])=>add([axis[0]*c,axis[1]*c,axis[2]*c],v,s));
    return {p,directions,ring:directions.map(n=>local(add(p,n,r)))};
  });
}
function support(m,world,s,r){
  const {x,y,z,dx,dz}=s,dir=norm([dx,0,dz]),side=[dir[2],0,-dir[0]];
  const ground=world.floor(x,z),base=ground,top=y-.81*r;
  if(top<=base+.07)return;
  const h=min(.17,(top-base)*.4),w=r+.18;
  function corners(height,a,b){
    return [[-a,-b],[a,-b],[a,b],[-a,b]].map(([u,v])=>
      local(add(add([x,height,z],dir,v),side,u)));
  }
  function walls(lo,hi,color){
    for(let i=0;i<4;i++){const j=(i+1)%4;m.quad(lo[i],lo[j],hi[j],hi[i],color);}
  }
  const cap=corners(top,w,.285),foot=corners(top-h,w,.285);
  // The foot can straddle the sloping bank of a recessed road.
  walls(corners(base-.34,w*.76,.23),corners(top-h,w*.63,.19),'#827e72');
  walls(foot,cap,'#645a4f');
  m.quad(...cap,'#877968');m.quad(...foot,'#534942');
  world.solid(x,(top+base)*.5,z,2*w,top-base,.57,'Опора трубы',Math.atan2(-dx,dz));
}
// A ripped rim, dark bore and a few folded metal lips on an open end.
// The same section frame as the tube keeps the split sealed at its root.
function tear(m,end,other,r){
  const normal=norm(sub(end.p,other.p));
  const cuts=[.18,.72,.24,1.28,.6,.84,.09,.43];
  const roll=(k,radius,h)=>local(add(add(end.p,end.directions[k],r*radius),normal,r*h));
  const lip=cuts.map((h,k)=>roll(k,k===3?1.38:1.04,h));
  const edge=cuts.map((h,k)=>roll(k,k===3?1.23:.86,h-.065));
  const bore=cuts.map((_,k)=>roll(k,.78,-1.23));
  for(let i=0;i<8;i++){
    const j=(i+1)%8;
    m.quad(end.ring[i],end.ring[j],lip[j],lip[i],i%3?'#7d5136':'#ab814f');
    m.quad(lip[i],lip[j],edge[j],edge[i],'#b59877');
    m.quad(edge[i],edge[j],bore[j],bore[i],i%2?'#3e2e25':'#2d2926');
  }
  for(let i=1;i<7;i++)m.tri(bore[0],bore[i],bore[i+1],'#191818');
}
function build(m,world,line){
  if(line.pieces){
    // Keep the dry approaches, broken cantilevers and detached lake
    // section separate in both the geometry and the collision grid.
    for(const [i,points] of line.pieces.entries()){
      build(m,world,{...line,pieces:null,points,supports:[],openLeft:i>0,openRight:i+1<line.pieces.length});
    }
    for(const s of line.supports)support(m,world,s,line.radius);
    return;
  }
  const r=line.radius,gas=line.kind==='gas',label=gas?'Газопровод':'Теплотрасса';
  const paint=line.trackside?['#a28b60','#99845d','#9d8256','#92805b']:gas?['#d8b04c','#d0a443','#c3973a','#cfa94c']:['#a8a9a2','#969b9a','#a7a69d','#989b99'];
  const crown=line.trackside?'#b4a078':gas?'#dcba71':'#bebeb5',bottom=line.trackside?'#665439':gas?'#876133':'#707573';
  const path=rounded(line.points,r);
  if(path.length<2)return;
  const tube=frames(path,r);
  const seed=Math.round(path[0][0]*31+path[0][2]*71);
  let state=seed>>>0;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for(const [i,open] of [[0,line.openLeft],[tube.length-1,line.openRight]]){
    const end=tube[i];
    if(open)tear(m,end,tube[i?i-1:1],r);
    else for(let k=1;k<7;k++)m.tri(end.ring[0],end.ring[k],end.ring[k+1],'#544e42');
  }
  // Place collars on the long runs and over roads first. A small budget
  // proportional to the path length keeps densely bent runs inexpensive.
  const bands=[];
  for(let i=1;i<tube.length;i++){
    const a=tube[i-1],b=tube[i],delta=sub(b.p,a.p),length=hypot(...delta);
    m.near=false;
    const col=paint[Math.floor(random()*paint.length)];
    for(let k=0;k<8;k++){
      const j=(k+1)%8,light=(a.directions[k][1]+a.directions[j][1])*.5;
      const color=light>.84?crown:light<-.57?bottom:col;
      m.quad(a.ring[k],a.ring[j],b.ring[j],b.ring[k],color);
    }
    world.line(...a.p,...b.p,r,label);
    m.near=true;
    if(length<.95)continue;
    // Irregular flakes of primer and exposed rust on individual facets.
    if(random()<.66){
      const k=Math.floor(random()*8),j=(k+1)%8;
      const t=.1+.58*random(),span=min(.24,(.32+random()*.85)/length);
      function flake(u,v){
        const n=add(a.directions[k],sub(a.directions[j],a.directions[k]),v);
        const o=add(b.directions[k],sub(b.directions[j],b.directions[k]),v);
        return local(add(add(a.p,delta,u),add(n,sub(o,n),u),r+.011));
      }
      const hi=flake(t+.19*span,.87),lo=flake(t+.48*span,.2);
      m.tri(flake(t,.53),hi,lo,'#764831');
      m.quad(hi,lo,flake(t+.73*span,.44),flake(t+span,.67),'#925838');
    }
    const centre=add(a.p,delta,.5);
    const high=centre[1]-world.floor(centre[0],centre[2])>4;
    if(line.insulated&&length>1.7&&(high||Math.abs(delta[1])>1.55)){
      // Near-detail only. Follow the actual tube facets at each tie so a
      // band stays flush even where the tangent turns into a rounded bend.
      const count=Math.floor(length/1.45);
      const strap=t=>a.ring.map((v,k)=>{
        const point=add(v,sub(b.ring[k],v),t);
        return add(point,sub(point,add(a.p,delta,t)),.014/r)
      });
      for(let j=0;j<count;j++){
        const t=(j+.5)/count,L=strap(t-.026/length),R=strap(t+.026/length);
        const tie=(i+j)%5?'#666560':'#816150';
        for(let k=0;k<8;k++){const next=(k+1)%8;m.quad(L[k],L[next],R[next],R[k],tie)}
      }
      continue
    }
    const priority=(high&&abs(delta[1])<length*.4?30:0)+min(length,9)+random()*5;
    if(length>2.2)bands.push({a,delta,priority});
  }
  m.near=true;
  bands.sort((a,b)=>b.priority-a.priority);
  for(const {a,delta} of bands.slice(0,Math.ceil(line.points.length*.24))){
    const u=norm(delta);
    const centre=add(a.p,delta,.28+.44*random()),width=.061+r*.077;
    const rim=gas?'#795638':'#686663',worn=random()<.22;
    const color=worn?'#8f5434':gas?'#69513a':'#81817d';
    const ring=(x,rad)=>a.directions.map(n=>{
      const outward=norm(add(n,u,-dot(u,n)));
      return local(add(add(centre,u,x),outward,rad));
    });
    const outer=r+.043;
    let last=ring(-width,r*.87);
    for(const [x,rad,col] of [[-.73*width,outer,rim],[.73*width,outer,color],[width,r*.87,rim]]){
      const next=ring(x,rad);
      for(let k=0;k<8;k++){const j=(k+1)%8;m.quad(last[k],last[j],next[j],next[k],col);}
      last=next;
    }
  }
  m.near=false;
  for(const s of line.supports)support(m,world,s,r);
}

return build
})();
// The hash uses the same closest-point test and 0.23 m body margin as world.js.
// A sloping wire never turns into a rectangular wall over the entire span.
function contacts(){
 const grid=new Map();
 function line(x,y,z,X,Y,Z,r,label){
  const a=X-x,b=Y-y,c=Z-z,s=r+.23;
  const item={x,y,z,a,b,c,s2:s*s,inv:1/(a*a+b*b+c*c||1),label};
  for(let i=cell((min(x,X)-s)/12);i<=cell((max(x,X)+s)/12);i++)
  for(let j=cell((min(z,Z)-s)/12);j<=cell((max(z,Z)+s)/12);j++){
   const k=i*256+j;
   if(!grid.has(k))grid.set(k,[]);
   grid.get(k).push(item)
  }
 }
 function hit(X,Y,Z){
  const group=grid.get(cell(X/12)*256+cell(Z/12));
  if(group)for(const o of group){
   const x=X-o.x,y=Y-o.y,z=Z-o.z;
   const t=min(1,max(0,(x*o.a+y*o.b+z*o.c)*o.inv));
   if((x-o.a*t)**2+(y-o.b*t)**2+(z-o.c*t)**2<=o.s2)return true
  }
  return false
 }
 // Only solid pipe runs shelter a pickup. The contact grid also contains
 // overhead wires, which still count for flight collisions but not cover.
 hit.cover=function(X,Y,Z){
  const group=grid.get(cell(X/12)*256+cell(Z/12));
  if(group)for(const o of group){
   if(o.label!=='Теплотрасса'&&o.label!=='Газопровод')continue;
   const x=X-o.x,z=Z-o.z,len=o.a*o.a+o.c*o.c;
   if(!len)continue;
   const t=min(1,max(0,(x*o.a+z*o.c)/len));
   if(o.y+o.b*t>Y&&(x-o.a*t)**2+(z-o.c*t)**2<=o.s2)return true
  }
  return false
 };
 // The helicopter needs clearance over entire spans, not just point hits.
 hit.spanHeight=function(x,z,r){
  let top=-Infinity;
  for(let i=cell((x-r)/12);i<=cell((x+r)/12);i++)
  for(let j=cell((z-r)/12);j<=cell((z+r)/12);j++){
   const group=grid.get(i*256+j);if(!group)continue;
   for(const o of group){
    const u=x-o.x,v=z-o.z,len=o.a*o.a+o.c*o.c;
    const t=len?min(1,max(0,(u*o.a+v*o.c)/len)):0;
    const margin=sqrt(o.s2);
    if((u-t*o.a)**2+(v-t*o.c)**2<=(r+margin)**2)
     top=max(top,o.y+max(0,o.b)+margin)
   }
  }
  return top
 };
 return {line,hit}
}
// Intermediate anchors stay on the plan unless a road, house, or takeoff
// clearing is in the way. Use a shared tangent for the arms at each bend.
function towers(p,ctx){
 const {floor,roof,roadNear,free}=ctx,{mix,dist,runs,raildist,project}=Geo;
 const tracks=[...p.spurs,...p.heat,...p.gas].flatMap(runs);
 const q=[];
 for(const [a,b] of runs(p.power)){
  q.push(a);if(dist(a,b)>130)q.push(mix(a,b,.5))
 }
 q.push(p.power.at(-1));
 const points=[];
 for(let i=0;i<q.length;i++){
  const [x,z]=q[i],a=q[max(0,i-1)],b=q[min(q.length-1,i+1)];
  const angle=atan2(b[1]-a[1],b[0]-a[0]);
  let best,mark=Infinity;
  for(const off of [0,5,-5,9,-9,14,-14,19,-19,25,-25,32,-32]){
   for(const shift of [0,4,-4,8,-8,12,-12,16,-16,20,-20]){
    const cost=hypot(off,1.48*shift);
    if(cost>=mark)continue;
    const X=x+cos(angle)*off-sin(angle)*shift,Z=z+sin(angle)*off+cos(angle)*shift;
    const v=[X,Z],h=floor(X,Z);
    if(h<.2||Geo.bank(p,v)<5||raildist(p,v)<9||!free(v,4.27)||p.starts&&G.VitokStarts?.clear(p,X,Z,4.17)===false)continue;
    if(points.length&&dist(points.at(-1),v)<40)continue;
    if(tracks.some(([r,s])=>dist(v,project(v,r,s))<5.55))continue;
    let valid=true;
    for(const u of [-3.35,-1.7,0,1.7,3.35]){
     for(const w of [-3.35,-1.7,0,1.7,3.35]){
      const e=X+u,f=Z+w,H=floor(e,f);
      if(roof(e,f)>H+.48||abs(H-h)>.94){valid=false;break}
     }
     if(!valid)break
    }
    if(!valid)continue;
    mark=cost;best=v
   }
  }
  if(best)points.push(best)
 }
 return points.map(([x,z],i)=>{
  const a=points[max(0,i-1)],b=points[min(points.length-1,i+1)];
  return {x,z,angle:atan2(b[1]-a[1],b[0]-a[0])}
 })
}
function district(p,m,world,ctx){
 const {floor}=ctx;
 const {dist,runs}=Geo;
 const xy=(q,a,u,v=0)=>[q[0]+u*cos(a)-v*sin(a),q[1]+u*sin(a)+v*cos(a)];
 const axis=(a,b)=>atan2(b[1]-a[1],b[0]-a[0]);
 const vector=([x,z],y)=>({x,y,z});
 const heading=axis(...p.rail);
 const bridge=(t,s=6.43)=>xy(p.span,heading,t,s);
 // The printed district map is historical. Modern runs use actual roadside
 // easements and the utilities side of the railway bridge, in world space.
 // A buried section continues underneath obstructed or densely built blocks.
 const heating=[
  [[290,587],[297,524],[383,514],[393,522],[420,614],[425,589],[512,569],[512,543],[605,543],[622,574],[603,638],[608,642]],
  [[383,514],bridge(59),bridge(-61),[352,404],[303,203]],
  [[303,203],[316,184],[220,188]],
  [[330,314],[347,278],[452,256],[402,315],[483,319.36]],
  [[483,319.36],[532,322],[539,335],[615,337],[546,367]],
  [[603,638],[684,666],[640,791]],
  [[603,638],[648,622],[653,594]]
 ];
 const fuel=[
  [[-10,584],[147,584],[183,619],[301,650],[303,624],[521,562],[680,551],[697,539],[910,536]],
  [[660,552],[649,541],[666,336],[646,229],[662,245],[765,245],[776,136],[701,138]],
  [[661,394],[498,361],[526,368],[535,187]]
 ];
 const occupied=[],reservations=(p.industrialGates||[]).filter(g=>g.kind!=='gate');
 const spans=world.easements=[],landings=world.landings=[];
 const brace=(a,b,w,c)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],d=hypot(dx,dz)||1;
  const face=(x,y,z)=>m.quad([a[0]-x,a[1]-y,a[2]-z],[a[0]+x,a[1]+y,a[2]+z],
    [b[0]+x,b[1]+y,b[2]+z],[b[0]-x,b[1]-y,b[2]-z],c);
  face(-dz*w/d,0,dx*w/d);
  const t=w/hypot(dy,d);face(dx/d*dy*t,-d*t,dz/d*dy*t)
 };
 function block(q,u,y,w,h,d,c,solid=false){
  m.box(q[0],y,q[1],w,h,d,c,u);
  if(solid)world.solid(q[0],y,q[1],w,h,d,'Опора трубы',u)
 }
 // Inspection hatch and a raised sleeve where a riser enters the ground.
 function well(q,u,gas){
  const h=floor(...q),d=gas?1.32:3.26;
  block(q,u,h-.038,1.52,.38,d,'#84847d',true);
  block(q,u,h+.159,1.35,.052,d-.18,'#57544a');
  for(const z of gas?[0]:[-.78,.78]){
   const w=gas?.81:1.13;
   block(xy(q,u,0,z),u,h+.226,w,.115,w,'#75503c')
  }
  landings.push({q,u,gas})
 }
 function saddle(q,u,y,gas){
  const h=floor(...q),H=y-(gas?.26:.44),d=gas?1.04:3.07;
  // A common reinforced-concrete sleeper keeps supply and return parallel.
  block(q,u,h+.055,.81,.39,d,'#77746b',true);
  block(q,u,H-.11,.47,.22,d,'#79796f',true);
  for(const z of gas?[0]:[-.78,.78]){
   const a=xy(q,u,0,z);
   block(a,u,(h+H)*.5,.4,H-h,.43,'#8a857a',true);
   block(a,u,H+.03,.31,gas?.1:(z>0?.24:.12),gas?.64:.84,'#645444')
  }
 }
 function shutoff(q,u,y,gas){
  const r=gas?.29:.48,w=gas?.19:.25;
  const h=y+r;
  // Stem, wheel and gate body are deliberately separate from the tube.
  const prev=m.near;m.near=true;
  const color=gas?'#a56b36':'#764b40';
  block(q,u,h+.045,.36,.25,.32,'#675c4d');
  block(q,u,h+.29,.076,.39,.076,'#52483d');
  const end=a=>[q[0]+w*cos(a),h+.49,q[1]+w*sin(a)];
  for(let k=0;k<8;k++){
   brace(end(k*PI/4),end((k+1)*PI/4),.028,color);
   if(!(k%2))brace([q[0],h+.49,q[1]],end(k*PI/4),.018,'#704638')
  }
  m.near=prev
 }
 function gantry(q,u,height,gas){
  const h=floor(...q),w=gas?.56:1.28;
  // The head beam sits under the horizontal part, just beyond the elbow.
  const top=height-(gas?.25:.43);
  for(const s of signs){
   const a=xy(q,u,0,w*s);
   const toe=min(...signs.flatMap(k=>signs.map(j=>floor(...xy(a,u,k*.42,j*.4)))));
   block(a,u,toe+.06,.84,.59,.79,'#89877f',true);
   block(a,u,(top+toe)*.5,.24,top-toe,.24,'#514e45',true);
   block(a,u,toe+.45,.41,.19,.39,'#695141');
   const b=xy(q,u,0,s*(w-.87));
   brace([a[0],top-1.25,a[1]],[b[0],top-.11,b[1]],.081,'#5e5446');
   if(!gas)block(xy(q,u,0,.78*s),u,top+.035,.43,s>0?.23:.12,.85,'#604533')
  }
  block(q,u,top-.12,.31,.24,w*2+.57,'#544d41',true)
 }
 function append(line,points,type,through=false){
  const a=points[0],b=points.at(-1),deep=line.depth;
  if(!through)line.points.push({...a,y:deep});
  line.points.push(...points,{...b,y:deep});
  line.sections.push({points,type});
  drawPipe(m,world,{...line,points,pieces:null,insulated:type==='gallery'&&line.kind==='heat'})
 }
 function viaduct(group){
  const u=heading,half=60;
  // The town end continues down the rail grade to the station. Only
  // the far bank has a downcomer and a below-grade valve chamber.
  const approach=[-95,-92,-89,-86,-83,-80,-77,-74,-71,-68,-65,-62,-59,-56,-53];
  const level=t=>ctx.railLevel(t)+.11;
  const offset=t=>6.43+1.15*max(0,min(1,(-t-58)/37));
  const pier=t=>bridge(t,offset(t));
  for(const t of [-90,-84.4,-71.7,-65,-58.26])gantry(pier(t),u,level(t),false);
  // One continuous truss across the carriageway, following the incline.
  for(const k of signs){
   const leg=(t,d)=>{const [x,z]=bridge(t,offset(t)+k*1.25);return [x,level(t)-d,z]};
   const A=-84.4,B=-71.7;
   for(const h of [.53,.99]){
    brace(leg(A,h),leg(B,h),.085,'#655848');
    world.line(...leg(A,h),...leg(B,h),.075,'Опора трубы')
   }
   for(let j=0;j<12;j++)brace(leg(A+(B-A)*j/12,j%2?.54:.98),leg(A+(B-A)*(j+1)/12,j%2?.98:.54),.055,'#594e41')
  }
  occupied.push({a:pier(-95),b:pier(-53),r:1.75});
  for(const sign of signs){
   if(sign>0){
    well(bridge(half),u,false);
    gantry(bridge(half-1.74),u,8.35,false)
   }
   for(const j of [10,18,26,34,42,50]){
    const t=j*sign;
    const h=j>26?7.91:sign<0?7.91-max(0,23-j)*.049:7.91-max(0,31-j)*.082;
    const q=bridge(t,5.51),a=bridge(t,3.8),b=bridge(t,7.37);
    block(q,u,h-.115,.21,.23,4.27,'#605345',true);
    block(bridge(t,5.65),u,h+.063,.29,.15,.69,'#54493b');
    brace([a[0],h-1.08,a[1]],[b[0],h-.13,b[1]],.105,'#615348')
   }
  }
  for(const line of group){
   const t=(s,y)=>vector(bridge(s,-line.off+6.43),y);
   const a=t(half,floor(...bridge(half))-1.4),b=line.sections[0].points[0];
   const lead=approach.slice(1).reverse().map(x=>vector(bridge(x,offset(x)-line.off),level(x)));
   const pieces=[[a,t(half,8.35),t(31,8.35),t(10,6.63),t(6.88,6.37),t(5.4,5.42)],
    [t(3.9,.45),t(-.4,.15),t(-4.2,-.18)],
    [t(-5.3,6.68),t(-7.3,7.59),t(-23,8.35),...lead,b]];
   line.pieces=pieces;
   line.points.push({...a,y:line.depth},...pieces.flat());
   line.sections.push(...pieces.map(points=>({points,type:'bridge'})));
   drawPipe(m,world,{...line,pieces,points:pieces.flat()})
  }
  occupied.push({a:bridge(-half),b:bridge(half),r:1.65})
 }
 for(const gas of [false,true]){
  const registry=gas?fuel:heating;
  const lines=registry.map((path,branch)=>(gas?[.135]:[.48,.35]).map((radius,k)=>{
   const kind=gas?'gas':'heat',off=gas?0:k?.78:-.78;
   const depth=gas?-4.3:k?-2.25:-2.77;
   const line={kind,branch,off,radius,depth,points:[],sections:[],supports:[]};
   if(branch){
    const base=path[0];
    let best=Infinity,tee;
    for(const host of world.pipes)if(host.kind===kind&&host.radius===radius){
     for(const [a,b] of runs(host.route)){
      const v=Geo.project(base,a,b),d=dist(base,v);
      if(d<best){best=d;tee=v}
     }
    }
    line.points.push(vector(tee,depth))
   }
   line.route=path.map((q,i)=>xy(q,axis(path[max(0,i-1)],path[min(i+1,path.length-1)]),0,off));
   line.points.push(...line.route.map(q=>vector(q,depth)));
   world.pipes.push(line);return line
  }));
  const installer=gas?G.VitokGas:G.VitokHeat;
  installer.build(p,m,world,ctx,{xy,axis,vector,bridge,brace,block,well,saddle,shutoff,gantry,append,viaduct,occupied,spans,reservations,lines});

 }
}
function build(p,m,ctx){
 const {floor,collider}=ctx,contact=contacts(),old=m.near,mat=m.material;
 const world={floor,line:contact.line,pipes:[],portals:[],solid(x,y,z,w,h,d,c,a){collider(x,y,z,w,h,d,a)}};
 m.near=false;m.material=0;
 const sites=towers(p,ctx);
 drawPower(m,world,floor,sites);
 district(p,m,world,ctx);
 if(G.VitokNature?.wireHits)for(const [a,b] of G.VitokNature.wireHits(p))world.line(...a,...b,.034,'Провод');
 m.near=old;m.material=mat;
 ctx.inspect?.({world,ctx,hit:contact.hit});
 return contact.hit
}
G.VitokGrid={build,drawPipe}
})(globalThis);
