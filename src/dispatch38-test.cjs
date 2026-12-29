'use strict';
// Run the shipping game controller. Only the dice, clock and vehicles are fixed.
const fs=require('node:fs');
const h=fs.readFileSync('cinema-test.cjs','utf8');
const env=h.split('// Submit every frame')[0].replace(' inv,actions,simulate,drawScene',' inv,actions,score,destroy,replayAction,simulate,drawScene')+
 h.slice(h.indexOf('const menu=()=>'),h.indexOf('function runCase('));
function run(){
 dom.goOps.onclick();start(false,false);
 const {s,inv,r}=t;
 const original=Campaign.support,credit=inv.credit;
 const hitLost=(key,kind)=>{
  press('support');press(key);
  const map=dom.planMap;
  map.getBoundingClientRect=()=>({left:0,top:0,width:900,height:900});
  const e={pointerId:1,clientX:440,clientY:490,type:'pointerup'};
  map.onpointerdown(e);map.onpointerup(e);
  press('strike');
  Campaign.support=(s,inv,k,x,z,_,time)=>original(s,inv,k,x,z,()=>0,time);
  try{press('confirmStrike')}finally{Campaign.support=original}
  assert(r.cinema.result.fail);tick(25);debrief();
  assert(s.mars.revealed.includes(kind));
  press('support');assert(button(key).includes('disabled'));
  t.actions.yard();debrief()
 };
 hitLost('art','Radar-A');assert(!s.mars.revealed.includes('Radar-B'));
 assert.equal(inv.credit,credit);hitLost('avia','Radar-B');
 assert.equal(inv.credit,credit);
 const deadline=s.supportUntil.avia;
 FieldDesk.setDay(Math.floor(deadline/1440));t.time(deadline%1440-.01);game.checkSupport();
 assert(s.supportUntil.avia);
 t.time(deadline%1440);game.checkSupport();game.checkSupport();
 assert(!s.supportUntil.art&&!s.supportUntil.avia);
 for(const msg of ['Батарея снова в строю','Авиация снова на связи'])assert.equal(s.mars.messages.filter(m=>m.body.includes(msg)).length,1);
 s.pending=false;
 press('launch');assert(r.pilot);
 const car=(x,kind)=>({x,y:2,z:650,yaw:0,kind,speed:5,age:10});
 const target=car(701,0),other=car(705,1),armour=car(697,7),third=car(709,2);
 r.traffic.cars.splice(0,Infinity,target,other,armour,third);
 r.t=0;r.pilot.show=null;
 for(let i=0;i<18;i++){r.t+=1/60;r.total+=1/60;r.motion.step(r,1/60,()=>{},false)}
 const before=r.wrecks.length;
 t.destroy(target,true);
 assert.deepEqual(r.traffic.cars,[armour,third]);assert.equal(r.wrecks.length,before+2);
 assert.equal(r.hits,2);assert.equal(r.score,Campaign.reward[0]+Campaign.reward[1]);
 assert.equal(inv.credit,credit);
 tick(.4);assert(r.playback);
 t.replayAction('skip');assert(r.frozen);
 t.end('Выезд прерван');
 assert.equal(inv.credit,credit+r.score);assert.equal(game.lastVideo().amount,r.score);
 assert(!s.pendingVideo);assert(!t.r);
 console.log('Both support locks, free calls, return notices, adjacent cars, hit skip and video payment OK');
 process.exit(0)
}
eval(env+';('+run.toString()+')()');
