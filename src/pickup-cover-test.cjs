/* Bundle-level check for the pickup's overhead cover and post-exit grace. */
'use strict';
const fs=require('node:fs');
const setup=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0]
 .replace('get r(){return run}', 'get world(){return world},get r(){return run}');
function test(){
 // Use the same contact grid as the city, away from the bounds of the map.
 const build=VitokGrid.build;
 VitokGrid.build=(map,m,ctx)=>{
  ctx.inspect=({world})=>{
   for(const [i,name] of ['Провод ЛЭП','Провод','Газопровод','Теплотрасса'].entries())
    world.line(-12,7,-60+10*i,-2,7,-60+10*i,.09,name)
  };
  return build(map,m,ctx)
 };
 dom.goOps.onclick();t.actions.depart();raf(16);raf(32);enterBed();
 const world=t.world,r=t.r;
 for(const z of [-60,-50,-40,-30]){
  assert(world.hit(-7,7,z));assert.equal(world.pipeCover(-7,2.55,z),z>=-40);
  assert(!world.pipeCover(-7,9,z))
 }
 const sample={t:1,car:{x:-7,y:0,z:-41},cam:{}};
 assert(DronPursuit.cover(sample,world,{x:-7,y:0,z:-39}),'skipped narrow pipe');
 assert(!sample.underRoof&&sample.clearAt===3);
 // Drive beneath the actual bridge decks in both directions. The upper deck
 // provides cover only where an overhead steel member crosses the lane.
 const p=t.p;
 for(const bridge of p.trusses){
  const [x,z]=bridge.underpass,lower=bridge.lower[0],upper=bridge.upper[0];
  const a={x,z,y:world.road(x,z,lower)},b={x,z,y:world.road(x,z,upper)};
  assert(DronPursuit.cover({t:0,car:a},world,a),'missed lower deck '+lower);
  assert(DronPursuit.cover({t:0,car:b},world,b),'missed cross beam '+upper);
  const gap={x:x+Math.cos(bridge.angle),z:z+Math.sin(bridge.angle),y:b.y};
  assert(!DronPursuit.cover({t:0,car:gap},world,gap),'open gap between beams '+upper);
  for(const id of bridge.lower){
   const edge=p.edges[id],far=Geo.dist(edge.a,[x,z])>Geo.dist(edge.b,[x,z])?edge.a:edge.b;
   const trip={car:a,t:0,clearAt:0};
   assert(DronPursuit.cover(trip,world,a));
   const angle=Math.atan2(far[1]-z,far[0]-x);
   for(let i=1;i<=110&&trip.underRoof;i++){
    const X=x+Math.cos(angle)*i*.25,Z=z+Math.sin(angle)*i*.25;
    const c={x:X,y:world.road(X,Z,id),z:Z};trip.t+=.02;
    assert(DronPursuit.cover(trip,world,c));trip.car=c
   }
   assert(!trip.underRoof);assert.equal(trip.clearAt,trip.t+2);
   trip.t=trip.clearAt-.001;assert(DronPursuit.cover(trip,world,trip.car));
   trip.t=trip.clearAt;assert(!DronPursuit.cover(trip,world,trip.car))
  }
 }
 // Exercise the real map and the same pose updates as the pickup. The long
 // straight through the factory crosses two distinct roofs 1.5 s apart.
 function flyOver(i,leg,entry,hz,seed,two){
  const route=CityTrips.trips(p,i%13,i%10,(i+2)%13,i%3)[leg];
  const traffic=DronTraffic.create(p,world,null,true),start=entry-5;
  const car=traffic.ride(route,start),a={x:car.x,y:car.y+2.38,z:car.z,yaw:car.yaw,pitch:0};
  const u={car,cam:a,traffic,route,encounters:1,pack:{car:false},t:start,total:start};
  const actor=u.incoming=DronPursuit.start(u,world,()=>((seed=seed*16807%2147483647)/2147483647));
  let last=0,spans=0,exit=0,highest=-Infinity,over=0;
  for(let j=1;j<22*hz;j++){
   u.total=u.t=start+j/hz;const c=traffic.ride(route,u.t),prev=u.underRoof,safe=u.sheltered;
   DronPursuit.cover(u,world,c);u.car=c;
   Object.assign(a,{x:c.x,y:c.y+2.38,z:c.z,yaw:c.yaw});
   const before=[actor.x,actor.y,actor.z];
   const progress=DronPursuit.advance(u,actor,world,1/hz);
   assert.equal(u.incoming,actor);assert(!actor.scraped&&!world.hit(actor.x,actor.y,actor.z),'hit roof '+i);
   assert(Math.hypot(actor.x-before[0],actor.y-before[1],actor.z-before[2])<36/hz,'jump on '+i);
   const d=Math.hypot(actor.x-a.x,actor.y-a.y,actor.z-a.z);
   if(u.underRoof&&!prev){
    if(spans&&two)assert(u.t-exit<2&&safe);
    spans++
   }
   if(prev&&!u.underRoof)exit=u.t;
   if(u.underRoof){
    highest=Math.max(highest,world.roof(c.x,c.z));
    assert(actor.y>highest+.8,'below roof on '+i);
    if(world.roof(actor.x,actor.z)>world.floor(actor.x,actor.z)+3)over++
   }
   if(u.sheltered){
    assert(progress===0&&d>=last-1e-5,'closing during grace');
    assert(actor.orbit)
   }else if(safe){
    assert(u.t>=exit+2&&u.t<=exit+2+1/hz+.00001&&progress>0);
    assert(spans===(two?2:1)&&!actor.orbit&&over>0);
    console.log('Overflight',i,hz,'Hz',spans,'roofs, delay',u.t-exit);
    return
   }
   last=d
  }
  assert.fail('No return from overflight '+i)
 }
 for(const hz of [30,60,90]){
  flyOver(87,0,19.18,hz,1553,false);
  flyOver(143,1,28.46,hz,1553,true)
 }
 // The real route still supplies the pickup's movement and the game's own
 // clock. Isolate two consecutive short spans from all other obstructions.
 let arch=false;
 Object.assign(world,{roof:()=>arch?100:-100,hit:()=>false,pipeCover:()=>false});
 for(const leg of [0,1]){
  if(leg){
   t.finish('На месте запуска','arrive',false);t.simulate(1.2);t.actions.return()
  }
  assert(!r.sheltered&&!r.underRoof&&!r.clearAt);
  const score=r.score;
  r.cool=0;r.traffic.cars.length=0;arch=true;t.simulate(.01);
  assert(!r.incoming&&r.underRoof);
  arch=false;t.simulate(.01);
  const exit=r.t;
  t.simulate(1.99);assert(r.sheltered&&!r.incoming);
  t.simulate(.011);assert(!r.sheltered&&r.t>exit+2);
  const b=r.incoming;assert(b&&!b.ally);
  const distance=()=>Math.hypot(b.x-r.cam.x,b.y-r.cam.y,b.z-r.cam.z);
  let d=distance();
  function covered(dt){
   t.simulate(dt);
   assert.equal(r.incoming,b,'actor replaced');assert(!r.result&&r.sheltered&&b.orbit);
   assert(distance()+1e-6>=d,'drone closed in under cover');d=distance()
  }
  arch=true;covered(.01);
  for(let i=0;i<20;i++)covered(.02);
  arch=false;covered(.01);const first=r.clearAt;
  for(let i=0;i<50;i++)covered(.02);
  arch=true;covered(.01);arch=false;covered(.01);
  assert(r.clearAt>first+1);assert.equal(r.clearAt,r.t+2);
  const after=r.t;t.pause();t.simulate(6);assert.equal(r.t,after);
  t.actions.resume();
  for(let i=0;i<99;i++)covered(.02);
  covered(.019);assert(r.t<r.clearAt);
  const last={x:b.x,y:b.y,z:b.z};
  t.simulate(.002);
  assert(!r.sheltered&&r.incoming===b&&!b.orbit&&!r.result);
  assert.equal(r.score,score);
  assert(Math.hypot(b.x-last.x,b.y-last.y,b.z-last.z)<.2,'teleport on resume');
  console.log(leg?'exit':'entry','roof, repeated spans, no spawn or closing for two seconds, pause and continuous resume OK')
 }
 t.end('Выезд прерван');FieldDesk.leave()
}
eval(setup+';('+test.toString()+')()')
