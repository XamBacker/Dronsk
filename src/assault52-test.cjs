'use strict';
// The first exchange must take place on the approach to a river crossing.
// Follow individual attackers and defenders, not just totals for each team.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
const heavy=c=>c.kind===5||c.kind===7;
const at=(c,point)=>Math.hypot(c.x-point[0],c.z-point[1])<.003;
for(const bank of ['north','south']){
 let seed=bank==='north'?1751:3502;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const traffic=DronTraffic.create(p,world,null,true);
 traffic.wrecks=(p.blockade||[]).map(w=>({...w,y:world.floor(w.x,w.z)}));
 const [entry,first]=AssaultAtlas.forBank(bank);
 const positions=[],posts=new Map(),contacts=new Map(),waves=new Set(),origins=new Set(),moves=new Map(),parking=new Set();
 let time=0,ambushes=0,answers=0,direct=0,completed=0,relocations=0;
 const assault=AssaultRoads.create(p,world,null,traffic,{bank,
  onMove(type,c,t,info){
   if(type==='wave'){waves.add(info.wave);origins.add(info.gate)}
   if(type==='position'){
    assert.equal(info.line,0);
    assert.equal(info.rank,1);
    // Initial assignments fire before create() returns its allowed post set.
    positions.push(info.node);
    assert(first.anchors.some(a=>a.watch===info.watch));
    if(posts.has(c)){
     assert.equal(c.action,'park');
     assert.deepEqual(info.a,moves.get(c));
     moves.delete(c);
     parking.add(c)
    }else{
     assert.equal(c.action,'hidden');
     assert(at(c,info.a))
    }
    posts.set(c,info)
   }
   if(type==='redirectBay'){
    assert.equal(c.action,'relocate');
    assert.deepEqual(moves.get(c),info.from);
    assert.notDeepEqual(info.from,info.to);
    moves.set(c,info.to)
   }
   if(type==='relocate'){
    assert.equal(c.action,'hidden');
    assert(!contacts.has(c)&&!moves.has(c)&&!parking.has(c));
    assert.deepEqual(info.from,posts.get(c).a);
    assert(at(c,info.from)&&!at(c,info.to));
    moves.set(c,info.to)
   }
   if(type==='rollOut'){
    assert(!moves.has(c)&&!parking.has(c)&&!contacts.has(c));
    assert.equal(c.action,'out');
    assert(at(c,posts.get(c).a));
    const target=traffic.cars.find(v=>v.id===info.target);
    assert(target.friendly&&heavy(target)&&target.s>19);
    contacts.set(c,{fired:0,back:false,responded:false})
   }
   if(type==='reverse'){
    assert.equal(c.action,'back');
    contacts.get(c).back=true
   }
   if(type==='shelter'){
    const q=contacts.get(c);
    assert(at(c,posts.get(c).a)&&c.action==='hidden');
    if(parking.delete(c)){
     assert(!q);
     relocations++
    }else{
     assert(q?.back);
     if(q.responded)completed++;
     contacts.delete(c)
    }
   }
  },
  onFire(a,b){
   assert(heavy(a)&&heavy(b)&&a.speed===0&&a.friendly!==b.friendly);
   if(!a.friendly){
    assert.equal(a.action,'fire');
    assert(at(a,posts.get(a).b));
    const q=contacts.get(a);
    assert(q&&!q.back&&++q.fired<=2);
    q.shot=time;q.victim=b;ambushes++;
   }else{
    const q=contacts.get(b);
    assert(q?.fired&&time-q.shot<=4.001);
    assert(['fire','back'].includes(b.action));
    assert(a.puffs?.length);
    if(a===q.victim)direct++;
    q.responded=true;answers++
   }
  }
 });
 assert.equal(posts.size,DronTraffic.STREET_CARS);
 assert.equal(origins.size,3);
 assert.deepEqual(origins,new Set(assault.entries));
 for(const id of origins)assert(entry.anchors.some(a=>a.origin===id));
 for(;time<180;time+=.08)assault.step(.08);
 assert(positions.every(id=>assault.posts[0].includes(id)));
 assert.equal(assault.phase,0);
 assert.deepEqual([...waves],[1]);
 assert(direct>0,'no attacked armor returned fire on '+bank);
 assert(completed>0,'no full shoot, reply and reverse cycle on '+bank);
 assert(relocations>0,'no successful changes of cover');
 console.log(bank,{ambushes,answers,direct,completed,relocations})
}
