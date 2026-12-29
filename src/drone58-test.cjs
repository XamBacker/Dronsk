'use strict';
// Run the production attack, pickup, weapon and launch checks from the bundle.
const fs=require('node:fs');
const harness=fs.readFileSync('cinema-test.cjs','utf8');
const env=harness.split('// Submit every frame')[0]+
 harness.slice(harness.indexOf('const menu=()=>'),harness.indexOf('function runCase('));
function run(){
 for(const hz of [30,60,90])for(const mode of ['moving','backing','stopped','brake','uphill']){
  let seed=16391;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const route={seconds:100},pickup={x:0,y:0,z:0,yaw:0,s:3200,phase:50,
   speed:mode==='stopped'?0:5,backing:mode==='backing',route,kind:0};
  const traffic={ride(branch,d){
   assert.equal(branch,route);assert(d>=0&&d<=100,'Using the odometer instead of branch position');
   return {x:0,y:0,z:50-d}
  }};
  const w={floor:()=>0,roof:()=>0,hit:(x,y,z)=>y<.05};
  const r={assault:{pickup},route,traffic,car:{...pickup},t:.5,total:8,readyAt:9,
   pack:{car:1},cam:{x:0,y:2.38,z:0,yaw:0,pitch:.04},clearAt:0};
  const b=r.incoming=DronPursuit.start(r,w,random);
  assert(!b.hidden&&Math.abs(b.a)<.55,'Entrance not in view');
  const dt=1/hz;
  // A low obstacle intersects the original arc, revealed after entry.
  if(mode==='stopped')w.hit=(x,y,z)=>y<.05||z< -8&&z> -8.8&&y<6;
  // During a turn up an embankment the eye can be more than
  // a metre above the last pose behind a wall. It must not freeze there.
  if(mode==='uphill'){
   pickup.speed=0;pickup.y=r.car.y=8.37;r.cam.y=10.75;
   Object.assign(b,{x:0,y:9.76,z:-20,t:b.limit-.001});
   w.hit=(x,y,z)=>z>-19.9&&z< -18&&y<12
  }
  let f=0;
  while(r.t<18&&f<1){
   r.t+=dt;
   if(mode==='brake'&&r.t>4)pickup.speed=0;
   pickup.phase+=dt*pickup.speed*(pickup.backing?-1:1);
   pickup.z=50-pickup.phase;r.cam.z=pickup.z;
   DronPursuit.cover(r,w,pickup);r.car={...pickup};
   f=DronPursuit.advance(r,b,w,dt);
   assert(!b.scraped&&!w.hit(b.x,b.y,b.z),'Scenery consumed the attack');
  }
  assert.equal(f,1,mode+' failed to reach pickup');
  assert(Math.hypot(b.x-r.cam.x,b.y-r.cam.y,b.z-r.cam.z)<.01,'Early pickup hit')
 }
 const inv=t.inv,s=t.s;
 Object.assign(inv,{view:0,sound:0,credit:9000,drone:0,load:2,cam:1,car:1,kit:1,weapon:2,trigger:0,video:2});
 s.open.push('cam1','load2','video2','weapon2','car1');
 for(const o of s.objects)if(o.type!=='EW')Campaign.damage(s,o);
 dom.goOps.onclick();press('depart');raf(16);raf(32);
 const r=t.r;
 for(let i=0;i<30*60&&r.cinema;i++)t.simulate(1/60);
 assert(!r.cinema,'Assault introduction did not return to launch');
 tick(4.65);r.nextRaid=0;t.finish('Батарея разряжена','lost',false);tick(1.15);
 while(!r.incoming&&r.mode==='ride'&&r.t<r.readyAt-3.5)t.simulate(1/60);
 assert(r.incoming);
 const b=r.incoming,n=r.launches;
 r.readyAt=r.t;b.scraped=true;b.hidden=true;
 t.actions.launch();t.simulate(1/60);
 assert.equal(r.incoming,b);assert(!b.scraped&&!b.hidden);
 assert.equal(r.mode,'ride');assert.equal(r.defended,0);assert.equal(r.launches,n);
 r.cam.yaw=Math.atan2(b.x-r.cam.x,r.cam.z-b.z);
 r.cam.pitch=Math.atan2(b.y-r.cam.y,Math.hypot(b.x-r.cam.x,b.z-r.cam.z));
 t.fire();assert(r.traces.some(q=>q.towards===b));
 r.cam.yaw+=Math.PI;
 for(let i=0;i<18&&r.incoming;i++)t.simulate(1/60);
 assert(!r.incoming&&r.defended===1);
 tick(.05);assert.equal(r.mode,'flight');assert.equal(r.launches,n+1);
 console.log('Assault 30/60/90 Hz, reverse, brake, stationary, scenery, held launch and look-away after AK shot OK');
 process.exit(0)
}
eval(env+';('+run.toString()+')()');
