// Only the list of unobstructed verges belongs to the static district.
// The wrecks themselves belong to a single round of five flights.
(function(G){
'use strict';
const {sin,cos,hypot,abs,min,max}=Math;
const cells=9,count=24;
const {groundTypes}=Salvage;
function clearExit(yard,w){
  const u=w.x-yard.x,v=w.z-yard.z,c=cos(yard.yaw),s=sin(yard.yaw);
  const a=u*c-v*s,b=u*s+v*c;
  return a*a+(b-Race.clamp(b,0,40))**2>36;
}
function sites(map){
  const sectors=Array.from({length:cells},()=>[]);
  let seed=381537;
  function next(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  for(const r of Race.streets){
    if(r.lower)continue;
    for(let d=4;d<r.length;d+=8+next()*11){
      const p={};r.sample(p,d);
      for(const sign of [-1,1]){
        const v=sign*(r.width*.5+3.1+next()*8.6);
        const x=p.x+v*cos(p.yaw),z=p.z-v*sin(p.yaw);
        const yaw=p.yaw+(next()-.5)*1.13+(next()<.5?Math.PI:0);
        const type=groundTypes[Math.floor(groundTypes.length*next())],[width,height,length]=Salvage.sizes[type];
        const radius=hypot(width,length)*.5+.32;
        if(max(abs(x),abs(z))>335||Terrain.cut(x,z)<-.03||Race.clearance(x,z)<radius)continue;
        if(G.Rail&&!Rail.clear(x,z,radius))continue;
        if(map.plant.routes.some(a=>Drivers.nearRoute(a,{x,z},radius+3.1))||!Utilities.clear(x,z,radius)||map.yards.some(y=>!clearExit(y,{x,z})))continue;
        const c=cos(yaw),s=sin(yaw),center=Terrain.level(x,z);
        const dx=(Terrain.level(x+c,z-s)-Terrain.level(x-c,z+s))*.5;
        const dz=(Terrain.level(x+s,z+c)-Terrain.level(x-s,z-c))*.5;
        if(hypot(dx,dz)>.28)continue;
        let free=true;
        for(let l=-4;l<=4&&free;l++)for(let k=-2;k<=2;k++){
          const a=k*(width+.5)/4,b=l*(length+.55)/8;
          const X=x+a*c+b*s,Z=z-a*s+b*c;
          if(Terrain.cut(X,Z)<-.05||abs(Terrain.level(X,Z)-center-a*dx-b*dz)>.19||
             map.hit({x:X,z:Z,y:.4})||map.hit({x:X,z:Z,y:height*.84})){
            free=false;break;
          }
        }
        if(!free)continue;
        const sector=Math.floor((z+345)/230)*3+Math.floor((x+345)/230);
        sectors[sector].push({x,z,yaw,type});
      }
    }
  }
  return sectors;
}
function create(map,seed){
  const pools=map.wreckSites||(map.wreckSites=sites(map));
  let roll=(seed^0xad432f0)>>>0;
  const rand=()=>{roll=(Math.imul(roll,1664525)+1013904223)>>>0;return roll/4294967296;};
  const order=pools.map(pool=>Math.floor(rand()*pool.length)),out=[];
  const first=Math.floor(rand()*cells);
  for(let i=0;i<cells*4&&out.length<count;i++){
    const j=(i+first)%cells,pool=pools[j];
    for(let k=0;k<pool.length;k++){
      const p=pool[(order[j]++)%pool.length];
      if(out.some(w=>hypot(w.x-p.x,w.z-p.z)<31))continue;
      out.push({...p,lower:false,wreck:true,scored:false,smoke:out.length%6===1?.49:0});
      order[j]+=Math.floor(rand()*pool.length);
      break;
    }
  }
  return Drivers.scatter(out,map,rand);
}
// Plan a single effect at contact. Two camera angles, a skipped replay and
// the next flight all sample this same short timeline without drawing lots
// again, moving a live target or stepping the traffic simulation.
const cutAt=(c,x,z)=>c.lower?Terrain.cut(x,z):0;
const heightOf=c=>c.detached?1.55:Salvage.sizes[c.type][1];
const topSize=[2.5,.876,4.28],roundSize=[3.3,.936,3.68];
const partSize=t=>t===6?topSize:roundSize;
const unit=v=>max(0,min(1,v));
const ease=t=>t*(2-t);
const smooth=t=>t*t*(3-2*t);
// The centre of mass keeps the incoming velocity even when the wheels
// have turned away from it. The shell yaws faster than the sliding centre.
// Distance is our common parameter for clearance checks and replay seeks.
function slideAt(out,c,p,s){
  const u=s/p.range,side=p.bend*s*u;
  out.x=c.x+s*p.dx+side*p.dz;
  out.z=c.z+s*p.dz-side*p.dx;
  out.yaw=c.yaw+p.spin*smooth(u);
  return out;
}
function skid(c,map,wrecks,p,side,flip,incoming){
  const v=c.speed,t=min(2.35,.24+.098*v),range=.5*v*t;
  const [width,h,length]=Salvage.sizes[c.type];
  const yaw=c.yaw+(c.backing?Math.PI:0);
  const slip=incoming==null?0:Race.wrap(incoming-yaw);
  if(abs(slip)>.1)side=slip<0?1:-1;
  const heading=yaw+Race.clamp(slip,-.76,.76);
  const scale=unit(range/13),heavy=c.type>=3;
  Object.assign(p,{dx:sin(heading),dz:cos(heading),range,duration:t,
    spin:side*scale*(heavy?1.13:1.55),bend:side*scale*(heavy?.119:.153)});
  // Only test solid shapes along this short arc. Include detached parts
  // and aircraft debris, keeping upper and lower roads distinct.
  const bodies=[];
  for(const w of wrecks){
    for(const f of [w,w.debris,...(w.fragments||[])]){
      if(!f||abs(f.x-c.x)>range+12||abs(f.z-c.z)>range+12)continue;
      const [a,b,d]=sizeOf(f);
      bodies.push({x:f.x,z:f.z,y:cutAt(f,f.x,f.z)+.5*b,a:.5*a+.2,b:.5*b,c:.5*d+.2,cs:cos(f.yaw),sn:sin(f.yaw)});
    }
  }
  const at={};
  function sweepArc(roll){
    const span=roll?hypot(width,h):width;
    const W=.5*span+.13,L=.5*length+.13,R=hypot(W,L);
    const H=roll?span+.64:vehicleSize[c.type][1];
    // Include the tip's angular displacement in the step bound, so a
    // sideways corner cannot tunnel through a post between two samples.
    const n=Math.ceil((range*1.06+1.5*R*abs(p.spin))/.21);
    function clear(s){
      const {x,z,yaw}=slideAt(at,c,p,s);
      if(max(abs(x),abs(z))+R>359)return false;
      const C=cos(yaw),S=sin(yaw),y=cutAt(c,x,z),height=Terrain.level(x,z)+y;
      for(const o of bodies)if(Maneuvers.overlap(o,at,C,S,y,H,W,L))return false;
      if(map?.nearby){
        for(let i=Math.floor((x-R)/20);i<=Math.floor((x+R)/20);i++)
          for(let j=Math.floor((z-R)/20);j<=Math.floor((z+R)/20);j++)
            for(const o of map.nearby(20*i,20*j)){
              // The top deck's collision margin extends slightly above
              // the asphalt; it supports the upper road, not a barrier.
              if(!c.lower&&!o.inv&&o.y+o.b<=.26)continue;
              if(Maneuvers.overlap(o,at,C,S,y,H,W,L))return false;
            }
      }else if(map?.hit?.({x,y:y+.5,z}))return false;
      // Bridge rails, the recessed approaches and the bank of the ford
      // must support the full footprint, including a sideways truck.
      for(let j=0;j<4;j++){
        const a=j&1?W:-W,b=j&2?L:-L,X=x+a*C+b*S,Z=z+b*C-a*S;
        if(!c.lower&&Terrain.cut(X,Z)<-.12&&Terrain.floor(X,1,Z)<-.12)return false;
        if(abs(Terrain.level(X,Z)+cutAt(c,X,Z)-height)>R*.38||map?.lake?.depth(X,Z)>.58)return false;
      }
      return true;
    }
    for(let i=0;i<=n;i++)if(!clear(range*i/n))return max(0,(i-1)*range/n);
    return range;
  }
  const free=flip?sweepArc(true):0;
  p.turn=free>=min(range,1.3)?side:0;
  p.travel=p.turn?free:sweepArc(false);
  p.stop=t*(1-Math.sqrt(max(0,1-p.travel/range)));
  p.struck=p.travel<range;
}
function sweep(c,map,wrecks,distance,roll){
  const [width,h,length]=Salvage.sizes[c.type];
  const co=cos(c.yaw),si=sin(c.yaw),extra=c.type<5?.35:.05;
  const span=roll?hypot(width+2*extra,h):width+2*extra;
  const roof=roll?span+.64:h+.15;
  const half=length*.5;
  const across=Math.ceil(span/.39),step=.31,col={};
  // Walk each slice of a swept prism only once. The map already has a
  // tolerance around slender posts and walls. The two road levels use
  // the same height convention as normal vehicles and their collisions.
  const n=Math.ceil((length+distance)/step);
  for(let i=0;i<=n;i++){
    const v=-half+(length+distance)*i/n;
    for(let j=0;j<=across;j++){
      const u=span*(j/across-.5);
      col.x=c.x+v*si+u*co;col.z=c.z+v*co-u*si;
      const base=cutAt(c,col.x,col.z);
      col.y=base+.51;
      if(max(abs(col.x),abs(col.z))>359||hit(wrecks,col))
        return v-half-.39;
      for(let y=.32;y<=roof+.39;y+=.39){
        col.y=base+min(roof,y);
        if(map?.hit?.(col))return v-half-.39;
      }
    }
  }
  return distance;
}
// Local pivot at the centre of the shell. The bottom of the mesh always
// clears the verge while the roof becomes the new contact surface.
function rollPose(out,angle,width,h,lift){
  out.tumble=angle;
  const s=sin(angle),k=cos(angle);
  const x=s*h*.5;
  out.x+=x*cos(out.yaw);out.z-=x*sin(out.yaw);
  out.rise=max(0,-k)*h+abs(s)*width*.5+lift;
}
function fragment(car,plan,age){
  const {flight}=plan;
  const t=unit((age-.175)/1.46),u=ease(t*.55)/ease(.55);
  const run=plan.travel*(1-(1-.175/1.26)**3)*(1-u);
  const dx=flight.dx*u+run*sin(car.yaw),dz=flight.dz*u+run*cos(car.yaw);
  const p={x:car.x+dx,z:car.z+dz,type:car.type,wreck:true,scored:true,
    lower:!!car.lower,fragment:true,yaw:car.yaw+(car.pan||0)+flight.spin*u};
  const angle=flight.sign*Math.PI*(t+.096*sin(Math.PI*t));
  const [width,h]=partSize(car.type);
  // A second, much shorter arc gives a single bounce after first contact.
  const b=unit((age-1.635)/.37);
  const lift=Salvage.deck*(1-t)+flight.peak*4*t*(1-t)+.37*4*b*(1-b);
  rollPose(p,angle,width,h,lift);
  return p;
}
// Collect the small set of map shapes around contact once, including any
// neighbouring spatial buckets that the arc can cross.
function nearby(map,c){
  if(!map?.nearby)return null;
  const found=new Set();
  for(const x of [-12,0,12])for(const z of [-12,0,12]){
    for(const o of map.nearby(c.x+x,c.z+z))found.add(o);
  }
  return [...found];
}
function blockedPart(q,solids,map,wrecks){
  const co=cos(q.yaw),si=sin(q.yaw),r=cos(q.tumble),s=sin(q.tumble);
  const [width,h,length]=partSize(q.type);
  const a=.5*(width*abs(r)+h*abs(s))+.08,b=.5*(width*abs(s)+h*abs(r))+.08,d=length*.5;
  const x=q.x-co*s*h*.5,z=q.z+si*s*h*.5,y=cutAt(q,x,z)+q.rise+r*h*.5;
  if(!q.lower&&Terrain.cut(x,z)<-.24)return true;
  if(!solids)return !!(map?.hit?.({x,y,z})||hit(wrecks,{x,y,z}));
  for(const w of wrecks){
    const [sx,,sz]=sizeOf(w);
    if((x-w.x)**2+(z-w.z)**2<(hypot(sx,sz)*.5+2.18)**2)return true;
    if(w.debris&&(x-w.debris.x)**2+(z-w.debris.z)**2<4.4**2)return true;
  }
  for(const o of solids){
    const dx=x-o.x,dy=y-o.y,dz=z-o.z;
    if(o.inv){
      const t=unit((dx*o.a+dy*o.b+dz*o.c)*o.inv);
      if((dx-o.a*t)**2+(dy-o.b*t)**2+(dz-o.c*t)**2<(2.26+Math.sqrt(o.s2))**2)return true;
      continue;
    }
    if(abs(dy)>o.b+b||abs(dx)>o.a+o.c+3||abs(dz)>o.a+o.c+3)continue;
    const u=abs(co*o.cs+si*o.sn),v=abs(si*o.cs-co*o.sn);
    if(abs(dx*co-dz*si)<a+u*o.a+v*o.c&&abs(dx*si+dz*co)<d+v*o.a+u*o.c&&
      abs(dx*o.cs-dz*o.sn)<o.a+u*a+v*d&&abs(dx*o.sn+dz*o.cs)<o.c+v*a+u*d)return true;
  }
  return false;
}
function planFlight(c,plan,map,wrecks,sign){
  const co=cos(c.yaw),si=sin(c.yaw);
  const solids=nearby(map,c);
  // Prefer a free patch beside the street. Narrow underpasses retain the
  // whole silhouette when there is no space even for a shorter side arc.
  for(const [side,ahead,peak] of [[6.2,.7,5.75],[5.3,-1.7,4.4],[5.8,2.1,4.1],[4.67,.8,2.4]]){
    for(const dir of [sign,-sign]){
      const along=ahead+plan.travel*.53;
      const dx=co*side*dir+si*along,dz=co*along-si*side*dir;
      const end={x:c.x+dx,z:c.z+dz};
      if(max(abs(end.x),abs(end.z))>356||Terrain.cut(end.x,end.z)<-.4&&!c.lower||
        (map?.yards||[]).some(y=>!clearExit(y,end)))continue;
      plan.flight={dx,dz,peak,sign:dir,spin:dir*(c.type===6?1.32:1.75)};
      let free=true;
      for(let j=40;j>=0&&free;j--){
        const q=fragment(c,plan,.175+1.46*j/40);
        if(blockedPart(q,solids,map,wrecks))free=false;
      }
      if(free)return true;
    }
  }
  delete plan.flight;
  return false;
}
function plan(c,map,wrecks=[],random=Math.random,incoming){
  if(c.aftermath)return c.aftermath;
  const boosted=c.boosted??(c.speed>Race.types[c.type][2]+.02);
  const flip=boosted&&random()<.75;
  const secondary=c.type===5&&random()<.3;
  const detach=(c.type===6||c.type===7)&&random()<.3;
  const side=random()<.5?-1:1;
  const p={travel:0,turn:0,secondary,detach:false};
  if(c.type<6){
    if(c.speed>0)skid(c,map,wrecks,p,side,flip,incoming);
  }else if(boosted){
    const run=min(7.5,(c.speed||Race.types[c.type][2])*.372);
    if(flip){
      const free=sweep(c,map,wrecks,run,true);
      if(free>=0){p.turn=side;p.travel=free;}
    }
    if(!p.turn)p.travel=max(0,sweep(c,map,wrecks,run,false));
  }
  if(detach)p.detach=planFlight(c,p,map,wrecks,side);
  return c.aftermath=p;
}
function pose(out,c,age){
  const p=c.aftermath;
  if(!p||age<=0)return out;
  // Slow the wreck before the skid ends. Initial translation already
  // applies to the darkening car in the first few frames of the flash.
  if(p.range){
    const u=unit(age/p.duration),run=age>=p.stop?p.travel:p.range*ease(u);
    slideAt(out,c,p,run);
    out.speed=age>=p.stop?0:c.speed*(1-u);
    if(age<.175&&out.wheelTravel!=null){
      out.wheelTravel+=run*(c.backing?-1:1);
      out.wheelTurn=(out.wheelTurn||0)+out.yaw-c.yaw;
    }
  }else if(p.travel){
    const t=unit(age/1.26),run=p.travel*(1-(1-t)**3);
    out.x=c.x+sin(c.yaw)*run;out.z=c.z+cos(c.yaw)*run;
    if(age<.175&&out.wheelTravel!=null)out.wheelTravel+=run;
  }
  if(age<.175)return out;
  out.wreck=true;out.scored=true;out.soot=0;
  if(p.detach){
    out.detached=true;
    out.debris=fragment(c,p,age);
  }
  if(p.turn){
    const u=unit((age-.175)/1.076),b=unit((age-1.251)/.294);
    out.rolling=true;
    const h=heightOf(out);
    rollPose(out,Math.PI*p.turn*smooth(u),Salvage.sizes[c.type][0],
        h,.58*4*u*(1-u)+.146*4*b*(1-b));
  }
  return out;
}
function fromCar(c){
  return pose({x:c.x,z:c.z,yaw:c.yaw,type:c.type,lower:!!c.lower,wreck:true,scored:true,smoke:.78},c,3);
}
// Expand only the renderer's culled copy. A second piece never counts as a
// separate vehicle or awards points and remains attached to one saved record.
function parts(traffic){
  for(let i=traffic.length-1;i>=0;i--){
    const w=traffic[i];
    if(w.debris)traffic.push({...w.debris});
    if(w.fragments)for(const piece of w.fragments)traffic.push({...piece});
  }
  return traffic;
}
const airSize=[null,[1.18,1.26,3.33],[2.25,1.84,3.81],[.52,.34,3.62]];
const sizeOf=w=>w.airPart?airSize[w.airPart]:w.fragment?partSize(w.type):Salvage.sizes[w.type];
function inside(w,p){
  const x=p.x-w.x,z=p.z-w.z;
  if(abs(x)>6||abs(z)>6)return false;
  const size=sizeOf(w);
  const h=p.y-cutAt(w,p.x,p.z);
  if(h<-.17||h>(w.detached?1.55:size[1])+.17)return false;
  const c=cos(w.yaw),s=sin(w.yaw);
  return abs(x*c-z*s)<size[0]*.5+.17&&abs(x*s+z*c)<size[2]*.5+.17;
}
function hit(all,p){
  for(const w of all)if(inside(w,p)||w.debris&&inside(w.debris,p)||
    w.fragments?.some(f=>inside(f,p)))return w;
}
// Stop through traffic upstream of a blocked lane. Vertical separation at
// the bridge ensures a wreck in the underpass does not block the upper deck.
function lanes(all){
  const blocked=new Map();
  for(const w of all){
    if(!w.scored&&!w.onRoad)continue;
    for(const r of [...Race.routes,...Race.lower]){
      const marks=[];
      for(const a of r.segments){
        const x=w.x-a.x,z=w.z-a.z,u=Race.clamp(x*a.dx+z*a.dz,0,a.length);
        if((x-a.dx*u)**2+(z-a.dz*u)**2>6.1**2)continue;
        if(w.lower!==!!r.lower&&Terrain.cut(w.x,w.z)<-3.85)continue;
        marks.push(a.start+u);
      }
      if(marks.length)blocked.set(r,(blocked.get(r)||[]).concat(marks));
    }
  }
  return blocked;
}
function distance(blocked,r,start,reverse){
  const marks=blocked.get(r);
  let nearest=Infinity;
  if(marks)for(const s of marks){
    let delta=(s-start)*(reverse?-1:1);
    if(abs(delta)<17||r.loop&&abs(delta)>r.length-17)return 0;
    if(delta<0&&r.loop)delta+=r.length;
    if(delta>=0)nearest=min(nearest,delta-13);
  }
  return nearest;
}
G.Wrecks={count,create,clearExit,hit,plan,pose,fromCar,parts,lanes,distance,size:sizeOf};
})(window);
