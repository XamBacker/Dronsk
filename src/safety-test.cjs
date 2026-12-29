'use strict';
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./Source/Rules');require('./Campaign');
const C=Campaign,rand=()=>0,tr={update(){return []},cars:[],cargo(o){return {route:{seconds:240},gate:2}}};
let prev=null,n=0,least=Infinity;
for(const a of p.groups)for(const b of p.groups){
 const s=[a,b].flatMap(g=>[g.v,...g.targets].map(([x,z])=>({x,z,active:true})));
 for(let i=0;i<8;i++){
  const t=CityTrips.random(p,prev,Math.random,s);
  assert(CityTrips.valid(p,t)&&CityTrips.clearStart(p,t.yard,s));
  const dist=Math.min(...s.map(o=>C.dist(p.starts[t.yard],o)));
  assert(dist>=110);least=Math.min(least,dist);n++;prev=t
 }
}
const s=C.fresh(p),o=s.objects[0];C.damage(s,o);const pin=[o.x,o.z];
assert.deepEqual(o.destroyedAt,pin);
const spot={x:o.x,z:o.z};
C.advance(p,s,tr,840,spot,rand,spot);assert(!o.active&&!o.delivery);
o.x+=6;assert.deepEqual(o.destroyedAt,pin);
o.delivery={};tr.update=()=>[{age:211,objectId:o.id}];
C.advance(p,s,tr,1,{x:0,z:0},rand,spot);
assert(!o.active&&!o.delivery);assert.deepEqual(o.destroyedAt,pin);
C.offline(s,s.left+86401,rand,spot,spot);assert(!o.active);
C.offline(s,s.left+86401,rand);assert(o.active);assert.equal(o.destroyedAt,null);
C.damage(s,o);o.delivery={};C.advance(p,s,tr,1,spot,rand);assert(!o.active&&!o.delivery);
o.delivery={};C.advance(p,s,tr,1,null,rand);assert(o.active&&!o.destroyedAt);
assert(!CityTrips.clearStart(p,0,[{...p.starts[0],active:true}]));
assert(CityTrips.clearStart(p,0,[{...p.starts[0],active:false}]));
console.log({n,least,oldPin:'fixed',repair:'guarded at dispatch, arrival, offline'});
