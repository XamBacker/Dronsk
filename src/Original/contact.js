// Touch tests for the moving arcade models. All coordinates below are the
// same local mesh units used by WebGL. The static scenery has its own rules.
(function(G){
'use strict';
const {cos,sin,abs,min,max,sqrt,floor}=Math;
const models=[],key=(x,y,z)=>x*4096+y*64+z;
// Index the visible triangles once, before Mesh.pack releases the CPU copy.
// Both eyes and both paint schemes reuse the same small index.
function surface(m){
  const cells=new Map(),vertices=new Float32Array(m.triangles*9);
  let n=0;
  for(const g of m.buckets.values()){
    const v=g.data;
    for(let i=0;i<g.size;i+=21){
      const o=n;
      for(let j=i;j<i+21;j+=7){
        vertices[n++]=v[j];vertices[n++]=v[j+1];vertices[n++]=v[j+2];
      }
      const low=k=>floor(min(v[i+k],v[i+k+7],v[i+k+14]));
      const high=k=>floor(max(v[i+k],v[i+k+7],v[i+k+14]));
      const x1=high(0),y1=high(1),z1=high(2),y0=low(1),z0=low(2);
      for(let x=low(0);x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){
        const id=key(x,y,z);
        let list=cells.get(id);
        if(!list)cells.set(id,list=[]);
        list.push(o);
      }
    }
  }
  // Two-sided segment/triangle test. Test the complete motion, including
  // substeps that start and end on opposite sides of a thin surface.
  function cast(a,b){
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,v=vertices;
    let first=Infinity;
    const low=k=>floor(min(a[k],b[k])-1e-6),high=k=>floor(max(a[k],b[k])+1e-6);
    const x1=high('x'),y1=high('y'),z1=high('z'),y0=low('y'),z0=low('z');
    for(let x=low('x');x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){
      const list=cells.get(key(x,y,z));
      if(!list)continue;
      for(const i of list){
        const ax=v[i],ay=v[i+1],az=v[i+2];
        const ex=v[i+3]-ax,ey=v[i+4]-ay,ez=v[i+5]-az;
        const fx=v[i+6]-ax,fy=v[i+7]-ay,fz=v[i+8]-az;
        const px=dy*fz-dz*fy,py=dz*fx-dx*fz,pz=dx*fy-dy*fx;
        const det=ex*px+ey*py+ez*pz;
        if(abs(det)<1e-10)continue;
        const sx=a.x-ax,sy=a.y-ay,sz=a.z-az;
        const u=(sx*px+sy*py+sz*pz)/det;
        if(u< -1e-6||u>1.000001)continue;
        const qx=sy*ez-sz*ey,qy=sz*ex-sx*ez,qz=sx*ey-sy*ex;
        const w=(dx*qx+dy*qy+dz*qz)/det;
        if(w< -1e-6||u+w>1.000001)continue;
        const t=(fx*qx+fy*qy+fz*qz)/det;
        if(t>=-1e-6&&t<=1.000001&&t<first)first=max(0,min(1,t));
      }
    }
    return first;
  }
  // Static point queries and a discontinuous spawn already inside a solid.
  // Normal gameplay only needs a sweep to the first face.
  function inside(p){
    let enclosed=true;
    for(const k of ['y','x','z'])for(const sign of [-1,1]){
      const t=cast(p,{...p,[k]:p[k]+sign*28});
      if(t<1e-7)return true;
      if(t===Infinity)enclosed=false;
    }
    return enclosed;
  }
  return {cast,inside};
}
function register(type,base,top){
  if(models[type])return;
  // Register before the decorative slats are appended for drawing.
  const mask=Guards.mask(type);
  models[type]={body:surface(base),top:top&&surface(top),
    guard:top?surface(Guards.hullMask()):mask&&surface(mask),
    canopy:top&&mask&&surface(mask)};
}
function shape(type){
  // Headless tests run without the GPU upload pass.
  if(!models[type]){
    const body=new Mesh(),top=type===7?new Mesh():null;
    if(type===8)AirTraffic.build(body,new Mesh(),new Mesh());
    else if(top)Cameo.build(body,top,false,true);
    else buildVehicle(body,type,false,true);
    register(type,body,top);
  }
  return models[type];
}
// Shared with the renderer so a car on an incline or below a bridge has
// exactly the same origin and pitch in the scene and in its local test.
function ground(c,out){
  const u=cos(c.yaw),v=sin(c.yaw),axle=vehicleSize[c.type][2]*.32;
  const point=(x,z)=>{
    const X=c.x+u*x+v*z,Z=c.z-v*x+u*z;
    return Terrain.level(X,Z)+(c.lower?Terrain.cut(X,Z):0);
  };
  const front=point(0,axle),rear=point(0,-axle);
  out.ground=(front+rear)*.5;
  out.gradeX=(point(1,0)-point(-1,0))*.5;out.gradeZ=(front-rear)/(2*axle);
  return out;
}
function local(c,p){
  const u=cos(c.yaw),v=sin(c.yaw),dx=p.x-c.x,dz=p.z-c.z;
  const X=dx*u-dz*v,Z=dx*v+dz*u;
  if(c.type===8){
    const dy=p.y-(c.worldY??Terrain.level(c.x,c.z)+c.y);
    const a=cos(c.pitch||0),b=sin(c.pitch||0),r=cos(c.roll||0),s=sin(c.roll||0);
    const Y=dy*a-Z*b;
    return {x:X*r-Y*s,y:Y*r+X*s,z:Z*a+dy*b};
  }
  const {ground:h,gradeX:a,gradeZ:b}=ground(c,{}),Y=p.y-h;
  const t=sqrt(1+a*a),n=sqrt(1+a*a+b*b);
  return {x:(X+a*Y)/t,y:(Y-a*X-b*Z)/n,z:((1+a*a)*Z+b*Y-a*b*X)/(t*n)};
}
function turn(p,pan=0){
  const u=cos(pan),v=sin(pan);
  return {x:p.x*u-p.z*v,y:p.y,z:p.x*v+p.z*u};
}
const absolute=p=>({x:p.x,y:p.y+Terrain.level(p.x,p.z),z:p.z});
function near(c,p){
  const r=c.type===8?15:9;
  return abs(c.x-p.x)<r&&abs(c.z-p.z)<r;
}
function contains(c,p){
  if(!near(c,p))return false;
  const a=local(c,absolute(p));
  if(abs(a.y)>8)return false;
  const {body,top}=shape(c.type);
  return body.inside(a)||!!top&&top.inside(turn(a,c.pan));
}
function tag(p,cars){
  if(cars.air&&contains(cars.air,p))return cars.air;
  for(let i=0;i<cars.length;i++)if(contains(cars[i],p))return cars[i];
}
// Capture only nearby poses before the animation advances. Probe the
// front of the visible shell, not the transparent spinning propeller discs.
function front(yaw,pitch){
  const angle=pitch-Quad.lean,r=Quad.nose;
  return {x:r*sin(yaw)*cos(angle),y:r*sin(angle),z:r*cos(yaw)*cos(angle)};
}
function begin(p,cars,yaw,pitch){
  if(!cars.air&&!cars.length)return;
  let step;
  function keep(c){
    if(!near(c,p))return;
    if(!step)step={from:absolute(p),tip:front(yaw,pitch),list:[]};
    const a=local(c,step.from);
    if(abs(a.y)>8)return;
    const {from:f,tip:d}=step;
    const prev=recent.get(c);
    const fresh=!prev||abs(prev.to.x-f.x)+abs(prev.to.y-f.y)+abs(prev.to.z-f.z)>.01;
    const probe=local(c,fresh?{x:f.x+d.x,y:f.y+d.y,z:f.z+d.z}:prev.end);
    step.list.push({c,a,probe,fresh,x:c.x,z:c.z,yaw:c.yaw,pan:c.pan,clock:c.clock});
  }
  if(cars.air)keep(cars.air);
  for(const c of cars)keep(c);
  return step;
}
const recent=new WeakMap();
function finish(step,p,cars){
  if(!step?.list.length)return;
  const {tip,from}=step,to=absolute(p);
  const end={x:to.x+tip.x,y:to.y+tip.y,z:to.z+tip.z};
  let first=Infinity,found;
  for(const old of step.list){
    const {c,a,probe}=old;
    if(c.type===8?c!==cars.air:!cars.includes(c))continue;
    const {body,top,guard,canopy}=shape(c.type),b=local(c,end);
    const start=top&&turn(probe,old.pan),stop=top&&turn(b,c.pan);
    let t=body.cast(probe,b);
    if(top)t=min(t,top.cast(start,stop));
    if(old.fresh){
      if(body.cast(a,probe)<=1||body.inside(a)||
        top&&(top.cast(turn(a,old.pan),start)<=1||top.inside(turn(a,old.pan))))t=0;
    }
    if(guard){
      // The chassis and the rotating canopy have independent local frames.
      let edge=guard.cast(probe,b);
      if(canopy)edge=min(edge,canopy.cast(start,stop));
      if(old.fresh&&(guard.cast(a,probe)<=1||canopy&&canopy.cast(turn(a,old.pan),start)<=1))edge=0;
      if(edge<=1&&edge<=t){old.guard=true;t=edge;}
    }
    recent.set(c,{to,end});
    if(t<first){first=t;found=old;}
  }
  if(!found)return;
  // Freeze both rendered poses on the same sub-frame for the replay.
  const {c}=found,mix=(a,b)=>a+(b-a)*first;
  p.x=mix(from.x,to.x);p.z=mix(from.z,to.z);
  p.y=mix(from.y,to.y)-Terrain.level(p.x,p.z);
  if(c.type===8&&c.plan)AirTraffic.sample(c.plan,mix(found.clock,c.clock),c);
  else if(c.type!==8){
    c.x=mix(found.x,c.x);c.z=mix(found.z,c.z);
    c.yaw=found.yaw+Race.wrap(c.yaw-found.yaw)*first;
    if(found.pan!=null)c.pan=found.pan+Race.wrap(c.pan-found.pan)*first;
  }
  return {car:c,fraction:first,guard:!!found.guard};
}
G.Contact={register,ground,contains,tag,front,begin,finish};
})(window);
