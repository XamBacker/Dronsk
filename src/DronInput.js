/* Дронск. Управление общей камерой поездки и полёта. dt в секундах. */
(function(G){
'use strict';
const rad=Math.PI/180;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=p=>Math.max(-1.43,Math.min(1.43,p));
const now=()=>G.performance?.now?.()??Date.now();
const actions={
 KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',
 ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',
 KeyC:'center',KeyP:'pause',Escape:'pause',
 Space:'fire',Enter:'fire',NumpadEnter:'fire',KeyF:'fire',
 Camera:'fire',CameraFocus:'fire',LaunchCamera:'fire',MediaPlayPause:'fire',
 AudioVolumeUp:'fire',AudioVolumeDown:'fire',VolumeUp:'fire',VolumeDown:'fire'
};
const names={a:'KeyA',ф:'KeyA',w:'KeyW',ц:'KeyW',d:'KeyD',в:'KeyD',s:'KeyS',ы:'KeyS',
 c:'KeyC',с:'KeyC',p:'KeyP',з:'KeyP',f:'KeyF',а:'KeyF',' ':'Space',Spacebar:'Space',Esc:'Escape'};
function create(canvas,fire,pause){
 const win=G.window||G,doc=canvas.ownerDocument||G.document;
 const native=typeof win.Android?.pose==='function'&&typeof win.Android?.setHeadTracking==='function'?win.Android:null;
 const keys=new Map(),pointers=new Map(),pads=new Map(),bindings=[];
 let resetting=false,lastCamera=null,enabled=false,vr=false,oldTouch='',dx=0,dy=0,aim=null;
 let sample=null,source='',offset=0,tilt=0,applied=0,lift=0;
 let permission=null,request=null,rollZero=0;
 function on(el,type,fn,opts=false){
  if(!el?.addEventListener)return;
  el.addEventListener(type,fn,opts);
  bindings.push(()=>el.removeEventListener(type,fn,opts));
 }
 // The flight HUD and the pickup share the original Vitok controls in 640-unit eye coordinates.
 const C=G.DronFleet?.controls,ui=G.DronFleet?.ui;
 const bridgePad=typeof native?.gamepadInput==='function'&&native.gamepadInput();
 let controllerX=0,controllerY=0,control=0,replay=false;
 let st=null,stickId=null,eye=null,layer,centerButton,gyro=null,zero=false,tracking=false;
 let layoutWidth=0,layoutHeight=0;
 function ensureLayout(){
  if(!st)return;
  const w=canvas.clientWidth||win.innerWidth||800,h=canvas.clientHeight||win.innerHeight||480;
  if(w===layoutWidth&&h===layoutHeight)return;
  layoutWidth=w;layoutHeight=h;
  eye=ui.layout(w,h,{vr:false})[0];
  const unavailable=!!st.unavailable;
  Object.assign(st,C.stick(eye,st.mode),{unavailable});stickId=null;
 }
 function localPoint(e){
  const b=canvas.getBoundingClientRect?.(),k=640/eye.diameter;
  return {x:(e.clientX-(b?.left||0)-eye.cx)*k,y:(e.clientY-(b?.top||0)-eye.cy)*k}
 }
 function paint(g,w,h){
  if(!enabled||!st||vr)return;
  // Same HUD primitives as the original flight overlay. No extra canvas.
  layer??=ui.createHUD(canvas);
  const k=Math.min(w,h)*1.12/640;
  g.save();g.translate(w*.5,h*.5);g.scale(k,k);
  if(st.mode==='joystick')layer.joystick(st);
  else if(st.mode==='gyro'){g.translate(0,-82);layer.gyroIndicator(st)}
  g.restore()
 }
 function syncButtons(){
  if(canvas.parentNode?.dataset)canvas.parentNode.dataset.stick=st?.mode||'';
  if(centerButton)centerButton.hidden=st?.mode!=='gyro'
 }
 function configure(stereo,mode,isReplay=false){
  if(![0,1,2].includes(mode))mode=1;
  if(vr===stereo&&control===mode&&replay===isReplay)return;
  vr=stereo;control=mode;replay=isReplay;
  const modeName=['','joystick','gyro'][control];
  const sensor=vr||modeName==='gyro'&&!replay;
  clear();
  st=!vr&&!replay&&modeName&&C?{mode:modeName}:null;
  layoutWidth=layoutHeight=0;ensureLayout();
  gyro=sample=null;source='';center();
  headset(sensor);syncButtons()
 }
 // null means Safari requires an explicit gesture. Listening to orientation
 // changes or restoring a page must never trigger a permission prompt.
 function motionState(){
  if(native)return true;
  if(win.isSecureContext===false)return false;
  const D=win.DeviceOrientationEvent;
  return D?.requestPermission?permission:!!D||'ondeviceorientation' in win
 }
 function ask(){
  if(request)return request;
  const state=motionState();
  if(state!==null)return Promise.resolve(state);
  const D=win.DeviceOrientationEvent;
  try{
   request=Promise.resolve(D.requestPermission()).then(p=>permission=p==='granted',()=>false)
    .finally(()=>{request=null});
   return request
  }catch{return Promise.resolve(false)}
 }
 function orientation(e){
  if(!enabled||!tracking||doc?.hidden||(source&&e.type!==source))return;
  if(!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
  const b=e.beta*rad,g=e.gamma*rad,t=(win.screen?.orientation?.angle??win.orientation??0)*rad;
  const right0=-Math.cos(b)*Math.sin(g),top0=Math.sin(b),up=Math.cos(b)*Math.cos(g);
  const right=right0*Math.cos(t)-top0*Math.sin(t),top=right0*Math.sin(t)+top0*Math.cos(t);
  const roll=Math.atan2(-right,top);
  if(!vr){
   gyro={at:now(),pose:[0,Math.atan2(-up,Math.hypot(right0,top0)),roll,1]};
   return
  }
  if(!Number.isFinite(e.alpha))return;
  const a=e.alpha*rad;
  // Rotate the viewing ray (0,0,-1) by Rz(alpha) Rx(beta) Ry(gamma).
  // Portrait/landscape is a rotation about that same ray. This also ignores roll.
  const x=-Math.sin(g),y=Math.sin(b)*Math.cos(g),z=-Math.cos(b)*Math.cos(g);
  const reach=Math.hypot(x,y);
  if(reach<.015&&!sample)return;
  const yaw=reach<.015?sample.yaw:Math.atan2(x,y)-a,pitch=Math.atan2(z,reach);
  pose(yaw,pitch,e.type,roll)
 }
 function pose(yaw,pitch,type,roll=0){
  if(sample&&source===type){
   offset+=wrap(yaw-sample.yaw);
   tilt+=pitch-sample.pitch;
  }else rollZero=roll;
  sample={yaw,pitch,roll};source=type
 }
 function readHead(dt){
  let a;
  try{a=JSON.parse(native.pose())}catch{}
  if(!a||![a[0],a[1],a[2]].every(Number.isFinite)){sample=null;source='';return}
  const [yaw,pitch,roll,gravityOnly]=a;
  if(!gravityOnly){
   pose(Math.abs(Math.cos(pitch))<.015&&sample?sample.yaw:yaw,pitch,'gyro',roll);
   return
  }
  // Without a gyroscope, pitch is absolute and a sustained lean turns the view.
  pose(0,pitch,'gravity',roll);
  const lean=wrap(roll-rollZero),turn=Math.min(1,Math.max(0,(Math.abs(lean)/rad-5)/25));
  offset+=Math.sign(lean)*turn*1.9*Math.min(.12,dt)
 }
 // Undo only the headset's contribution on the next step. Road turns and
 // pointer/key corrections are additive and deliberately survive calibration.
 function center(){
  offset=tilt=0;rollZero=sample?.roll||0;
  if(st?.mode==='gyro')zero=true
 }
 function headset(value){
  if(tracking===value)return;
  tracking=value;sample=null;source='';center();
  if(native){native.setHeadTracking(tracking);return}
  for(const name of ['deviceorientation','deviceorientationabsolute']){
   if(tracking)win.addEventListener(name,orientation);
   else win.removeEventListener(name,orientation)
  }
 }
 function command(action){
  if(action==='fire')fire();
  else if(action==='pause')pause();
  else if(action==='center')center()
 }
 function key(e){
  const k=e.key||'',key=actions[e.code]?e.code:(names[k]||names[k.toLowerCase()]||k);
  const action=actions[key]||({13:'fire',32:'fire',175:'fire',174:'fire',179:'fire'})[e.keyCode];
  if(!action)return;
  if(e.type==='keyup'){keys.delete(key);return}
  if(!enabled||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.target?.isContentEditable||
     /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return;
  e.preventDefault();e.stopPropagation();
  if(e.repeat||keys.has(key))return;
  keys.set(key,action);command(action)
 }
 function down(e){
  if(!enabled||e.button!==0)return;
  e.preventDefault();
  const id=e.pointerId,x=e.clientX,y=e.clientY;
  const w=canvas.clientWidth||win.innerWidth||800,h=canvas.clientHeight||win.innerHeight||480;
  if(st){
   ensureLayout();
   const pt=localPoint(e);
   if(st.mode==='joystick'&&Math.hypot(pt.x-st.x,pt.y-st.y)<=st.r*1.52){
    if(stickId===null){stickId=id;C.move(st,pt);try{canvas.setPointerCapture(id)}catch{}}
    return
   }
  }
  pointers.set(id,{x,y,x0:x,y0:y,t:now(),lim:e.pointerType==='mouse'?4:9,
   scale:1.75/Math.max(160,Math.min(w,h)),drag:false});
  if(aim===null)aim=id;
  try{canvas.setPointerCapture(id)}catch{}
 }
 function move(e){
  if(st&&stickId===e.pointerId){C.move(st,localPoint(e));return}
  const s=pointers.get(e.pointerId);
  if(!s)return;
  const x=e.clientX,y=e.clientY;
  if(!s.drag&&Math.hypot(x-s.x0,y-s.y0)<s.lim)return;
  s.drag=true;
  if(aim===e.pointerId&&(!st||e.pointerType!=='touch')){
   dx+=(x-s.x)*s.scale;dy+=(s.y-y)*s.scale
  }
  s.x=x;s.y=y
 }
 function finish(e){
  const id=e.pointerId,s=pointers.get(id);
  if(st&&id===stickId){stickId=null;C.clear(st);return}
  if(!s)return;
  if(e.type==='pointerup')move(e);
  pointers.delete(id);
  if(aim===id)aim=pointers.keys().next().value??null;
  if(e.type==='pointerup'&&!s.drag&&now()-s.t<=450)fire(e)
 }
 function clear(){
  keys.clear();dx=dy=0;aim=null;controllerX=controllerY=0;
  if(st){
   if(stickId!==null)try{canvas.releasePointerCapture(stickId)}catch{}
   C.clear(st);stickId=null
  }
  for(const id of pointers.keys())try{canvas.releasePointerCapture(id)}catch{}
  pointers.clear()
 }
 function blur(){
  clear();gyro=sample=null;source=''
 }
 function response(x,y,dead){
  const r=Math.hypot(x,y);
  return r>dead?Math.pow((Math.min(r,1)-dead)/(1-dead),1.55)/r:0
 }
 function gamepad(){
  if(bridgePad){
   const gain=response(controllerX,controllerY,.16);
   return [controllerX*gain,controllerY*gain]
  }
  let list;
  const n=win.navigator;
  try{list=n?.getGamepads?.()||n?.webkitGetGamepads?.()}catch{}
  let x=0,y=0;
  if(list)for(let i=0;i<list.length;i++){
   const p=list[i];
   if(!p||p.connected===false){pads.delete(i);continue}
   const pressed=j=>{const b=p.buttons?.[j];return !!b?.pressed||(b?.value??b??0)>.55};
   const axes=p.axes||[];
   let u=0,v=0;
   for(let j=0;j<=2;j+=2){
    let a=axes[j]||0,b=-(axes[j+1]||0),r=Math.hypot(a,b);
    const gain=response(a,b,.16);
    if(Math.hypot(u,v)<r*gain){u=a*gain;v=b*gain}
   }
   x+=u+Number(pressed(15))-Number(pressed(14));
   y+=v+Number(pressed(12))-Number(pressed(13));
   const hit=pressed(0)||pressed(2)||pressed(5)||pressed(7)||(p.mapping!=='standard'&&pressed(1));
   const mask=(hit?1:0)|(pressed(9)||pressed(8)?2:0)|(pressed(10)||pressed(11)?4:0);
   const change=mask&~(pads.get(i)||0);pads.set(i,mask);
   if(change&2){pause();break}
   if(change&4)center();
   if(change&1)fire();
   if(!enabled)break
  }
  return [x,y]
 }
 function moveStick(dt,countdown,cfg){
  ensureLayout();
  if(control===2){
   let a;
   if(native){try{a=JSON.parse(native.pose())}catch{}}
   else if(gyro&&now()-gyro.at<950)a=gyro.pose;
   if(a&&(!Array.isArray(a)||!Number.isFinite(a[1])||!Number.isFinite(a[2])))a=null;
   // Keep a live joystick drag until that finger lifts, even if the tilt sensor wakes up.
   if(st.unavailable&&a&&stickId===null){
    C.clear(st);st.mode='gyro';st.unavailable=false;syncButtons()
   }
   if(st.mode==='gyro'){
    C.tilt(st,a,dt,zero||countdown);zero=false;
    if(st.unavailable)syncButtons()
   }
  }
  return C.input(st,cfg)
 }
 function step(dt,cam,options={}){
  if(!enabled||doc?.hidden)return;
  configure(!!(options.view??vr),options.control??control,!!options.replay);
  if(vr&&native)readHead(dt);
  lastCamera=cam;
  if(vr&&(options.countdown||resetting)&&sample){center();resetting=!!options.countdown}
  const [u,v]=gamepad();
  if(!enabled)return;
  let x=u,y=v;
  for(const k of keys.values()){
   if(k==='left')x--;else if(k==='right')x++;
   else if(k==='up')y++;else if(k==='down')y--
  }
  const sensitivity=Math.max(10,Math.min(100,Number(options.sensitivity)||60));
  const gain=control===0&&!vr ? .25+sensitivity/80 : 1;
  const cfg=options.cfg?.gainX&&options.cfg?.gainY?options.cfg:{gainX:100,gainY:100};
  const gx=vr?1:cfg.gainX*(cfg.flipX?-.01:.01),gy=vr?1:cfg.gainY*(cfg.flipY?-.01:.01);
  const speed=2.3*Math.max(0,dt)/Math.max(1,Math.hypot(x,y));
  const stick=st?moveStick(dt,options.countdown,cfg):null;
  // Vitok integrates yaw and applies pitch as deflection. Free-look in the
  // pickup integrates both to permit a stable view after releasing the stick.
  const forward=options.flight&&!options.countdown,look=!options.flight;
  const stickYaw=stick?(forward||look?stick.yaw*dt:0):0;
  const stickPitch=stick?(forward?stick.pitch:look?stick.pitch*dt*2:0):0;
  cam.yaw+=(dx+x*speed*(options.flight?.496:1))*gain*gx+wrap(offset-applied)+stickYaw;
  const base=clamp(cam.pitch-lift+(dy+y*speed*(options.flight?.2783:1))*gain*gy+(look?stickPitch:0));
  cam.pitch=clamp(base+tilt+(forward?stickPitch:0));
  cam.roll=vr&&sample?Math.max(-.7,Math.min(.7,wrap(sample.roll-rollZero)))*(source==='gravity'?.55:1):0;
  lift=cam.pitch-base;applied=offset;dx=dy=0
 }
 function enable(view=false,mode=0){
  if(enabled){configure(!!view,mode);return}
  enabled=true;oldTouch=canvas.style.touchAction;canvas.style.touchAction='none';
  on(canvas,'pointerdown',down,{passive:false});on(canvas,'pointermove',move);
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])on(canvas,ev,finish);
  on(canvas,'contextmenu',e=>e.preventDefault());
  on(win,'keydown',key,true);on(win,'keyup',key,true);
  on(win,'blur',blur);on(doc,'visibilitychange',()=>{blur();if(!doc.hidden){resetting=true;applied=0;center()}});
  on(win,'gamepaddisconnected',e=>pads.delete(e.gamepad?.index));
  if(canvas.parentNode&&doc?.createElement){
   if(!centerButton){
    centerButton=doc.createElement('button');centerButton.id='resetView';centerButton.type='button';
    centerButton.hidden=true;centerButton.textContent='Центр';
    centerButton.setAttribute('aria-label','Задать нейтральное положение');
    canvas.parentNode.append(centerButton)
   }
   on(centerButton,'click',()=>{center();centerButton.blur()})
  }
  if(native){
   on(win,'dronskfire',()=>{if(enabled&&!doc?.hidden)fire()});
   on(win,'dronskpause',()=>{blur();if(enabled)pause()});
   on(win,'dronskresume',()=>{blur();resetting=true;applied=0;center()});
   if(bridgePad){
    on(win,'dronskstick',e=>{
     if(!enabled||doc?.hidden||!Array.isArray(e.detail)||e.detail.length!==2||!e.detail.every(Number.isFinite))return;
     [controllerX,controllerY]=e.detail
    });
    on(win,'dronskcenter',center);
    on(win,'dronskmenu',()=>{if(enabled&&!doc?.hidden)pause()})
   }
   native.setInputActive?.(true)
  }
  configure(!!view,mode)
 }
 function disable(){
  if(!enabled)return;
  if(vr&&lastCamera){
   // The headset's pause gesture must not become the next launch pitch.
   lastCamera.pitch=clamp(lastCamera.pitch-lift);lastCamera.roll=0
  }
  resetting=false;lastCamera=null;enabled=false;configure(false,0);clear();
  native?.setInputActive?.(false);
  while(bindings.length)bindings.pop()();
  canvas.style.touchAction=oldTouch;
  applied=lift=0
 }
 return {step,enable,disable,center,ask,motionState,stick:()=>st,paint,head:()=>vr&&sample?{yaw:source==='gravity'?sample.roll:sample.yaw,pitch:sample.pitch,tilt}:null,sensor:()=>vr&&!!sample}
}
G.DronInput={create}
})(globalThis);
