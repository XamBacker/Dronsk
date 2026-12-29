/* Exercise the bundled game with two independent touches. Reuse the same
   offscreen WebView fixture as the cinematic tests. */
'use strict';
const fs=require('node:fs');
const setup=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0]
 .replace('W=448,H=252','W=800,H=360')
 .replace('addEventListener(){},removeEventListener(){}});',`addEventListener(){},removeEventListener(){}});
  if(k==='osd'){
   const events=new EventTarget();
   for(const name of ['addEventListener','removeEventListener','dispatchEvent'])q[name]=events[name].bind(events);
   q.parentNode=dom.play=mock();q.ownerDocument=document
  }`)
 .replace('devicePixelRatio:1','devicePixelRatio:3,Android:{},PointerEvent:Event')
 .replace(' inv,actions,simulate,drawScene',' inv,input,actions,simulate,drawScene');
const tests=`
const frame=()=>raf(performance.now()+20);
const left=dom.shootGame,right=dom.osd;
assert.equal(t.inv.trigger,0);assert.equal(t.inv.control,1);
dom.goOps.onclick();t.actions.depart();frame();frame();frame();enterBed();frame();
assert.equal(t.r.mode,'ride');assert(!t.r.frozen);
const stick=t.input.stick();
assert.equal(stick.mode,'joystick');assert.equal(dom.play.dataset.stick,'joystick');
assert(!left.classList.contains('hide'));
assert.equal(right.width,1600);assert.equal(right.height,720);
assert.equal(MapMargins(t.p,false).width,1200);
let salvos=0;
const orig=DronVolley.push;DronVolley.push=(...a)=>{salvos++;return orig(...a)};
function touch(phase,id,x,y){
 right.dispatchEvent(Object.assign(new Event('pointer'+phase,{cancelable:true}),{
  button:0,pointerId:id,clientX:x,clientY:y,pointerType:'touch'
 }))
}
const press=(id=9)=>left.onpointerdown({button:0,pointerId:id,preventDefault(){}});
const e=DronFleet.ui.layout(W,H,{vr:false})[0];
touch('down',8,e.cx+(stick.x-31)*e.diameter/640,e.cy+stick.y*e.diameter/640);
assert(stick.active&&stick.dx<0);
press();assert(t.r.shot>0&&t.r.salvo);assert(left.classList.contains('pressed'));
press(10);left.onpointerup({pointerId:10});assert(left.classList.contains('pressed'));
left.onpointerup({pointerId:9});left.onclick({detail:1});assert.equal(salvos,1);
assert(stick.active&&stick.dx<0);assert(!left.classList.contains('pressed'));
touch('up',8,670,260);assert(!stick.active);
touch('down',11,300,90);touch('up',11,300,90);assert.equal(salvos,1);
press();left.onpointercancel({pointerId:9});assert(!left.classList.contains('pressed'));
press();t.pause();assert(!left.classList.contains('pressed'));
assert(t.r.frozen);t.actions.resume();frame();assert.equal(t.input.stick().mode,'joystick');
t.finish('Прибыли','arrive',false);
for(let f=0;f<80&&!t.r.frozen;f++)t.simulate(1/60);
assert(t.r.frozen);t.actions.launch();frame();
assert.equal(t.r.mode,'flight');assert(left.classList.contains('hide'));
assert.equal(t.input.stick().mode,'joystick');assert.equal(right.width,2400);
t.r.jam=.9;t.drawScene(.016);
t.inv.trigger=1;t.actions.return();frame();assert(left.classList.contains('hide'));
console.log('Pass: phone preset, right thumb + left button, pointer ownership, no duplicate taps, pause, flight, signal, auto mode.');
`;
eval(setup+tests)
