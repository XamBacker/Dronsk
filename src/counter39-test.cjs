'use strict';
// Exercise the same departure, damage and receipt paths as the player.
const fs=require('node:fs');
const h=fs.readFileSync('cinema-test.cjs','utf8');
const env=h.split('// Submit every frame')[0]
 .replace(' inv,actions,simulate,drawScene',' get world(){return world},nextWave,intercept,inv,actions,simulate,drawScene')
 .replace('W=448,H=252','W=784,H=392')+
 h.slice(h.indexOf('const menu=()=>'),h.indexOf('function runCase('));
function run(){
 const inside=(a,v)=>{const s=DronRender.project(a,W/H/(a.vr?2:1),v.x,v.y,v.z);
  return s&&s.u>.02&&s.u<.98&&s.v>.02&&s.v<.98};
 const rng=Math.random;
 try{
  Math.random=()=>0;assert.equal(t.nextWave(),1);
  Math.random=()=>1-1e-10;assert(Math.abs(t.nextWave()-9)<1e-8)
 }finally{Math.random=rng}
 dom.goOps.onclick();
 for(const vr of [false,true]){
  const hz=vr?72:30;
  start(vr,vr);
  const r=t.r,kit=t.inv.kit;
  r.yard=t.p.starts.findIndex(v=>t.s.objects.every(o=>o.type!=='EW'||Campaign.dist(v,o)>130));
  for(const [id,v] of t.p.starts.entries()){
   const test={cam:{x:v.x,z:v.z,vr},pilot:{pos:{}}};
   DronResponse.arm(test,v,t.world);
   let d=40;
   for(const hit of test.counter.salvo){
    const dist=Math.hypot(v.x-hit.x,v.z-hit.z);
    assert(dist<d);d=dist;
    test.t=hit.start;
    DronResponse.approach(test,.001,{play(){}});
    if(d>.01)assert(inside(test.cam,hit),'outside view '+id+' '+dist)
   }
   assert(d<1e-6);
  }
  t.s.pending='Арта';press('launch');assert(!t.s.pending&&r.counter&&t.s.shelling);
  let frame=0,prev=-1,flash=false;const seen=new Set();
  for(let i=0;i<hz*8&&!r.result;i++){
   t.simulate(1/hz);
   const c=r.counter;
   for(const hit of c.salvo)if(hit.age>=0)seen.add(hit);
   if(seen.size!==prev||!flash&&c.flash>.88){
    prev=seen.size;
    t.drawScene(1/hz);
    if(process.env.SHOTS&&!vr)fs.writeFileSync(process.env.SHOTS+'/incoming'+frame+++'.png',dom.flight.toBuffer('image/png'));
   }
   if(c.flash>.88)flash=true
  }
  assert(flash&&seen.size===7);assert.equal(r.result.kind,'wound');
  tick(1.3);assert(!t.r&&!t.s.shelling&&!t.s.pending);assert.equal(t.inv.kit,kit-1);
  const report=t.s.mars.messages.findLast(m=>m.kind==='report'||m.used);
  assert.match(report.body,/артиллерийский обстрел/i);assert.equal(report.used.kit,1);
  assert.equal(t.s.mars.messages.at(-1).body,'✅');
  t.actions.reset();
  start(vr,vr);press('leave');press('return');
  assert(!t.r.departReply);
  for(let f=0;f<hz*5;f++){
   t.simulate(1/hz);assert(!t.r?.passage?.departure&&!t.r?.departure)
  }
  t.end('Выезд прерван');t.actions.reset();
  for(const kind of ['Арта','Вертолёт']){
   start(vr,vr);
   const r=t.r,kit=t.inv.kit,origin=t.p.starts[r.yard];
   t.s.pending=kind;if(kind==='Вертолёт')t.s.quickExit={trip:t.s.trips};
   press('leave');press('return');const view=r.cam;
   let d=0;
   for(let f=0;f<hz*40&&!r.departure;f++){
    assert(d<30);t.simulate(1/hz);
    d=Math.hypot(r.car.x-origin.x,r.car.z-origin.z)
   }
   const shot=r.departure;
   assert.equal(shot?.departure,kind);assert(d>=30&&d<31);
   assert(!t.s.pending&&!r.passage&&!r.cinema);
   const begin=r.t;let heli=0,flashes=0,rockets=0;
   for(let i=0;r.departure&&i<hz*6;i++){
    // The player can watch from the bed, or look away. Time and the
    // vehicle continue advancing while the event plays out in the yard.
    // The fixture is watching the departing yard. Clear a pursuer
    // before contact so an unrelated wound does not end this scenario.
    if(r.incoming&&r.incoming.t>1.5)t.intercept(r.incoming);
    const prev=r.t,remaining=r.cool,prior=r.incoming;
    t.simulate(1/hz);
    // A collision during this frame may reset the timer to the next wave.
    if(!prior||prior===r.incoming)assert(Math.abs(r.cool-remaining+1/hz)<1e-7,'road encounter timer paused');
    assert(r.t>prev&&r.cam===view&&!r.passage&&!r.cinema&&!r.frozen);
    if(!r.departure)break;
    const c=r.cam;c.yaw=Math.atan2(origin.x-c.x,c.z-origin.z);c.pitch=.105;
    if(shot.strikes[0]?.age>=.30)flashes++;
    if(shot.items.some(q=>q.mesh===t.fleet.heli&&inside(c,q)))heli++;
    if(shot.items.some(q=>q.mesh===t.fleet.interceptor&&inside(c,q)))rockets++;
    if(i===hz||i===Math.round(1.65*hz)||i===Math.round(2.4*hz)){
     t.drawScene(1/hz);assert(c.shock||shot.t<1.25);
     if(process.env.SHOTS&&!vr)fs.writeFileSync(process.env.SHOTS+'/'+kind+i+'.png',dom.flight.toBuffer('image/png'))
    }
   }
   assert(flashes>hz);
   if(kind==='Вертолёт')assert(heli>hz&&rockets>hz*.3);
   assert.equal(r.cam,view);assert(!r.departure&&!r.result&&!r.passage);
   assert(Math.abs(r.t-begin-shot.duration)<2/hz);assert(!t.s.pending);
   assert(!r.departReply&&r.encounters>0,'road encounters must advance');
   tick(.4);assert(!r.passage&&r.t>begin+shot.duration);assert.equal(t.inv.kit,kit);
   console.log(kind,hz+'Hz',d.toFixed(2)+'m',heli,'helicopter frames,',flashes,'salvo frames');
   t.end('Выезд прерван');t.actions.reset()
  }
 }
 console.log('All launch headings, seven impacts, one injury, outgoing report, two types of safe departure, flat and stereo OK');
 process.exit(0)
}
eval(env+';('+run.toString()+')()');
