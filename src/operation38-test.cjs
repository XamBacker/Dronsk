'use strict';
const assert=require('node:assert/strict');
require('./Campaign');require('./Mars');
const C=Campaign;
const op=()=>({objects:[],clock:0,reports:[],trips:1,open:['radio1'],wounds:0});
const s=op(),inv={credit:3200,kit:2,radio:1,drone:4,video:0,car:1},profile={run:s,unlocked:{},hangar:[]};
s.open.push('car1');
const record={consumed:{kit:0}};
assert(!C.buy(profile,inv,'radio',1));
C.wound(s,inv,record,()=>assert.fail('first wound has no roll'));
assert.equal(record.lostGear,'Радиостанция Р-5');assert.equal(record.consumed.kit,1);
assert.deepEqual(s.open,['car1']);assert.equal(inv.radio,0);
assert(!C.support(s,inv,'art',70,70));assert(C.buy(profile,inv,'radio',1));
assert.equal(C.loseGear(s,inv,()=>.30),'');assert.equal(s.open.length,2);
let losses=0;
for(let n=0;n<1000;n++){
 const sample={...op(),wounds:1,open:['video1','video2','cam1','frame1','load1']};
 const stock={video:2,cam:1,frame:1,load:1};
 if(C.loseGear(sample,stock,()=>(n+.5)/1000)){
  losses++;assert.equal(stock.video,0);assert.deepEqual(sample.open,['video1','cam1','frame1','load1'])
 }
}
assert.equal(losses,300);
const b={...op(),wounds:2,open:['bag1']},pack={drone:7,bag:1};
C.loseGear(b,pack,()=>0);assert.equal(pack.drone,5);assert.equal(b.reserveDrones,2);
pack.drone-=3;C.refillReserve(b,pack);assert.equal(pack.drone,4);assert(!b.reserveDrones);
Mars.start(s,'00:00');
const start=1440+1371;
for(const key of ['art','avia']){
 const prior=inv.credit;
 const result=C.support(s,inv,key,77,32,()=>0,start);
 assert(result.fail);assert.equal(inv.credit,prior);
 assert.equal(C.availableAt(s,key),start+1440);
 const eta=C.eta(start+1440);
 assert.equal(eta,'Сутки 2 · 23:00');Mars.event(s,key,'Сутки 1 · 22:51',eta);
 assert(s.mars.messages.some(m=>m.body.includes('23:00')));
 assert.equal(C.support(s,inv,key,1,1,()=>assert.fail('blocked support'),start+1439.99),null);
 assert.equal(inv.credit,prior)
}
assert.equal(C.eta(1439.1),'Сутки 1 · 00:00');
assert.equal(C.eta(1440),'Сутки 1 · 00:00');
assert.deepEqual(C.recover(s,start+1439),[]);
const ready=C.recover(s,start+1440);
assert.deepEqual(ready,['art','avia']);
for(const key of ready)Mars.event(s,key+'Ready','22:51');
assert.deepEqual(C.recover(s,start+1640),[]);
assert(s.mars.revealed.includes('Radar-A')&&s.mars.revealed.includes('Radar-B'));
const sizes=Array.from({length:8},()=>[2,2,5]);
const center={x:0,y:0,z:0,yaw:0,kind:0};
for(const kind of [0,5,7]){
 const a={...center,kind},b={...center,kind:2,x:4.999},c={...center,z:8};
 const list=[a,b,c,{...b,kind:5},{...b,kind:7},{...b,kind:8},{...b,friendly:true},{...b,y:5},{...b,x:9}];
 assert.deepEqual(C.adjacentCars(a,list,sizes),[b]);
 c.z=7.999;assert.deepEqual(C.adjacentCars(a,list,sizes),[b,c]);
 c.yaw=Math.PI/2;assert.deepEqual(C.adjacentCars(a,list,sizes),[b])
}
console.log('First loss, 30% boundary, repurchase, reserve, independent day timers, ETA, MARS, armour exclusions and 3 m gaps OK')
