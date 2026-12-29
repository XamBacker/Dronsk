'use strict';
// Exercise a real campaign, the emitted FPV layer and both stereo views.
const pre=require('node:fs').readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0]
 .replace(' inv,actions,simulate,drawScene',' inv,actions,simulate,drawScene,drawHUD');
function scenario(){
 const next=()=>raf(performance.now()+20);
 assert(!game.owned().includes('sat'));assert(game.buy('sat',1));
 dom.goOps.onclick();t.actions.depart();next();next();next();enterBed();next();
 const r=t.r,g=dom.osd.getContext('2d'),names=[],strokes=[],fill=g.fillText,stroke=g.strokeText;
 g.fillText=function(s,...args){names.push(s);return fill.call(this,s,...args)};
 g.strokeText=function(s,...args){strokes.push(s);return stroke.call(this,s,...args)};
 const paint=vr=>{
  r.cam.vr=vr;names.length=strokes.length=0;t.drawHUD();
  return names.filter(s=>/^Командир:/.test(s))
 };
 function launch(kind){
  t.finish('Тест',kind,false);
  for(let i=0;i<80&&!r.frozen;i++)t.simulate(1/60);
  assert(r.frozen);t.actions.launch();
  assert.equal(r.mode,'flight');assert(!r.frozen);assert(r.t<0)
 }
 launch('arrive');assert(r.droneLink);
 const obj=t.s.objects.find(o=>o.type==='EW');
 obj.active=false;
 const truck=r.traffic.cargo({x:57,z:250},obj.type,obj.id,6);
 assert(truck);obj.delivery={age:0,route:truck.route,gate:truck.gate};
 t.simulate(1/60);assert(!r.droneLink.truck);
 r.t=0;t.simulate(1/60);
 const link=r.droneLink,cam=r.cam;
 assert.equal(link.truck,truck);assert(link.caption);
 const initial=link.at;
 const update=dt=>{r.total+=dt;RideCompass.track(r,t.s.objects)};
 const place=(x,z)=>Object.assign(truck,{x:cam.x+x,z:cam.z+z});
 const angle=()=>RideCompass.flight(r,1).angle;
 for(const [x,z,word,yaw] of [[0,-40,'севере',0],[40,0,'востоке',90],[0,40,'юге',180],[-40,0,'западе',-90]]){
  place(x,z);cam.yaw=0;update(3.2);update(.7);
  assert(link.caption.endsWith(word+'.'));
  assert(Math.abs(angle()-yaw)<1e-6);
  cam.yaw=yaw*Math.PI/180;assert(Math.abs(angle())<1e-6);
  for(const vr of [false,true]){
   const captions=paint(vr);
   assert.deepEqual(captions,Array(vr?2:1).fill(link.caption));
   assert(strokes.includes(link.caption));
   for(const text of ['Противник доставляет оборудование',['С','В','Ю','З'][(yaw/90+4)%4]])
    assert.equal(names.filter(n=>n===text).length,vr?2:1)
  }
  cam.yaw+=Math.PI;paint(true);assert.equal(names.filter(n=>n==='СЗАДИ').length,2)
 }
 assert(link.at>initial);
 const sent=link.at;
 for(let i=0;i<90;i++){place(-20,-20+(i%2?.1:-.1));update(.1)}
 assert.equal(link.at,sent);assert.equal(paint(true).length,0);
 const second=t.s.objects.find(o=>o!==obj);
 second.delivery={age:1};const nextTruck={...truck,objectId:second.id,x:cam.x+5,z:cam.z};
 r.traffic.cars.push(nextTruck);update(.5);assert.equal(link.truck,truck);
 Campaign.intercept(t.s,truck);update(.1);
 assert.equal(link.truck,nextTruck);assert.match(link.caption,/востоке/);
 second.delivery=null;update(.1);assert.equal(link.truck,null);assert.equal(angle(),null);
 assert.equal(paint(true).length,0);r.traffic.cars.pop();r.traffic.kill(truck);
 cam.vr=false;launch('lost');assert(r.droneLink&&r.droneLink!==link);assert(!r.droneLink.truck);
 assert.equal(Campaign.loseGear(t.s,t.inv,()=>0),'Радиостанция Р-5');
 assert.equal(Campaign.loseGear(t.s,t.inv,()=>0),'DroneLink');
 launch('lost');assert.equal(r.droneLink,null);
 r.t=1;cam.yaw=0;paint(false);assert(!names.includes('С'));
 FieldDesk.leave();console.log('DroneLink purchase, four directions, both eyes, truck lock, cleanup, relaunch and gear loss OK')
}
eval(pre+';('+scenario.toString()+')();');process.exit(0);
