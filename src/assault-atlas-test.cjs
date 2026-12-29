'use strict';
// Run with node assault-atlas-test.cjs. No screenshots, saves or network required.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./AssaultAtlas');
const nodes=p.nodesList;
const xy=id=>Number.isInteger(id)?nodes[id].a:id;
const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const gap=(v,a,b)=>d(v,Geo.project(v,a,b));
function intersects([a,b],[c,d]){
 return orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0||
  Math.min(gap(a,c,d),gap(b,c,d),gap(c,a,b),gap(d,a,b))<1e-5
}
const intersectsAny=(A,B)=>A.some(a=>B.some(b=>intersects(a,b)));
const segments=points=>points.slice(1).map((b,i)=>[points[i],b]);
function side([x,z]){
 const r=p.river;
 let i=1;
 while(i+1<r.length&&x>r[i][0])i++;
 const a=r[i-1],b=r[i];
 return z<a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])?'north':'south'
}
const ford=nodes.find(n=>d(n.a,p.ford)<.01).i;
const crossings=p.edges.filter(e=>side(e.a)!==side(e.b));
assert.equal(crossings.length,3);
// Count only forks on the bank, using the submerged fork as distance 0
// for all three approaches. The first dry northern junction is node 99.
function rank(sources){
 const queue=sources.slice(),r=nodes.map(()=>Infinity);
 for(const id of queue)r[id]=0;
 for(let h=0;h<queue.length;h++){
  const i=queue[h];
  for(const {to} of nodes[i].e){
   if(i!==ford&&side(xy(i))!==side(xy(to)))continue;
   const n=r[i]+Number(nodes[to].e.length>=3);
   if(n<r[to]){r[to]=n;queue.push(to)}
  }
 }
 return r
}
const entries=nodes.filter(n=>n.e.length===1).map(n=>n.i);
const sources=crossings.flatMap(e=>e.u===ford||e.v===ford?[ford]:[e.u,e.v]);
const fromCross=rank(sources),fromGate=rank(entries);
let count=0;
for(const bank of ['north','south']){
 const plans=AssaultAtlas.forBank(bank);
 const keys=bank==='north'?['NE2','NB1','SB2','SE1']:['SE2','SB1','NB2','NE1'];
 assert.deepEqual(plans.map(s=>s.key),keys);
 for(const [stage,s] of plans.entries()){
  const label=bank+' '+s.key,boundary=segments(s.front),cross=stage===1||stage===2;
  const depth=stage%2?1:2,steps=cross?fromCross:fromGate;
  assert.equal(s.depth,depth);
  assert.equal(s.bank===bank,stage<2);
  assert.deepEqual(s.posts,nodes.filter(n=>side(n.a)===s.bank&&n.e.length>=3&&steps[n.i]===depth).map(n=>n.i),label);
  const expected=cross?sources.filter(i=>i===ford||side(xy(i))===s.bank):entries.filter(i=>side(xy(i))===s.bank);
  assert.deepEqual(new Set(s.anchors.map(a=>a.origin)),new Set(expected));
  if(cross)assert.equal(s.anchors.filter(a=>a.origin===ford).length,s.bank==='north'?1:2);
  for(const a of s.anchors){
   assert(s.posts.includes(a.node)&&s.front.some(b=>d(b,xy(a.node))<.001),label);
   assert.equal(steps[a.watch],depth-1);
  }
  const rings={};
  for(const team of ['friendly','enemy']){
   const list=s[team];
   assert(list.length===6||list.length===7,label);
   assert.equal(list.length,s.links[team].length);
   rings[team]=list.map((ring,i)=>{
    const tag=label+' '+team+' '+i;
    const joins=s.links[team][i];
    assert(ring.some(Number.isInteger)||joins.length,tag+' is disconnected from roads');
    for(const {at,edge} of joins){
     const e=p.edges[edge],a=ring[at];
     assert(Array.isArray(a)&&gap(a,e.a,e.b)<.8,tag+' has a misplaced link');
    }
    const coords=ring.map(xy);
    assert(coords.every(v=>side(v)===s.bank),tag+' wrong bank');
    const edges=segments(coords.concat([coords[0]]));
    for(let j=0;j<edges.length;j++){
     const a=ring[j],b=ring[(j+1)%ring.length];
     if(Number.isInteger(a)&&Number.isInteger(b))assert(nodes[a].e.some(e=>e.to===b),tag+' missing road');
     assert(d(...edges[j])>.1,tag+' zero-length edge');
     for(let k=j+2;k<edges.length;k++)if(j!==0||k!==edges.length-1)
      assert(!intersects(edges[j],edges[k]),tag+' self-intersection')
    }
    assert(!intersectsAny(boundary,edges),tag+' crosses front');
    count++;return edges
   });
   for(const ring of rings[team])assert(rings[team].some(q=>q!==ring&&intersectsAny(ring,q)),label+' isolated loop')
  }
  assert(!intersectsAny(rings.friendly.flat(),rings.enemy.flat()),label+' routes cross')
 }
 const next=AssaultAtlas.forBank(bank);
 plans[0].front[0][0]=-1;plans[0].enemy[0].pop();
 assert(next[0].front[0][0]>=0&&next[0].enemy[0].length!==plans[0].enemy[0].length)
}
assert.equal(count,102);
console.log('AssaultAtlas: 8 plans, 3 crossings, 102 closed routes. OK');
