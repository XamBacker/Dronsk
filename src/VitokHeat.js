/* Dronsk. Above-ground district heat follows surveyed utility strips.
   Stations are measured along the shared centreline, in metres. */
(function(G){
'use strict';
function build(p,m,world,ctx,tools){
 const {xy,axis,vector,bridge,well,gantry,saddle,shutoff,block,append,viaduct,
  occupied,spans,reservations,lines}=tools;
 const {floor,widths}=ctx;
 const {abs,sin,cos,min,max,ceil}=Math;
 const gate=name=>reservations.find(g=>g.kind==='heat'&&g.site===name);
 const entrance=(g,t)=>xy(g.q,g.angle,-g.sign*2.06,t);
 const plant=gate('plant'),hangars=gate('hangars');
 // Survey marks select the local road tangent. Endpoints and supports
 // are measured from the pavement edges, never from a diagonal pipe run.
 function cross(x,z,sign,lead=2.3,exit=2.3,extra=0,deck=false){
  const q=[x,z];
  let d=Infinity,road,center;
  for(const e of p.raw){
   const b=Geo.project(q,e.a,e.b),gap=Geo.dist(b,q);
   if(gap<d){d=gap;road=e;center=b}
  }
  const u=axis(road.a,road.b)+sign*Math.PI/2;
  const half=widths[road.i]/2+1.8;
  return {center,u,left:half,right:half+extra,lead,exit,road,deck}
 }
 function entry(g,sign){
  return {center:entrance(g,0),u:g.angle+sign*Math.PI/2,left:6.1,right:6.1,lead:0,exit:0,industrial:g}
 }
 function group(id,survey,through=false){
  const path=[],crossings=[];
  let chain=0;
  function push(q){
   if(path.length)chain+=Geo.dist(q,path.at(-1));
   path.push(q)
  }
  for(const v of survey){
   if(!v.center){push(v);continue}
   const {center,u,left,right,lead,exit}=v;
   const at=t=>xy(center,u,t);
   // One straight length extends past the two verticals on both sides.
   // Branch turns and the return to ground level are outside the arch.
   push(at(-left-lead));
   crossings.push([chain+lead,chain+lead+left+right,v]);
   push(at(right+exit))
  }
  const pipes=lines[id],nodes=[0],angles=[];
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],L=Geo.dist(a,b);
   nodes.push(nodes[i-1]+L);angles.push(axis(a,b));
   occupied.push({a,b,r:1.75})
  }
  const length=nodes.at(-1),angle=t=>angles[nodes.findIndex((s,i)=>i&&s>=t-.0001)-1]??angles.at(-1);
  // Intersect parallel offsets on the bisector at each corner. Both pipes
  // keep their spacing even when an elevated gallery turns over a fence.
  function point(t,off=0){
   for(let i=1;i<nodes.length-1;i++)if(abs(t-nodes[i])<.0001){
    const a=angles[i-1],b=angles[i],k=off/(1+cos(a-b));
    return [path[i][0]-k*(sin(a)+sin(b)),path[i][1]+k*(cos(a)+cos(b))]
   }
   for(let i=0;i<angles.length;i++)if(t<=nodes[i+1]+.0001)return xy(path[i],angles[i],t-nodes[i],off);
   return path.at(-1)
  }
  const level=t=>floor(...point(t));
  const trace=[],add=(t,y)=>{const prev=trace.at(-1);if(!prev||abs(prev.t-t)>.001||abs(prev.y-y)>.001)trace.push({t,y})};
  const cut=crossings.find(c=>c[2].deck);
  // Allow the supports to step with terrain. The insulated barrels stay on
  // shallow gradients even at the edge of a raised industrial platform.
  function low(l,r){
   // Keep support blocks on the straight portions of both runs, leaving
   // the inside of a turn free for the insulated elbows.
   const turns=[l,...nodes.filter(n=>n>l+.01&&n<r-.01),r],dist=r-l,steps=[];
   for(let j=1;j<turns.length;j++){
    const a=turns[j-1],len=turns[j]-a;
    if(len<3.2)continue;
    const inset=len<5.8?len*.5:2.15,n=ceil((len-2*inset)/8.1);
    for(let i=0;i<=n;i++)steps.push(a+inset+(len-2*inset)*i/(n||1))
   }
   if(!steps.length){
    // A very small dogleg between two neighbouring arches needs one seat.
    let j=1;
    for(let i=2;i<turns.length;i++)if(turns[i]-turns[i-1]>turns[j]-turns[j-1])j=i;
    steps.push((turns[j-1]+turns[j])/2)
   }
   const stops=[...turns,...steps].sort((a,b)=>a-b);
   // Match the raised deck over the north road without a step at the abutment.
   const h=stops.map(t=>cut&&t<cut[1]+13?3.65+min(.77,t*.023):level(t)+1.36);
   const gap=(a,b)=>.042*min(...pipes.map(q=>Geo.dist(point(a,q.off),point(b,q.off))));
   for(let i=1;i<h.length;i++)h[i]=max(h[i],h[i-1]-gap(stops[i],stops[i-1]));
   for(let i=h.length-2;i>=0;i--)h[i]=max(h[i],h[i+1]-gap(stops[i+1],stops[i]));
   for(const [i,t] of stops.entries()){
    add(t,h[i]);
    if(steps.includes(t))saddle(point(t),angle(t),h[i],false)
   }
   if(dist>15)shutoff(point(steps[0],-.78),angle(steps[0]),h[stops.indexOf(steps[0])],false);
   spans.push({start:point(l),end:point(r),steps,slope:(h.at(-1)-h[0])/dist,gas:false,branch:id})
  }
  function high(l,r,v){
   const {industrial,road,deck,u}=v;
   const left=point(l),right=point(r);
   const H=deck?4.42:max(trace.at(-1).y+3.18,max(floor(...left),floor(...right),floor(...v.center))+(industrial?6.35:6.04));
   const offset=deck?1.12:1.13;
   const feet=[point(l+offset),point(r-offset)];
   world.portals.push({kind:'heat',lineID:id,industrial,road,deck,start:left,end:right,left:l,right:r,high:H,feet});
   for(const q of feet){
    if(industrial||deck){gantry(q,u,H,false);continue}
    const toe=min(...[-.45,.45].flatMap(a=>[-.65,.65].map(b=>floor(...xy(q,u,a,b)))));
    const top=H-.44;
    block(q,u,toe+.04,1.02,.52,1.38,'#89877f',true);
    block(q,u,toe+.37,.79,.28,.98,'#a49e90',true);
    block(q,u,(top+toe)*.5,.51,top-toe,.61,'#b1aea2',true);
    block(q,u,top-.17,.59,.32,2.77,'#918f86',true);
    for(const k of [-1,1])block(xy(q,u,0,.78*k),u,top+.035,.44,k>0?.23:.12,.85,'#604e40')
   }
   add(l,H);add(r,H)
  }
  if(!through){well(path[0],angles[0],false);add(0,level(0)-1.5)}
  well(path.at(-1),angles.at(-1),false);
  let t=0;
  for(const [a,b,g] of crossings){low(t,a);high(a,b,g);t=b}
  low(t,length);add(length,level(length)-1.5);
  for(const line of pipes)append(line,trace.map(({t,y})=>vector(point(t,line.off),y)),'gallery',through)
 };
 // The two diverging lanes at the plant share one paved throat.
 group(0,[entrance(plant,38),entry(plant,-1),entrance(plant,-36.2),
  cross(303,542.98,-1,2.4,2.4,1.15),[320,535.55],[342,533]]);
 // The depressed street has a level deck joined to the railway, followed
 // by a short crossing of the station road and three residential lanes.
 group(1,[bridge(-95,7.58),
  cross(337.6,286.3,-1,2.4,2.4,0,true),
  cross(325.9,258.8,1,1.58,2.5),[315.4,240],
  cross(309.8,220,-1,2.3,2.3,5.2),[301,181.5],
  cross(273.5,181.3,1),cross(236.2,181.1,-1),[225,181]],true);
 viaduct(lines[1]);
 // Keep the entire station forecourt underground. The supply and return
 // resurface east of the three station streets at a single valve chamber.
 group(3,[[417.5,279],[436,274],
  cross(450,273,-1),cross(487.2,273,-1),[519,273]]);
 group(4,[[457,318.5],cross(483.4,319,-1),[511,320],
  cross(532.1,317.15,-1),[558,316]]);
 // Approach the lane from the gardens. Keep all turns on the margins,
 // including the bend between the store and the hangars.
 group(5,[[417,525],[458,537.7],cross(464.4,542.9,1,1.7,2.5),[499,551.5],
  cross(515.2,548,-1),[529,545],[579,545],
  cross(586,570.6,1),[598,577.95],cross(611.5,581.12,-1,1.8,1.84),
  [617.78,577.24],[641.5,572.95],entrance(hangars,-33.72),entry(hangars,1),entrance(hangars,21)]);
}
G.VitokHeat={build};
})(globalThis);
