'use strict';
// Run on the normal Dronsk graph, including both banks and the ford.
// A run without line of sight leaves every vehicle alive until evacuation.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
const terrain=DronWorld.build(p,{box(){},quad(){},tri(){}});
const heavy=c=>c.kind===5||c.kind===7;
const count=DronTraffic.STREET_CARS;
const near=(x,y)=>assert(Math.abs(x-y)<1e-5,x+' ≠ '+y);
// Patrols can start at any port and run in either direction. Verify their
// closed suffix at assignment, before turn/obstacle avoidance changes it.
function checkLap(route,loop){
 const ids=loop.ids,n=ids.length;
 const suffix=route.slice(-n-1),start=ids.indexOf(suffix[0]);
 assert(n>=3&&start>=0&&suffix.length===n+1);
 assert([1,-1].some(spin=>suffix.every((id,i)=>id===ids[(start+i*spin+n)%n])),
        'assigned street sequence differs from circuit '+loop.index);
}
function run(bank,blind){
 let seed=bank==='north'?1751:3502;
 const draws=[];
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const map=blind?{...terrain,hit:()=>true}:terrain;
 const traffic=DronTraffic.create(p,map,null,true);
 traffic.wrecks=(p.blockade||[]).map(w=>({...w,y:map.floor(w.x,w.z)}));
 const atlas=AssaultAtlas.forBank(bank).slice(1);
 const log=[],bays=new Map(),moving=new Set(),back=new Set(),volleys=new Map(),relocating=new Map();
 let returned=0,backwards=0,shots=0,answers=0;
 const rolls=new Set();
 const roads=AssaultRoads.create(p,map,null,traffic,{bank,
  rng(){const q=Math.random();draws.push(q);if(draws.length>3)draws.shift();return q},
  onMove(event,c,t,d){
   const e={event,c,t,...d};
   log.push(e);
   if(event==='circuit'||event==='supplyRoute')e.route=c.route.seq.slice();
   if(event==='supplyRoute'){
    assert.equal(c.role,'logistics');
    assert.equal(d.team,c.friendly?'friendly':'enemy');
    assert.notEqual(d.depot,d.supply);
    // Inspect the actual closed suffix, not the assigned vehicle index.
    const seq=c.route.seq,j=seq.lastIndexOf(seq.at(-1),seq.length-2);
    assert(j>=0);
    const loop=seq.slice(j,-1);
    assert(loop.length>=3&&loop.includes(d.depot)&&loop.includes(d.supply));
    e.ring=loop.sort((a,b)=>a-b).join(',')
   }else if(event==='relocate'){
    assert.equal(c.role,'ambush');
    assert(!relocating.has(c)&&!moving.has(c)&&!back.has(c));
    assert.deepEqual(bays.get(c),d.from);
    assert.notDeepEqual(d.from,d.to);
    relocating.set(c,d.to)
   }else if(event==='redirectBay'){
    assert.equal(c.action,'relocate');
    assert.deepEqual(relocating.get(c),d.from);
    assert.notDeepEqual(d.from,d.to);
    assert(log.some(e=>e.event==='verge'&&e.c.friendly));
    relocating.set(c,d.to)
   }else if(event==='position'){
    e.relocated=relocating.has(c);
    if(e.relocated){
     assert.equal(c.action,'park');
     assert.deepEqual(relocating.get(c),d.a);
     relocating.delete(c)
    }
    assert(!c.friendly&&heavy(c));
    assert.equal(d.rank,[1,2,1][d.line]);
    moving.delete(c);back.delete(c);
    assert(Math.hypot(d.a[0]-d.b[0],d.a[1]-d.b[1])>=8);
    bays.set(c,d.a);
   }else if(event==='rollOut'){
    assert(!blind&&bays.has(c)&&!moving.has(c));
    moving.add(c);volleys.set(c,0);
   }else if(event==='reverse'){
    assert(moving.has(c));back.add(c);
   }else if(event==='shelter'){
    const [x,z]=bays.get(c);
    assert(Math.hypot(c.x-x,c.z-z)<.003);
    if(back.delete(c)){returned++;moving.delete(c)}
   }else if(event==='smokeTurn'){
    assert(c.friendly&&heavy(c)&&c.puffs.length);
    assert([1,2,3].includes(d.junctions)&&Math.abs(d.spin)===1);
   }
  },
  onFire(a,b,hit){
   assert(!blind&&heavy(a)&&heavy(b)&&a.speed===0&&a.friendly!==b.friendly);
   const roll=draws.at(hit?-1:-3);
   assert.equal(hit,roll<.10);
   rolls.add(a.friendly+'-'+hit);
   assert(Math.cos(a.yaw+a.pan-Math.atan2(b.x-a.x,a.z-b.z))>.998);
   if(a.friendly){answers++;assert(shots>0&&a.puffs.length)}
   else{
    shots++;
    assert(moving.has(a)&&!back.has(a));
    volleys.set(a,volleys.get(a)+1);assert(volleys.get(a)<=2)
   }
  }
 });
 const events=label=>log.filter(e=>e.event===label);
 const start=events('position');
 assert.equal(start.length,count);
 assert(start.every(e=>e.line===0&&e.c.action==='hidden'&&roads.friendlySide(...e.a)));
 const gates=roads.entries.map(i=>p.nodesList[i]);
 assert.equal(gates.length,3);assert.equal(new Set(gates).size,3);
 assert(gates.every(n=>n.e.length===1&&roads.friendlySide(...n.a)));
 for(const n of gates){
  const pair=roads.cars.filter(c=>c.entry===n.i);
  assert.equal(pair.length,2);
  assert(heavy(pair[0])&&!heavy(pair[1]));
  near(pair[0].s-pair[1].s,14);
 }
 // The two southern approaches to the ford have a single river origin.
 const crossingIds=new Set(atlas[0].anchors.map(q=>q.origin));
 assert.equal(crossingIds.size,3);
 for(const origin of crossingIds){
  const anchors=atlas[0].anchors.filter(q=>q.origin===origin);
  assert(start.some(e=>anchors.some(q=>q.node===e.node)),'uncovered crossing '+origin)
 }
 const dt=blind?.073:.08;
 // With the entrance line removed, allow the last engagement to play
 // out if either side has yet to produce both a hit and a miss.
 for(let t=0;t<(blind?2250:1000)&&!roads.done&&!roads.failed;t+=dt){
  if(!blind&&t>=630&&rolls.size===4)break;
  roads.step(dt);
  if(!blind)for(const c of back)if(c.backing&&traffic.cars.includes(c)){
   assert.equal(c.action,'back');
   const [x,z]=bays.get(c);
   assert((x-c.x)*Math.sin(c.yaw)-(z-c.z)*Math.cos(c.yaw)<0);
   backwards++;
  }
 }
 if(!blind){
  assert(returned>0&&backwards>0&&answers>0);
  assert.equal(rolls.size,4);
  assert(events('smokeTurn').length>0);
  return {bank,shots,answers,returned}
 }
 assert(roads.done&&!roads.failed);
 const orders=events('dispatch'),crossed=events('across'),out=events('withdraw'),gone=events('gone');
 const bridge=events('bridge');
 assert.equal(bridge.length,1);
 const supply=events('supplyRoute'),shuttles=supply.filter(e=>e.local),initial=events('position').filter(e=>!e.relocated);
 assert.equal(shuttles.length,3);
 assert.equal(supply.filter(e=>e.line===0&&e.team==='enemy'&&!e.local).length,7);
 assert.equal(orders.length,shuttles.length+2*count);
 assert.equal(crossed.length,shuttles.length);
 assert.deepEqual(new Set(crossed.map(e=>e.c)),new Set(shuttles.map(e=>e.c)));
 assert.equal(gone.length,2*count);
 assert.equal(out.length,2*count);
 assert.equal(new Set(out.map(e=>e.c)).size,2*count);
 assert.deepEqual(new Set(gone.map(e=>e.c)),new Set(out.map(e=>e.c)));
 assert.equal(initial.length,3*count);
 assert.equal(relocating.size,0);
 assert.equal(events('position').length,3*count+events('relocate').length);
 assert(events('relocate').length>0);
 const stages=events('stage');
 assert.deepEqual(stages.map(e=>e.line),[1,2]);
 assert.deepEqual(events('occupied').map(e=>e.line),[0,1,2]);
 assert.deepEqual(events('ready').map(e=>e.line),[1,2]);
 assert.equal(events('replacement').length,0);
 assert.deepEqual(stages.map(e=>e.key),atlas.slice(1).map(a=>a.key));
 const loops=[];
 for(const [line,plan] of atlas.entries()){
  const all=events('circuit').filter(e=>e.line===line);
  assert(all.every(e=>e.team==='friendly'&&e.c.role==='advance'));
  const rings=roads.circuits[line].friendly;
  const fresh=all.filter(e=>e.c.wave===line+1);
  assert.deepEqual(new Set(fresh.map(e=>e.c.entry)),new Set(roads.entries),plan.key+' entries');
  assert.equal(new Set(fresh.slice(0,3).map(e=>e.index)).size,3,plan.key+' first assignment');
  for(const e of all){
   assert(rings[e.index],plan.key+' unknown circuit '+e.index);
   checkLap(e.route,rings[e.index])
  }
  const numbers=[];
  for(const team of ['friendly','enemy']){
   const assigned=supply.filter(e=>e.line===line&&e.team===team);
   const fleet=new Set(assigned.map(e=>e.c));
   const unique=new Set(assigned.map(e=>e.ring));
   numbers.push(unique.size);
   assert.equal(fleet.size,team==='friendly'?gates.length*(line+1):count);
   assert(unique.size>=Math.min(fleet.size,6),plan.key+' '+team+' logistics');
   if(team==='enemy'&&line!==1){
    const yards=line===0?assigned.filter(e=>e.local):assigned;
    const used=new Set(yards.map(e=>e.index)),rings=roads.circuits[line].enemy;
    if(line===0)assert.equal(used.size,3,plan.key+' coastal shuttles');
    else assert.deepEqual(used,new Set(rings.keys()),plan.key+' yards');
    for(const e of yards)checkLap(e.route,rings[e.index])
   }
   for(const action of ['load','unload']){
    const served=new Set(events(action).filter(e=>e.line===line&&fleet.has(e.c)).map(e=>e.c));
    // A depot can be cut off during the entire assignment. The new
    // body clearance takes priority over reaching it through another
    // side's vehicles. Account for each aborted trip individually.
    assert(served.size>0,plan.key+' '+team+' no '+action);
    for(const c of fleet)if(!served.has(c)){
     const task=assigned.find(e=>e.c===c);
     const blocked=events('standOff').filter(e=>e.c===c&&e.line===line&&e.t>=task.t&&e.t<(stages[line]?.t??Infinity));
     assert(c.friendly&&blocked.length>=2&&blocked.every(e=>e.opponent!==c.id),
       plan.key+' '+team+' '+action+' missing without a blocked road '+c.id)
    }
   }
  }
  loops.push(numbers.join('/'));
  assert.equal(new Set(initial.filter(e=>e.line===line).map(e=>e.c)).size,count);
  for(const q of events('position').filter(e=>e.line===line)){
   assert(roads.posts[line].includes(q.node),plan.key+' forbidden post '+q.node);
   assert(plan.anchors.some(a=>a.watch===q.watch))
  }
 }
 for(const records of [events('crossing'),crossed,events('supplyCross')])
  assert.deepEqual(new Set(records.map(e=>e.id)),new Set([34,67,114]));
 const guard=events('ready').at(-1).t;
 assert(out[0].t>=guard&&out[0].t>=stages[1].t+45-1e-6);
 for(let i=0;i<shuttles.length;i++){
  assert(!orders[i].heavy&&orders[i].line===1);
  near(orders[i].t,220+i*50)
 }
 for(let line=1;line<=2;line++){
  const group=orders.filter(e=>e.heavy&&e.line===line);
  assert.equal(new Set(group.map(e=>e.c)).size,count);
  for(const [i,e] of group.entries()){
   assert(e.t>=crossed.at(-1).t);
   const elapsed=e.t-stages[line-1].t;
   assert(elapsed>=8*i-1e-6&&elapsed<=8*i+dt+1e-6,atlas[line].key+' redeployment '+i+' at '+elapsed)
  }
 }
 assert(stages[1].t>=bridge[0].t);
 // Wait for the last vehicle to leave the map before releasing the next class.
 const rank=e=>!heavy(e.c)?0:e.c.kind===5?1:2;
 for(const [category,size] of [count,count/2,count/2].entries()){
  const wave=out.filter(e=>rank(e)===category);
  assert.equal(wave.length,size);
  for(const [i,e] of wave.entries()){
   assert.equal(e.heavy,category>0);
   assert(e.t<gone.find(q=>q.c===e.c).t);
   if(i)assert(e.t-wave[i-1].t>=(category?16:12)-1e-6);
  }
  if(category){
   const last=gone.filter(e=>rank(e)===category-1).at(-1);
   assert(log.indexOf(last)<log.indexOf(wave[0]),'evacuation classes overlap')
  }
 }
 return {bank,loops,relocated:events('relocate').length,exit:gone.length,seconds:Math.round(gone.at(-1).t)}
}
console.log([run('north',false),run('south',false),run('north',true),run('south',true)]);
