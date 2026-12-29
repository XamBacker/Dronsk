'use strict';
// Regression for the silo passage and the two withdrawals which used to
// block forever. Drive the actual street graph, with no FPV intervention.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultLogistics','AssaultFlow'])require('./'+f);
const terrain=DronWorld.build(p,{box(){},quad(){},tri(){}});
eval(fs.readFileSync('AssaultRoads.js','utf8').replace('return {step,cars,draw,kill,bank,',
 'return {openVerge,bayFree,units,pending,route,flow,step,cars,draw,kill,bank,'));
for(const index of [1,2,3]){
 let seed=3502*index+566;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const tr=DronTraffic.create(p,terrain,null,true);
 tr.wrecks=(p.blockade||[]).map(w=>({...w,y:terrain.floor(w.x,w.z)}));
 const stage=[];
 let order=0;
 const r=AssaultRoads.create(p,terrain,null,tr,{bank:'south',onMove(type,c,t,info){
  if(type==='stage')stage.push(info.line);
  if(type==='verge')assert.notEqual(p.edges[c.edgeId]?.site,'Элеватор','parking blocked the silo passage');
  if(type==='resume')assert(r.cars.some(a=>a.id===info.by&&a.friendly&&(a.kind===5||a.kind===7)));
  if(type==='gone'){
   const k=c.kind===7?2:c.kind===5?1:0;
   assert(k>=order);order=k
  }
 }});
 // Silo contains a chain of tiny edges. Reserve the full arm, not
 // just each segment longer than a vehicle. No parked truck in the arm.
 const ids=[328,329,330,331,332,333,334,335,336];
 const forward=r.route(ids),backward=r.route(ids.slice().reverse());
 const vehicle=route=>({c:{route},s:0,alive:true,halfLength:3,still:0});
 const a=vehicle(forward),b=vehicle(backward),other=vehicle(forward);
 for(const id of forward.ids){
  const edge=p.edges[id];assert.equal(edge.site,'Элеватор');
  const [x,z]=edge.a;
  assert(!r.openVerge({x,z,y:terrain.floor(x,z),edgeId:id}))
 }
 assert.equal(r.flow.gate(a,0),Infinity);
 a.s=forward.total*.65;a.still=2;
 assert.equal(r.flow.gate(a,.2),Infinity);
 assert.equal(r.flow.gate(other,.22),0,'queue behind stopped vehicle');
 assert.equal(r.flow.gate(b,.24),0,'head-on admission');
 r.flow.release(a);
 assert.equal(r.flow.gate(b,.25),Infinity);
 r.flow.release(b);
 const guard=r.units.find(u=>u.post);
 assert(!r.bayFree(guard.post,null));
 assert(r.bayFree(guard.post,guard));
 let t=0,scene=null;
 while(!r.failed&&!r.done&&t<1200){
  r.step(.08);t+=.08;
  if(index===1&&!scene&&r.phase===1){
   scene=r.secureBank();
   assert(scene.bridge.ford&&scene.units.length===2);
   assert(scene.units.every(u=>r.cars.includes(u.car)&&!r.friendlySide(u.car.x,u.car.z)));
   assert.equal(r.secureBank(),scene)
  }
 }
 assert(r.done&&!r.failed,'stalled withdrawal '+index+' on line '+r.phase);
 assert.deepEqual(stage,[1,2]);
 console.log('Silo and bank transitions OK',index,Math.round(t),'s')
}
