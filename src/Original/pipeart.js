// The pipe centreline is authored in world space. Convert each vertex to
// local height only when handing it to the static mesh or collision grid.
(function(G){
'use strict';
const {sqrt,abs,hypot,min,max}=Math;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=v=>{const f=1/(hypot(...v)||1);return [v[0]*f,v[1]*f,v[2]*f];};
const local=([x,y,z])=>[x,y-Terrain.level(x,z),z];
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
    // Two chords on an arc tangent to each leg. Trimming at most 43% of
    // either leg leaves room for the elbow at the other end of a short span.
    const d=min(.43*hypot(...a),.43*hypot(...b),2.25*r*sqrt((1-cos)/max(.001,1+cos)));
    const mid=d/(2+2*sqrt(max(0,(1+cos)*.5)));
    path.push(add(p,u,-d),add(p,sub(v,u),mid),add(p,v,d));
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
  const ground=Terrain.level(x,z),base=ground+Terrain.cut(x,z),top=y-.81*r;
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
  walls(Terrain.bury(corners(base-.34,w*.76,.23)),corners(top-h,w*.63,.19),'#827e72');
  walls(foot,cap,'#645a4f');
  m.quad(...cap,'#877968');m.quad(...foot,'#534942');
  world.solid(x,(top+base)*.5-ground,z,2*w,top-base,.57,'Опора трубы',Math.atan2(dx,dz));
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
  const paint=line.trackside?['#a28b60','#99845d','#9d8256','#92805b']:gas?['#c9a052','#c59b47','#bb9146','#c5a357']:['#a8a9a2','#969b9a','#a7a69d','#989b99'];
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
    const col=paint[Math.floor(random()*paint.length)];
    for(let k=0;k<8;k++){
      const j=(k+1)%8,light=(a.directions[k][1]+a.directions[j][1])*.5;
      const color=light>.84?crown:light<-.57?bottom:col;
      m.quad(a.ring[k],a.ring[j],b.ring[j],b.ring[k],color);
    }
    // The local height of a straight span is not linear on a slope.
    // Sample small pieces to match the visible line over a changing grade.
    const pieces=Math.ceil(hypot(delta[0],delta[2])/1.5)||1;
    let start=local(a.p);
    for(let j=1;j<=pieces;j++){
      const end=local(add(a.p,delta,j/pieces));
      world.line(...start,...end,r,label);start=end;
    }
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
    const high=centre[1]-Terrain.level(centre[0],centre[2])>4;
    const priority=(high&&abs(delta[1])<length*.4?30:0)+min(length,9)+random()*5;
    if(length>2.2)bands.push({a,delta,priority});
  }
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
  for(const s of line.supports)support(m,world,s,r);
}
G.PipeArt={build};
})(window);
