// Short manoeuvres for the arcade traffic. The main lane remains untouched.
// Each path has its own arc-length clock and a precise rejoin point.
(function(G){
'use strict';
const {sin,cos,abs,min,max,atan2,hypot,PI}=Math;
const {wrap,clamp}=Race;
function road(c,d,offset=0){
  const r=c.route,p={};
  let s=c.s+(c.reverse?-d:d);
  if(r.loop)s=(s%r.length+r.length)%r.length;
  else if(s<0||s>r.length)return null;
  r.sample(p,s);
  if(c.reverse)p.yaw=wrap(p.yaw+PI);
  p.s=s;p.x+=offset*cos(p.yaw);p.z-=offset*sin(p.yaw);
  return p;
}
function curve(c,yaw=c.yaw){
  const path=[{x:c.x,z:c.z,yaw,t:0}];
  function append(x,z,yaw){
    const p=path[path.length-1],len=hypot(x-p.x,z-p.z);
    if(len<.001||abs(wrap(yaw-p.yaw))>len*(c.type<3?.34:.27))return false;
    path.push({x,z,yaw,t:p.t+len});return true;
  }
  // Cubic Hermite shoulders meet both the centreline and the stop on
  // their tangents. Use the actual curve length for constant-speed sampling.
  function join(q){
    if(!q)return false;
    const p=path[path.length-1],d=hypot(q.x-p.x,q.z-p.z),n=Math.ceil(d/.52);
    if(d<1)return false;
    const h=.355*d;
    const bx=p.x+h*sin(p.yaw),bz=p.z+h*cos(p.yaw);
    const cx=q.x-h*sin(q.yaw),cz=q.z-h*cos(q.yaw);
    for(let i=1;i<n;i++){
      const u=i/n,v=1-u,l=v*v,r=u*u,m=2*v*u;
      const x=l*v*p.x+3*u*l*bx+3*r*v*cx+r*u*q.x;
      const z=l*v*p.z+3*u*l*bz+3*r*v*cz+r*u*q.z;
      const dx=l*(bx-p.x)+m*(cx-bx)+r*(q.x-cx);
      const dz=l*(bz-p.z)+m*(cz-bz)+r*(q.z-cz);
      if(!append(x,z,atan2(dx,dz)))return false;
    }
    return append(q.x,q.z,q.yaw);
  }
  function sample(out,distance){
    let lo=0,hi=path.length-1;
    while(lo+1<hi){
      const i=(hi+lo)>>1;
      if(path[i].t<=distance)lo=i;else hi=i;
    }
    const a=path[lo],b=path[hi],u=clamp((distance-a.t)/(b.t-a.t),0,1);
    out.x=a.x+(b.x-a.x)*u;out.z=a.z+(b.z-a.z)*u;
    out.yaw=wrap(a.yaw+wrap(b.yaw-a.yaw)*u);
  }
  return {append,join,path,sample};
}
// A local oriented footprint versus a box (four separating axes), or a
// segment with thickness. The static map already adds the collision margin.
function overlap(o,p,C,S,y,H,W,L){
  const x=o.x-p.x,z=o.z-p.z;
  if(o.inv){
    const r=Math.sqrt(o.s2);
    if(o.y+max(0,o.b)+r<y+.2||o.y+min(0,o.b)-r>y+H)return false;
    let lo=0,hi=1;
    const clip=(u,d,b)=>{
      if(abs(d)<1e-8)return abs(u)<=b;
      const a=(-b-u)/d,c=(b-u)/d;
      lo=max(lo,min(a,c));hi=min(hi,max(a,c));
      return lo<=hi;
    };
    return clip(x*C-z*S,o.a*C-o.c*S,W+r)&&clip(x*S+z*C,o.a*S+o.c*C,L+r)&&
      clip(o.y-y-(H+.2)/2,o.b,(H-.2)/2+r);
  }
  if(o.y+o.b<y+.2||o.y-o.b>y+H)return false;
  const a=abs(o.cs*C+o.sn*S),b=abs(o.cs*S-o.sn*C);
  return abs(x*C-z*S)<=W+o.a*a+o.c*b && abs(x*S+z*C)<=L+o.a*b+o.c*a &&
    abs(x*o.cs-z*o.sn)<=o.a+W*a+L*b && abs(x*o.sn+z*o.cs)<=o.c+W*b+L*a;
}
function valid(c,map,wrecks,path){
  const [width,H,length]=vehicleSize[c.type],W=width/2+.12,L=length/2+.13,R=hypot(W,L);
  const lower=c.lower||c.route.lower,corners=[0,0,0,0];
  for(const p of path){
    const C=cos(p.yaw),S=sin(p.yaw),x=p.x,z=p.z;
    if(max(abs(x),abs(z))>344)return false;
    const y=lower?Terrain.cut(x,z):0;
    const mid=Terrain.level(x,z)+y;
    // The full footprint stays on the same road level. Never drive over a
    // retaining wall or bridge edge; reject steep or badly twisted verges.
    for(let i=0;i<4;i++){
      const a=(i&1)?W:-W,b=(i&2)?L:-L,X=x+a*C+b*S,Z=z+b*C-a*S;
      const cut=Terrain.cut(X,Z);
      if(!lower&&cut<-.12&&Terrain.floor(X,1,Z)<-.12)return false;
      corners[i]=Terrain.level(X,Z)+(lower?cut:0);
    }
    if(abs(corners[0]-corners[1])>W*.68||abs(corners[2]-corners[3])>W*.68||
      abs(corners[2]-corners[0])>L*.82||abs(corners[3]-corners[1])>L*.82||
      abs(corners[0]+corners[3]-2*mid)>.92||abs(corners[1]+corners[2]-2*mid)>.92)return false;
    for(const w of wrecks){
      if(abs(x-w.x)>R+5||abs(z-w.z)>R+5)continue;
      const [a,b,d]=Wrecks.size(w);
      const o={x:w.x,y:(w.lower?Terrain.cut(w.x,w.z):0)+b*.5,z:w.z,
        a:a*.5+.2,b:b*.5,c:d*.5+.2,cs:cos(w.yaw),sn:sin(w.yaw)};
      if(overlap(o,p,C,S,y,H,W,L))return false;
    }
    // A car spans at most four broad-phase cells. The corner pairs query
    // each touched cell once, even on the negative side of the district.
    for(let X=Math.floor((x-R)/20);X<=Math.floor((x+R)/20);X++)
      for(let Z=Math.floor((z-R)/20);Z<=Math.floor((z+R)/20);Z++)
        for(const o of map.nearby(20*X,20*Z)){
          if(!o.inv&&(abs(x-o.x)>R+o.a+o.c||abs(z-o.z)>R+o.a+o.c))continue;
          if(overlap(o,p,C,S,y,H,W,L))return false;
        }
  }
  return true;
}
function finish(c,map,wrecks,track,exit,advance,side,offset,stop){
  const {path,sample}=track;
  if(!valid(c,map,wrecks,path))return null;
  const plan={length:path[path.length-1].t,sample,exit,advance,side,offset};
  if(stop!==undefined)plan.stop=stop;
  return plan;
}
function pullOff(c,map,wrecks,side,offset,run){
  const advance=2*run,end=road(c,advance);
  if(!end)return null;
  const track=curve(c);
  if(!track.join(road(c,run,side*offset)))return null;
  const stop=track.path[track.path.length-1].t;
  if(!track.join(end))return null;
  return finish(c,map,wrecks,track,end.s,advance,side,offset,stop);
}
// Validate the full sweep of the hull before committing to a stationary
// turn. The departure starts on the new tangent, then rejoins the route.
function veer(c,map,wrecks){
  const angle=70*PI/180,lead=.62;
  const exits=[];
  for(const side of [-1,1]){
    const turn=side*angle,yaw=wrap(c.yaw+turn);
    const sweep=[];
    for(let i=0;i<=28;i++)sweep.push({x:c.x,z:c.z,yaw:c.yaw+turn*i/28});
    if(!valid(c,map,wrecks,sweep))continue;
    // Leave on a short tangent so even a coarse frame sees the full
    // angle. Ease back parallel to the old line before the final merge.
    const x=c.x+lead*sin(yaw),z=c.z+lead*cos(yaw);
    for(const [radius,advance] of [[5.8,24],[4.9,19],[4.1,15]]){
      const end=road(c,advance);
      if(!end)continue;
      const track=curve(c,yaw);
      track.append(x,z,yaw);
      for(let j=1;j<=16;j++){
        const a=yaw-turn*j/16;
        track.append(x+side*radius*(cos(a)-cos(yaw)),z-side*radius*(sin(a)-sin(yaw)),wrap(a));
      }
      if(!track.join(end))continue;
      if(track.path.some(p=>map.lake?.depth(p.x,p.z)>.02))continue;
      const offset=lead*sin(angle)+radius*(1-cos(angle));
      const result=finish(c,map,wrecks,track,end.s,advance,side,offset);
      if(result){result.turn=turn;exits.push(result);break;}
    }
  }
  return exits;
}
// The animated body oversteers while momentum carries it sideways.
// Validate the actual rotated hull at each knot, including on the way back.
function skid(c,map,wrecks,first){
  const run=max(c.speed*1.16,c.type<3?15:18),advance=2*run;
  const end=road(c,advance);
  if(!end||end.s<(c.lo??0)||end.s>(c.hi??c.route.length))return null;
  const offset=c.route.width*.5+.7;
  for(const side of [first,-first]){
    const track=curve(c);
    if(!track.join(road(c,run,side*offset))||!track.join(end))continue;
    const length=track.path[track.path.length-1].t;
    let wet=false;
    for(const p of track.path){
      if(map.lake?.depth(p.x,p.z)>.02){wet=true;break;}
      const t=PI*p.t/length;
      p.yaw=wrap(p.yaw+side*(c.type<3?.43:.32)*sin(t)*sin(2*t));
    }
    if(wet)continue;
    const result=finish(c,map,wrecks,track,end.s,advance,side,offset);
    if(result)return result;
  }
  return null;
}
function turn(c,map,wrecks){
  const size=vehicleSize[c.type],radius=max(4.1,.75*size[2]+.32);
  // A pair of mirrored approach lobes around a semicircle. Try an opening
  // on either shoulder, then a later opening further along the street.
  next:for(const [shift,gap] of [[0,2.45],[.48,3.05],[-.48,3.05],[1,3.72],[-1,3.72],[0,3.72]]){
    const r=radius*(shift===0?1:.94),lead=gap*r;
    const center=road(c,lead,shift*r);
    if(!center||abs(wrap(center.yaw-c.yaw))>.49)continue;
    const sign=shift<0?-1:1,track=curve(c);
    if(!track.join(road(c,lead,(shift+sign)*r)))continue;
    const n=Math.ceil(PI*r/.48);
    for(let i=1;i<=n;i++){
      const yaw=center.yaw-sign*PI*i/n;
      if(!track.append(center.x+sign*r*cos(yaw),center.z-sign*r*sin(yaw),wrap(yaw)))continue next;
    }
    if(!track.join({x:c.x,z:c.z,yaw:wrap(c.yaw+PI)}))continue;
    const candidate=finish(c,map,wrecks,track,c.s,0,sign,(abs(shift)+1)*r);
    if(candidate)return candidate;
  }
  return null;
}
function pass(c,map,wrecks,wreck){
  // Closest point on the *forward* arc, including turns near the route seam.
  let distance=Infinity,d=0;
  for(let i=4;i<=40;i+=2){
    const p=road(c,i);
    if(!p)break;
    const sq=(p.x-wreck.x)**2+(p.z-wreck.z)**2;
    if(sq<distance){d=i;distance=sq;}
  }
  if(!d||distance>36)return null;
  const nearest=road(c,d);
  d+=(wreck.x-nearest.x)*sin(nearest.yaw)+(wreck.z-nearest.z)*cos(nearest.yaw);
  if(d<11||d>40)return null;
  const p=road(c,d);
  if(!p)return null;
  const delta=(wreck.x-p.x)*cos(p.yaw)-(wreck.z-p.z)*sin(p.yaw);
  const [w,,l]=Wrecks.size(wreck),dx=abs(sin(wreck.yaw-p.yaw)),dz=abs(cos(wreck.yaw-p.yaw));
  const guard=(l*dz+w*dx)*.5+vehicleSize[c.type][2]*.46+.47;
  const clearance=(vehicleSize[c.type][0]+w*dz+l*dx)*.5;
  const first=delta>0?-1:1,all=wrecks.includes(wreck)?wrecks:wrecks.concat([wreck]);
  for(const extra of [.75,1.6])for(const side of [first,-first]){
    const offset=max(1.05,clearance+extra+delta*side);
    const advance=d+guard+max(11,2.7*offset);
    const end=road(c,advance);
    if(!end)continue;
    const track=curve(c);
    if(!track.join(road(c,d-guard,side*offset))||!track.join(road(c,d+guard,side*offset))||!track.join(end))continue;
    const result=finish(c,map,all,track,end.s,advance,side,offset);
    if(result)return result;
  }
  return null;
}
G.Maneuvers={turn,pullOff,pass,skid,veer,overlap};
})(window);

