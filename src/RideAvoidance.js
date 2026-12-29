/* Route-following vehicles share the same detours for real time and look-ahead
   samples. The original clock and lane remain untouched. Angles face -Z. */
(function(G){
'use strict';
const {abs,min,max,hypot,sin,cos,atan}=Math;
const memo=new WeakMap(),halfRoad=[4.5,3.3,2.3,1.9];
function ford(p,edge){
 if(!edge||!p?.ford)return false;
 return edge.a[0]===p.ford[0]&&edge.a[1]===p.ford[1]||
        edge.b[0]===p.ford[0]&&edge.b[1]===p.ford[1]
}
function section(list,n){
 let a=0,b=list.length-1;
 while(a+1<b){const m=(a+b)>>1;if(list[m]<=n)a=m;else b=m}
 return a
}
function convert(from,to,v){
 const i=section(from,v);
 return to[i]+(to[i+1]-to[i])*max(0,min(1,(v-from[i])/(from[i+1]-from[i])))
}
// The heading is tangent to the lateral displacement. Both the
// displacement and its derivative match the lane at entry and exit.
function shift(q,s,m,world){
 if(s<=m.start||s>=m.end)return q;
 const a=s<m.left?m.left-m.start:s>m.right?m.right-m.end:0;
 const t=a?s<m.left?(s-m.start)/a:(s-m.end)/a:1;
 const r=t*t*(3-2*t)*m.offset;
 const vx=cos(q.yaw),vz=sin(q.yaw);
 q.x+=r*vx;q.z+=r*vz;
 if(a)q.yaw+=atan(6*t*(1-t)*m.offset/a);
 if(q.edgeId!==-1)q.y=world.road(q.x,q.z,q.edgeId);
 return q
}
// Positive when both oriented footprints overlap. Include the whole pickup
// ahead of the bed camera, including the swept front corner on turns.
function overlap(o,x,z,C,S,W,L){
 const dx=o.x-x,dz=o.z-z,rel=abs(o.c*C+o.s*S),across=abs(o.c*S-o.s*C);
 return min(W+o.a*rel+o.b*across-abs(dx*C+dz*S),L+o.a*across+o.b*rel-abs(dx*S-dz*C),
  o.a+W*rel+L*across-abs(dx*o.c+dz*o.s),o.b+W*across+L*rel-abs(dx*o.s-dz*o.c))
}
function plan(route,lane,kind,wrecks,base,world,sizes,p,old,elapsed){
 const {times,points}=route,d=[0],hits=[],obstacles=[];
 // The player rides 1.52 m behind the centre of the model. The other
 // vehicles use a physical centre instead of the pickup camera origin.
 const [width,height,length]=sizes[kind],W=width/2,L=length/2,seat=lane?0:1.52;
 const at=s=>base(route,convert(d,times,s),lane);
 for(let i=1;i<points.length;i++)d.push(d[i-1]+hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
 const end=d[d.length-1],now=old?convert(times,d,elapsed):0;
 const sources=[],sweeps=[];
 for(const w of wrecks){
  const [ww,wh,wl]=sizes[w.kind]||sizes[3],heading=w.yaw||0;
  const obj={w,x:w.x,z:w.z,y:w.y??world.floor(w.x,w.z),heading,kind:w.kind,
    falling:!!w.falling,moving:!!w.origin,a:ww/2,b:wl/2,h:wh,c:cos(heading),s:sin(heading)};
  sources.push(obj);
  if(seat){
   obj.detached=!!w.detached;
   obj.roll=w.roll||0;
   // A rolled van may be wider than its wheel track. A separated turret
   // and the gun barrel have independent centres and road heights.
   obj.a=max(obj.a,abs(sin(obj.roll))*wh*.5+abs(cos(obj.roll))*obj.a);
   if(w.debris?.fragment){
    const t=w.debris,angle=t.yaw||0;
    obj.turret={x:t.x,z:t.z,y:t.y??world.floor(t.x,t.z),heading:angle,
     a:1.65,b:1.84,h:.94,c:cos(angle),s:sin(angle),w};
    obstacles.push(obj.turret)
   }
   const gun=obj.turret||(!obj.detached&&w.kind===7?obj:null);
   if(gun)obstacles.push({...gun,a:.17,b:2.08,x:gun.x+3.86*gun.s,z:gun.z-3.86*gun.c,
    y:gun.y+(gun===obj?1.52:.28),h:.38})
  }
  obstacles.push(obj)
 }
 for(const obj of obstacles){
  const w=obj;
  if(obj.falling)continue;
  // Search every pass through a street, even when the route loops.
  const near=[];
  for(let i=0;i<points.length-1;i++){
   const a=points[i],b=points[i+1];
   if(w.x<min(a[0],b[0])-9||w.x>max(a[0],b[0])+9||w.z<min(a[1],b[1])-9||w.z>max(a[1],b[1])+9)continue;
   const len=d[i+1]-d[i],dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
   const u=min(len,max(0,(w.x-a[0])*dx+(w.z-a[1])*dz)),s=d[i]+u;
   const dist=hypot(w.x-a[0]-u*dx,w.z-a[1]-u*dz);
   if(dist>8)continue;
   const last=near.at(-1);
   if(last&&s-last.s<15){if(dist<last.dist){last.dist=dist;last.s=s}}
   else near.push({s,dist})
  }
  for(const n of near){
   const q=at(n.s),vx=cos(q.yaw),vz=sin(q.yaw);
   if(seat)sweeps.push({o:obj,s:n.s});
   if(obj.y>=q.y+height||q.y>=obj.y+obj.h)continue;
   const delta=(w.x-q.x)*vx+(w.z-q.z)*vz;
   const cross=abs(obj.s*vx-obj.c*vz),along=abs(obj.c*vx+obj.s*vz);
   const clear=W+obj.a*along+obj.b*cross+.4;
   if(abs(delta)>clear)continue;
   const l=L+obj.b*along+obj.a*cross+.6;
   const center=n.s+(w.x-q.x)*vz-(w.z-q.z)*vx-seat;
   const start=old&&!old.sources.some(o=>o.w===obj.w&&!moved(o,obj.w))?now:0;
   if(start&&center+l<start)continue;
   hits.push({left:center-l,right:center+l,lo:delta-clear,hi:delta+clear,start})
  }
 }
 hits.sort((a,b)=>a.left-b.left);
 const maneuvers=[];
 let penalty=0;
 for(let j=0;j<hits.length;j++){
  const h=hits[j];
  while(j+1<hits.length&&hits[j+1].left<h.right+14){
   const b=hits[++j];
   h.right=max(h.right,b.right);h.lo=min(h.lo,b.lo);h.hi=max(h.hi,b.hi)
  }
  const left=max(h.start+.01,h.left),right=min(end-.01,h.right);
  const runway=min(18,max(9,at((left+right)*.5).speed*1.25));
  const before=j>0?maneuvers.at(-1)?.right:null,after=hits[j+1]?.left;
  const start=max(h.start,left-runway,before?(before+left)*.5:0);
  const finish=min(end,right+runway,after?(after+right)*.5:end);
  const frames=[];
  for(let s=start;s<finish;s+=seat?.23:.7)frames.push([s,at(s)]);
  const local=obstacles.filter(o=>!o.falling&&frames.some(([,q])=>abs(o.x-q.x)<18&&abs(o.z-q.z)<18));
  // Swept vehicle footprint versus oriented wrecks, other road levels,
  // water, bridge edges, buildings and fences on the shoulder.
  function check(m){
   let score=0;
   for(const [s,b] of frames){
    if(s<=m.start||s>=m.end)continue;
    const q=shift({...b},s,m,world),C=cos(q.yaw),S=sin(q.yaw);
    const x=q.x+S*seat,z=q.z-C*seat;
    for(const o of local){
     if(o.y>=q.y+height||q.y>=o.y+o.h)continue;
     const depth=overlap(o,x,z,C,S,W,L);
     if(seat&&depth>-.095)return Infinity;
     if(depth>-.06)score+=16*(1+depth)
    }
    const edge=p?.edges[q.edgeId],elevated=q.y-world.floor(q.x,q.z)>.65;
    if(elevated&&edge){
     const u=(q.x-edge.a[0])*(edge.b[1]-edge.a[1])-(q.z-edge.a[1])*(edge.b[0]-edge.a[0]);
     if(abs(u)>edge.w*(halfRoad[edge.i]-W-.08))return Infinity
    }
    if(!elevated&&p?.river&&G.Geo&&G.Geo.bank(p,[q.x,q.z])<W&&!ford(p,edge))return Infinity;
    for(const i of [-W,0,W]){
     const X=x+i*C,Z=z+i*S;
     // Compare wheels at one station. Along the ford the uphill grade
     // between the bed and front axle is not a lateral drop.
     if(!elevated&&(abs(q.y-b.y)>1.08||abs(world.floor(X,Z)-world.floor(x,z))>.58))return Infinity;
     if(world.hit&&(world.hit(X,q.y+.7,Z)||world.hit(X,q.y+height*.8,Z)))score+=10
    }
   }
   return score
  }
  let best=null,low=Infinity;
  const sides=[h.lo,h.hi].sort((a,b)=>abs(a)-abs(b));
  // Prefer a long approach on the side with more room. Tight streets
  // can need a shorter return. Only gates/yard selection uses the penalty.
  outer:for(const lengthFactor of [1,.75,.54])for(const extra of [0,-.17,.23,-.33,.48,1.05,1.55,2.1,-.67,-1.2,-1.7,-2.3,-3,-4,-5]){
   for(const side of sides){
    const offset=Math.sign(side)*(abs(side)+extra);
    if(abs(side)+extra<=0||abs(offset)>7.1)continue;
    const m={start:left-(left-start)*lengthFactor,end:right+(finish-right)*lengthFactor,left,right,offset};
    const cost=check(m);
    if(cost<low){best=m;low=cost}
    if(!cost)break outer
   }
  }
  if(low)penalty++;
  if(best)maneuvers.push(best)
 }
 // Validate the final path, not just individual offsets. A wreck near
 // a bend can enter the swept hull even when its nearest straight looks
 // clear. Never accept a penalised through-wreck path as a last resort.
 let stop=Infinity;
 for(const {o,s} of sweeps){
  const limit=min(end,s+12,stop);
  for(let t=max(now,s-12);t<=limit;t+=.16){
   const q=at(t);
   for(const m of maneuvers)shift(q,t,m,world);
   if(o.y>=q.y+height||q.y>=o.y+o.h)continue;
   const C=cos(q.yaw),S=sin(q.yaw);
   if(overlap(o,q.x+S*seat,q.z-C*seat,C,S,W,L)<-.055)continue;
   stop=max(now,t-1.6);penalty=Infinity;break
  }
 }
 return {d,maneuvers,penalty,world,sources,stop,now}
}
// The replay updates a wreck in place. Replan for material motion or a
// final settled pose, not each tiny displacement at the end of the skid.
function moved(o,w){
 if(o.detached!=null){
  const a=o.turret,b=w.debris;
  if(o.detached!==!!w.detached||abs(o.roll-(w.roll||0))>.025||!!a!==!!b?.fragment||
     a&&(abs(a.x-b.x)>.04||abs(a.z-b.z)>.04||abs(a.y-b.y)>.1||abs(a.heading-(b.yaw||0))>.012))return true;
  if(abs(w.x-o.x)>.04||abs(w.z-o.z)>.04||abs((w.yaw||0)-o.heading)>.012)return true
 }
 return o.w!==w||o.kind!==w.kind||o.falling!==!!w.falling||o.moving!==!!w.origin||
   abs(w.x-o.x)>.2||abs(w.z-o.z)>.2||abs(w.y-o.y)>.25||abs((w.yaw||0)-o.heading)>.08
}
function sample(route,elapsed,lane,wrecks,base,world,sizes,kind=0,p){
 const q=base(route,elapsed,lane);
 let byLane=memo.get(route);
 if(!byLane)memo.set(route,byLane=new Map());
 const key=kind+lane/2;
 let v=byLane.get(key);
 if(!wrecks.length){
  if(!v||v.sources.length)byLane.set(key,{sources:[],world,penalty:0});
  return q
 }
 if(!v||v.world!==world||v.sources.length!==wrecks.length||v.sources.some((o,i)=>moved(o,wrecks[i]))){
  v=plan(route,lane,kind,wrecks,base,world,sizes,p,v,elapsed);byLane.set(key,v)
 }
 // A new obstruction can appear after departure. Decelerate to a stop
 // short of the first conflict, without moving the route clock backward.
 if(v.stop<Infinity){
  const s=convert(route.times,v.d,elapsed),span=min(12,v.stop-v.now);
  if(s>=v.stop-span){
   const k=span?min(1,(s-v.stop+span)/(2*span)):1;
   const at=v.stop-span*(1-k)*(1-k);
   const pose=base(route,convert(v.d,route.times,at),lane);
   for(const m of v.maneuvers)shift(pose,at,m,world);
   pose.blocked=k>=1||s>=v.d.at(-1);pose.speed=pose.blocked?0:pose.speed*(1-k);
   return pose
  }
 }
 if(!v.maneuvers.length)return q;
 const s=convert(route.times,v.d,elapsed);
 for(const m of v.maneuvers)shift(q,s,m,world);
 return q
}
function penalty(route,lane=0,kind=0){return memo.get(route)?.get(kind+lane/2)?.penalty||0}
G.RideAvoidance={sample,penalty}
})(globalThis);
