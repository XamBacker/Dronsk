'use strict';
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
function graph(points,segments){
 const nodesList=points.map((a,i)=>({i,a,e:[]}));
 const edges=segments.map(([u,v,i=0],id)=>{
  const a=points[u],b=points[v],w=Math.hypot(a[0]-b[0],a[1]-b[1]);
  nodesList[u].e.push({id,to:v,i,w});nodesList[v].e.push({id,to:u,i,w});
  return {a,b,u,v,i,w,id}
 });
 return {nodesList,edges}
}
// A road becomes dangerous only after a shot. Neither a permanent threat nor
// foreknowledge of the unit behind the wall should influence this search.
{
 const map=graph([[0,0],[50,0],[100,0],[0,30],[100,30]],[[0,1],[1,2],[0,3],[3,4],[4,2]]);
 const traffic={wrecks:[]},flow=AssaultFlow.create(map,[],traffic);
 assert.deepEqual(flow.path(0,2,0),[1,2]);
 flow.observe({x:20,z:0},{x:80,z:0},1);
 assert.deepEqual(flow.path(0,2,1),[3,4,2]);
 assert.deepEqual(flow.path(0,2,1,{aware:false}),[1,2]);
 assert.deepEqual(flow.path(0,2,1,{allowed:new Set([0,1])}),[1,2]);
 assert.deepEqual(flow.path(0,2,44),[1,2]);
 traffic.wrecks.push({x:21,z:0,edgeId:0,kind:5});
 assert.deepEqual(flow.path(0,2,45),[3,4,2]);
 traffic.wrecks.pop();assert.deepEqual(flow.path(0,2,46),[1,2]);
}
// A split alley must be locked end to end. A new follower cannot starve
// the opposite direction. A destroyed or stale owner releases the span.
{
 const map=graph([[-20,0],[0,0],[22,0],[50,0],[70,0]],[[0,1],[1,2,3],[2,3,3],[3,4]]);
 const flow=AssaultFlow.create(map,[{id:3}],{wrecks:[]});
 const car=reverse=>({c:{route:reverse?{seq:[4,3,2,1],times:[0,20,48,70],ids:[-1,2,1]}:
  {seq:[0,1,2,3],times:[0,20,42,70],ids:[0,1,2]}},s:9,halfLength:3,still:0,alive:true});
 const a=car(false),b=car(true),c=car(false);
 assert.equal(flow.gate(a,0),Infinity);
 assert.equal(flow.gate(b,.05),3);
 assert.equal(flow.gate(c,.1),3);
 a.s=43;assert.equal(flow.gate(a,.2),Infinity);
 assert.equal(flow.gate(b,.25),3);
 flow.release(a);
 assert.equal(flow.gate(c,.27),3);
 assert.equal(flow.gate(b,.28),Infinity);
 b.alive=false;flow.update(.3);assert.equal(flow.gate(c,.31),Infinity);
 flow.release(c);
 assert(flow.request(a,3,3,1));assert(!flow.request(c,3,4,1.1));
 flow.update(4.2);assert(flow.request(c,3,4,4.2))
}
const terrain=DronWorld.build(p,{box(){},quad(){},tri(){}});
for(const bank of ['north','south']){
 // Test the trigger explicitly even if no casualty occurs inside 62 m
 // on a particular seed after the garrisons have dispersed.
 {
  const events=[],traffic=DronTraffic.create(p,terrain,null,true);
  const roads=AssaultRoads.create(p,terrain,null,traffic,{bank,rng:()=>.39,
   onMove(type,c,t,info){if(type==='lossNearby'||type==='relocate')events.push({type,c,info})}});
  const defender=roads.cars.find(c=>c.role==='ambush');
  const truck=roads.cars.find(c=>!c.friendly&&c.role==='logistics');
  truck.x=defender.x+15;truck.z=defender.z;
  roads.kill(truck);roads.step(.08);
  assert(events.some(e=>e.type==='lossNearby'&&e.c===defender&&e.info.lost===truck.id));
  assert(events.some(e=>e.type==='relocate'&&e.c===defender&&e.info.reason==='loss'))
 }
 let seed=bank==='north'?1751:3502;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const traffic=DronTraffic.create(p,terrain,null,true);
 traffic.wrecks=(p.blockade||[]).map(w=>({...w,y:terrain.floor(w.x,w.z)}));
 const shot=[0,0],loss=[-Infinity,-Infinity],counts={},classes=[],stages=[],wait=new Map();
 let t=0,longest=0;
 const heavy=c=>c.kind===5||c.kind===7;
 const roads=AssaultRoads.create(p,terrain,null,traffic,{bank,
  onFire(a,b){
   assert(heavy(a)&&heavy(b)&&a.friendly!==b.friendly);
   shot[+a.friendly]++
  },
  onKill(c){
   const key=+c.friendly;
   assert(t-loss[key]>=149.9);loss[key]=t;
   traffic.wrecks.push({x:c.x,y:c.y,z:c.z,kind:c.kind,edgeId:c.edgeId,yaw:c.yaw})
  },
  onMove(type,c,time,msg){
   counts[type]=(counts[type]||0)+1;
   if(type==='flank')assert(c.friendly&&heavy(c)&&msg.via.length>=2);
   if(type==='relocate')assert(!c.friendly&&heavy(c)&&Math.hypot(msg.from[0]-msg.to[0],msg.from[1]-msg.to[1])>=9);
   if(type==='load'||type==='unload')assert(c.role==='logistics'&&c.loaded===(type==='load'));
   if(type==='stage')stages.push(msg.line);
   if(type==='gone'){
    assert(!c.friendly&&c.action==='exit');
    assert(c.x<0||c.z<0||c.x>p.size||c.z>p.size,'despawn before boundary');
    classes.push(heavy(c)?c.kind:0)
   }
  }});
 for(;t<1200&&!roads.done&&!roads.failed;t+=.08){
  roads.step(.08);
  for(const c of [...roads.cars,roads.pickup]){
   assert(c.role&&c.action);
   const w=wait.get(c)||{at:t,s:c.s};
   if(c.s-w.s>1||['hidden','out','park','fire','back','verge'].includes(c.action)){w.at=t;w.s=c.s}
   longest=Math.max(longest,t-w.at);wait.set(c,w)
  }
 }
 assert(roads.done&&!roads.failed&&t>=900);
 assert.deepEqual(stages,[1,2]);
 assert.deepEqual(classes,classes.slice().sort((a,b)=>a-b));
 for(const action of ['load','unload','supplyCross','gone','relocate','flank'])assert(counts[action]>0,action);
 assert(shot.every(n=>n>20)&&longest<35);
 console.log(bank,{seconds:Math.round(t),shots:shot,flanks:counts.flank,longestWait:longest.toFixed(1),offMap:classes.length})
}
