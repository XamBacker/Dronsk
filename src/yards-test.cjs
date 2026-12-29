'use strict';
// Run separately with node yards-test.cjs. Use the same streets, mesh builder
// and collision volumes as the application, including the raised roofline.
const p=require('./world-env.cjs'),assert=require('node:assert/strict');
require('./DronWorld');
let result,fields,added=0,near=0,leafQuads=0;
const base=VitokBuildings.build;
VitokBuildings.build=(p,m,ctx)=>{
 const quads=m.quad;
 m.quad=function(...v){
  if([30,60,90].includes(this.material))leafQuads++;
  for(const a of v.slice(0,4))assert(a.every(Number.isFinite));
  added+=2;if(this.near)near+=2
 };
 base(p,m,{...ctx,inspectYards:(s,f)=>{result=s;fields=f}});
 m.quad=quads
};
const w=DronWorld.build(p,{tri(){},quad(){},box(){},original(){}});
assert(result.fences>1800&&result.metres>6000);
assert(result.gardens>=220&&result.rows>=800&&leafQuads>4000);
assert(result.cottageTrees>150&&result.cityTrees>=25);
assert(result.racks>0&&result.props>60);
assert(near/added>.74,'LOD coverage');
let samples=0;
for(const t of fields)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
 const u=t.u*i,v=t.v*j,q=[t.x+u*t.c-v*t.s,t.z+u*t.s+v*t.c];
 assert(!w.roadNear(q,.4));assert(VitokStarts.clear(p,...q,.2));samples++
}
const slabs=p.sites.filter(q=>q.type==='slab');
assert.equal(slabs.length,4);
const heights=slabs.map(({x,y,angle})=>{
 const q=[x+6*Math.sin(angle),y-6*Math.cos(angle)];
 return w.roof(...q)-w.floor(...q)
});
for(const [i,n] of [9,10,12,9].entries())assert(heights[i]>=.5+2.96*n);
let entrances=0;
for(const site of p.sites.filter(s=>s.type==='court')){
 for(const wing of CityCourts.wings(site)){
  const previous=wing.half+wing.pitch;
  assert.equal(wing.bays,3+Math.max(0,Math.round((previous-14.52)/3.45))-1);
  assert(wing.half>wing.portal+6);
  assert(Math.abs(wing.portal-3.04966666666)<1e-5);
  entrances++
 }
}
assert.equal(entrances,16);
console.log({...result,samples,entrances,heights:heights.map(v=>v.toFixed(2)),leafQuads,added,near});
