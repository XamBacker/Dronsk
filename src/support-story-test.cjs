/* Playback order and framing at the borders of the simulation map, and
   the two FPV frames in every launch yard. Tests the actual HTML bundle. */
'use strict';
const fs=require('node:fs');
const harness=fs.readFileSync('cinema-test.cjs','utf8');
const env=harness.split('// Submit every frame')[0]
 .replace('W=448,H=252','W=640,H=338')
 .replace(' inv,actions,simulate,drawScene',' get world(){return world},inv,actions,simulate,drawScene')
 +harness.slice(harness.indexOf('const menu=()=>'),harness.indexOf('function runCase('));
const run=()=>{
 dom.goOps.onclick();start(true,false);
 const w=t.world,p=t.p;
 let frames=0,views=0,films=0;
 for(const [i,yard] of p.starts.entries())for(const speed of [65,72])for(const vr of [true,false]){
  const a={...yard,y:w.floor(yard.x,yard.z)+.25,vr,fov:2*Math.atan(vr?.8:.62)};
  const air=DronAir.create(p,w,t.fleet,{play(){}});
  air.retaliate('Вертолёт',a);
  let hidden=0;
  for(let f=0;f<=81;f++){
   const k=f/85,d=speed/3.6*1.65*k*k*k/3;
   a.x=yard.x+Math.sin(yard.yaw)*d;a.z=yard.z-Math.cos(yard.yaw)*d;a.y=w.floor(a.x,a.z)+.25+3.4*k*k*(3-2*k);
   air.approach(a,1.65*k);
   const items=[];air.step(1/51,null,items,[],a);
   const b=items.find(v=>v.mesh===t.fleet.heli);
   const loc=DronRender.project(a,vr?.92:1.88,b.x,b.y+2.55,b.z);
   if(loc.u<.06||loc.u>.94||loc.v<.07||loc.v>.93||DronPursuit.obscured(a,{...b,y:b.y+2.55},w))hidden++;
   views++
  }
  assert.equal(hidden,0,'occluded helicopter in yard '+i+' '+speed+' '+vr+' hidden '+hidden)
 }
 console.log(views,'helicopter views, ten yards, 65/72 and both displays OK');
 for(const key of ['art','avia'])for(const kind of ['loss','hit','miss'])
 for(const vr of [true,false])for(const [x,z] of [[15,17],[735,620],[450,450],[611,852],[147,174],[15,460],[833,310],[304,29]]) {
  const hz=vr?72:30,dt=1/hz;
  const target={type:'EW',x,z,active:true},sounds=[];
  const lost=kind==='loss',jet=key==='avia';
  const order={fail:lost,subject:kind==='miss'?null:target,hit:kind==='hit'?target:null,msg:kind};
  if(kind==='miss')order.miss=true;
  const shot=DronCinema.create(p,w,t.fleet,{play:k=>sounds.push(k)},{vr,hour:vr?23:12},key,order,[x,z],vr);
  const across=Math.abs(x-450)>Math.abs(z-450);
  const far=q=>(across?x:z)<450?(across?q.x:q.z)>900:(across?q.x:q.z)<0;
  assert(far(shot.site));
  assert(shot.duration<15);
  let seen=false,impact=false,hitHome=false,hadSource=false,hadLoss=false;
  let opening=false,deployed=0,altitude=Infinity;
  const statuses=new Set();
  const inside=v=>{
   const hit=DronRender.project(shot.cam,vr?.87:1.95,v.x,v.y,v.z);
   return hit&&hit.u>.02&&hit.u<.98&&hit.v>.02&&hit.v<.98
  };
  while(shot.t<shot.duration){
   const oldYaw=shot.cam.yaw;
   shot.step(dt);frames++;
   statuses.add(shot.stage);
   const canopy=shot.items.find(o=>o.tag==='chute'),pilot=shot.items.find(o=>o.tag==='pilot');
   if(!(jet&&lost))assert(!canopy&&!pilot);
   if(canopy){
    const lines=shot.items.find(o=>o.tag==='lines');
    assert(pilot&&lines);
    const radius=Math.hypot(...canopy.matrix.slice(0,3));
    if(radius>0&&radius<1)opening=true;
    if(shot.t>=4.03&&shot.t<=5.12){
     assert(inside(pilot)&&inside(canopy),'rescue outside observer view');
     assert(opening&&radius>6&&canopy.y>pilot.y+8&&pilot.y<altitude);
     altitude=pilot.y;deployed++
    }
   }
   assert(shot.cam.y>170&&Number.isFinite(shot.cam.pitch+shot.cam.fov+shot.cam.yaw));
   assert(Math.abs(oldYaw-shot.cam.yaw)<5*dt,'pan jump');
   assert.equal(shot.cam.optic,vr?2:0);
   if(shot.t<2){
    if(jet){
     assert(shot.plane&&inside(shot.plane)&&far(shot.plane));hadSource=true;
     assert(Math.hypot(shot.plane.x-x,shot.plane.z-z)>220)
    }else{
     assert(!shot.plane);assert(shot.battery.guns.every(far));
     assert(shot.battery.guns.every(inside),'cropped gun in view '+[x,z,vr]);
     if(shot.items.some(o=>o.plume==='glow'))hadSource=true
    }
   }
   if(lost&&shot.stage==='source'){
    if(jet&&shot.items.some(o=>o.main&&o.ground!=null&&inside(o)))hadLoss=true;
    if(!jet&&shot.cam.shock&&shot.cam.shock.cloud.salvo.every(far))hadLoss=true
   }
   if(shot.t>=shot.panEnd){
    assert(inside(shot.point),'final target out of view');seen=true
   }
   if(shot.t>=shot.impact){
    impact=true;
    assert(shot.t>shot.panEnd&&seen)
   }
   for(const strike of shot.strikes){
    const at=strike.salvo?strike.salvo[0]:strike;
    if(Math.hypot(at.x-shot.point.x,at.z-shot.point.z)<1){
     assert(!lost&&shot.t>shot.panEnd);hitHome=true
    }
   }
  }
  if(jet&&lost)assert(deployed>=hz);
  assert(hadSource&&seen);assert.equal(hadLoss,lost);
  assert.equal(impact,!lost);assert.equal(hitHome,!lost);
  assert.deepEqual([...statuses],['source','pan','target','result']);
  assert.equal(sounds.filter(x=>x==='tank').length,jet?0:lost?5:10);
  if(!jet){
   assert.equal(sounds.filter(x=>x==='blast').length,lost?7:14);
   assert.equal(shot.strikes.length,lost?1:2);
   if(!lost)assert.notDeepEqual(shot.strikes[0].salvo[1].x,shot.strikes[1].salvo[1].x)
  }
  assert.equal(sounds.filter(x=>x==='rocket').length,jet&&lost?1:0);
  films++
 }
 console.log(films,'cinematics and',frames,'frames: sources, losses, pan, target and result OK');
 process.exit(0)
};
eval(env+';('+run.toString()+')()')
