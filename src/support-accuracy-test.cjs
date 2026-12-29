'use strict';
const assert=require('node:assert/strict');
require('./Source/Rules');require('./Campaign');require('./Mars');
const C=Campaign;
const op=(type,seen=false)=>({clock:0,reports:[],open:['radio1'],objects:[{id:'one',type,active:true,x:321,z:131,seen,sector:1}]});
function invoke(s,key,roll,pin,loss=false){
 const target=s.objects[0],at=pin||(target.seen?C.ring(target):target);
 const kit={credit:5000},samples=[loss?0:.99,roll],prior=s.pending;let n=0;
 const r=C.support(s,kit,key,at.x,at.z,()=>samples[n++]);
 assert.equal(n,loss?1:2);
 assert.equal(kit.credit,5000);
 assert.equal(r.fail,loss);assert.equal(r.miss,!loss&&!r.hit);
 assert.equal(s.pending,s.assaultReady?false:key==='avia'||prior==='Вертолёт'?'Вертолёт':'Арта');
 assert.doesNotMatch(r.msg,/%/);
 return r
}
let cases=0;
for(const type of ['AA','EW','Radar-A','Radar-B'])for(const key of ['art','avia']){
 for(const seen of [false,true]){
  let success=0;
  for(let i=0;i<1000;i++){
   const s=op(type,seen),r=invoke(s,key,(i+.5)/1000);
   assert.equal(r.marked,seen);
   assert.equal(s.objects[0].active,!r.hit);
   if(r.hit){success++;assert.equal(r.hit.type,type);assert.deepEqual(r.hit.destroyedAt,[321,131])}
   else if(!seen)assert.equal(r.subject,null);
   cases++
  }
  assert.equal(success,seen?750:50);
  const s=op(type,seen);
  assert(!invoke(s,key,1,null,true).hit&&s.objects[0].active);
 }
 const s=op(type,true);
 assert.equal(invoke(s,key,.7,{x:360,z:131}).marked,false);
 assert.equal(s.objects[0].active,true);
 assert(!invoke(s,key,.99,{x:888,z:888}).hit);
 s.clock+=840; // two further attempts use tomorrow’s quota
 C.damage(s,s.objects[0]);
 assert(!invoke(s,key,.99).marked);
 s.objects[0].active=true;s.objects[0].seen=false;
 assert(!invoke(s,key,.94).hit);
}
const s=op('AA',true);
s.objects.push({...s.objects[0],x:330,type:'Radar-B',id:'two',seen:false},{...s.objects[0],x:702,id:'three'},
 {...s.objects[0],x:444,type:'Radar-A',id:'four'});
Mars.start(s,'00:00');s.trips=1;
assert.equal(invoke(s,'art',.25,{x:329,z:131}).hit.id,'one');
assert(s.objects[1].active&&!s.won);
assert.equal(invoke(s,'avia',.999,s.objects[2]).hit.id,'three');
assert(!s.won&&!s.assaultReady);
assert.equal(invoke(s,'art',.999,s.objects[1]).hit.id,'two');
assert(!s.won&&!s.assaultReady);
assert.equal(invoke(s,'avia',.999,s.objects[3]).hit.id,'four');
assert(s.assaultReady&&!s.won);
s.clock+=840; // independent of daily quota
for(const key of ['art','avia'])assert.equal(C.support(s,{credit:5000},key,330,131),null);
Mars.submit(s,{score:0,defended:1,hits:2,supportLog:{hit:2,miss:1,loss:1}},{},'',false,'00:15');
assert.match(s.mars.messages.at(-2).body,/Попаданий 2, промахов 1, потерь 1/);
console.log(cases,'accuracy samples. Marked 750/1000, blind 50/1000 per type and channel, separate losses, empty map, reactivation, overlap and assault unlock OK.');
