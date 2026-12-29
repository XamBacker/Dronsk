'use strict';
// Run with node assault-roads-test.cjs. Use the actual river, ramps,
// blockades and road samplers; stub only rendering and sound.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
const heavy=c=>c.kind===5||c.kind===7;
const aliveEnemy=c=>!c.friendly&&c.kind!==8;
let seed=2026;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const summary=[];
for(const bank of ['north','south']){
 for(const closed of [true,false]){
  const map=closed?{...world,hit:()=>true}:world;
  const traffic=DronTraffic.create(p,map,null,true);
  traffic.wrecks=(p.blockade||[]).map(w=>({...w,y:map.floor(w.x,w.z)}));
  const killed=new Set(),gone=new Set(),shots=new Set(),exploded=new Set();
  let fire=0,elapsed=0;
  const events=new Map(),fired=new Map(),teams=new Map(),ready=new Set([0]),lastLoss=new Map();
  const roads=AssaultRoads.create(p,map,null,traffic,{bank,onEvent(code){
   assert(!events.has(code));events.set(code,elapsed)
  },onMove(type,c,time,detail){
   if(type==='ready'){assert(!ready.has(detail.line));ready.add(detail.line)}
   if(type!=='gone')return;
   assert(!gone.has(c)&&!killed.has(c)&&aliveEnemy(c));
   assert.equal(c.action,'exit');
   assert(!roads.friendlySide(c.x,c.z));
   assert(p.nodesList.some(n=>n.e.length===1&&Math.hypot(n.a[0]-c.x,n.a[1]-c.z)<6));
   gone.add(c)
  },onFire(a,b){
   assert(elapsed-(fired.get(a)??-Infinity)>=(a.friendly?11.9:1.32));
   fired.set(a,elapsed);
   assert(!closed);
   assert(heavy(a)&&heavy(b)&&a.friendly!==b.friendly);
   assert.equal(a.speed,0);
   assert.equal(a.flare,0);
   assert(a.shotPose&&(!a.friendly||a.puffs.length));
   const angle=Math.atan2(b.x-a.x,a.z-b.z);
   assert(Math.cos(a.yaw+a.pan-angle)>.995);
   shots.add(a.friendly);fire++
  },onKill(a,b){
   assert(!closed);
   assert(!killed.has(a)&&!traffic.cars.includes(a));
   assert(heavy(a)&&heavy(b)&&b.friendly!==a.friendly);
   // NPC losses are rate limited per faction. Player strikes bypass the budget.
   assert(elapsed-(lastLoss.get(a.friendly)??-Infinity)>=149.91);
   lastLoss.set(a.friendly,elapsed);
   assert(a!==roads.pickup);
   killed.add(a);
   exploded.add(a.friendly);
   traffic.wrecks.push({x:a.x,y:a.y,z:a.z,yaw:a.yaw,kind:a.kind,edgeId:a.edgeId})
  }});
  assert.equal(roads.bank,bank);
  assert.equal(roads.cars,traffic.cars);
  const gates=roads.entries.map(id=>p.nodesList[id]);
  assert.equal(gates.length,3);
  assert.equal(new Set(gates).size,3);
  assert(gates.every(n=>n.e.length===1&&roads.friendlySide(...n.a)));
  const origins=AssaultAtlas.forBank(bank)[0].anchors.map(q=>q.origin);
  const indices=gates.map(n=>origins.indexOf(n.i));
  assert(Math.min(...indices)>=0&&Math.max(...indices)-Math.min(...indices)===2,'entries must be adjacent');
  const team=roads.cars.filter(c=>c.friendly),foes=roads.cars.filter(aliveEnemy),pickup=roads.pickup;
  assert.equal(team.length,gates.length*2);
  assert(roads.entries.includes(pickup.entry));
  assert(team.every(c=>c.wave===1));
  assert.equal(foes.length,20);
  const local=foes.filter(c=>roads.friendlySide(c.x,c.z));
  const shuttles=3;
  assert.equal(local.length,10+shuttles);
  assert(foes.filter(heavy).every(c=>local.includes(c)));
  assert.equal(foes.filter(c=>!local.includes(c)&&c.role==='logistics').length,10-shuttles);
  for(const c of [...team,...foes])
   assert.equal(c.role,heavy(c)?c.friendly?'advance':'ambush':'logistics');
  assert.equal(foes.filter(heavy).length,10);
  for(const c of foes)assert.equal(c.action,heavy(c)?'hidden':'patrol');
  for(const g of gates){
   const convoy=team.filter(c=>c.entry===g.i);
   assert.equal(convoy.length,2);
   assert.equal(convoy.filter(heavy).length,1);
   assert(convoy.some(c=>!heavy(c)));
   assert(convoy.every(c=>roads.friendlySide(c.x,c.z)));
   if(pickup.entry===g.i)convoy.push(pickup);
   for(const c of convoy)if(!heavy(c))assert(convoy.some(a=>heavy(a)&&a.route===c.route&&a.s>c.s))
  }
  assert(!roads.cars.includes(pickup));
  assert.equal(roads.kill(pickup),false);
  const helicopter={kind:8,friendly:true};
  roads.cars.push(helicopter);
  assert.equal(roads.kill(helicopter),false);
  const roster=new Set([...foes,helicopter]),phases=new Set([0]);
  const start=[pickup.x,pickup.z],lineAt=[0],reserves=new Map();
  const gateCount=gates.length;
  const lostArmor=()=>foes.every(c=>!heavy(c)||killed.has(c)||gone.has(c));
  let previous=0,nextImpact=75,under=0;
  // Resolve a simulated successful player strike every 75 seconds.
  // The blind map instead keeps everyone alive and exercises all exits.
  for(;!roads.done&&!roads.failed&&elapsed<2250;){
   const dt=closed&&bank==='south'&&elapsed<12?1/135:.08;
   roads.step(dt,pickup);elapsed+=dt;
   under=world.roof(pickup.x,pickup.z)>pickup.y+2.55?under+dt:0;
   assert(under<7);
   assert(roads.phase>=previous);
   if(roads.phase!==previous){
    assert.equal(roads.phase,previous+1);
    lineAt[roads.phase]=elapsed;
   }
   // The last defender may also be lost while transferring to the next line.
   const added=roads.cars.filter(c=>aliveEnemy(c)&&!roster.has(c));
   if(added.length){
    assert(roads.phase>0&&roads.phase<3&&ready.has(roads.phase));
    assert(lostArmor()&&!reserves.has(roads.phase));
    assert.deepEqual(added.map(c=>c.kind).sort(),[5,7]);
    for(const c of added){roster.add(c);foes.push(c)}
    reserves.set(roads.phase,added);
   }
   previous=roads.phase;phases.add(previous);
   assert.equal(pickup,roads.pickup);
   assert(Number.isFinite(pickup.x+pickup.y+pickup.z+pickup.speed+pickup.yaw));
   for(const c of roads.cars){
    if(!roster.has(c)){
     assert(c.friendly&&gates.some(g=>g.i===c.entry));
     assert(c.wave>=1&&c.wave<=3);
     assert.equal(c.wave,roads.phase+1,"wave belongs to current line");
     assert(elapsed>=lineAt[c.wave-1]);
     const key=c.entry+':'+c.wave;
     if(c.wave>1){
      const prev=teams.get(c.entry+':'+(c.wave-1));
      assert(prev&&elapsed>prev.time);
      assert(prev.pair.every(a=>killed.has(a)||a.s>36))
     }
     if(!teams.has(key))teams.set(key,{time:elapsed,pair:[]});
     const {time,pair}=teams.get(key);
     assert.equal(time,elapsed);
     pair.push(c);assert(pair.length<=2);
     roster.add(c)
    }
    assert(!killed.has(c));
    if(!aliveEnemy(c))continue;
    if(roads.phase===0&&heavy(c))assert(roads.friendlySide(c.x,c.z));
    if(roads.phase>=1&&!heavy(c))assert(!roads.friendlySide(c.x,c.z));
    if(ready.has(1))assert(!roads.friendlySide(c.x,c.z));
    if(roads.phase<2)assert(!gone.has(c))
   }
   for(const c of foes){
    if(killed.has(c)||roads.cars.includes(c))continue;
    assert(gone.has(c));
    assert(c.phase>=c.route.total-.01);
    assert(!roads.friendlySide(c.x,c.z));
    assert(roads.phase>=2)
   }
   if(!closed&&elapsed>=nextImpact){
    const c=roads.cars.filter(aliveEnemy).sort((a,b)=>
     Math.hypot(a.x-pickup.x,a.z-pickup.z)-Math.hypot(b.x-pickup.x,b.z-pickup.z))[0];
    if(c){killed.add(c);assert(roads.kill(c))}
    nextImpact+=75
   }
   if(!closed){
    const items=[],lights=[];
    roads.draw(items,lights,null,pickup);
    for(const f of [...items,...lights])assert(Number.isFinite(f.x+f.y+f.z))
   }
  }
  assert(roads.done&&roads.phase===3);
  assert.deepEqual(roads.entries,gates.map(n=>n.i));
  assert(!roads.cars.some(aliveEnemy)&&roads.cars.includes(helicopter));
  assert(Math.hypot(pickup.x-start[0],pickup.z-start[1])>25);
  if(closed){
   assert.equal(fire,0);
   assert.equal(gone.size,foes.length);
   assert.equal(killed.size,0);
   assert.deepEqual([...phases],[0,1,2,3]);
   assert.deepEqual([...ready],[0,1,2]);
   assert.equal(teams.size,3*gateCount);assert.equal(reserves.size,0);
   for(const {pair} of teams.values()){
    assert.equal(pair.length,2);
    assert.equal(pair.filter(heavy).length,1)
   }
   for(const [phase,key] of ['reserve','lastReserve'].entries()){
    assert(events.get(key)>=lineAt[phase+1]-.1&&events.get(key)<lineAt[phase+2]);
   }
   assert(!events.has('midReserve'));
   assert(events.get('bank')>300&&events.get('retreat')>events.get('bank'));
   assert(events.get('guard')>events.get('retreat'));
   assert(!events.has('losses'))
  }else{
   assert.equal(shots.size,2);
   assert(events.has('bank')&&events.has('reserve'));
   assert(exploded.size>0)
  }
  summary.push({bank,closed,seconds:Math.round(elapsed),shots:fire,kills:killed.size})
 }
}
// Reserves come with captured lines only. The pickup and helicopter never hold one.
for(const bank of ['north','south']){
 const map={...world,hit:()=>true};
 const roads=AssaultRoads.create(p,map,null,DronTraffic.create(p,map,null,true),{bank});
 const helicopter={kind:8,friendly:true};roads.cars.push(helicopter);
 const live=roads.cars.filter(c=>c.friendly&&c!==helicopter);
 assert.equal(roads.entries.length,3);
 assert.equal(live.length,roads.entries.length*2);
 assert.deepEqual(new Set(live.map(c=>c.entry)),new Set(roads.entries));
 for(const c of live){assert.equal(c.wave,1);assert(roads.kill(c));assert(!roads.kill(c))}
 roads.step(0);assert(roads.failed&&!roads.done);
 roads.step(180);
 assert(roads.failed&&roads.cars.includes(helicopter));
 assert(!roads.cars.some(c=>c.friendly&&c!==helicopter));
 // Clearing one line is not victory. The next one must have one tank and
 // one APC, even if the player destroyed all previously available units.
 const fast=AssaultRoads.create(p,map,null,DronTraffic.create(p,map,null,true),{bank});
 for(let phase=0;phase<=2;phase++){
  const defenders=fast.cars.filter(aliveEnemy);
  if(phase)assert.deepEqual(defenders.map(c=>c.kind).sort(),[5,7]);
  for(const c of defenders)assert(fast.kill(c));
  fast.step(0);assert(!fast.failed);
  if(phase<2){
   assert(!fast.done);
   for(let second=0;fast.phase===phase&&second<600;second++)fast.step(1);
   assert.equal(fast.phase,phase+1);
   // With no defenders, capture may occur while the previous wave still
   // occupies the entry points. Its successors must follow once clear.
   const wave=()=>fast.cars.filter(c=>c.friendly&&c.wave===phase+2);
   for(let second=0;!wave().length&&second<15;second++)fast.step(.5);
   assert.equal(fast.phase,phase+1);
   assert(wave().length>=2);
  }
 }
 for(let second=0;!fast.done&&second<600;second++)fast.step(1);
 assert(fast.done&&fast.phase===3)
}
console.table(summary);
