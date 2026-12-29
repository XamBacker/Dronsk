'use strict';
// Exercise real roads and both attack directions, without launching a game.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./AssaultAtlas');
require('./AssaultLogistics');
const xy=i=>p.nodesList[i].a;
const {dist,mix,project,bank:shore}=Geo;
function side([x,z]){
 const r=p.river;
 let i=1;while(i+1<r.length&&r[i][0]<x)i++;
 const [a,b]=r[i-1],[u,v]=r[i];
 return z<b+(v-b)*(x-a)/(u-a)?'north':'south'
}
const count=p.nodesList.length;
for(const bank of ['north','south']){
 const [entry,...plans]=AssaultAtlas.forBank(bank);
 const exits=plans[2],circuits=[null,null,{enemy:[]}];
 let next=count;
 // Mirror the assault's private IDs on the yard connectors beyond E1.
 for(const [index,path] of exits.enemy.entries()){
  const ports=[];
  const ids=path.map((node,at)=>{
   if(!Number.isInteger(node))return next++;
   ports.push({at,node,gap:0});return node
  });
  for(const {at,edge} of exits.links.enemy[index]){
   const {u,v}=p.edges[edge];
   for(const node of [u,v])ports.push({at,node,gap:dist(path[at],xy(node))})
  }
  circuits[2].enemy.push({line:2,index,team:'enemy',ids,ports})
 }
 const planner=AssaultLogistics.create(p,bank,plans,circuits);
 const shift={friendly:[],enemy:[]};
 for(const line of [0,1,2])for(const friendly of [true,false]){
  const gates=(friendly?entry:exits).anchors;
  const team=friendly?'friendly':'enemy';
  const pool=new Set(),offset=[];
  const plan=plans[!friendly&&line===0?1:line];
  const front=plan.front.slice(1).map((b,j)=>[plan.front[j],b]);
  const buffer=friendly?[118,65,84][line]:[64,92][line];
  const size=friendly?(line+1)*gates.length:10;
  for(let i=0;i<size;i++){
   const gateId=gates[i%gates.length].origin;
   const ring=planner.loop(friendly,line,i,gateId);
   assert.equal(ring.line,line);
   assert.equal(ring.team,team);
   const {ids,depot,supply,ports}=ring;
   assert(ports.length&&ports.every(q=>q.node<count&&q.gap>=0));
   assert(ids.includes(depot)&&ids.includes(supply)&&depot!==supply);
   assert.equal(new Set(ids).size,ids.length);
   pool.add(ids.slice().sort((a,b)=>a-b).join('/'));
   if(!friendly&&line===2){
    assert.equal(ring.gate,gateId);
    assert.deepEqual(ids,circuits[2].enemy[ring.index].ids);
    assert.deepEqual(ports,circuits[2].enemy[ring.index].ports);
    continue
   }
   assert.equal(planner.loop(friendly,line,i,gateId),ring,'must not reassign on every lap');
   assert(ids.length>=4&&ids.every(id=>id>=0&&id<count));
   assert(dist(xy(depot),xy(supply))>20);
   let length=0;
   for(let j=0;j<ids.length;j++){
    const u=ids[j],v=ids[(j+1)%ids.length],a=xy(u),b=xy(v);
    const edge=p.nodesList[u].e.find(e=>e.to===v);
    assert(edge,'missing return leg');
    assert(![34,67,114].includes(edge.id));
    length+=edge.w;
    for(const w of p.blockade){
     const q=[w.x,w.z];
     assert(dist(q,project(q,a,b))>=5.5)
    }
    for(let n=0;n<=8;n++){
     const point=mix(a,b,n/8);
     assert.equal(side(point)===bank,friendly&&line<2);
     assert(shore(p,point)>0,'water on a rear loop');
     assert(Geo.distanceTo(point,front)>=buffer);
     assert(plan.posts.every(q=>dist(xy(q),point)>=buffer));
     offset.push(shore(p,point))
    }
   }
   assert(length>=135&&length<=620)
  }
  assert(pool.size>=6,'rear traffic concentrated on too few loops');
  if(line!==2)shift[team].push(offset.reduce((a,b)=>a+b)/offset.length);
  console.log(bank,team,line,size,'vehicles on',pool.size,'distinct rear circuits')
 }
 assert(shift.friendly[0]>shift.friendly[1]+50,'allied supplies must advance to the crossings');
 assert(shift.enemy[0]<shift.enemy[1],'opposing supplies must withdraw from the crossings');
 assert.equal(p.nodesList.length,count,'yard connectors leaked into regular traffic')
}
