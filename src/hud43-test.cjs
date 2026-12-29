'use strict';
// Exercise the actual shipped flight layer and the mobile gesture handler.
const fs=require('node:fs');
const pre=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0]
 .replace(' inv,actions,simulate,drawScene',' inv,actions,simulate,drawScene,tickTraffic,drawHUD')
 .replace('const source=fs.readFileSync',`
 const events=new Map();
 document.addEventListener=(k,f)=>{if(!events.has(k))events.set(k,[]);events.get(k).push(f)};
 Object.defineProperty(global,'navigator',{configurable:true,value:{userAgent:'Android Mobile'}});
 let entries=0;document.documentElement={requestFullscreen(options){assert.equal(options.navigationUI,"hide");entries++;document.fullscreenElement=this}};
 document.exitFullscreen=()=>{document.fullscreenElement=null};
 const source=fs.readFileSync`);
async function exercise(){
 const fire=async(tag,event)=>{for(const fn of events.get(tag)||[])await fn(event)};
 const touch=()=>fire('click',{isTrusted:true,target:{closest:k=>k.startsWith('#fieldDesk')}});
 const tap={type:'touchend',target:{closest:k=>k.startsWith('#fieldDesk')},touches:[]};
 await fire('touchend',{...tap,isTrusted:false});assert.equal(entries,0);
 await fire('touchend',tap);assert(DronScreen.active());
 await touch();assert.equal(entries,1);

 const next=()=>raf(performance.now()+20);
 dom.goOps.onclick();t.actions.depart();next();next();next();enterBed();next();
 const r=t.r;
 await dom.fullTablet.onclick();assert(DronScreen.active(),'no tablet exit over live game');
 t.pause();assert(r.frozen);assert(dom.mBody.innerHTML.includes('screenMode'));
 await t.actions.screenMode();assert(!DronScreen.active()&&r.frozen);
 await touch();assert(!DronScreen.active(),'explicit exit must stick');
 await t.actions.screenMode();assert(DronScreen.active());
 t.actions.resume();assert(!r.frozen);
 t.finish('Прибыли','arrive',false);
 for(let i=0;i<80&&!r.frozen;i++)t.simulate(1/60);
 t.actions.launch();r.t=4;t.time(1375);
 const g=dom.osd.getContext('2d'),names=[],strokes=[],fill=g.fillText,stroke=g.strokeText;
 g.fillText=function(s,...args){names.push(s);return fill.call(this,s,...args)};
 g.strokeText=function(s,...args){strokes.push(s);return stroke.call(this,s,...args)};
 const obj=t.s.objects[0];obj.delivery={age:1};
 const advance=Campaign.advance;Campaign.advance=()=>{};
 for(const vr of [false,true]){
  r.cam.vr=vr;names.length=strokes.length=0;
  t.tickTraffic(.1);t.drawHUD();
  for(const key of ['22:55','Противник доставляет оборудование']){
   assert.equal(names.filter(n=>n===key).length,vr?2:1);assert(strokes.includes(key))
  }
 }
 obj.delivery=null;Campaign.advance=()=>{t.s.restoredCount=(t.s.restoredCount||0)+1};
 t.tickTraffic(.1);names.length=0;t.drawHUD();assert(names.includes('Оборудование доставлено'));
 Campaign.advance=()=>{};r.total+=4.2;t.tickTraffic(.1);assert.equal(r.delivery,'');
 Campaign.advance=advance;
 document.fullscreenElement=null;await fire('fullscreenchange');
 assert(r.frozen&&game.tab()==='pause');
 assert(!fs.readFileSync('stereo.css','utf8').includes('--falloff'));
 FieldDesk.leave();console.log('Mobile gesture, pause and exit, white flight instruments, clock and live delivery in both eyes OK')
}
eval(pre+';('+exercise.toString()+')().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})');
