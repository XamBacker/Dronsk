'use strict';
// Verify the bundled Vitok geometry, collider alignment, and blocked replays.
const fs=require('node:fs'),assert=require('node:assert/strict');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8'))
 .replace('G.DronFleet={create,','G.DronFleet={Contact,Guards,Mesh,create,'));
const pool=DronFleet.create(require('./geo.json')),world={hit:()=>false,roof:()=>2,floor:()=>2,road:()=>2};
const m=DronFleet.flightBridge(world,{play(){}},pool),{Contact,Guards,Mesh}=DronFleet;
let panels=0,touches=0,clips=0;
function endsWithSlats(mesh,kind,friendly,detail,hull){
 const slats=new Mesh();
 if(hull)Guards.hull(slats,detail);else Guards.build(kind,slats,detail,friendly);
 const {data,size}=slats.buckets.get(0);
 assert(size>0);let k=mesh.length-size*6/7;assert(k>0);
 for(let i=0;i<size;i+=7,k+=6){
  assert(Math.abs(data[i]+mesh[k])<1e-5&&Math.abs(data[i+1]-mesh[k+1])<1e-5&&Math.abs(data[i+2]+mesh[k+2])<1e-5);
 }
 panels++
}
for(const kind of [5,7])for(const friendly of [true,false])for(const dist of [15,90]){
 const q={x:521,y:2,z:201,yaw:1.04,pitch:.16,roll:-.11,pan:1.36,kind,friendly,cage:false};
 const list=[];pool.draw(list,q,dist,3);
 endsWithSlats(list[0].mesh,kind,friendly,dist<46,kind===7);
 if(kind!==7)continue;
 endsWithSlats(list[1].mesh,kind,friendly,dist<46,false);
 const actor={x:q.x,z:q.z,actor:q,worldY:q.y,yaw:Math.PI-q.yaw,pan:-q.pan,type:kind,roll:q.roll,pitch:q.pitch};
 for(const turn of [-1.77,-.32,0,.49,1.52,2.1]){
  q.pan=turn;actor.pan=-turn;
  const items=[];pool.draw(items,q,dist,3);
  const a=items[1].matrix,tip=Contact.front(0,0);
  const local=(x,y,z)=>({x:q.x+x*a[0]+y*a[3]+z*a[6]-tip.x,y:x*a[1]+y*a[4]+z*a[7]-tip.y,z:q.z+x*a[2]+y*a[5]+z*a[8]-tip.z});
  const from=local(1.31,4,1.34),to=local(1.31,2,1.34);
  const cars=[actor],step=Contact.begin(from,cars,0,0),hit=Contact.finish(step,to,cars);
  assert(hit?.guard&&Math.abs(hit.fraction-.44)<1e-4);touches++
 }
}
for(const kind of [5,7])for(const load of [0,1,2]){
 const q={kind,yaw:Math.PI,x:701,z:650,y:2,pan:.34,speed:5};
 const r={cruise:65,home:{x:701,y:2.25,z:690},hits:0,t:0,total:0,traffic:{cars:[q]},cam:{x:701,y:2.25,z:690,yaw:0,pitch:0},pack:{load},wrecks:[]};
 m.begin(r);r.pilot.show=null;
 function step(){r.t+=1/60;r.total+=1/60;return m.step(r,1/60,()=>{},false)}
 for(let i=0;i<99;i++)step();
 r.pilot.pos={x:q.x,y:kind===5?1.55:1.38,z:q.z+16};r.look.yaw=0;r.pilot.yaw=Math.PI;
 let c;for(let i=0;i<95&&!c;i++)c=step();
 assert.equal(c?.car,q);assert.equal(!!c.guard,load!==2);
 const blocked=!!c.guard,w=m.crash(r,q,false,blocked);
 assert.equal(r.wrecks.length,blocked?0:1);
 if(blocked)assert(!r.clip.actor.aftermath&&!r.clip.remains);
 for(const angle of [0,1]){
  m.play(r,r.clip.contact+.75,angle);const items=[];m.drawPlayback(items,r);
  assert.equal(items.length>0,blocked);
 }
 m.settle(r);assert.equal(r.wrecks.length,blocked?0:1);
 assert.equal(r.clip,null);clips++
}
console.log({panels,touches,clips});
