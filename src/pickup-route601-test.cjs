'use strict';
// Exercise the real departure, gate film, return and result handlers in the bundle.
const setup=require('node:fs').readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0];
function test(){
 dom.goOps.onclick();
 const original=RideAvoidance.penalty,count=t.s.trips;
 RideAvoidance.penalty=()=>Infinity;
 t.actions.depart();raf(16);raf(32);
 assert(!t.r&&dom.mission.open);
 assert.equal(t.s.trips,count,'no trip spent if all approaches are blocked');
 game.back();dom.goOps.onclick();
 let gate;
 RideAvoidance.penalty=path=>{
  gate??=path.points[0];
  return gate===path.points[0]?Infinity:original(path)
 };
 t.actions.depart();raf(48);raf(64);
 const r=t.r;
 assert(r&&gate&&r.route.points[0]!==gate,'used another gate');
 assert.equal(t.s.trips,count+1);
 RideAvoidance.penalty=original;
 enterBed();r.cool=500;t.simulate(.016);t.drawScene(.016);
 assert(!r.cam.assaultFires&&r.mode==='ride');
 r.manualBreak=true;
 t.finish('На месте запуска','arrive',false);t.simulate(1.2);
 RideAvoidance.penalty=()=>Infinity;t.actions.return();
 assert(r.frozen&&dom.mission.open,'blocked return stays in menu');
 RideAvoidance.penalty=original;t.actions.return();assert.equal(r.leg,1);
 r.cool=500;
 // A fresh line of vehicles falls across the road after the route is chosen.
 const q=r.traffic.ride(r.route,3),kit=t.inv.kit;
 for(let i=-1;i<=1;i++)r.wrecks.push({x:q.x+6*i*Math.cos(q.yaw),z:q.z+6*i*Math.sin(q.yaw),
  yaw:q.yaw+Math.PI/2,kind:3,y:q.y,birth:r.total});
 for(let i=0;i<480&&!r.result;i++)t.simulate(1/60);
 assert(!r.exitFilm&&r.car.blocked&&r.speed===0,'stopped before the new roadblock');
 assert.equal(r.result?.kind,'home');
 t.drawScene(1/60);t.simulate(1.2);assert(!t.r);assert.equal(t.inv.kit,kit);
 t.actions.flyFree();raf(80);raf(96);t.drawScene(.016);
 assert(t.r.hunt&&!t.r.cam.assaultFires);
 console.log('Blocked gates, alternate approach, blocked return, emergency stop and ordinary fire density OK');
 FieldDesk.leave();process.exit(0)
}
eval(setup+';('+test.toString()+')()');
