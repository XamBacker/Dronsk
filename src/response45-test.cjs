'use strict';
// Run the actual return action in the release HTML, on both sides of the
// observer-to-truck transition, including a frame straddling the cut.
const fs=require('node:fs');
const h=fs.readFileSync('cinema-test.cjs','utf8');
const env=h.split('// Submit every frame')[0]
 .replace(' inv,actions,simulate,drawScene',' get world(){return world},inv,actions,simulate,drawScene')+
 h.slice(h.indexOf('const menu=()=>'),h.indexOf('function runCase('));
function run(){
 const w={floor:()=>0,roof:()=>0},o={x:0,z:0};
 for(const type of ['AA','Radar-B','Radar-A']){
  const q={type,x:310,z:540,active:true};
  for(let video=0;video<3;video++){
   const k=VitokRules.sense(q,q,1.5,[q],video);
   assert.equal(k.jam,[.87,.46,.17][video]);assert(k.mark);
   assert.equal(VitokRules.sense({...q,x:q.x+35},q,1.5,[q],video).jam,0)
  }
  q.active=false;assert.equal(VitokRules.sense(q,q,1.5,[q]).jam,0)
 }
 for(const kind of ['Арта','Вертолёт']){
  const ride=(_,time)=>({x:0,z:-time*10,y:0,yaw:0});
  const r={cam:{},car:ride(null,3),t:3,traffic:{ride}};
  const shot=DronResponse.departure(r,o,w,{},null,kind);
  const pts=shot.strikes[0].salvo.map(h=>[h.x,ride(null,r.t+h.start+(kind==='Арта'?0:.95)).z-h.z]);
  assert.equal(pts.length,7);
  for(const axis of [0,1])for(const sign of [-1,1])assert(pts.some(v=>v[axis]*sign>6),JSON.stringify(pts))
 }
 const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b);
 dom.goOps.onclick();
 for(const vr of [false,true]){
  const hz=vr?72:30;
  start(vr,vr);const r=t.r;
  const radar=t.s.objects.find(o=>o.type==='Radar-A');Campaign.damage(t.s,radar);
  t.s.pending='Арта';press('leave');press('return');
  const film=r.cinema,view=film.prior.cam,total=r.total,min=game.clockValue();
  assert(film.smoke&&!t.s.pending&&!r.departure);
  let frame=0;
  while(r.cinema){
   assert(frame<3*hz);
   assert.equal(film.stage,'source');assert.equal(film.strikes.length,0);
   assert.equal(r.t,0);assert(!r.departure&&!r.incoming);
   if(frame===hz)t.drawScene(1/hz);
   t.simulate(1/hz);frame++;
   near(game.clockValue(),min+frame*2/hz);near(r.total,total+frame/hz)
  }
  near(r.t,frame/hz-film.duration);assert.equal(r.cam,view);assert.equal(r.mode,'ride');
  assert(!r.frozen&&!r.result&&!r.counter&&!r.departReply);
  const shot=r.departure;
  assert(shot.smoke&&shot.cam===view&&!shot.items.length&&!shot.strikes);
  assert(shot.clouds.every(c=>c.start>0));
  const from={...r.car};
  let seen=0;
  while(r.t<10){
   assert(!r.incoming&&!r.result&&!r.frozen&&!r.cinema&&r.cam===view);
   if(r.departure){
    near(r.t,shot.t);assert.equal(shot.lights.length,0);
    if(r.t<.32)assert.equal(shot.items.length,0);
    if(shot.items.length){
     if(!seen)t.drawScene(1/hz);
     seen++;assert(shot.items.every(p=>p.plume==='exhaust'&&p.alpha>0))
    }
   }
   t.simulate(1/hz);
   assert(++frame<14*hz)
  }
  assert(seen>hz*6&&!r.departure&&Campaign.dist(from,r.car)>1);
  assert(!t.s.pending&&!r.counter&&!r.departReply);
  t.end('Выезд прерван');t.actions.reset();
  start(vr,vr);
  Campaign.damage(t.s,t.s.objects.find(o=>o.type==='Radar-A'));
  press('leave');press('return');assert(!t.r.cinema&&!t.r.departure&&!t.r.safeUntil);
  t.end('Выезд прерван');t.actions.reset()
 }
 console.log('Close-range video, all four directions of response, continuous battery-to-bed clock, smoke, 10 seconds without drones and no unsolicited volley OK')
}
eval(env+';('+run.toString()+')()');
process.exit(0);
