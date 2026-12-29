'use strict';
// Run full transitions in the bundled 2D and stereo game. Optional frames
// come from the actual software renderer with the optical layer attached.
const fs=require('node:fs');
const harness=fs.readFileSync('cinema-test.cjs','utf8');
const env=harness.split('// Submit every frame')[0]
 .replace(' inv,actions,simulate,drawScene',' get world(){return world},inv,actions,simulate,drawScene')
 .replace('W=448,H=252',process.env.FILM_FRAMES?'W=864,H=486':'W=448,H=252')+
 harness.slice(harness.indexOf('const menu=()=>'),harness.indexOf('function runCase('));
function run(){
 const frames=process.env.FILM_FRAMES;
 const capture=(key)=>{
  const {cinema:film,cam:a}=t.r;
  assert(film&&a.cinema&&a===film.cam);
  for(const k of ['x','y','z','yaw','pitch','fov','hour'])assert(Number.isFinite(a[k]),key+' '+k);
  const g=dom.osd.getContext('2d'),labels=[],paint=g.fillText;
  g.fillText=function(text,...args){labels.push(text);return paint.call(this,text,...args)};
  try{t.drawScene(1/60)}finally{g.fillText=paint}
  assert(a.assaultFires,'missing assault fires at '+key);
  assert.equal(labels.filter(q=>q.startsWith('БОРТ 07')).length,a.vr?2:1);
  assert(!labels.some(q=>/Промах|Цель поражена|ВЗЛЁТ/.test(q)));
  if(frames){
   const img=createCanvas(W,H),v=img.getContext('2d');
   v.drawImage(dom.flight,0,0,W,H);v.drawImage(dom.osd,0,0,W,H);
   fs.writeFileSync(frames+'/'+key+(a.vr?'-vr':'')+'.png',img.toBuffer('image/png'))
  }
  if(key==='loss')assert.equal(labels.filter(q=>q==='Уничтожьте оборону переправ').length,a.vr?2:1);
  if(key==='entry')assert.equal(labels.filter(q=>q.startsWith('Командир:')).length,a.vr?2:1);
 };
 const until=(fn,seconds=32)=>{
  let n=0;
  while(t.r&&n++<seconds*60&&!fn())t.simulate(1/60);
  assert(fn(),'timeout '+fn)
 };
 const originalRoads=AssaultRoads.create;
 for(const vr of [false,true]){
  const bank=vr?'north':'south';
  // Start the northern column at the western gates to exercise the ford.
  let west=vr;
  const rng=()=>{if(!west)return Math.random();west=false;return 0};
  AssaultRoads.create=(p,w,a,tr,opts)=>originalRoads(p,w,a,tr,{...opts,bank,rng});
  const s=t.s,inv=t.inv;
  t.time(vr?1320:785);
  Object.assign(inv,{view:+vr,sound:0,credit:8400,drone:0,load:2,cam:1,kit:2,weapon:2});
  for(const o of s.objects)if(o.type!=='EW')Campaign.damage(s,o);
  dom.goOps.onclick();press('depart');raf(16);raf(32);
  const r=t.r,roads=r.assault,intro=r.cinema,from=roads.cars.slice();
  assert.equal(roads.bank,bank);
  assert(intro.live&&intro.assault==='entry');assert.equal(r.launches,0);
  assert.equal(intro.cam.optic,vr?2:0);
  const initial=roads.pickup.s;
  tick(2.4);assert(roads.pickup.s>initial);assert(!r.incoming);capture('entry');
  const stop=intro.t;
  t.hide();t.simulate(.05);assert.equal(intro.t,stop);t.onReturn();
  until(()=>intro.stage==='contact');tick(.8);capture('contact');
  until(()=>!r.cinema);assert.equal(r.launches,1);
  assert(roads.cars.every(c=>from.includes(c)));
  assert(!r.assaultAir.helicopter);
  tick(.25);assert(r.assaultAir.helicopter);
  // Reach the first bank in the actual graph. Keep the FPV and time
  // budgets independent of the test's accelerated driving.
  if(!vr)for(const c of roads.cars.slice())if(!c.friendly)roads.kill(c);
  for(let n=0;n<850&&roads.phase===0;n++)roads.step(1,null,false);
  assert.equal(roads.phase,1);
  const msg=(roads.bank==='north'?'Северный':'Южный')+' берег наш.';
  r.nextRaid=Infinity;
  until(()=>r.comms.frame()?.full===msg);
  assert(!r.cinema);
  until(()=>!!r.cinema);
  const shot=r.cinema;
  assert.equal(shot.assault,'bank');
  const plan=shot.plan;
  assert(plan.units.length===2);
  assert(Campaign.dist(plan.deck,shot.point)<6,'strike on the actual deck');
  assert.equal(plan.groups.length,3);
  assert(plan.groups.every(g=>g.units.length>=2&&g.units.length<=3));
  const posted=plan.groups.flatMap(g=>g.units.map(q=>q.car));
  assert.equal(new Set(posted).size,posted.length);
  assert(posted.every(c=>roads.cars.includes(c)&&!c.friendly&&!roads.friendlySide(c.x,c.z)));
  const before=JSON.stringify(s.stats),view=shot.cam;
  const frame=shot.step;
  let frames=0;
  shot.step=dt=>{
   const prev={...view},old=shot.column;
   const done=frame(dt);
   frames++;
   assert.equal(view,shot.cam);
   assert(Math.hypot(view.x-prev.x,view.y-prev.y,view.z-prev.z)<11);
   assert(Math.abs(view.yaw-prev.yaw)<.04&&Math.abs(view.pitch-prev.pitch)<.04&&Math.abs(view.fov-prev.fov)<.04,'lens cut');
   assert(shot.column.every((q,i)=>Campaign.dist(q,old[i])<.95),'defender jump');
   return done
  };
  const gameTime=r.t,airTime=r.total,n=r.launches,prior=shot.prior.cam;
  assert.equal(roads.secureBank(),plan);
  const outside=q=>q.x<0||q.z<0||q.z>t.p.size||q.x>t.p.size;
  assert(outside(shot.site));
  tick(1.23);assert(shot.plane);capture('plane');
  assert.equal(shot.items.filter(q=>q.plume==='decoy'&&q.aspect).length,10);
  until(()=>shot.stage==='cross');tick(.8);
  assert(Campaign.dist(shot.focus,plan.deck)<5);
  capture('bridge');
  until(()=>shot.t>shot.impact+.35);
  assert(r.cam.shock);capture('impact');
  until(()=>shot.t>shot.impact+2.17);
  assert(shot.items.some(q=>q.plume==='vortex'&&q.dy>0),'splash missing');capture('spray');
  until(()=>shot.stage==='follow');capture('follow');
  until(()=>shot.stage==='cover');tick(.36);capture('position');
  assert(shot.column.every((c,i)=>Campaign.dist(c,plan.units[i].car)<.1));
  assert(plan.units.every(({car})=>roads.cars.includes(car)&&!roads.friendlySide(car.x,car.z)));
  until(()=>shot.stage==='advance');capture('return');
  const at=f=>until(()=>shot.t>=shot.advance+f);
  at(3.5);assert(Campaign.dist(shot.front,plan.deck)<2);assert(shot.front.friendly);
  at(4.4);assert(!shot.items.some(o=>o.plume==='signalGreen'));
  at(5.3);assert(shot.items.some(o=>o.plume==='signalGreen'));capture('lead');
  at(7.25);
  for(const name of ['signalRed','signalGreen','signalWhite']){
   const q=shot.items.find(o=>o.plume===name);assert(q);
   const proj=DronRender.project(view,W/H/(vr?2:1),q.x,q.y,q.z);
   assert(proj&&proj.u>0&&proj.u<1&&proj.v>0&&proj.v<1,name+' outside frame')
  }
  capture('exchange');
  at(8.15);assert(!shot.front.wreck);
  at(8.95);assert(shot.front.wreck);capture('loss');
  assert.equal(shot.items.filter(o=>o.plume==='signalRed').length,2);
  until(()=>!r.cinema);
  assert.equal(JSON.stringify(s.stats),before);
  assert(frames>1300);
  assert(r.cam===prior&&r.t===gameTime&&r.total===airTime&&r.launches===n);
  for(let phase=1;phase<=2;phase++){
   for(const c of roads.cars.slice())if(!c.friendly)roads.kill(c);
   for(let n=0;n<800&&roads.phase===phase;n++)roads.step(1,null,false);
   assert.equal(roads.phase,phase+1)
  }
  tick(.1);const last=r.cinema;
  assert(last.assault==='exit'&&last.battery&&outside(last.site)&&!s.won);
  const stats=JSON.stringify(s.stats);
  tick(1.35);capture('battery');
  until(()=>last.t>=last.impact-.32);capture('convoy');
  until(()=>last.t>=last.impact+.88);capture('salvo');
  assert(last.convoy.length>=3&&last.strikes[0].salvo);
  until(()=>last.t>=last.impact+2.55);
  assert.equal(last.strikes.length,2);
  assert.equal(JSON.stringify(s.stats),stats);
  until(()=>r.victory);
  assert(s.won&&s.cityTaken&&!r.cinema);game.back();press('reset');game.back();
  console.log(roads.bank,vr?'VR':'flat',intro.t.toFixed(1),plan.bridge.id,'live entry, return to FPV and last convoy OK')
 }
 process.exit(0)
}
eval(env+';('+run.toString()+')()');
