const p=require('./world-env.cjs'), assert=require('node:assert/strict');require('./DronWorld');
const w=DronWorld.build(p,{tri(){},quad(){},box(){}}), n=p.nodesList.length;
let total=0,bad=[], heights=new Map();
for(const e of p.edges){
 for(const [k,q] of [[e.u,e.a],[e.v,e.b]]){
  const y=w.road(...q,e.id);if(!heights.has(k))heights.set(k,[]);heights.get(k).push([e.id,...q,y])
 }
 const count=Math.ceil(e.w/.75),u=(e.b[1]-e.a[1])/e.w,v=(e.a[0]-e.b[0])/e.w;
 for(let j=0;j<=count;j++)for(let d of [-1.25,1.25]){
  let [x,z]=Geo.mix(e.a,e.b,j/count),y=w.road(x,z,e.id);
  total++;x+=d*u;z+=d*v;
  if([.73,1.9,3.8].some(h=>w.hit(x,y+h,z)))bad.push([e.id,x.toFixed(1),z.toFixed(1),y.toFixed(1),d])
 }
}
console.log('crossings',total,'bad',bad.length, bad.slice(0,20));
console.log('jumps',[...heights.values()].filter(pts=>Math.max(...pts.map(p=>p[3]))-Math.min(...pts.map(p=>p[3]))>.04));
