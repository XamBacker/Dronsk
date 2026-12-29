// Coordinates are in the same 640-unit eye space as the HUD.
(function(G){
'use strict';
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const defaults={gainX:100,gainY:100,flipX:false,flipY:false};
const modes=['gyro','sliders','joystick'];
function read(cfg,saved){
  for(const k of ['gainX','gainY']){
    if(Number.isFinite(saved[k]))cfg[k]=clamp(Math.round(saved[k]/10)*10,30,200);
  }
  for(const k of ['flipX','flipY'])cfg[k]=saved[k]===true;
  cfg.fullRoll=saved.fullRoll===true;
  if(typeof saved.vr==='boolean')cfg.vr=saved.vr;
  // Preserve the single stick for players upgrading from the old flat view.
  if(modes.includes(saved.manual))cfg.manual=saved.manual;
  else if(saved.vr===false&&saved.gainX!==undefined)cfg.manual='joystick';
  cfg.touchMode=saved.touchMode===true;
}
function gain(cfg,vertical){
  return vertical?cfg.gainY*(cfg.flipY?-.01:.01):cfg.gainX*(cfg.flipX?-.01:.01);
}
function change(draft,id){
  if(draft.vr&&id!=='vr'&&id!=='manual'&&id!=='fullRoll')return;
  if(!draft.vr&&id==='fullRoll')return;
  switch(id){
    case 'vr':draft.vr=true;break;
    case 'manual':draft.vr=false;draft.touchMode=true;break;
    case 'joystick':case 'sliders':case 'gyro':
      draft.manual=id;draft.vr=false;draft.touchMode=true;break;
    case 'fullRoll':case 'flipX':case 'flipY':draft[id]=!draft[id];break;
    case 'neutral':Object.assign(draft,defaults);break;
    case 'xLess':case 'xMore':case 'yLess':case 'yMore':{
      const k=id[0]==='x'?'gainX':'gainY';
      draft[k]=clamp(draft[k]+(id.endsWith('Less')?-10:10),30,200);break;
    }
  }
}
function geometry(vr){
  return vr?{w:384,axis:-143,center:-12,step:67,pad:48,invert:135,toggle:88}:
    {w:718,axis:-255,center:0,step:119,pad:82,invert:266,toggle:158};
}
function buttons(s,button){
  // Keep the current optical layout until Apply, so the player can still
  // confirm by gaze when switching from a headset to a single screen.
  const g=geometry(s.cfg.vr),d=s.draft,w=g.w/2-5;
  const left=Math.round((g.w-10)*.38),right=g.w-10-left;
  const result=[
    button('vr',-(right+10)/2,-157,left,52,'VR',d.vr?'selected':'','eye'),
    button('manual',(left+10)/2,-157,right,52,'ВО ВЕСЬ ЭКРАН',d.vr?'':'selected','screen')
  ];
  if(d.vr){
    result.push(button('fullRoll',0,91,Math.min(380,g.w),53,
      d.fullRoll?'КУВЫРОК 360°':'МЯГКИЙ КРЕН',d.fullRoll?'selected':''));
  }else{
    const step=(g.w+9)/3;
    modes.forEach((mode,i)=>result.push(button(mode,(i-1)*step,-96,step-9,49,
      ['ГИРОСКОП','ПОЛЗУНКИ','ДЖОЙСТИК'][i],d.manual===mode?'selected':'')));
    for(const [key,y] of [['x',-11],['y',51]]){
      const invert=key==='x'?'flipX':'flipY';
      result.push(button(key+'Less',g.center-g.step,y,g.pad,53,'−','adjust'),
                  button(key+'More',g.center+g.step,y,g.pad,53,'+','adjust'),
                  button(invert,g.invert,y,g.toggle,53,d[invert]?'ВКЛ':'ВЫКЛ',d[invert]?'selected':''));
    }
    result.push(button('neutral',0,111,s.cfg.vr?189:258,43,'СБРОС ОСЕЙ'));
  }
  result.push(button('cancel',-(w+10)/2,172,w,55,'ОТМЕНА'),
              button('apply',(w+10)/2,172,w,55,'ГОТОВО','primary'));
  return result;
}
function stick(eye,mode='joystick'){
  const edge=eye.width*320/eye.diameter;
  // Stay inside the screen insets, even in reverse landscape.
  const x=Math.max(164,edge-146);
  return {mode,x,y:133,r:83,dx:0,dy:0,active:false,pauseX:edge-82,pauseY:-204,
    trackX:edge-116,trackY:45,range:119,left:null,right:null,zero:null,missed:0,unavailable:false};
}
function move(st,p){
  const x=(p.x-st.x)/st.r,y=(p.y-st.y)/st.r;
  const range=Math.max(1,Math.hypot(x,y));
  st.dx=x/range;st.dy=y/range;st.active=true;
}
// Track pointer ownership, not the current side of the finger. Taking a
// thumb off the glass must never cancel the other axis, even across a drag.
function slide(st,id,p,begin=false){
  if(st.mode!=='sliders')return false;
  if(begin){
    const hand=p.x<0?'left':'right';
    if(st[hand]!==null||Math.abs(Math.abs(p.x)-st.trackX)>91||
        Math.abs(p.y-st.trackY)>st.range+56)return false;
    st[hand]=id;
  }
  const u=clamp((p.y-st.trackY)/st.range,-1,1);
  if(st.left===id)st.dy=u;
  else if(st.right===id)st.dx=-u;
  else return false;
  st.active=true;
  return true;
}
function release(st,id){
  if(st.left===id)st.left=null;
  else if(st.right===id)st.right=null;
  else return false;
  st.active=st.left!==null||st.right!==null;
  return true;
}
function spring(st,dt){
  const k=Math.exp(-dt*28);
  if(st.left===null)st.dy=Math.abs(st.dy)<.004?0:st.dy*k;
  if(st.right===null)st.dx=Math.abs(st.dx)<.004?0:st.dx*k;
}
function clear(st){
  st.active=false;st.dx=st.dy=0;st.left=st.right=null;st.zero=null;st.missed=0;
}
function axis(v){
  const u=clamp((Math.abs(v)-.055)/.945,0,1);
  return Math.sign(v)*u*(.5+.5*u);
}
function input(st,cfg){
  let x=0,y=0;
  if(st.mode==='joystick'){
    const r=Math.hypot(st.dx,st.dy);
    if(r<=.085)return {yaw:0,pitch:0};
    const u=(r-.085)/.915, k=u*(.48+.52*u)/r;
    x=st.dx*k;y=st.dy*k;
  }else{
    x=axis(st.dx);y=axis(st.dy);
  }
  return {yaw:x*1.72*gain(cfg,false),pitch:-y*.88*gain(cfg,true)};
}
// Reconstruct screen-relative gravity. Unlike absolute headings this works
// with either landscape orientation, near horizontal, and without a compass.
function gravity(a){
  const c=Math.cos(a[1]);
  return [Math.sin(a[2])*c,Math.atan2(Math.sin(a[1]),Math.cos(a[2])*c)];
}
function tilt(st,reading,dt,zero=false){
  const k=1-Math.exp(-dt*23);
  if(!reading){
    st.dx*=1-k;st.dy*=1-k;st.missed+=dt;
    if(st.missed>.9){
      clear(st);st.mode='sliders';st.unavailable=true;
    }
    return;
  }
  st.missed=0;
  const a=gravity(reading);
  if(!st.zero||zero){st.zero=a;st.dx=st.dy=0;return;}
  const dx=clamp((a[0]-st.zero[0])/.43,-1,1);
  const dy=clamp(-Race.wrap(a[1]-st.zero[1])/.36,-1,1);
  st.dx+=(dx-st.dx)*k;st.dy+=(dy-st.dy)*k;
}
function browserSensor(){
  let last=null,at=0,listening=false;
  function sample(e){
    if(!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
    const r=Math.PI/180,b=e.beta*r,g=e.gamma*r;
    const angle=(G.screen?.orientation?.angle??G.orientation??0)*r;
    const x=-Math.cos(b)*Math.sin(g),y=Math.sin(b),z=Math.cos(b)*Math.cos(g);
    const right=x*Math.cos(angle)-y*Math.sin(angle),top=x*Math.sin(angle)+y*Math.cos(angle);
    last=[0,Math.atan2(-z,Math.hypot(x,y)),Math.atan2(-right,top),1];at=Date.now();
  }
  function stop(){
    if(listening)G.removeEventListener('deviceorientation',sample);
    last=null;listening=false;
  }
  let wanted=false;
  async function enable(on){
    wanted=on;
    if(!on){stop();return;}
    if(listening||!G.DeviceOrientationEvent)return;
    try{
      const type=G.DeviceOrientationEvent;
      if(type.requestPermission&&await type.requestPermission()!=='granted')return;
      if(!wanted||listening)return;
      G.addEventListener('deviceorientation',sample);listening=true;
    }catch(_){}
  }
  return {enable,read:()=>Date.now()-at<950?last:null};
}
G.Controls={defaults,read,gain,change,geometry,buttons,stick,move,clear,input,slide,release,spring,tilt,browserSensor};
})(window);
