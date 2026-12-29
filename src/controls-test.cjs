/* Standalone regression test, optional visual panels require $SAVE_PANELS and $D. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8');
vm.runInThisContext(read('DronFleet.js')
 .replace('/*FLEETSRC*/',()=>read('FleetSource.js'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>read('FlightBridge.txt')));
const ui=DronFleet.ui,C=DronFleet.controls;
assert.equal(C.stick(ui.layout(860,430,{vr:false})[0]).r,83);
const dom=new EventTarget(),win=global.window=new EventTarget();
dom.clientWidth=860;dom.clientHeight=430;dom.style={};dom.ownerDocument=new EventTarget();
let data=null,trigger=0,pause=0,tracked=false;
win.Android={pose:()=>JSON.stringify(data),setHeadTracking:v=>tracked=v,gamepadInput:()=>true};
require('./DronInput.js');
const cam={pitch:0,yaw:0},input=DronInput.create(dom,()=>trigger++,()=>pause++);
const cfg={gainX:100,gainY:100},near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b);
const tick=(dt=1/60,opt={})=>input.step(dt,cam,{cfg,flight:true,...opt});
const event=(node,name,e)=>node.dispatchEvent(Object.assign(new Event(name,{cancelable:true}),e));
const point=(type,id,x,y)=>{
 const eye=ui.layout(dom.clientWidth,dom.clientHeight,{vr:false})[0];
 event(dom,'pointer'+type,{button:0,pointerId:id,clientX:eye.cx+x*eye.diameter/640,clientY:eye.cy+y*eye.diameter/640,pointerType:'touch'})
};
let sheet;
function take(name){
 if(!process.env.SAVE_PANELS)return;
 fs.mkdirSync('controls13',{recursive:true});
 const {createCanvas}=require(process.env.D+'/@napi-rs/canvas');
 const canvas=sheet??=createCanvas(860,430),g=canvas.getContext('2d');
 dom.getContext=()=>g;
 const grad=g.createLinearGradient(0,0,0,430);
 grad.addColorStop(0,'#556978');grad.addColorStop(1,'#393938');g.fillStyle=grad;g.fillRect(0,0,860,430);
 input.paint(g,860,430);fs.writeFileSync('controls13/'+name+'.png',canvas.toBuffer('image/png'))
}
input.enable(false,1);assert(!tracked);
let st=input.stick();
assert.equal(st.mode,'joystick');assert(st.x>0);
point('down',1,st.x+83,st.y);tick(1);near(cam.yaw,1.72);near(cam.pitch,0);
cfg.flipX=1;cfg.gainX=50;tick(1);near(cam.yaw,.86);
point('move',1,st.x,st.y-83);tick();near(cam.pitch,.88);tick();near(cam.pitch,.88);
take('stick');point('up',1,st.x,st.y);tick();near(cam.pitch,0);assert.equal(trigger,0);
cam.yaw=cfg.flipX=0;cfg.gainX=100;
input.enable(false,3);st=input.stick();assert.equal(st.mode,'joystick');
assert(!C.slide&&!C.release&&!C.spring);
point('down',18,-st.x,st.y);point('move',18,-st.x,st.y-100);
tick(1);near(cam.pitch,0);near(cam.yaw,0);
point('up',18,-st.x,st.y-100);assert.equal(trigger,0);
point('down',9,0,0);point('up',9,0,0);assert.equal(trigger,1);
event(win,'blur',{});tick();input.disable();
input.enable(false,2);assert(tracked);st=input.stick();
data=[0,.03,.01,0];tick(.1);assert.equal(st.mode,'gyro');
data=[0,.19,.3,0];tick(.2);assert(st.dx>.5&&cam.pitch>.13);take('tilt');
input.center();tick(.1);near(cam.pitch,0);near(st.dx,0);
data=null;for(let i=0;i<65;i++)tick();assert.equal(st.mode,'joystick');assert(st.unavailable);
point('down',20,st.x+32,st.y);data=[0,0,.1,1];tick();
assert.equal(st.mode,'joystick');assert(st.active&&st.dx>0);
point('up',20,st.x+32,st.y);cam.yaw=0;
data=[0,0,.1,1];tick();assert.equal(st.mode,'gyro');near(cam.pitch,0);
input.enable(true,1);cfg.gainX=30;cfg.flipX=1;cfg.flipY=1;
assert.equal(input.stick(),null);let yaw=cam.yaw;
data=[0,0,0,0];tick();data=[.4,.2,.3,0];tick();near(cam.yaw,yaw+.4);near(cam.pitch,.2);near(cam.roll,.3);
input.disable();assert(!tracked);
input.enable(false,1);tick(.1,{replay:true});assert.equal(input.stick(),null);
tick();assert(input.stick());
event(win,'dronskstick',{detail:[1,0]});const base=cam.yaw;tick(.2);assert(cam.yaw<base);
event(win,'dronskmenu');event(win,'dronskfire');assert.equal(pause,1);assert.equal(trigger,2);
event(win,'blur',{});yaw=cam.yaw;tick();near(yaw,cam.yaw);input.disable();
delete win.Android;
win.screen={orientation:{angle:90}};
const browser=DronInput.create(dom,()=>{},()=>{});
browser.enable(false,2);
const tilt=(beta,gamma)=>{
 event(win,'deviceorientation',{beta,gamma,alpha:null});browser.step(.1,cam,{flight:true,cfg:{gainX:100,gainY:100}})
};
tilt(0,-90);const zero=cam.yaw;tilt(20,-90);assert(cam.yaw>zero);
browser.enable(true,3);
event(win,'deviceorientation',{beta:0,gamma:-90,alpha:30});browser.step(.1,cam);
const initialYaw=cam.yaw;
event(win,'deviceorientation',{beta:15,gamma:-90,alpha:10});browser.step(.1,cam);
near(cam.roll,15*Math.PI/180);near(cam.yaw,initialYaw+20*Math.PI/180);
browser.disable();
console.log('Vitok controls OK. Stick ownership, no legacy axes, gyro fallback, 1:1 VR, browser tilt and Android pad.');

