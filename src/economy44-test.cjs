'use strict';
// Run the shipping controller with a deterministic clock. Missions, replay,
// both patrols, the map buttons and the save format come from the HTML.
const fs=require('node:fs');
const h=fs.readFileSync('cinema-test.cjs','utf8');
const env=h.split('// Submit every frame')[0].replace(' inv,actions,simulate,drawScene',' inv,actions,destroy,replayAction,simulate,drawScene')+
 h.slice(h.indexOf('const menu=()=>'),h.indexOf('function runCase('));
function run(){
 const C=Campaign;
 assert.deepEqual(C.reward,[210,255,315,405,450,585,0,900,1230,1230,1230]);
 assert.deepEqual(C.payout,{cargo:840,AA:1800,site:1140});
 assert.equal(C.interceptReward(1)+C.interceptReward(2),195);
 const zero={credit:0};
 let state={open:['radio1'],objects:[],clock:0,reports:[],trips:7};
 const call=(key,at)=>C.support(state,zero,key,1,1,()=>.99,at);
 // Each timer spans a real 1440 game minutes. Using an extra call does
 // not reset either timer or make the vehicle available on the next trip.
 for(let day=1;day<=5;day++){
  const m=day*1440+700;
  assert.equal(C.specialDown(state,9,m).until,m+1440);
  assert(!C.specialDown(state,9,m+1));
  assert.equal(C.supportLeft(state,'art',m),2);
  assert.equal(C.specialDown(state,10,m+13).until,m+1453);
  assert(!C.specialDown(state,10,m+14));
  for(const key of ['art','avia']){
   for(let i=0;i<3;i++){
    assert.equal(C.supportLeft(state,key,m+20),3-i);
    assert(call(key,m+20));state=JSON.parse(JSON.stringify(state))
   }
   assert.equal(C.supportLimit(state,key,m+20),3);
   assert.equal(C.supportLeft(state,key,m+20),0);
   assert(!call(key,m+21));
   assert.equal(C.supportLeft(state,key,(day+1)*1440),2)
  }
  assert.deepEqual(C.recover(state,m+1439.99),[]);
  assert.deepEqual(C.recover(state,m+1440),['mobileAA']);
  assert.deepEqual(C.recover(state,m+1453),['himars']);
  assert.equal(zero.credit,0)
 }
 const midnight=1440*8;
 C.specialDown(state,9,midnight-10);
 C.specialDown(state,10,midnight-5);
 for(let i=0;i<2;i++)assert(call('avia',midnight-3));
 assert.equal(C.supportLeft(state,'avia',midnight),3);
 for(let i=0;i<3;i++)assert(call('avia',midnight+10));
 assert(!call('avia',midnight+11));
 assert.equal(C.supportLeft(state,'art',midnight+1434.99),3);
 assert.equal(C.supportLeft(state,'art',midnight+1435),2);
 assert(C.specialDown(state,9,midnight+1430));
 assert(call('avia',midnight+1431));assert(!call('avia',midnight+1432));
 assert.equal(C.supportLimit(state,'avia',midnight+1432),4);
 assert.equal(C.supportLeft(state,'avia',midnight+1440),2);
 assert.equal(zero.credit,0);
 dom.goOps.onclick();start(false,false);
 const {s,inv,r}=t;
 const credit=inv.credit;
 r.yard=t.p.starts.findIndex(v=>s.objects.every(o=>o.type!=='EW'||C.dist(v,o)>130));
 press('launch');assert(r.pilot);
 for(const id of [9,10])assert.equal(r.traffic.cars.filter(c=>c.kind===id).length,1);
 const aa=r.traffic.cars.find(c=>c.kind===9),truck=r.traffic.cars.find(c=>c.kind===10);
 Object.assign(aa,{x:701,y:2,z:650,yaw:0,speed:5,age:10});
 Object.assign(truck,{x:705,y:2,z:650,yaw:0,speed:5,age:10});
 r.traffic.cars.splice(0,Infinity,aa,truck);
 r.t=0;r.pilot.show=null;
 for(let i=0;i<18;i++){r.t+=1/60;r.total+=1/60;r.motion.step(r,1/60,()=>{},false)}
 t.destroy(aa,true);
 assert.equal(r.hits,2);assert.equal(r.score,2*C.reward[8]);assert.equal(r.flightHits,1);
 assert.equal(inv.credit,credit);assert(!r.traffic.cars.length);
 tick(.4);assert(r.playback);t.replayAction('skip');assert(r.frozen);
 press('support');assert.equal(menu().split('3/3').length,3);game.back();debrief();
 t.end('Выезд прерван');
 assert.equal(inv.credit,credit+2460);
 const saved=JSON.parse(storage.get('dron.city.v1.career')).run;
 assert.deepEqual(saved.special,s.special);
 assert.deepEqual(s.mars.messages.filter(m=>m.kind==='report').at(-1).destroyedVehicles,[9,10]);
 assert.equal(s.mars.messages.filter(m=>m.kind==='reply').at(-1).body,'✅');
 const count=()=>s.mars.messages.filter(m=>['gunner','pilot'].includes(m.kind)).length;
 assert.equal(count(),4);
 const deadline=s.special[9].until;
 FieldDesk.setDay(Math.floor(deadline/1440));t.time(deadline%1440-.01);game.checkSupport();
 assert.equal(count(),4);
 t.time(deadline%1440);game.checkSupport();game.checkSupport();
 assert.equal(count(),6);assert.deepEqual(s.special,{});
 console.log('Free calls, 5 daily renewals, midnight, dual kill, saving, replay, report and independent expiries OK');
 process.exit(0)
}
eval(env+';('+run.toString()+')()');
