const p=require('./world-env.cjs'),assert=require('node:assert/strict');
require('./DronWorld');
let total=0,lod=0,vcount=0;
function measure(n,args){
 total+=n;if(this.near)lod+=n;
 if(!args.flat().every(v=>typeof v==='string'?/^#[0-9a-f]{6}$/i.test(v):Number.isFinite(v)))throw Error(JSON.stringify(args));
}
const m={tri(...v){measure.call(this,1,v)},quad(...v){measure.call(this,2,v)},box(...v){measure.call(this,12,v)}};
console.time('build');
const w=DronWorld.build(p,m);
console.timeEnd('build');
console.log({total,lod});
let crashes=[],worst=0;
for(let e of p.edges){
 let n=Math.ceil(e.w/.75),prev=w.road(...e.a,e.id);
 for(let j=0;j<=n;j++){
  const [x,z]=Geo.mix(e.a,e.b,j/n),y=w.road(x,z,e.id);
  assert(Number.isFinite(y));
  if([.65,1.9,3.8].some(d=>w.hit(x,y+d,z))) {crashes.push([e.id,e.i,Math.round(x),Math.round(z),y.toFixed(1),[.65,1.9,3.8].map(d=>w.hit(x,y+d,z)?1:0).join('')]);break}
  worst=Math.max(worst,Math.abs(y-prev)*n/e.w);prev=y;
 }
}
console.log('crashes:',crashes.length,crashes,'slope',worst);
console.log('yards',p.yards.map(v=>[...v.map(Math.round),Math.round((w.roof(...v)-w.floor(...v))*10)/10]));
console.log('grounds',p.high.map(v=>[v.name,Math.round(w.roof(...v.v)-w.floor(...v.v)),v.targets?.map(t=>Math.round(w.roof(...t)-w.floor(...t)))]));
