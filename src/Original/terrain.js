// One elevation grid drives rendering, vehicle contact, camera and the flight floor.
// Positions in the game are relative to the grade of the street, including on bridges.
(function(G){
'use strict';
const {sin,cos,hypot,abs,min,max}=Math;
const edge=368,step=4,n=1+2*edge/step;
const grade=new Float32Array(n*n), trench=new Float32Array(n*n);
const smooth=(a,b,x)=>{const u=Race.clamp((x-a)/(b-a),0,1);return u*u*(3-2*u);};
function relief(x,z){
  const y=5.4*sin(x/54+.83)*cos(z/61+1.3)+3.6*sin(z/48-.72)+3.1*cos((x-.51*z)/48)+1.4*sin((x+1.2*z)/31)
    +.54*cos(x/16+.6)*sin(z/14.5);
  return G.Rail?Rail.approach(x,z,y):y;
}
// Long straight portions of the actual traffic lanes. Local +Z follows the road.
function site([id,s]){
  const r=Race.routes[id],p={id,s,width:r.width};r.sample(p,s);
  p.c=cos(p.yaw);p.sn=sin(p.yaw);return p;
}
const bridges=[[0,472],[1,92],[3,340],[5,588],[6,480]].map(site);
const arches=[[0,162],[1,535],[2,65],[3,534],[3,219],[4,53],[5,240],[6,163]].map(site);
// Through roads cross the main lanes at separate heights. Their end points
// join the street network or carry the pavement beyond the map boundary.
const ends=[
  [[-214,-183],[-222,-51]],
  [[4,-185],[17,-369]],
  [[35,54],[157,5]],
  [[-175,199],[-222,369]],
  [[189,217],[215,369]]
];
const lower=Race.lower=bridges.map((a,i)=>{
  a.truss=i%2===0;
  const [start,end]=ends[i],at=d=>[a.x+d*a.c,a.z-d*a.sn];
  const road=Race.path([start,at(-35),at(24),end],false,5.7);
  const mid=road.segments.find(q=>q.length>31&&
    Math.abs((a.x-q.x)*q.dz-(a.z-q.z)*q.dx)<.001&&
    (a.x-q.x)*q.dx+(a.z-q.z)*q.dz>0&&
    (a.x-q.x)*q.dx+(a.z-q.z)*q.dz<q.length);
  road.id=a.id;road.lower=true;
  road.cross=mid.start+(a.x-mid.x)*mid.dx+(a.z-mid.z)*mid.dz;
  Race.streets.push(road);Race.segments.push(...road.segments);
  return road;
});
function patch(x,z,r,change){
  for(let i=max(0,Math.floor((z-r+edge)/step));i<=min(n-1,(z+r+edge)/step);i++)
    for(let j=max(0,Math.floor((x-r+edge)/step));j<=min(n-1,(x+r+edge)/step);j++){
      const u=j*step-edge-x,v=i*step-edge-z;
      change(i*n+j,u,v);
    }
}
function init(lots,extra=[]){
  trench.fill(0);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)grade[i*n+j]=relief(j*step-edge,i*step-edge);
  // Level the foundations, then blend their edges back into the hillside.
  for(const a of lots){
    const c=cos(a.yaw),s=sin(a.yaw),base=relief(a.x,a.z);
    patch(a.x,a.z,hypot(a.w,a.d)*.5+14,(k,x,z)=>{
      const dx=max(0,abs(c*x-s*z)-a.w*.5),dz=max(0,abs(s*x+c*z)-a.d*.5);
      const blend=1-smooth(2,13,hypot(dx,dz));
      grade[k]+=(base-grade[k])*blend;
    });
  }
  // Overlapping approach ramps share their blend, while each rigid footprint
  // takes precedence over the ramp leading to a neighbouring passage.
  const sums=new Float32Array(grade.length),weights=new Float32Array(grade.length);
  // Street wings share the elevation of their gate. Hangars use a
  // separate pad, matching the industrial yards beside their threshold.
  const rigid=[...arches,...bridges,...lots.filter(a=>a.anchor)].map(a=>{
    const ref=a.anchor||a;
    const span=a.anchor?[a.w/2,a.d/2]:arches.includes(a)?[15.5,6.1]:[a.width/2+1.6,15.2];
    return {x:a.x,z:a.z,c:cos(a.yaw),sn:sin(a.yaw),base:relief(ref.x,ref.z),span};
  });
  for(const a of rigid){
    const {span,base}=a;
    patch(a.x,a.z,51,(k,x,z)=>{
      const u=max(0,abs(x*a.c-z*a.sn)-span[0]),v=max(0,abs(x*a.sn+z*a.c)-span[1]);
      const t=smooth(5.7,32,hypot(u,v)),weight=(1-t)/max(t,.00001);
      sums[k]+=base*weight;weights[k]+=weight;
    });
  }
  for(let k=0;k<grade.length;k++)grade[k]=(grade[k]+sums[k])/(1+weights[k]);
  // Ease the grade at each approach, without bending the masonry or deck.
  // Limit smoothing to a corridor alongside the driven routes.
  const ease=new Float32Array(grade.length),snapshot=new Float32Array(grade.length);
  for(const road of [...Race.routes,...lower,...extra])for(let t=0;t<road.length;t+=3){
    const p={};road.sample(p,t);
    patch(p.x,p.z,13,(k,x,z)=>{ease[k]=max(ease[k],1-smooth(5,13,hypot(x,z)));});
  }
  for(const a of rigid){
    const {span}=a;
    patch(a.x,a.z,27,(k,x,z)=>{
      const u=max(0,abs(x*a.c-z*a.sn)-span[0]),v=max(0,abs(x*a.sn+z*a.c)-span[1]);
      ease[k]*=smooth(5.7,11,hypot(u,v));
    });
  }
  for(let pass=0;pass<10;pass++){
    snapshot.set(grade);
    for(let i=n+1;i<grade.length-n-1;i++)if(ease[i]){
      const mean=(snapshot[i-1]+snapshot[i+1]+snapshot[i-n]+snapshot[i+n])*.25;
      grade[i]+=.77*ease[i]*(mean-grade[i]);
    }
  }
  if(G.Rail)Rail.sculpt(grade,n,edge,step);
  // A pair of new embankment cuts comes close to existing houses.
  // Keep the four corners of each footing on the same datum after grading.
  for(const a of lots){
    if(a.x< -135||a.x>50||a.z< -330||a.z> -158)continue;
    const c=cos(a.yaw),s=sin(a.yaw),base=sample(grade,a.x,a.z);
    patch(a.x,a.z,hypot(a.w,a.d)*.5+7,(k,x,z)=>{
      const dx=max(0,abs(c*x-s*z)-a.w*.5),dz=max(0,abs(s*x+c*z)-a.d*.5);
      const blend=1-smooth(3.1,6.6,hypot(dx,dz));
      if(blend>0)grade[k]+=(base-grade[k])*blend*smooth(1.7,3.8,Race.clearance(a.x+x,a.z+z));
    });
  }
  Lake.sculpt(grade,n,edge,step);
  // Recess the cross streets under the decks. Carry their width through
  // both ramps, fading into the existing grades before the next junction.
  for(const a of bridges){
    patch(a.x,a.z,60,(k,x,z)=>{
      const u=x*a.c-z*a.sn,v=x*a.sn+z*a.c;
      const run=u>0&&(a.id===0||a.id===3)?(a.id===0?37:29):56;
      const bank=1-smooth(6.6,11.8,abs(v));
      // Constant grade through the middle with eased ends at both levels.
      const t=Race.clamp((abs(u)-8)/(run-8),0,1),r=.18;
      const rise=t<r?t*t/(2*r):t>1-r?1-r-(1-t)*(1-t)/(2*r):t-r*.5;
      trench[k]=-5.92*bank*(1-rise/(1-r));
    });
  }
}
init([]);
// Barycentric interpolation uses the exact diagonal sent to WebGL.
function sample(grid,x,z){
  x=min(n-1.00001,max(0,(x+edge)/step));z=min(n-1.00001,max(0,(z+edge)/step));
  const ix=x|0,iz=z|0,k=iz*n+ix,fx=x-ix,fz=z-iz;
  return fx>=fz ? grid[k]*(1-fx)+grid[k+1]*(fx-fz)+grid[k+n+1]*fz
                : grid[k]*(1-fz)+grid[k+n]*(fz-fx)+grid[k+n+1]*fx;
}
const level=(x,z)=>sample(grade,x,z);
const cut=(x,z)=>sample(trench,x,z);
// A straight footing may bridge a hollow even with both ends on the ground.
// The gap is piecewise linear, so its maximum is at an endpoint or a crossing
// of the terrain grid (including the x-z diagonals). Only used at map bake.
function clearance(a,b,foliage){
  const [x,y,z]=a,[X,Y,Z]=b,dx=X-x,dz=Z-z;
  const u=cut(x,z),v=cut(X,Z);
  const h=level(x,z)+y+(foliage?u:0),H=level(X,Z)+Y+(foliage?v:0);
  let gap=foliage?max(y,Y):max(y-u,Y-v);
  function crossings(l,r){
    for(let k=(Math.floor(min(l,r)/step)+1)*step;k<max(l,r);k+=step){
      const t=(k-l)/(r-l),U=x+t*dx,V=z+t*dz;
      gap=max(gap,h+t*(H-h)-level(U,V)-cut(U,V));
    }
  }
  crossings(x,X);crossings(z,Z);crossings(x-z,X-Z);
  return max(0,gap+.026);
}
function bury(base,foliage=false){
  // A pair is a single edge. A ring uses one depth so adjoining caps meet.
  const sides=base.length===2?1:base.length;
  let drop=0;
  for(let i=0;i<sides;i++)
    drop=max(drop,clearance(base[i],base[(i+1)%base.length],foliage));
  if(drop)for(const p of base)p[1]-=drop;
  return base;
}
function floor(x,y,z){
  const depth=Lake.depth(x,z);
  if(depth>0)return depth;
  const depression=cut(x,z);
  if(depression===0||y<0)return depression;
  for(const a of bridges){
    const dx=x-a.x,dz=z-a.z;
    if(abs(dx*a.c-dz*a.sn)<a.width/2+1.45&&abs(dx*a.sn+dz*a.c)<15.1)return 0;
  }
  return depression;
}
function altitude(p){return p.y-floor(p.x,p.y,p.z);}
function ground(m){
  m.material=232;
  for(let i=0;i<n-1;i++)for(let j=0;j<n-1;j++){
    const x=j*step-edge,z=i*step-edge,k=i*n+j;
    m.quad([x,trench[k],z],[x+step,trench[k+1],z],
           [x+step,trench[k+n+1],z+step],[x,trench[k+n],z+step],'#ffffff');
  }
  m.material=0;
}
G.Terrain={level,cut,bury,floor,altitude,init,ground,bridges,arches,edge};
// Conservative binocular frustum. Keep partially visible vehicles, including
// at the periphery and during roll. Never cull merely because a wall intervenes.
Race.inView=function(player,car){
  const p=player.pos,dx=car.x-p.x,dz=car.z-p.z;
  const range=player.cfg?.lite?206:288;
  if(dx*dx+dz*dz>range*range)return false;
  const dy=level(car.x,car.z)+(car.lower?cut(car.x,car.z):0)+1.55-level(p.x,p.z)-p.y;
  const yaw=player.yaw||0,pitch=(player.pitch||0)-(player.lifting?0:.085),roll=player.roll||0;
  const lateral=dx*cos(yaw)-dz*sin(yaw),horizontal=dx*sin(yaw)+dz*cos(yaw);
  const ahead=horizontal*cos(pitch)+dy*sin(pitch);
  if(ahead< -6)return false;
  const vertical=dy*cos(pitch)-horizontal*sin(pitch);
  const right=lateral*cos(roll)-vertical*sin(roll),up=vertical*cos(roll)+lateral*sin(roll);
  const vr=player.cfg?.vr!==false;
  const halfX=vr ? .87 : .65*((G.innerWidth||1600)/(G.innerHeight||720)),halfY=vr ? .87 : .67;
  return abs(right)<=max(0,ahead)*halfX+6.5*hypot(1,halfX)&&abs(up)<=max(0,ahead)*halfY+9;
};
})(window);
