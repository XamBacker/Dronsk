// Service corridors share their plan with the lot, verge and road generators.
// The two pipes on the heating main climb in parallel over a common opening.
(function(G){
'use strict';
const corridors=[
  {kind:'gas', trackside:true, z:-221,k:-.035,radii:[.23]},
  {kind:'heat',z:-81, k: .215,radii:[.48,.35]},
  {kind:'gas', z:183, k:-.035,radii:[.29]}
];
for(const a of corridors){
  a.length=Math.hypot(1,a.k);a.half=a.radii.length===2?.78:0;
}
const end=384;
const axis=(a,x)=>a.z+a.k*x;
function clear(x,z,r){
  for(const a of corridors)if(Math.abs(z-axis(a,x))<(r+1.1+a.half)*a.length)return false;
  return true;
}
function crosses(x,z,u,v){
  return corridors.some(a=>(z-axis(a,x))*(v-axis(a,u))<0);
}
function profile(a,x,dz){
  const z=axis(a,x)+dz;
  return Terrain.level(x,z)+Terrain.cut(x,z);
}
function portals(a){
  // Trace the edges of the actual road ribbons, including bent stretches
  // and the approaches under a bridge. Group contiguous junctions.
  const intervals=[];
  let last;
  for(let x=-354;x<=354;x+=.5){
    const c=Race.clearance(x,axis(a,x));
    if(c>2.65+a.half)continue;
    if(!last||x-last.right>8.5){
      last={left:x-.35,right:x+.35,closest:c,cross:x};
      intervals.push(last);
    }
    last.right=x+.35;
    if(c<last.closest){last.closest=c;last.cross=x;}
  }
  return intervals.filter(p=>p.closest<.2).map(p=>{
    let high=-Infinity;
    for(let x=p.left;x<=p.right+.01;x+=.5){
      high=Math.max(high,profile(a,x,-a.half),profile(a,x,a.half));
    }
    const kind=a.kind,top=high+(kind==='heat'?6.62:6.11);
    return {...p,x:p.cross,z:axis(a,p.cross),top,kind};
  });
}
function build(m,world){
  world.pipes=[];world.portals=[];
  for(const a of corridors){
    const gates=portals(a);
    world.portals.push(...gates);
    for(const [i,radius] of a.radii.entries()){
      const offset=i?a.half:-a.half,point=(x,y)=>({x,z:axis(a,x)+offset,y});
      const line={kind:a.kind,trackside:a.trackside,radius,points:[],supports:[],gates};
      // Opposite the two recessed streets the pipe stays on the rail
      // embankment's grade. Only the support columns descend to the ramps.
      const west=-193,east=-39;
      const grade=a.trackside?profile(a,west,0):0;
      const rise=a.trackside?(profile(a,east,0)-grade)/(east-west):0;
      function low(x){
        if(a.trackside&&x>=west&&x<=east)return point(x,grade+rise*(x-west)+1.55);
        const y=Math.max(profile(a,x,-a.half),profile(a,x,a.half))+(a.kind==='heat'?1.31:1.55);
        return point(x,y);
      }
      function run(l,r){
        const gap=r-l,pad=Math.min(gap*.29,1.84),length=gap-2*pad;
        const count=Math.max(1,Math.ceil(length/10.8));
        line.points.push(low(l));
        for(let j=0;j<=count;j++){
          const x=l+pad+length*(j/count),p=low(x);
          line.points.push(p);
          if(Math.abs(x)<364)line.supports.push({...p,dx:1/a.length,dz:a.k/a.length});
          if(j<count&&length/count>7.5)line.points.push(low(x+.5*length/count));
        }
        line.points.push(low(r));
      }
      let start=-end;
      for(const gate of gates){
        // The last underpass shares the railway deck. Defer that section
        // until its exact (partially collapsed) profile has been built.
        if(a.trackside&&gate.x>34&&gate.x<194){
          run(start,34);
          line.bridge={gate,join:line.points.length};
          start=194;
          continue;
        }
        run(start,gate.left);
        if(a.trackside&&gate.left>west&&gate.right<east){
          gate.leftTop=low(gate.left).y;
          gate.rightTop=low(gate.right).y;
          gate.top=(gate.leftTop+gate.rightTop)*.5;
        }else line.points.push(point(gate.left,gate.top),point(gate.right,gate.top));
        start=gate.right;
      }
      run(start,end);
      if(!line.bridge)PipeArt.build(m,world,line);
      world.pipes.push(line);
    }
  }
}
G.Utilities={clear,crosses,build,corridors};
})(window);
