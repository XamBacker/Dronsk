// Divide the street network by driven length. A long block keeps a single
// character even across several small curve segments or adjoining gardens.
(function(G){
'use strict';
const {sin,cos,hypot,PI,min,max,abs}=Math;
const place=(a,u,v=0)=>({x:a.x+u*cos(a.yaw)+v*sin(a.yaw),z:a.z-u*sin(a.yaw)+v*cos(a.yaw)});
function plan(map,rand){
  const sections=[],lengths=[0,0,0],blocks=[];
  for(const [road,r] of Race.streets.entries()){
    const n=max(1,Math.round(r.length/53)),span=r.length/n;
    for(let i=0;i<n;i++){
      const left=i*span;
      const weight=side=>{
        let score=.24*rand();
        for(let j=0;j<7;j++){
          const a={};r.sample(a,left+(j+.5)*span/7);
          const q=place(a,side*(r.width*.5+3));
          if(Terrain.cut(q.x,q.z)<-.4||map.hit({...q,y:1.28}))score+=.16;
          for(const d of [5,10,15]){
            const p=place(a,side*(r.width*.5+d));
            if(map.hit({...p,y:1.12})){score+=.135;break;}
          }
        }
        return score;
      };
      const a=weight(-1),b=weight(1);
      const slot={road,left,span,side:a>b?-1:1,rank:a+b+min(a,b)*.72};
      sections.push(slot);blocks.push(slot);
    }
  }
  // Restrict both the main network and the side streets to the same mix.
  for(const main of [true,false]){
    const all=blocks.filter(a=>(a.road<Race.routes.length)===main).sort((a,b)=>a.rank-b.rank);
    const total=all.reduce((sum,a)=>sum+a.span,0);
    let at=0;
    for(const a of all){
      const midpoint=(at+.5*a.span)/total;
      a.walls=midpoint<.20?0:midpoint<.70?1:2;
      lengths[a.walls]+=a.span;at+=a.span;
    }
  }
  return {sections,lengths,bushes:0,tall:0,sheds:[],fences:[]};
}
// Small spatial bins make clearances independent of the total road count.
function exclusion(map){
  const grid=new Map();
  const key=(x,z)=>Math.floor(x/16)*1000+Math.floor(z/16);
  function reserve(a,r){
    const x2=a.x+a.dx*a.length,z2=a.z+a.dz*a.length;
    const edge=r+5;
    for(let i=Math.floor((min(a.x,x2)-edge)/16);i<=Math.floor((max(a.x,x2)+edge)/16);i++)
      for(let j=Math.floor((min(a.z,z2)-edge)/16);j<=Math.floor((max(a.z,z2)+edge)/16);j++){
        const k=i*1000+j;
        if(!grid.has(k))grid.set(k,[]);
        grid.get(k).push({a,r});
      }
  }
  for(const a of Race.segments)reserve(a,a.width*.5+.27);
  for(const r of map.plant.routes)for(const a of r.segments)reserve(a,4);
  for(const a of map.courts.hangars){
    const dx=sin(a.yaw),dz=cos(a.yaw);
    reserve({x:a.x-dx*a.d/2,z:a.z-dz*a.d/2,dx,dz,length:a.d},a.w/2+.5);
  }
  for(const p of map.yards)reserve({x:p.x,z:p.z,dx:sin(p.yaw),dz:cos(p.yaw),length:17},1.6);
  for(const p of map.courts.walks||[])reserve(p,p.width);
  for(const p of map.lots){
    if(p.kind!=='cottage')continue;
    const dx=-sin(p.yaw),dz=-cos(p.yaw);
    reserve({x:p.x+dx*p.d/2,z:p.z+dz*p.d/2,dx,dz,length:p.front},1.86);
  }
  return (p,rad)=>{
    if(G.Rail&&!Rail.clear(p.x,p.z,rad))return true;
    if(G.Outskirts&&Outskirts.atEntry(p.x,p.z,rad))return true;
    for(const {a,r} of grid.get(key(p.x,p.z))||[]){
      const x=p.x-a.x,z=p.z-a.z,u=Race.clamp(x*a.dx+z*a.dz,0,a.length);
      if((x-a.dx*u)**2+(z-a.dz*u)**2<(rad+r)**2)return true;
    }
    return false;
  };
}
function build(m,map){
  let seed=594347;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const range=(a,b)=>a+(b-a)*rand();
  const stats=map.verges=plan(map,rand),reserved=exclusion(map);
  const cottages=map.lots.filter((a,i)=>a.kind==='cottage'&&!Plant.ids.includes(i)&&!Panels.ids.includes(i));
  const service=Backlots.lanes();
  const clear=(q,r)=>!reserved(q,r)&&Utilities.clear(q.x,q.z,r)&&Terrain.cut(q.x,q.z)>-.08&&
      !service.some(a=>Drivers.nearRoute(a,q,r+2.7));
  function unoccupied(a,w,d){
    const nx=Math.ceil(w/.6),nz=Math.ceil(d/.65);
    const h=Terrain.level(a.x,a.z);
    for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
      const q=place(a,w*(i/nx-.5),d*(j/nz-.5));
      if(Lake.depth(q.x,q.z)>0||Lake.onDam(q.x,q.z,.65)||abs(Terrain.level(q.x,q.z)-h)>.58||reserved(q,.41)||Terrain.cut(q.x,q.z)<-.06||
        map.hit({...q,y:.55})||map.hit({...q,y:1.67})||map.hit({...q,y:2.55}))return false;
    }
    return true;
  }
  function shed(q,id){
    const w=range(3.88,5.25),d=range(3.06,3.8),r=hypot(w,d)*.5;
    if(!clear(q,r+.24)||!unoccupied(q,w+.48,d+.47))return false;
    // Keep the entire saved launch corridor unobstructed.
    if(map.yards.some(y=>!Wrecks.clearExit(y,q)))return false;
    Frontage.shed(m,map,q.x,q.z,q.yaw,w,d,id);
    m.surface.flat(q.x,.016,q.z,w+.65,d+.51,'#493f33',q.yaw);
    stats.sheds.push({...q,w,d});
    return true;
  }
  // Give individual homesteads either a roadside shed or a short extension
  // of their perimeter. A clear gate always takes precedence.
  const occupied=new Set();
  for(const b of stats.sections){
    if(!b.walls)continue;
    const street=Race.streets[b.road],edge=street.width*.5;
    for(const side of b.walls===2?[-1,1]:[b.side]){
      const nearest=(a,limit)=>{
        let d=limit*limit,home;
        for(const h of cottages){
          const dx=h.x-a.x,dz=h.z-a.z,t=dx*dx+dz*dz;
          if(t<d&&side*(dx*cos(a.yaw)-dz*sin(a.yaw))>4){home=h;d=t;}
        }
        return home;
      };
      let previous=0;
      for(let t=b.left+3;t<b.left+b.span-2.8;t+=5.82){
        const a={};street.sample(a,t);
        const home=nearest(a,31);
        if(!home)continue;
        const yaw=a.yaw-side*PI/2;
        if(!occupied.has(home)&&rand()<.55){
          const q={...place(a,side*(edge+range(5.2,8.35))),yaw:yaw+range(-.10,.10)};
          if(shed(q,seed))occupied.add(home);
        }
        if(rand()<(previous ? .12 : .29))continue;
        const q={...place(a,side*(edge+3.16)),yaw},width=5.81;
        if(!clear(q,.48)||!unoccupied(q,width,.27)||
            service.some(r=>Drivers.nearRoute(r,q,width*.5+2.61))||
            map.yards.some(y=>!Wrecks.clearExit(y,q)))continue;
        Frontage.fence(m,map,q.x,q.z,yaw,width,seed);
        stats.fences.push({...q,width});previous++;
      }
    }
  }
  stats.bushSites=[];
  const leaves=['#787041','#5d623b','#60623c','#4f5835','#72633c','#656238','#796e48','#60563c'];
  function thicket(q,r,h,angle,col){
    // Sample both stems before culling so a footpath only affects its own verge.
    const leans=[range(-.29,.29),range(-.29,.29)];
    if(Lake.depth(q.x,q.z)>0||Lake.onDam(q.x,q.z,1.42*r)||Civic.pads.some(b=>{
      const x=q.x-b.x,z=q.z-b.z,c=cos(b.yaw),s=sin(b.yaw),v=x*s+z*c;
      return v>0&&v<=b.edge+r&&abs(x*c-z*s)<r+1.6;
    }))return;
    // Crossed leaf silhouettes share the same atlas as the smaller grass.
    for(let i=0;i<2;i++){
      m.material=(Math.floor(q.x*4+q.z)+i)&1?60:90;
      const yaw=angle+i*1.41,dx=r*cos(yaw),dz=-r*sin(yaw);
      const lean=leans[i],height=h*(i?.86:1);
      const p=(u,v)=>[q.x+(u+lean*v)*dx,v*height-.06,q.z+u*dz+lean*dx*v];
      m.quad(p(-1,0),p(1,0),p(1,1),p(-1,1),col);
    }
    m.material=0;
    m.surface.flat(q.x,.0165,q.z,r*1.43,r*.91,'#454329',angle);
    stats.bushSites.push({x:q.x,z:q.z,r,h});
    stats.bushes++;if(h>=2.6)stats.tall++;
  }
  for(const b of stats.sections){
    if(!b.walls)continue;
    const street=Race.streets[b.road],edge=street.width*.5;
    for(const side of b.walls===2?[-1,1]:[b.side]){
      const h=range(2.6,4.52),phase=range(0,6.28),hue=rand()*leaves.length|0;
      for(let t=b.left+1.15;t<b.left+b.span;t+=range(1.95,3.12)){
        const a={};street.sample(a,t);
        const r=range(1.54,2.52),band=sin(phase+.23*t);
        const q=place(a,side*(edge+r+range(.23,1.04)+.48*band));
        if(reserved(q,r*.65)||map.hit({...q,y:1.55})||Terrain.cut(q.x,q.z)<-1.11&&!street.lower)continue;
        const scale=range(.68,1.1)+.14*band,high=h*scale;
        thicket(q,r,high,a.yaw+PI/2+range(-.37,.37),leaves[rand()<.61?hue:(rand()*leaves.length|0)]);
      }
    }
  }
}
G.Roadside={build};
})(window);