// Tablet settings are saved separately in the game and workshop. Exercise both
// modes without loading models, rendering the rest of the city or modifying a save.
require('./Campaign');
for(const GAME of [true,false]){
 const key=GAME?'dron.city.v1.pack':'vitok.tablet.demo.06';
 const storage=new Map([[key,JSON.stringify({view:0,credit:2450})]]);
 const nodes={},node=()=>({dataset:{},style:{},classList:{add(){},remove(){},toggle(){}},
  showModal(){this.open=true},close(){this.open=false},scrollTop:0,
  replaceChildren(){this.innerHTML=''},querySelector:x=>nodes[x]??=node(),
  querySelectorAll:()=>[],addEventListener(){},setAttribute(){}
 });
 const get=k=>nodes[k]??=node();
 let calibrated=0;
 const env={window:node(),document:node(),$:get,drawIcon:()=>'',appImage:()=>'',GAME,Campaign,
  DronMenu:{calibrate(){calibrated++}},Horizon:{scenery:()=>''},
  DronGame:GAME?{owned:()=>[],persist(){}}:null,
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},clearTimeout(){},setTimeout(){}};
 vm.runInNewContext(read('Desk.js'),env);
 const desk=env.FieldDesk,inv=desk.inventory(),dialog=get('window');
 const input=(k,v)=>dialog.oninput({target:{dataset:{input:k},value:v}}),
  click=id=>dialog.onclick({target:{closest:()=>({dataset:{go:id}})}});
 desk.mount();assert.deepEqual(Array.from(desk.panel().manual),['Свайп','Джойстик','Гироскоп']);assert.equal(inv.control,1);assert.equal(inv.trigger,0);
 desk.open('settings');input('control',3);assert.equal(desk.panel().draft.control,1);click('calibrate');assert.equal(calibrated,1);assert(dialog.open);
 input('control',1);click('more-X');click('less-Y');click('flip-X');click('apply');
 const saved=JSON.parse(storage.get(key));
 assert.equal(saved.control,1);assert.equal(saved.gainX,110);assert.equal(saved.gainY,90);
 assert.equal(saved.flipX,1);assert.equal(saved.credit,2450);
 desk.open('settings');input('view',1);click('flip-X');click('apply');
 assert.equal(inv.flipX,1);assert.equal(inv.view,1);
 desk.resetPack();assert.equal(inv.control,1);assert.equal(inv.gainX,110);assert.equal(inv.view,1);
 desk.open('settings');input('view',0);click('neutral');assert.equal(inv.flipX,1);click('apply');
 assert.equal(inv.flipX,0);assert.equal(inv.gainX,100);
 desk.open('settings');for(let i=0;i<36;i++){click('more-Y');click('less-X')}
 click('apply');assert.equal(inv.gainX,30);assert.equal(inv.gainY,200);
 desk.open('settings');click('settingsReset');click('apply');
 assert.equal(inv.gainX,100);assert.equal(inv.control,1);assert.equal(inv.trigger,0);
 const boot=value=>{
  storage.clear();if(value)storage.set(key,JSON.stringify(value));
  const e={...env};vm.runInNewContext(read('Desk.js'),e);return e.FieldDesk
 };
 for(const [old,c,t]of [[null,1,0],[{control:3},1,0],[{control:3,gainX:40},1,0],
   [{view:1,control:3},1,0],[{control:2},2,0],[{control:0},0,0],[{control:3,trigger:1},1,1],
   [{control:3,inputPreset:1},1,0],[{control:9,trigger:9},1,0]]){
   const d=boot(old);assert.equal(d.inventory().control,c);assert.equal(d.inventory().trigger,t);
   d.save();const next=boot(JSON.parse(storage.get(key)));assert.equal(next.inventory().control,c)
 }
 const v=boot({control:3,credit:2950,gainX:70});assert.equal(v.inventory().gainX,70);v.save();
 const reloaded=boot(JSON.parse(storage.get(key))).inventory();assert.equal(reloaded.control,1);assert.equal(reloaded.credit,2950)
}
console.log('Both settings panels, axis limits, calibration, legacy saves and operation resets OK.');
