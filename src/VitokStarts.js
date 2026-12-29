/* Off-road launch clearings. The road graph and its pickup nodes stay intact. */
(function(G){
'use strict';
const placements=[[190,334,56],[257,232,74],[496,217,110],[685,333,76],[569,596,300],[295,679,244.5],[704,669,302],[381,662,80],[132,733,272],[621,192,246]];
function prepare(p){
 if(p.starts)return p;
 p.starts=placements.map(([x,z,degrees])=>({x,z,yaw:degrees*Math.PI/180}));
 // Thin only the undergrowth where a crown could clip the launch line.
 if(p.wildTrees)p.wildTrees=p.wildTrees.filter(([x,z,r])=>clear(p,x,z,r));
 return p
}
function clear(p,x,z,r=0){
 if(!p?.starts)return true;
 for(const start of p.starts){
  const u=x-start.x,v=z-start.z;
  if(u*u+v*v>(84+r)**2)continue;
  const dx=Math.sin(start.yaw),dz=-Math.cos(start.yaw);
  const t=Math.max(0,Math.min(78,u*dx+v*dz));
  const pad=r+(t<=4?4.1:2.55);
  if((u-t*dx)**2+(v-t*dz)**2<pad*pad)return false
 }
 return true
}
function nearest(p,x,z,r=20){
 let best=-1;
 p.yards.forEach(([a,b],i)=>{
  const s=p.starts?.[i];
  const d=Math.min(Math.hypot(a-x,b-z),s?Math.hypot(x-s.x,z-s.z):Infinity);
  if(d<r){best=i;r=d}
 });
 return best
}
G.VitokStarts={prepare,clear,nearest}
})(globalThis);

