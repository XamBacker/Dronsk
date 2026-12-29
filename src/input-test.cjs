const assert=require('node:assert/strict');
const canvas=new EventTarget,win=global.window=new EventTarget,doc=canvas.ownerDocument=new EventTarget;
canvas.style={touchAction:'auto'};canvas.clientWidth=1000;canvas.clientHeight=500;
let requests=0,shots=0,stops=0,pads=[];
win.DeviceOrientationEvent={requestPermission:async()=>{requests++;return 'granted'}};
win.navigator={getGamepads:()=>pads};
require('./DronInput.js');
const input=DronInput.create(canvas,()=>shots++,()=>stops++),cam={yaw:0,pitch:0},advance=(n=1/60)=>input.step(n,cam,{sensitivity:60});
function event(type,opts={},node=win){node.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),opts))}
function press(code,repeats=3){event('keydown',{code});while(repeats--)event('keydown',{code,repeat:true});event('keyup',{code})}
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' vs '+b);
function pointer(type,x,y,id=1){event('pointer'+type,{pointerId:id,button:0,clientX:x,clientY:y,pointerType:'touch'},canvas)}
function head(alpha,beta,gamma){event('deviceorientation',{alpha,beta,gamma});advance()}
(async()=>{
 input.enable();input.enable();
 for(const k of ['Space','Enter','NumpadEnter','AudioVolumeUp','Camera','MediaPlayPause','KeyF'])press(k);
 press('Escape');press('KeyP');
 assert.equal(shots,7);assert.equal(stops,2);
 event('keydown',{code:'KeyW'});event('keydown',{code:'ArrowRight'});advance(1);close(cam.pitch,1.43);close(cam.yaw,2.3/Math.sqrt(2));event('blur');
 cam.yaw=cam.pitch=0;advance();close(cam.yaw,0);
 pointer('down',50,50);pointer('up',55,50);assert.equal(shots,8);
 pointer('down',50,50);pointer('move',150,10);pointer('down',660,80,2);pointer('up',661,83,2);
 pointer('up',250,0);advance();assert.equal(shots,9);close(cam.yaw,.7);close(cam.pitch,.175);
 pointer('down',60,60);pointer('cancel',60,60);assert.equal(shots,9);
 pads=[{buttons:[{pressed:true}],axes:[0,0,.98,0]}];advance();advance();assert.equal(shots,10);assert(cam.yaw>.75);
 pads[0].buttons[9]={pressed:true};advance();advance();assert.equal(stops,3);
 pads[0].buttons=[];pads[0].axes=[.1,.02];const old=cam.yaw;advance();close(old,cam.yaw);
 pads=[];input.disable();assert.equal(canvas.style.touchAction,'auto');
 press('Space');pointer('down',0,0);pointer('up',0,0);assert.equal(shots,10);assert.equal(requests,0);
 input.enable(true);await input.ask();assert.equal(requests,1);
 cam.yaw=cam.pitch=0;head(null,null,null);assert(!input.sensor());
 head(1,90,0);assert(input.sensor());head(359,120,0);close(cam.yaw,Math.PI/90);close(cam.pitch,Math.PI/6);
 cam.yaw+=.4;press('KeyC');advance();close(cam.yaw,.4);close(cam.pitch,0);head(359,120,0);close(cam.yaw,.4);close(cam.pitch,0);
 input.disable();assert(!input.sensor());input.enable(true);
 head(90,90,-90);head(70,90,-90);close(cam.yaw,.4+Math.PI/9);close(cam.pitch,0);
 head(70,180,-60);close(cam.pitch,Math.PI/6);
 input.center();advance();close(cam.yaw,.4);close(cam.pitch,0);
 head(340,90,0);close(cam.yaw,.4);close(cam.pitch,-Math.PI/6);
 // The flight gesture looks up by more than .85 radians. Neither that
 // deflection nor the pose used to choose Resume may become the new horizon.
 cam.yaw=1.3;cam.pitch=.03;input.disable();input.enable(true);
 const look=(alpha,beta,countdown=false)=>{
  event('deviceorientation',{alpha,beta,gamma:0});
  input.step(.016,cam,{flight:true,countdown});
 };
 cam.yaw=1.3;cam.pitch=.03;
 look(340,90,true);look(190,122,true);look(150,112);
 close(cam.yaw,1.3);close(cam.pitch,.03);close(cam.roll,0);
 look(145,166);assert(input.head().tilt>.85);
 const heading=cam.yaw;input.disable();input.enable(true);
 look(203,84);close(cam.yaw,heading);close(cam.pitch,.03);close(input.head().tilt,0);
 look(193,104);close(cam.yaw,heading+Math.PI/18);close(cam.pitch,.03+Math.PI/9);
 // A normal focus change must not force a new aim.
 event('blur');look(193,104);close(cam.yaw,heading+Math.PI/18);close(cam.pitch,.03+Math.PI/9);
 doc.hidden=true;event('visibilitychange',{},doc);look(179,80);
 doc.hidden=false;event('visibilitychange',{},doc);look(17,79);
 close(cam.yaw,heading+Math.PI/18);close(cam.pitch,.03);close(input.head().tilt,0);
 // In the pickup the same physical gesture is downward. Recentering after
 // resume must restore a level horizon even if the driver looked down.
 input.disable();input.enable(true);
 head(17,90,0);head(17,36,0);assert(input.head().tilt<-.85);
 input.disable();input.enable(true);head(17,90,0);close(input.head().tilt,0);
 input.disable();input.enable(false);input.disable();assert.equal(requests,1);
 const blocked=DronInput.create(canvas,()=>{},()=>{});
 win.DeviceOrientationEvent={requestPermission:async()=>{throw Error('needs gesture')}};
 assert.equal(await blocked.ask(),false);
 win.DeviceOrientationEvent.requestPermission=async()=>'denied';assert.equal(await blocked.ask(),false);
 delete win.DeviceOrientationEvent;const desktop=DronInput.create(canvas,()=>{},()=>{});
 assert.equal(await desktop.ask(),false);
 desktop.enable(true);desktop.step(1,cam,{view:1});assert(!desktop.sensor());desktop.disable();
 console.log('OK input across keyboard, focus, headset rotation, portrait and landscape, gamepad, swipe and two contacts.');
})()
