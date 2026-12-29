// The freight line and the old gas pipe share a service corridor. Stations
// use the east coordinate, with the local +u direction across the track.
(function(G){
'use strict';
const {abs,sin,cos,hypot,min,max,PI}=Math;
const tilt=-.035,z=x=>-214+tilt*x,span=hypot(1,tilt),yaw=Math.atan2(1,tilt);
const sides=[-1,1],slope=s=>Race.clamp(s,0,1);
// The old centre line still drives the crossings and the approach heights.
// Only the siding side widens into the three vacant strips beside the line.
const tracks=[-1.85,1.85],siding=5.55,lip=3.45,deckEdge=4.09;
const branches=[[-248,-292],[-68,-32],[314,352]].map(([start,end])=>{
  const dir=Math.sign(end-start),run=20;
  const offset=x=>{
    const t=slope((x-start)*dir/run);
    return tracks[1]+(siding-tracks[1])*t*t*(3-2*t);
  };
  return {start,end,dir,run,offset};
});
function clear(x,v,r=0){
  const u=v-z(x);
  if(abs(u)<=(3.5+r)*span)return false;
  if(u>0&&u<siding+1.75+r)for(const b of branches){
    if((x-b.start)*b.dir>=-r&&(x-b.end)*b.dir<=r+1.35&&u<b.offset(x+b.dir*r)+1.75+r)return false;
  }
  return true;
}
const crosses=(x,v,X,V)=>max(x,X)>start&&min(x,X)<226&&(z(x)-v)*(z(X)-V)<0;
const pier=[64,118,166],bridgeName='Железнодорожный мост';
const black='#29262a',steel='#514e49',iron='#744f40',cement='#868177',rust='#6c5243';
// The enamel has faded and the crossing signals have gone dark.
const stripe='#aaa391',red='#884e40';
const railHeads=['#948f86','#918e85','#8d8981','#97938b'];
const sleepers=['#493f37','#423832','#50473c','#443b35','#57493e'];
// Shift three existing lots into the adjacent free land without changing
// their IDs. The yard at the rear of the siding keeps its original gate.
function plan(lots){
  for(const [id,dz] of [[102,4.4],[116,4],[137,3.4]]){
    const a=lots[id];
    if(!a||clear(a.x,a.z,.5*(abs(sin(a.yaw))*a.w+abs(cos(a.yaw))*a.d)))continue;
    a.z+=dz;
    if(id===102)a.w-=2;
    if(id===137)a.front-=dz;
  }
}
function intersections(){
  const nodes=[];
  for(const [id,r] of Race.streets.entries())for(const a of r.segments){
    const den=a.dz-tilt*a.dx,s=(z(a.x)-a.z)/den;
    if(!(s>=0&&s<a.length))continue;
    const x=a.x+a.dx*s;
    nodes.push({x,z:z(x),id,s:a.start+s,yaw:a.yaw,w:r.width,half:(r.width*.5+.56)/abs(den)});
  }
  return nodes.sort((a,b)=>a.x-b.x);
}
// The railheads gain just over ten metres between the end of the
// platform and the western abutment. The central crossing is at grade.
const start=-258,end=pier[0],rise=(10.15-.03)/(end-start);
const west=x=>.03+rise*(x-start);
const ease=(a,b,x)=>{const u=slope((x-a)/(b-a));return u*u*(3-2*u);};
// Blend the surrounding neighbourhood before levelling the individual
// house pads, including the road running north from the centre crossing.
function approach(x,v,y){
  if(x< -241||x>125||v>-120)return y;
  const u=v-z(x),bank=1-ease(20,76,u);
  const a=ease(-241,-165,x)*(1-ease(19,67,x));
  const b=ease(-73,-10,x)*(1-ease(24,78+47*ease(32,86,-u),x));
  const weight=max(a*(1-ease(14,86,-u)),b*(1-ease(98,152,-u)))*bank;
  const summit=west(x)-1.12-.018*u-.022*abs(u)+.038*min(0,u)*b;
  return y+(summit-y)*weight;
}
// Connect a level tunnel floor to the streets using short rounded
// transitions at both ends of a constant grade.
function ramp(t){
  const u=slope(t),r=.13;
  return (u<r?.5*u*u/r:u>1-r?1-r-.5*(1-u)**2/r:u-r*.5)/(1-r);
}
const recessed=p=>p.x> -130&&p.x< -65;
function sculpt(grid,n,edge,step){
  const tunnels=intersections().filter(recessed);
  for(const p of tunnels){p.sn=sin(p.yaw);p.cs=cos(p.yaw);}
  for(let i=0;i<n;i++){
    const v=i*step-edge;
    if(v< -288||v> -138)continue;
    for(let j=0;j<n;j++){
      const x=j*step-edge;
      if(x<start||x>=end)continue;
      const k=i*n+j,u=abs(v-z(x)),h=west(x);
      // Leave ballast visible and let the shoulder merge into the
      // adjoining ground before the level crossing.
      const centre=1-ease(12,30,abs(x-6));
      const shoulder=h-1.1+1.05*centre;
      const grade=shoulder-max(0,shoulder-grid[k])*(1-centre);
      const factor=ease(start,-204,x)*(1-ease(7,15+8*centre,u));
      grid[k]+=(grade-grid[k])*factor;
      // Recess both streets in their own local frames. The source
      // street remains in the elevation grid, so cars and shading
      // follow the lowered asphalt and the approaches without offsets.
      for(const p of tunnels){
        const dx=x-p.x,dz=v-p.z,lateral=abs(dx*p.cs-dz*p.sn);
        if(lateral>14)continue;
        const t=abs(dx*p.sn+dz*p.cs),run=dz>0?45:53;
        const base=west(p.x)-7.35;
        const factor=(1-ease(7.1,12.1,lateral))*(1-ramp((t-6)/(run-6)));
        grid[k]+=(base-grid[k])*factor;
      }
    }
  }
}
function build(m,world){
  const level=Terrain.level,all=intersections();
  const bridge=all.find(p=>p.x>pier[1]&&p.x<pier[2]);
  // Keep the western, central and eastern level crossings. Two former
  // service roads end at the right of way. A common embankment carries
  // the tracks over the two through streets that were only 29 m apart.
  const closed=all.filter(p=>p.id===7||p.id===10);
  const tunnels=all.filter(recessed);
  for(const a of tunnels){
    a.left=Math.floor(a.x-7);a.right=Math.ceil(a.x+7);
  }
  const crossings=all.filter(p=>p!==bridge&&!closed.includes(p)&&!tunnels.includes(p));
  const stock=[],sidings=[];
  world.rail={length:736*span,bridge,crossings,closed,tunnels,stock,tracks,sidings};
  const at=(x,Y,u)=>[x,Y-level(x,z(x)+u),z(x)+u];
  const base=x=>level(x,z(x));
  // Absolute elevations through the viaduct. Cubic approach curves keep
  // the railheads continuous over the hollow and the road below.
  const profile=[[118,13.43,.045],[166,13.8,-.028],[226,base(226)+.31,-.049]];
  function crest(x){
    if(x<=end)return west(x);
    for(let i=1;i<profile.length;i++)if(x<=profile[i][0]){
      const [a,y0,v]=profile[i-1],[b,y1,w]=profile[i],d=b-a,t=(x-a)/d;
      return y0+(y1-y0)*t*t*(3-2*t)+t*(1-t)*d*((1-t)*v-t*w);
    }
  }
  const inSpan=x=>x>=pier[0]&&x<=pier[2];
  // The cantilevers, the detached deck in the lake and both gaps have
  // separate profiles. Never interpolate rail or collision faces across air.
  const water=G.Lake?.level??.74,gap=[80.6,81.4,92.9,94];
  const missing=x=>x>gap[0]&&x<gap[1]||x>gap[2]&&x<gap[3];
  const fallen=x=>x>=pier[0]&&x<=pier[1];
  function leaf(x){
    if(x<=gap[0]){
      const t=(x-64)/(gap[0]-64);
      return {top:10.15-1.09*t,cant:.062*t};
    }
    if(x>=gap[3]){
      const t=(118-x)/(118-gap[3]);
      return {top:13.43-2.27*t,cant:-.109*t};
    }
    const t=(x-gap[1])/(gap[2]-gap[1]);
    return {top:water-2.28+3.46*t,cant:-.38-.12*t};
  }
  const collapse=world.rail.collapse={start:pier[0],end:pier[1],gap,water,train:[]};
  const distance=x=>crossings.reduce((d,q)=>min(d,abs(x-q.x)-q.half-abs(Math.tan(q.yaw))*3.5),1e4);
  // A station records both sides of the track. At level crossings the
  // concrete panels follow the road camber with only a narrow flange gap.
  const breaks=new Set([start,...gap,118,166,226]);
  for(const a of tunnels){breaks.add(a.left);breaks.add(a.right);}
  for(const b of branches){
    for(let d=0;d<=b.run;d+=2)breaks.add(b.start+b.dir*d);
    breaks.add(b.end);breaks.add(b.end+2*b.dir);
  }
  for(let x=-368;x<=368;x+=4)breaks.add(x);
  for(const q of crossings)for(let x=Math.floor(q.x-q.half-6);x<=q.x+q.half+6;x++)breaks.add(x);
  const pts=Array.from(breaks).sort((a,b)=>a-b).map(x=>{
    const d=distance(x),t=slope(d/4),raised=x>=start&&x<=226;
    const y=base(x);
    if(fallen(x)){
      const {top,cant}=leaf(x);
      return {x,top,y,width:lip,left:cant,right:cant};
    }
    const height=raised&&x>end?max(.31,crest(x)-y):.31;
    const cant=raised?1-slope(min(x-start,226-x)/13):1;
    const branch=branches.find(q=>(x-q.start)*q.dir>=0&&(x-q.end)*q.dir<=0);
    const width=lip+(branch?branch.offset(x)-tracks[1]:0);
    // All sleepers and rails sit on the same pair of planar shoulders.
    // Sampling the terrain separately under each would bury individual
    // sleepers near the edges of building pads on uneven terrain.
    const grade=u=>(level(x,z(x)+u)-y)*cant*(1-.14*t)/u;
    return {x,top:raised&&x<=end?crest(x):y+.05+t*(height-.05),y,width,left:grade(-lip),right:grade(width)};
  });
  const railHeight=(a,u)=>a.top+u*(u<0?a.left:a.right);
  const point=(a,u,h)=>at(a.x,railHeight(a,u)+h,u);
  function ribbon(a,b,u,h,v,g,color){
    m.quad(point(a,u,h),point(a,v,g),point(b,v,g),point(b,u,h),color);
  }
  const between=(a,b,x,u,h)=>{
    const t=(x-a.x)/(b.x-a.x);
    const y=(1-t)*railHeight(a,u)+t*railHeight(b,u)+h;
    return at(x,y,u);
  };
  // The head and the vertical web share a strip. This keeps the two
  // main tracks and their sidings in the ordinary static geometry pass.
  function rail(a,b,ua,ub,crossing,branch=false){
    const ha=branch?.009:0;
    for(const sign of sides){
      const u=ua+sign*.775,v=ub+sign*.775;
      const railPoint=(t,d,h)=>point(t,(t===a?u:v)+d,h);
      const head=branch?'#816e5d':railHeads[Math.floor((a.x+368)/8)%railHeads.length];
      m.quad(railPoint(a,-.064,ha),railPoint(a,.064,ha),railPoint(b,.064,ha),railPoint(b,-.064,ha),head);
      if(!crossing)m.quad(railPoint(a,0,-.153),railPoint(a,0,ha),railPoint(b,0,ha),railPoint(b,0,-.153),sign>0?iron:steel);
    }
  }
  let tie=0;
  for(let j=1;j<pts.length;j++){
    const a=pts[j-1],b=pts[j],x=(a.x+b.x)*.5,w=b.x-a.x;
    if(missing(x)){
      while(-367.6+tie*.8<b.x)tie++;
      continue;
    }
    const tunnel=tunnels.some(q=>x>q.left&&x<q.right);
    const crossing=distance(x)<.76,deck=inSpan(x)||tunnel;
    const elevated=x>start&&x<226;
    const branch=branches.find(q=>(x-q.start)*q.dir>0&&(x-q.end)*q.dir<2);
    const widening=branch&&(x-branch.end)*branch.dir<0;
    // Both tracks share one ballast shoulder. The turnout widens that same
    // surface progressively so there's no double layer at the switch blades.
    if(!crossing){
      for(const side of sides){
        const width=t=>side<0?-lip:t.width;
        const edge=p=>deck?point(p,deckEdge*side,-.16):[p.x,-.075,z(p.x)+width(p)+.57*side];
        const retaining=elevated&&!deck&&a.top-a.y>1.3&&b.top-b.y>1.3;
        const top=t=>point(t,width(t),-.155);
        m.quad(point(a,0,-.155),top(a),top(b),point(b,0,-.155),j%3===0?'#68615c':'#6d665e');
        m.quad(top(a),top(b),edge(b),edge(a),deck?'#7a7469':retaining?(j%3?'#746f66':'#6c685f'):'#61564b');
        if(retaining){
          const face=(t,f,d)=>{
            const u=width(t)+side*(.57*f+.048);
            return at(t.x+d,railHeight(t,width(t))*(1-f)+level(t.x,z(t.x)+u)*f-.155*(1-f),u);
          };
          m.quad(face(a,0,0),face(a,1,0),face(a,1,.094),face(a,0,.094),'#3d3a34');
          m.quad(face(a,0,0),face(b,0,0),face(b,.08,0),face(a,.08,0),'#878070');
          const t=.44+.02*sin(j);
          m.quad(face(a,t,0),face(b,t,0),face(b,t+.018,0),face(a,t+.018,0),steel);
        }
      }
    }else{
      for(const [u,v] of [[-lip,-2.724],[-2.51,-1.19],[-.97,.97],[1.19,2.51],[2.724,lip]])
        ribbon(a,b,u,-.014,v,-.014,j%2?'#6c675e':'#79756c');
    }
    for(const u of tracks)rail(a,b,u,u,crossing);
    if(widening)rail(a,b,branch.offset(a.x),branch.offset(b.x),false,true);
    // Dual wooden ties at the mainline pitch. The turnout starts with
    // longer shared bearers, then splits into independent short sleepers.
    for(;tie<920&&-367.6+tie*.8<b.x;tie++){
      const s=-367.6+tie*.8;
      if(distance(s)<1.02)continue;
      const r=1.38+.07*sin(tie*4.5);
      const q=(t,u)=>between(a,b,s+t,u,-.112);
      const timber=(l,h)=>m.quad(q(-.145,l),q(-.145,h),q(.145,h),q(.145,l),sleepers[(tie+(l>0?2:0))%sleepers.length]);
      const u=widening?branch.offset(s):tracks[1];
      timber(tracks[0]-r,tracks[0]+r);
      if(u-tracks[1]<2.94)timber(tracks[1]-r,u+r);
      else{timber(tracks[1]-r,tracks[1]+r);timber(u-r,u+r);}
    }
    const height=(a.top+b.top)*.5-base(x);
    if(deck){
      for(const s of sides){
        ribbon(a,b,deckEdge*s,-.16,deckEdge*s,-.67,'#7c776d');
        ribbon(a,b,3.2*s,-.67,3.2*s,-1.03,steel);
      }
      ribbon(a,b,-deckEdge,-.67,deckEdge,-.67,'#706e64');
      if(fallen(x)){
        // Keep the steep, twisted slab clear above and below. Sample
        // narrow runs rather than leaving the former level collision box.
        for(let k=-5;k<=5;k++){
          const u=k*.744;
          const rail=t=>between(a,b,t,u,-.447);
          world.line(...rail(a.x),...rail(x),.365,bridgeName);
          world.line(...rail(x),...rail(b.x),.365,bridgeName);
        }
      }else world.solid(x,height-.59,z(x),2*deckEdge,.89,w*span+.018,bridgeName,yaw);
    }else if(elevated&&height>.57){
      const extra=(a.width+b.width)*.5-lip;
      world.solid(x,height*.5-.135,z(x)+extra*.5,2*lip+extra,height-.16,w*span+.01,'Насыпь',yaw);
    }
  }
  // Returns the actual, linear interpolation used by the mesh. Train
  // wheel contact and bridge details must stay fixed to the railheads.
  function bed(x,u=0){
    let lo=0,hi=pts.length-1;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(pts[mid].x>x)hi=mid;else lo=mid;
    }
    const a=pts[lo],b=pts[hi];
    const t=(x-a.x)/(b.x-a.x);
    return (1-t)*railHeight(a,u)+t*railHeight(b,u);
  }
  collapse.deck=(x,u=0)=>missing(x)?null:bed(x,u);
  const gas=world.pipes?.find(line=>line.trackside&&line.bridge);
  if(gas)hangGas(gas);
  function hangGas(line){
    const {gate,join}=line.bridge,side=-deckEdge-1.04,r=line.radius;
    const point=(x,y,u=side)=>({x,y,z:z(x)+u});
    const edge=x=>point(x,bed(x,-4)-.11);
    // Drop both severed ends outwards, clear of the bent pedestrian
    // railing. A short loose section remains on the rolled slab below.
    const west=line.points.slice(0,join);
    west.push(...[44,54,pier[0],75,gap[0]].map(edge),
              point(82.36,8.06,-5.64),point(83.76,6.52,-6.32),point(84.33,4.52,-6.85));
    const loose=[edge(gap[1]+.22),edge(85.3),edge(90.5),point(92.72,3.54,-5.66)];
    const approach=point(185,9.23,-7);
    const east=[point(90.27,8.36,-6.52),point(92.04,10.64,-5.76),edge(gap[3]),
      ...[106,pier[1],128,138,gate.left,gate.right,pier[2],175].map(edge),
      approach,...line.points.slice(join)];
    line.supports.push({...approach,dx:1/span,dz:tilt/span});
    line.supports.sort((a,b)=>a.x-b.x);
    line.pieces=[west,loose,east];
    line.points=line.pieces.flat();
    // The open road now passes under the side-mounted main. Its two
    // abutment points replace the old free-standing risers and crossbar.
    gate.z=z(gate.x)+side;
    gate.leftTop=edge(gate.left).y;gate.rightTop=edge(gate.right).y;
    gate.top=(gate.leftTop+gate.rightTop)*.5;
    PipeArt.build(m,world,line);
    const hangers=line.bridge.hangers=[];
    function saddle(x){
      // On the crowned approach the pipe follows straight chords
      // between joints. Fit the shoe and retaining strap to those chords.
      const path=x<=gap[0]?west:x>=gap[3]?east:loose;
      const j=path.findIndex(q=>q.x>=x),a=path[j-1],b=path[j];
      const y=a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x),shoe=y-r-.03;
      const wall=!inSpan(x),seat=wall?-lip:-4,outer=side-r-.07;
      const bracket=(a,b,w,col)=>{
        m.beam(...a,...b,w,col);
        world.line(...a,...b,w*.48,'Кронштейн трубы');
      };
      bracket(at(x,shoe,seat),at(x,shoe,outer),.134,steel);
      bracket(at(x,wall?shoe-1.12:bed(x,-3.18)-.95,wall?seat:-3.18),
              at(x,shoe,side-.08),.105,rust);
      const strap=(k,d)=>{
        const angle=(k-1)*PI/4;
        if(k===0||k===6)return at(x+d,shoe,side+(k===0?1:-1)*(r+.025));
        return at(x+d,y+(r+.025)*sin(angle),side+(r+.025)*cos(angle));
      };
      for(let k=0;k<6;k++)m.quad(strap(k,-.092),strap(k,.092),
                                  strap(k+1,.092),strap(k+1,-.092),'#584739');
      hangers.push(point(x,y));
    }
    for(const x of [44,54,63,69.5,75,79.7,85.3,90.5,95,100,106,112,118])saddle(x);
    for(let i=1;i<=10;i++)saddle(pier[1]+(pier[2]-pier[1])*i/10);
    saddle(175);
  }
  const p=(x,h,u)=>at(x,bed(x,u)+h,u);
  const beam=(a,b,w,c)=>m.beam(...a,...b,w,c);
  function girder(a,b,w,c){
    beam(a,b,w,c);
    if(!fallen(a[0])||a[0]>=118)return world.line(...a,...b,w*.48,bridgeName);
    // The girders are straight in world space over both sloping banks.
    // Convert back to the terrain-relative hit grid along each long chord.
    const n=Math.ceil(hypot(a[0]-b[0],a[2]-b[2])/1.75);
    let prev=a;
    for(let i=1;i<=max(1,n);i++){
      const t=i/max(1,n),x=a[0]+t*(b[0]-a[0]),v=a[2]+t*(b[2]-a[2]);
      const y=(1-t)*(level(a[0],a[2])+a[1])+t*(level(b[0],b[2])+b[1]);
      const next=[x,y-level(x,v),v];
      world.line(...prev,...next,w*.48,bridgeName);prev=next;
    }
  }
  for(const b of branches){
    const {start,end,dir}=b;
    const pos=(x,h,u)=>at(x,bed(x,u)+h,u);
    // Check rails and the tapered tongue at the diverging point.
    for(const s of sides){
      const u=tracks[1]+s*.775;
      const link=(x0,x1,u0,u1)=>beam(pos(start+dir*x0,.025,u0),pos(start+dir*x1,.025,u1),.072,steel);
      link(.5,4,u,u+.136);link(4,6,u+.136,u+.207);
      link(7,12,u-.19*s,u-.19*s);
    }
    const stop=pos(end,.89,siding);
    for(const u of [siding-.775,siding+.775]){
      beam(pos(end-1.82*dir,0,u),pos(end,.88,u),.162,iron);
      beam(pos(end,.88,u),pos(end,.01,u),.178,black);
    }
    m.box(...stop,.23,.36,2.63,red);
    for(const k of [-1,0,1])m.box(stop[0],stop[1],stop[2]+k*.82,.246,.364,.26,stripe);
    world.solid(stop[0],stop[1]-.35,stop[2],.54,1.18,2.64,'Тупиковый упор');
    sidings.push({start,end,offset:siding,stop:{x:stop[0],y:stop[1],z:stop[2]}});
  }
  for(const [i,x] of pier.entries()){
    const top=bed(x)-base(x)-.66;
    // Pier caps, bearings and sloped buttresses.
    m.box(x,top-.29,z(x),8.92,.58,2.09,cement,yaw);
    m.box(x,top-.68,z(x),8.49,.22,1.87,'#595651',yaw);
    const baseRing=(u,v,h)=>[[-u,-v],[-u,v],[u,v],[u,-v]].map(([u,v])=>[x+v,h,z(x+v)+u]);
    // Keep the central shaft back from the parallel dirt lane, flaring
    // out only above its traffic envelope to support the wider deck.
    const neck=baseRing(2.92,.88,top-1.7);
    m.prism(baseRing(3.06,1.16,-.6),neck,'#898476');
    m.prism(neck,baseRing(3.91,.76,top-.71),'#857f71');
    // Stagger the joints of the discoloured blockwork on the outer faces.
    for(const s of sides){
      const sq=(h,d,v=0)=>{
        const t=(h+.6)/(top-1.1),u=3.06-.14*t+.014;
        return [x+d,h,z(x+d)+s*(u+v)];
      };
      for(let k=0;k*1.13<top-1.1;k++){
        const a=k*1.13-.6,b=min(a+1.13,top-1.7),d=1.16-.28*k*1.13/(top-1.1);
        const j=(k%3-1)*.52;
        for(const [l,r] of [[-d,j],[j,d]]){
          const c=['#736d63','#8e877d','#817969','#777469','#898477'][(k*7+i+(l===j?2:0))%5];
          m.quad(sq(a,l),sq(a,r),sq(b,r-.022),sq(b,l+.014),c);
        }
        m.quad(sq(b-.049,-d,.014),sq(b-.049,d,.014),sq(b,d,.014),sq(b,-d,.014),'#544f49');
        m.quad(sq(a,j,.014),sq(a,j+.043,.014),sq(b,j+.043,.014),sq(b,j,.014),'#514d47');
      }
    }
    world.solid(x,(top-1.7)*.5,z(x),6.12,top-1.7,2.25,'Опора ж/д моста',yaw);
    world.solid(x,top-.85,z(x),8.92,1.7,2.09,'Опора ж/д моста',yaw);
    if(i===2)break;
    if(i===0)continue;
    const end=pier[i+1],step=(end-x)/10;
    for(const side of sides){
      const u=side*4;
      const upper=j=>p(x+step*j,j===0||j===10?.23:5.86,u);
      const lower=j=>p(x+step*j,-.23,u);
      for(let j=0;j<10;j++){
        const c=j%4?'#585f5a':rust;
        girder(lower(j),lower(j+1),.43,c);
        girder(upper(j),upper(j+1),.31,c);
        if(j>0)girder(lower(j),upper(j),.193,'#4e5652');
        if(j>0&&j<9)girder(j%2?lower(j):upper(j),j%2?upper(j+1):lower(j+1),.22,'#666e67');
        if(j>0&&side===1){
          girder(upper(j),p(x+step*j,5.86,-u),.19,c);
          if(j<9)beam(upper(j),p(x+step*(j+1),5.86,-u),.115,'#494c4a');
        }
        // Unpainted flange catches glancing light.
        const flange=(n,h)=>p(x+n*step,h,u+.225*side);
        m.quad(flange(j,-.41),flange(j+1,-.41),flange(j+1,-.32),flange(j,-.32),'#83735f');
      }
    }
  }
  brokenTruss();
  function brokenTruss(){
    const tip=(x,y,u)=>at(x,water+y,u);
    const bend=(v,w,c,hit=true)=>{
      for(let j=1;j<v.length;j++)(hit?girder:beam)(v[j-1],v[j],w,j===v.length-1?c:steel);
    };
    for(const s of sides){
      const u=4*s;
      const panel=(x,h,d=0)=>p(x,h,u+s*d);
      const west=[64,69.5,75,80.6],east=[94,100,106,112,118];
      const foot=x=>panel(x,-.29);
      for(const row of [west,east]){
        const left=row===west,last=row.length-1;
        const top=j=>panel(row[j],j===(left?0:last)?.21:6.16);
        const bottom=j=>foot(row[j]);
        for(let j=0;j<last;j++){
          const a=row[j],b=row[j+1];
          girder(bottom(j),bottom(j+1),.47,j===1?'#4c5150':'#585752');
          m.quad(panel(a,-.415,.247),panel(b,-.415,.247),panel(b,-.324,.247),panel(a,-.324,.247),'#827760');
          girder(top(j),top(j+1),.385,j%2?'#60665c':steel);
          if(left?j===0:j===last-1)continue;
          const i=j+(left?0:1);
          girder(top(i),bottom(i),.215,steel);
          girder(j%2?top(j):bottom(j),j%2?bottom(j+1):top(j+1),.265,j===1?iron:'#676b64');
          if(s===1){
            girder(top(i),p(row[i],6.16,-u),.23,steel);
            beam(top(j),p(b,6.16,-u),.135,'#474e4c');
          }
        }
        const start=left?0:1,end=left?last:last-1;
        const k=left?last:0;
        if(left?s===1:s<0)girder(top(k),bottom(k),.245,steel);
        else bend([top(k),panel(row[k],3.7,.34),panel(row[k],2.42,1.26)],.2,rust);
        if(s===1)girder(top(k),p(row[k],6.16,-u),.227,steel);
        // Jagged gussets and flanges remain attached at each panel point.
        for(let i=0;i<row.length;i++){
          const x=row[i];
          for(const h of (i===start&&left||i===end&&!left?[-.16]:[-.16,6.14])){
            const e=h<0?1:-1;
            m.quad(panel(x-.43,h-.19*e,.25),panel(x+.42,h-.19*e,.25),
                   panel(x+.24,h+.42*e,.25),panel(x-.29,h+.42*e,.25),i%2?steel:rust);
          }
        }
      }
      bend([panel(80.6,6.16),at(s>0?84.2:83,15.46+.28*s,u+.14),at(s>0?85.9:84.55,15.83+.31*s,u+.29)],.334,'#5d655b');
      bend([panel(94,6.16),at(91.4,17.41-.56*s,u+.18),at(s>0?89.39:87.97,16.98-.5*s,u-.32)],.352,'#676b60');
      bend([foot(80.6),at(83.1,8.48+.26*s,u-.21),at(s>0?85.5:84.34,6.84+.24*s,u-.65)],.33,rust);
      bend([foot(94),at(92.28,10.24-.48*s,u+.27),at(s>0?90.6:89.54,8.88-.64*s,u+.51)],.32,steel);
      bend([panel(80.6,5.64),at(82.54,13.43+.4*s,u+.45),at(83.9,12.82+.31*s,u+.85)],.199,iron);
      if(s>0)girder(panel(94,4.62,.28),at(92.86,11.06,5.2),.198,rust);
      // One panel of the lost span has rolled onto its side in the water.
      const crumple=tip(90.8,s<0?4.71:1.75,u+s*2.35);
      girder(foot(81.4),foot(92.9),.43,steel);
      girder(foot(92.9),crumple,.25,iron);
      bend([crumple,tip(87,s<0?3.9:.94,u+s*1.95),tip(82.3,-.48,u+s*1.47)],.32,steel);
      girder(foot(86.7),crumple,.21,rust);
      // Torn handrails with the cantilevered ends hanging down.
      for(const [a,b] of [[64,80.6],[94,118]]){
        let last;
        for(let j=0,n=Math.round((b-a)/2.1);j<=n;j++){
          const x=a+(b-a)*j/n;
          const h=panel(x,.86,.27);
          beam(panel(x,-.27,.23),h,.069,steel);
          if(j)beam(last,h,.063,iron);
          last=h;
        }
      }
      let last=panel(80.6,.86,.27);
      for(let j=1;j<=9;j++){
        const t=j/9,v=at(80.6+2.25*t,9.92+s*.26-4.81*t*t,u+s*(.27+.54*t));
        beam(last,v,.052,iron);last=v;
      }
    }
    // Railheads no longer meet. Webs and a few tilted ties are visible
    // through the gap from below, with no old flat hitbox across it.
    for(const u of [-2.625,-1.075,1.075,2.625]){
      bend([p(80.6,0,u),at(82.83,8.97+.1*u,u+.17),at(85.88+.48*u,8.27+.32*u,u+.48)],.122,iron);
      bend([p(94,0,u),at(91.31,10.24-.17*u,u+.1),at(88.31+.37*u,8.31-.33*u,u-.15)],.122,steel);
      beam(p(92.9,0,u),tip(93.7+.3*u,2.09-.44*u,u+.25),.112,rust);
    }
    for(const u of tracks){
      girder(at(81.27,8.73+.07*u,u-1.43),at(81.44,8.84+.07*u,u+1.41),.215,sleepers[1]);
      girder(at(92.81,10.55-.14*u,u-1.43),at(92.81,10.13-.14*u,u+1.41),.24,sleepers[3]);
    }
    // A few detached sleepers from the submerged section.
    for(let i=0;i<9;i++){
      const x=79+1.6*i+.48*sin(6.7*i),u=6.7+2.99*sin(7.5*i);
      const point=(t,w)=>tip(x+t*cos(i*4.8)-w*sin(i*4.8),.027+.013*sin(t*i),u+t*sin(i*4.8)+w*cos(i*4.8));
      const d=i%3?.92:.52;
      m.quad(point(-d,-.115),point(-d,.115),point(d,.115),point(d,-.115),sleepers[i%5]);
    }
  }
  // The concrete box ends close off the fill. Each opening extends
  // beyond both shoulders, including the skew of the road underneath.
  for(const q of tunnels){
    const l=q.left,r=q.right;
    q.clearance=bed(q.x)-1.04-level(q.x,q.z);
    const side=(x,u,d)=>p(x,-d,u);
    for(const s of sides){
      const x=s>0?r:l,u=4.09*s;
      const front=(v,h)=>[x-.04*s,h,z(x)+v];
      const top=(v,d)=>side(x-.04*s,v,d);
      m.quad(front(-4.08,-.14),front(4.08,-.14),top(4.08,.61),top(-4.08,.61),'#726e63');
      // Diagonal wing walls lead into the dark concrete abutments.
      for(const k of sides){
        const f=(t,h)=>[x+s*(t-.055),h,z(x)+k*(4+1.05*t)];
        const a=f(0,-.17),b=f(1.43,-.17),c=f(1.43,2.52),d=top(k*4,.62);
        // Long, tapering returns down the open side of the cut.
        // On the other side the gap contains pipe risers, so stop short.
        if(k>0){
          const xx=x+s*1.65+Math.tan(q.yaw)*6,zz=z(xx)+11.57;
          const e=[xx,.77,zz],g=[xx,-.25,zz];
          m.quad(b,c,e,g,'#777366');
          beam(c,e,.13,cement);
          const angle=Math.atan2(xx-c[0],zz-c[2]),length=hypot(xx-c[0],zz-c[2]);
          for(const j of [.125,.375,.625,.875]){
            const h=c[1]+(e[1]-c[1])*j;
            world.solid(c[0]+(xx-c[0])*j,h*.5,c[2]+(zz-c[2])*j,
                        .16,h,length*.25,'Откос насыпи',angle);
          }
        }
        // Separate the vertical joint and exposed precast edge from the
        // darker wall. Paired strips avoid full-width support meshes.
        const panel=(h,v,offset=.11)=>[x-s*offset,h,k*(4+v)+z(x)];
        m.quad(panel(.22,-.24,.085),panel(.22,-.02,.085),panel(3.2,-.02,.085),panel(3.2,-.24,.085),'#978f7e');
        for(const y of [.5,1.31,2.12])m.quad(panel(y,-.25),panel(y+.09,-.02),panel(y+.44,-.02),panel(y+.35,-.25),black);
        m.quad(a,b,c,d,'#69645b');
        beam(c,d,.126,cement);
        world.line(...a,...c,.57,'Откос насыпи');
      }
      const rim=(v,d)=>side(v,u,d);
      m.quad(rim(l,.16),rim(r,.16),rim(r,1.02),rim(l,1.02),'#79756d');
      beam(rim(l,.13),rim(r,.13),.128,'#9b9686');
      const joint=(v,d)=>side(v,u+.037*s,d);
      for(let j=1;j<=6;j++){
        const X=l+(r-l)*j/7;
        m.quad(joint(X,.13),joint(X,.92),joint(X+.055,.92),joint(X+.055,.13),'#4d4a47');
      }
    }
  }
  for(const q of closed){
    // Bake a strip of grass over the former road and make the breaks
    // permanent with low battered blocks at the ends of the asphalt.
    const pos=(d,u,h)=>{
      const p={};Race.streets[q.id].sample(p,q.s+d);
      return [p.x+u*cos(p.yaw),h,p.z-u*sin(p.yaw)];
    };
    q.ends=[];
    for(const sign of sides){
      const d=sign*(sign<0?13.25:10.25),p={};
      Race.streets[q.id].sample(p,q.s+d);q.ends.push(p);
      const n=7;
      for(let i=0;i<n;i++){
        const a=d*i/n,b=d*(i+1)/n;
        if(m.surface)m.surface.quad(pos(a,-4.43,.044),pos(a,4.43,.044),pos(b,4.43,.044),pos(b,-4.43,.044),'#756750');
      }
      for(let i=-1;i<=1;i++){
        const base=pos(d+i*.23,i*2.15,.42),angle=p.yaw+.084*sin(4*i+sign);
        m.box(...base,2.02,.92,.78,i?'#77766d':'#898677',angle);
        world.solid(...base,2.02,.92,.78,'Бетонный блок',angle);
        const point=(u,y,v)=>[base[0]+u*cos(angle)+v*sin(angle),y,base[2]-u*sin(angle)+v*cos(angle)];
        for(const k of sides){
          const stripe=(u,h)=>point(u,h,sign*.398);
          m.quad(stripe(k*.56,.64),stripe(k*.13,.64),stripe(k*.13,.76),stripe(k*.56,.76),'#a19677');
        }
      }
      for(let i=0;i<16;i++){
        const t=d-sign*(.6+(i*1.225)%4.24),u=3.5*sin(6.983*i+sign);
        const h=.31+.44*cos(i*7.33)**2,r=.57+.55*sin(i*3.69)**2;
        m.material=i%2?60:90;
        m.quad(pos(t,-r+u,-.08),pos(t,r+u,-.08),pos(t,r+u,h),pos(t,-r+u,h),'#756a43');
        m.quad(pos(t-r,u,-.08),pos(t+r,u,-.08),pos(t+r,u,h),pos(t-r,u,h),'#5f643b');
      }
      m.material=0;
    }
  }
  // Boarded crossings with crossbucks at each approach. The two signal
  // pairs are set back beyond the road shoulder to leave it passable.
  for(const a of crossings){
    const c=cos(a.yaw),s=sin(a.yaw);
    a.signals=[];
    for(const side of sides){
      const gap=(4.86+Math.sign(c)*(a.w*.5+2.35)*(s+tilt*c))/abs(c-tilt*s);
      const x=a.x+side*(gap*s+c*(a.w*.5+2.35)),v=a.z+side*(gap*c-s*(a.w*.5+2.35));
      if(Race.clearance(x,v)<1.15||!Utilities.clear(x,v,.36)||abs(v-z(x))<2.1)continue;
      const q=(t,h,r=0)=>[x+c*t+s*r,h,v-s*t+c*r];
      const light=a.id===0;
      const high=light?3.62:2.86;
      m.box(x,high*.5,v,.135,high,.135,'#928c7e',a.yaw);
      m.box(x,.46,v,.215,.92,.215,black,a.yaw);
      world.line(x,0,v,x,high+.11,v,.14,'Ж/д переезд');
      for(const d of sides){
        beam(q(-.79,high-d*.41,d*.083),q(.79,high+d*.41,d*.083),.146,stripe);
        for(const k of sides)beam(q(k*.53,high+k*d*.277,d*.083),q(k*.82,high+k*d*.43,d*.083),.156,red);
      }
      if(light){
        m.box(...q(0,2.53),1.25,.17,.14,steel,a.yaw);
        for(const d of sides){
          const lamp=(r,t)=>q(.435*d+cos(t)*r,2.53+sin(t)*r,side*(r>.2?.105:.144));
          for(let k=0;k<8;k++)for(const r of [.313,.159])m.tri(lamp(r,k*PI*.25),lamp(r,(k+1)*PI*.25),
            q(.435*d,2.53,side*(r>.2?.105:.144)),r>.2?black:'#302a29');
          world.line(...q(.435*d,2.53),...q(.435*d,2.68),.28,'Ж/д переезд');
        }
      }
      a.signals.push({x,z:v,light,lit:false});
    }
  }
  // Short, stationary groups and solitary stock. Clear all crossings
  // and keep both couplings on the same axis, including on the bridge.
  function unit(x,kind,direction=1,burnt=false,fire=false,offset=tracks[0],skew){
    const length=kind==='diesel'?14:12,half=length/2;
    const a={x,z:z(x)+offset,offset,y:bed(x,offset)-level(x,z(x)+offset),yaw:direction===1?yaw:yaw-PI,kind,length,burnt,fire};
    stock.push(a);
    const L=half-2.03,Y=(bed(x+L,offset)+bed(x-L,offset))*.5,grade=(bed(x+L,offset)-bed(x-L,offset))*.5/L;
    // Rigid bodies, pitched to touch both bogies. The burnt car lists
    // slightly, with a kink in its frame and a broken open roof.
    // On the fallen span a rigid local basis turns every part of each
    // vehicle, including its wheelsets. Both the transverse cant and the
    // independent slip of the derailed front end affect the body.
    const q=skew?derail(a,direction,skew):(t,h,u=0)=>{
      const v=x+t*direction;
      return at(v,Y+grade*t*direction+h+(burnt?.052*u:0),u*direction+offset);
    };
    const part=(t,h,u,l,b,w,color)=>{
      const face=dy=>[q(t-l*.5,h+dy,u-w*.5),q(t-l*.5,h+dy,u+w*.5),q(t+l*.5,h+dy,u+w*.5),q(t+l*.5,h+dy,u-w*.5)];
      m.prism(face(-b*.5),face(b*.5),color);
    };
    const side=(u,t,y,l,h,c)=>m.quad(q(t-l/2,y-h/2,u),q(t+l/2,y-h/2,u),q(t+l/2,y+h/2,u),q(t-l/2,y+h/2,u),c);
    const end=(t,u,y,w,h,c)=>m.quad(q(t,y-h/2,u-w/2),q(t,y-h/2,u+w/2),q(t,y+h/2,u+w/2),q(t,y+h/2,u-w/2),c);
    const rod=(a,b,w,c)=>beam(q(...a),q(...b),w,c);
    const soot='#3c3431',olive='#555e50',ochre='#a38c60',window='#27333a';
    const color=burnt?soot:kind==='diesel'?(direction>0?olive:'#4e5e62'):kind==='van'?'#754f40':'#56625c';
    const name=kind==='diesel'?'Тепловоз':'Вагон';
    part(0,1.07,0,length,.35,2.91,steel);
    part(0,.71,0,length+.87,.28,.46,'#312b2a');
    for(const t of [-L,L]){
      part(t,.628,0,3.19,.467,1.56,black);
      for(const s of sides){
        side(s*.98,t,.58,2.48,.21,'#544e42');
        for(const v of [-.97,.97]){
          // The suspension follows the local cant independently of the
          // rigid body, including beneath a tilted and damaged wagon.
          const X=x+(t+v)*direction,U=s*direction,H=bed(X,offset+.809*U)+.469;
          const rim=(angle,r)=>skew?q(t+v+r*cos(angle),.469+r*sin(angle),s*(r>.35?.809:1.04)):
            at(X+r*cos(angle),H+r*sin(angle),offset+U*(r>.35?.809:1.04));
          for(let j=0;j<8;j++){
            const l=j*PI/4,r=l+PI/4;
            m.tri(rim(l,.469),rim(r,.469),skew?q(t+v,.469,s*.809):at(X,H,offset+U*.809),'#242121');
            if(j%2===0)m.tri(rim(l,.215),rim(r+PI/4,.215),skew?q(t+v,.469,s*1.04):at(X,H,offset+U*1.04),'#776758');
          }
        }
      }
    }
    let roof=4;
    if(kind==='diesel'){
      // Long hood with vent banks, a raised cab and a front platform.
      const trim=burnt?'#655847':ochre;
      part(-1.36,2.32,0,10.18,2.13,2.35,color);
      part(4.09,2.67,0,3.14,2.83,2.86,color);
      part(4.09,4.12,0,3.47,.21,3.08,burnt?black:'#817d71');
      part(-3.64,3.5,0,4.98,.23,2.03,steel);
      part(.23,3.64,0,.58,.7,.72,black);
      part(0,.6,0,3.57,.79,1.71,'#383637');
      if(skew){
        // Worn fan shrouds on the slumped locomotive catch the light
        // from above, even when the lower steps are below the water.
        for(const t of [-5.01,-3.48,-1.96]){
          const rim=(j,r,y)=>q(t+cos(j*PI/6)*r,y,sin(j*PI/6)*r);
          for(let j=0;j<12;j++){
            m.quad(rim(j,.699,3.625),rim(j+1,.699,3.625),rim(j+1,.642,3.711),rim(j,.642,3.711),steel);
            m.tri(rim(j,.642,3.71),rim(j+1,.642,3.71),q(t,3.696,0),j%2?'#383938':black);
            if(j%2)m.tri(rim(j,.599,3.722),rim(j+1,.596,3.722),q(t,3.72,0),'#585550');
          }
          for(let j=0;j<6;j++)rod([t+.64*cos(j*PI/6),3.756,.64*sin(j*PI/6)],
            [t-.64*cos(j*PI/6),3.756,-.64*sin(j*PI/6)],.035,steel);
        }
        for(const u of [-1.12,-.66,-.2,.26,.72,1.18])
          rod([2.57,4.237,u],[5.53,4.237,u],.044,'#665f53');
      }
      const lamp=(t,h,u,r)=>{
        const disk=(a,b)=>q(t+b*.036,h+r*cos(a)*(1-b*.34),u+r*sin(a)*(1-b*.34));
        for(let i=0;i<8;i++)for(const b of [0,1])
          m.tri(disk(i*PI/4,b),disk((i+1)*PI/4,b),q(t+b*.036,h,u),b&&!burnt?'#b7aa8a':black);
      };
      part(5.42,4.22,0,.58,.38,.51,steel);
      lamp(5.74,4.24,0,.181);
      for(const s of sides){
        side(s*1.187,-2.0,1.87,8.94,.257,trim);
        side(s*1.452,4.09,1.87,3.11,.257,trim);
        side(s*1.45,3.26,3.32,1.06,.87,window);
        side(s*1.45,4.77,3.32,1.44,.87,burnt?'#1e1b19':'#3b4b50');
        side(s*1.192,-4.23,2.77,3.88,.89,'#292d2b');
        for(let i=0;i<4;i++)side(s*1.202,-4.23,2.43+i*.211,3.84,.062,'#7c8073');
        for(let i=0;i<8;i++)side(s*1.192,-1.85+i*.49,2.74,.092,1.11,'#49493e');
        rod([-6.87,2.03,s*1.42],[2.46,2.03,s*1.42],.058,'#8c8475');
        for(let i=0;i<5;i++)rod([-6.86+i*2.22,1.23,s*1.42],[-6.86+i*2.22,2.05,s*1.42],.057,steel);
        end(5.685,s*.68,3.32,1.19,.9,window);
        end(5.706,s*.68,3.68,1.19,.102,'#6c7370');
        end(5.718,s*.68,2.84,1.245,.057,burnt?soot:'#8a8377');
        rod([5.74,2.91,s*.36],[5.74,3.42,s*.8],.038,steel);
        rod([6.76,1.24,s*1.3],[6.76,2.21,s*1.3],.086,steel);
        rod([6.76,2.18,s*1.3],[6.76,2.18,s*.47],.081,burnt?soot:stripe);
        rod([6.76,2.18,s*.47],[6.76,1.24,s*.47],.067,steel);
        part(6.76,1.6,s*.91,.22,.38,.42,color);
        lamp(6.89,1.6,s*.91,.174);
        end(s*7.008,0,1.064,2.91,.29,burnt?soot:red);
        for(let j=0;j<3;j++){
          const v=s*(.22+.42*j);
          m.quad(q(7.03,.928,v),q(7.03,1.204,v+.18*s),q(7.03,1.204,v+.35*s),q(7.03,.928,v+.17*s),burnt?black:stripe);
        }
        part(6.78,.81,s*1.28,.44,.69,.077,steel);
        for(const y of [.57,.91])part(6.63,y,s*1.341,.64,.072,.258,'#81807a');
      }
      end(5.692,0,2.29,2.83,.22,trim);
      end(-6.465,0,2.62,1.88,.91,black);
      part(5.98,1.51,0,.7,.49,2.1,color);
      roof=4.23;
    }else if(kind==='tank'){
      const paint=burnt?['#403a37','#413635','#593f33']:['#978e7a','#8e897e','#847d6b'];
      const ring=(t,r,j)=>q(t,2.58+cos(j*PI/6)*r,sin(j*PI/6)*r);
      for(let j=0;j<12;j++){
        m.quad(ring(-5.1,1.37,j),ring(5.1,1.37,j),ring(5.1,1.37,j+1),ring(-5.1,1.37,j+1),paint[j%3]);
        for(const s of sides){
          m.tri(ring(s*5.1,1.37,j),ring(s*5.1,1.37,j+1),q(s*5.53,2.58),paint[0]);
          const t=s*3.35;
          m.quad(ring(t-.132,1.404,j),ring(t+.132,1.404,j),ring(t+.132,1.404,j+1),ring(t-.132,1.404,j+1),steel);
        }
      }
      part(0,4,0,.94,.33,.94,steel);
      for(const t of [-.41,.41])rod([t,1.2,1.46],[t,4.24,1.46],.076,iron);
      for(let j=0;j<8;j++)rod([-.41,1.34+.384*j,1.46],[.41,1.34+.384*j,1.46],.06,black);
      roof=4.17;
    }else{
      const closed=kind==='van';
      roof=closed?4.05:3.37;
      for(const s of sides){
        end(5.87*s,0,(1.23+roof)/2,2.89,roof-1.23,color);
        for(let i=0;i<12;i++){
          const t=-5.87+i*.98;
          const h=burnt?roof-.12-max(0,1-abs(t)*.24)*(1.08+.91*sin(i*7.59)):roof;
          const g=burnt?roof-.12-max(0,1-abs(t+.98)*.24)*(1.08+.91*sin((i+1)*7.59)):roof;
          const u=1.437*s;
          m.quad(q(t,1.21,u),q(t+.988,1.21,u),q(t+.988,g,u+(roof-g)*.22*s),q(t,h,u+(roof-h)*.22*s),burnt?(i%3?soot:rust):color);
          m.quad(q(t,1.19,u+s*.076),q(t+.089,1.19,u+s*.076),q(t+.089,h,u+s*(.076+(roof-h)*.22)),q(t,h,u+s*(.076+(roof-h)*.22)),burnt?black:'#777262');
        }
        if(!burnt){
          side(s*1.472,-3.95,2.44,1.24,.15,'#928a79');
          side(s*1.472,-3.92,2.21,1.25,.067,'#928a79');
          side(s*1.463,0,roof-.097,11.8,.165,'#635d50');
        }
        if(closed){
          side(s*1.55,0,2.56,2.91,2.54,'#613c31');
          for(let j=-3;j<=3;j++)side(s*1.561,j*.43,2.56,.092,2.39,'#815f4c');
        }
      }
      if(closed){
        for(const s of sides){
          m.quad(q(-5.97,roof,s*1.52),q(5.97,roof,s*1.52),q(5.97,roof+.24),q(-5.97,roof+.24),skew?'#825a48':'#77736e');
          if(skew)for(let k=-8;k<=8;k++){
            const t=k*.708;
            m.quad(q(t,roof+.018,1.52*s),q(t+.062,roof+.018,1.52*s),q(t+.062,roof+.258),q(t,roof+.258),k%3?'#583f34':'#97694c');
          }
        }
        roof+=.24;
      }else for(let j=0;j<8;j++){
        const v=-4.89+1.4*j;
        m.rock(...q(v,burnt?1.62:2.45,.22*sin(j*6.79)),1.31,burnt?.83:1.14,1.23,j%3?black:steel,5,j);
      }
    }
    if(skew){
      // Long runs are split where the local terrain datum changes.
      const hull=(l,r,h,u,w)=>{
        const n=Math.ceil((r-l)/2.25),d=(r-l)/n;
        for(let i=0;i<n;i++)world.line(...q(l+d*i,h,u),...q(l+d*(i+1),h,u),w,name);
      };
      for(const u of [-1,0,1])hull(-half+.34,half-.34,.77,u,.44);
      if(kind==='diesel'){
        hull(-5.47,2.69,2.31,0,1.11);
        hull(3.47,4.68,2.73,0,1.39);
        for(const u of [-.69,.69])hull(2.84,5.02,3.58,u,.64);
      }else if(kind==='tank'){
        hull(-4.4,4.4,2.58,0,1.355);
        hull(-4.88,4.88,2.58,0,.54);
      }else for(const u of [-.75,.75])for(const h of [1.71,2.7])hull(-5.34,5.34,h,u,.682);
    }else for(let j=0;j<4;j++){
      const t=length*((j+.5)/4-.5),h=burnt&&kind==='open'&&abs(t)<3?2.45:roof;
      world.solid(...q(t,(h+.15)*.5),2.86,h-.15,length/4,name,yaw);
    }
    if(fire)world.fire(...q(.82,kind==='open'?1.93:3.31,.25),.91);
  }
  unit(-283.6,'van');unit(-270.9,'tank');unit(-258.2,'open');unit(-244.5,'diesel');
  unit(-163,'open',-1,true,true,tracks[1]);
  function derail(a,dir,[shift,drift,roll,dip=0]){
    const {x}=a,u=a.offset+shift;
    const grade=(bed(x+1,u)-bed(x-1,u))*.5+dip,cant=leaf(x).cant;
    const unit=v=>{const n=hypot(...v);return v.map(k=>k/n);};
    const T=unit([1,grade+drift*cant,tilt+drift]);
    const N=unit([tilt*cant-grade,1,-cant]);
    const L=[T[1]*N[2]-T[2]*N[1],T[2]*N[0]-T[0]*N[2],T[0]*N[1]-T[1]*N[0]];
    const s=sin(roll),c=cos(roll);
    const Y=bed(x,u),raise=abs(s)*.809-3.94*dip;
    const project=(t,h,w=0)=>{
      const v=dir*w*c-h*s,f=dir*w*s+h*c+raise;
      const move=i=>dir*T[i]*t+L[i]*v+N[i]*f;
      const X=x+move(0),Z=z(x)+u+move(2);
      return [X,Y+move(1)-level(X,Z),Z];
    };
    const [X,H,Z]=project(0,0);
    Object.assign(a,{x:X,y:H,z:Z,yaw:Math.atan2(T[0]*dir,T[2]*dir),pitch:Math.asin(T[1]*dir),
      roll:Math.asin((L[1]*c+N[1]*s)*dir),derailed:true});
    collapse.train.push(a);
    return project;
  }
  unit(87.08,'van',1,false,false,tracks[1],[-.61,-.098,-.223]);
  unit(97.24,'open',1,false,false,tracks[1],[.22,-.047,-.077,.238]);
  unit(111.14,'diesel',-1,false,false,tracks[1],[.02,-.004,-.012]);
  unit(68.64,'tank',1,false,false,tracks[1]);
  const eye=[83,13,-184],look=[89,9,-216];
  collapse.view={pos:{x:eye[0],y:eye[1]-level(eye[0],eye[2]),z:eye[2]},
    yaw:Math.atan2(look[0]-eye[0],look[2]-eye[2]),
    pitch:Math.atan2(look[1]-eye[1],hypot(look[0]-eye[0],look[2]-eye[2]))};
  unit(241,'open',1,true,true);unit(253.7,'van');
  unit(342.5,'diesel',1,true,false,siding);
}
G.Rail={plan,build,clear,crosses,approach,sculpt};
})(window);
