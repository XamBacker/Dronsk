'use strict';
// Exercise the original graph without rendering, with both starting banks.
// Disable gunfire only so we can reproduce losses at an exact point in time.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
const terrain=DronWorld.build(p,{box(){},quad(){},tri(){}});
const map={...terrain,hit:()=>true};
let seed=51;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
for(const bank of ['north','south'])for(const survives of [true,false]){
 const [entry,...plans]=AssaultAtlas.forBank(bank),nodes=p.nodesList.length;
 const events=[],orders=[];
 const traffic=DronTraffic.create(p,map,null,true);
 const army=AssaultRoads.create(p,map,null,traffic,{bank,
  onMove(type,c,t,info){events.push({type,c,t,...info})},
  onEvent(key){orders.push(key)}
 });
 const foes=()=>army.cars.filter(c=>!c.friendly);
 const log=type=>events.filter(e=>e.type===type);
 const wait=(fn,limit=450)=>{
  let n=0;
  while(!fn()&&n++<limit*4&&!army.failed&&!army.done)army.step(.25);
  assert(fn(),bank+' phase '+army.phase+' '+fn);
 };
 const gates=army.entries.slice();
 assert.equal(gates.length,3);assert.equal(new Set(gates).size,3);
 assert(gates.every(id=>entry.anchors.some(a=>a.origin===id)));
 const last=foes().find(c=>c.kind===7);
 for(const c of foes())if(c!==last)army.kill(c);
 army.step(.1);
 assert.equal(army.phase,0,'no entry spawn may capture a line');
 assert(!army.secured);
 wait(()=>army.phase===1);
 assert.deepEqual(foes(),[last]);
 if(survives){
  // A single defender reaching the other bank must not generate a pair.
  wait(()=>log('ready').length===1);
  assert.deepEqual(foes(),[last]);
  assert.equal(log('replacement').length,0);
  assert(army.posts[1].includes(log('position').at(-1).node));
 }else{
  // External removal through the regular traffic interface in transit.
  wait(()=>last.action==='redeploy');
  traffic.kill(last);
  army.step(0);
  assert.deepEqual(foes().map(c=>c.kind).sort(),[5,7]);
  assert.deepEqual(log('replacement').map(e=>e.line),[1]);
  const pair=foes();
  for(let i=0;i<50;i++)army.step(0);
  assert.deepEqual(foes(),pair);
 }
 // Only a rear pair remains. They must advance beyond their old loop.
 const rear=army.cars.find(c=>c.wave===1&&c.entry!==army.pickup.entry);
 const keepRear=()=>{
  for(const c of army.cars.slice())if(c.friendly&&(c.wave!==1||c.entry!==rear.entry))army.kill(c);
 };
 wait(()=>log('wave').filter(e=>e.wave===2).length===gates.length);
 keepRear();
 for(const c of foes())army.kill(c);
 wait(()=>army.phase===2);
 assert.deepEqual(foes().map(c=>c.kind).sort(),[5,7]);
 assert.deepEqual(log('replacement').map(e=>e.line),survives?[2]:[1,2]);
 wait(()=>log('wave').filter(e=>e.wave===3).length===gates.length);
 keepRear();
 for(const c of foes())army.kill(c);
 army.step(0);
 assert(!army.done,'must physically reach the last line');
 wait(()=>army.done);
 assert.equal(army.phase,3);
 assert.equal(foes().length,0);
 assert.deepEqual(log('occupied').map(e=>e.line),[0,1,2]);
 assert.deepEqual(log('stage').map(e=>e.key),plans.slice(1).map(a=>a.key));
 assert.deepEqual(army.entries,gates);
 assert.equal(log('wave').length,3*gates.length);
 for(const origin of gates){
  const waves=log('wave').filter(e=>e.gate===origin);
  assert.deepEqual(waves.map(e=>e.wave),[1,2,3]);
  for(let i=1;i<3;i++)assert(waves[i].t>=log('occupied')[i-1].t);
 }
 assert.equal(p.nodesList.length,nodes,'yard points leaked into normal traffic');
 assert.deepEqual(orders.filter(e=>/reserve/i.test(e)),['reserve','lastReserve']);
 console.log(bank,survives?'one survivor':'last unit lost in transit','3 waves, rear relief and victory OK');
}
