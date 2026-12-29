(function(G){
'use strict';
const status=document.getElementById('status'),screen=document.getElementById('scene'),overlay=document.getElementById('hud');
const native=!!G.Android,mobile=native||!!G.matchMedia?.('(pointer: coarse)').matches, {clamp,wrap}=Race, capacity=60;
let stopped=false;
function fail(e){
  stopped=true;status.hidden=false;
  status.textContent='ВИТОК FPV  ·  '+(e.message||String(e));console.error(e);
}
G.addEventListener('error',e=>fail(e.error||e.message));
function readConfig(){
  const cfg={ipd:64,height:0,scale:92,warp:.09,lite:false,mute:false,best:0,vr:native,manual:'sliders',touchMode:false,fullRoll:false,...Controls.defaults};
  try{
    const saved=JSON.parse((native?Android.getSettings():localStorage.getItem('vitok1'))||'{}');
    for(const [key,,min,max] of UI.options){
      if(typeof cfg[key]==='boolean')cfg[key]=saved[key]===true;
      else if(Number.isFinite(saved[key]))cfg[key]=clamp(saved[key],min,max);
    }
    Controls.read(cfg,saved);
    if(Number.isInteger(saved.best))cfg.best=clamp(saved.best,0,9999);
  }catch(_){}
  if(!native&&(!mobile||location.search.includes('vr=')))cfg.vr=location.search.includes('vr=1');
  return cfg;
}
function makeSession(render,hud,map){
  const cfg=readConfig(),base=readConfig(),keys=new Set();
  const used=new Set(),recorder=Replay.create();
  const cover=map.yards[0];
  const browser=Controls.browserSensor();
  const s={phase:'menu',t:0,skyClock:0,elapsed:0,score:0,lives:5,tags:0,option:0,cfg,native,mobile,capacity,battery:capacity,
    yaw:cover.yaw,pitch:-.19,roll:0,shade:.1,grain:.05,origin:cover,pos:{...cover,y:10},lifting:false,speed:0,
    cars:Race.traffic(42,0,cover),wrecks:[],bursts:[],sensor:null,gaze:null,hot:'',dwell:0,lookUp:0};
  let views=[],sceneViews=[],cursor=null,drag=null,eyeZero=null,neutral=null,lock='',cooldown=0;
  let inputYaw=0,inputPitch=0,heading=0,burstAt=3,flightTime=0;
  let lostAt=0,seed=0,liftClock=0,waitForClear=true;
  let priorMode='menu',stickId=null;
  function refreshSensor(){
    if(native)Android.setHeadTracking?.(cfg.vr||cfg.manual==='gyro');
    else if(cfg.vr||cfg.manual!=='gyro')browser.enable(false);
    s.sensor=s.gaze=eyeZero=neutral=null;
    lostAt=0;
  }
  refreshSensor();
  Sound.mute(cfg.mute);
  function save(){
    try{
      const data=JSON.stringify(cfg);
      if(native)Android.saveSettings(data);else localStorage.setItem('vitok1',data);
    }catch(_){}
  }
  function releaseStick(){
    stickId=null;
    if(s.stick)Controls.clear(s.stick);
  }
  function resize(){
    releaseStick();drag=cursor=null;
    const ratio=Math.min(G.devicePixelRatio||1,2400/innerWidth,1280/innerHeight);
    overlay.width=Math.max(2,2*Math.round(innerWidth*ratio/2));
    overlay.height=Math.max(2,2*Math.round(innerHeight*ratio/2));
    const q=cfg.lite?Math.min(1,1600/overlay.width):1;
    screen.width=2*Math.round(overlay.width*q/2);
    screen.height=2*Math.round(overlay.height*q/2);
    views=UI.layout(overlay.width,overlay.height,cfg);
    sceneViews=UI.layout(screen.width,screen.height,cfg);
    s.stick=(mobile||cfg.touchMode)&&!cfg.vr?Controls.stick(views[0],cfg.manual):null;
  }
  resize();
  function transition(phase){
    if(phase!=='flight'||s.phase!=='countdown')releaseStick();
    s.phase=phase;s.elapsed=0;s.hot='';s.dwell=0;s.lookUp=0;drag=cursor=null;
    cooldown=.35;lock='';waitForClear=true;keys.clear();
  }
  function home(){
    transition('menu');s.wrecks=[];s.clip=s.shot=null;recorder.reset();Sound.replay?.(false,0);
    s.origin=cover;s.pos={...cover,y:10};s.yaw=cover.yaw;s.roll=0;s.pitch=-.19;s.cars=Race.traffic(42,0,cover);
    s.grain=.02;s.skyClock=0;s.bursts=[];s.shade=.11;s.show=s.cloud=null;
    eyeZero=null;
  }
  function countdown(again=false){
    // Use the entire viewport on touch browsers that support immersive mode.
    // Request it during a tap. Automatic relaunches have no user activation.
    if(!native&&mobile&&!cfg.vr&&(again||s.lives===5)&&!document.fullscreenElement){
      try{document.documentElement?.requestFullscreen?.({navigationUI:'hide'})?.catch(()=>{});}catch(_){}
    }
    if(!again){
      s.clip=s.shot=null;recorder.reset();
      s.origin=Race.pickYard(map,used,s.wrecks);
      s.pos={...s.origin};s.yaw=s.origin.yaw;s.roll=s.pitch=0;
      s.lifting=true;liftClock=0;s.speed=0;s.battery=capacity;
      s.cars=Race.traffic(seed+s.lives,5-s.lives,s.origin,s.wrecks,map);
      s.skyClock=0;s.cloud=null;s.show=Aftershock.plan(seed,5-s.lives);
      s.bursts=[];s.pop=false;burstAt=2.2+Math.random()*1.5;flightTime=0;
    }
    if(s.stick&&cfg.manual==='gyro'){
      s.stick.mode='gyro';s.stick.unavailable=false;
      if(!native)browser.enable(true);
    }
    inputYaw=inputPitch=0;heading=s.yaw;neutral=null;
    if(again){s.pitch=0;s.roll=0;}
    s.count=3;s.grain=0;s.shade=.21;
    transition('countdown');Sound.event('tick');
  }
  function pause(){
    if(s.phase==='countdown'||s.phase==='flight'){
      transition('paused');s.shade=.64;s.grain=0;eyeZero=null;Sound.mix(false,0,0);
    }
  }
  function finish(r){
    s.result=r;s.lives--;
    if(r.points){s.tags++;s.score+=r.points;}
    if(s.score>cfg.best){cfg.best=s.score;save();}
    s.grain=0;s.shade=.41;
    if(r.car){
      s.clip=recorder.finish(s,r.car,map);
      s.shade=0;Sound.event('impact');
    }else Sound.event(r.depleted?'depleted':'crash');
    transition('result');
  }
  function nextFlight(){
    Sound.replay?.(false,0);
    // Publish exactly once on leaving a replay. Rewind never duplicates a wreck.
    if(s.clip&&s.result.points){
      if(s.clip.remains)s.wrecks.push(s.clip.remains);
      s.cars=s.cars.filter(c=>c!==s.clip.actor);
    }
    s.clip=s.shot=null;
    if(!s.lives||s.result.friendly){
      s.show=s.cloud=null;transition('over');s.shade=.7;eyeZero=null;Sound.event('end');
    }else countdown();
  }
  function playback(angle){
    transition('replay');eyeZero=null;s.gaze=null;
    s.angle=angle;s.shot=Replay.frame(s.clip,0,map,angle);
    s.soundPlayed=false;s.secondaryPlayed=false;
    Sound.replay?.(s.shot.age<0,s.shot.rate);
  }
  function replayStep(dt){
    if(s.elapsed>=s.clip.total&&(!s.hot||!s.dwell||s.elapsed>=s.clip.total+1.08)){nextFlight();return;}
    s.shot=Replay.frame(s.clip,s.elapsed,map,s.angle);
    if(s.shot.age>=0&&!s.soundPlayed){
      s.soundPlayed=true;Sound.event('replayImpact');
    }
    if(!s.secondaryPlayed&&(s.shot.blast?.touchdown||s.clip.center.secondary&&s.shot.age>=Impact.echo)){
      s.secondaryPlayed=true;Sound.event(s.shot.blast?.touchdown?'impact':'burst');
    }
    Sound.replay?.(s.shot.age<0,s.shot.rate);
    menuInput(dt);
  }
  function discharge(seconds){
    // Keep the 60 s limit independent of the physics time cap on slower devices.
    const before=s.battery;
    s.battery=Math.max(0,before-seconds);
    if(s.battery<1e-7){
      s.battery=0;s.speed=0;
      finish({reason:'Батарея разряжена',depleted:true});
    }else if((before>10&&s.battery<=10)||(before>5&&s.battery<=5)){
      Sound.event('lowCharge');
    }
  }
  function adjust(sign){
    const [key,,min,max,step]=UI.options[s.option];
    if(typeof cfg[key]==='boolean')cfg[key]=!cfg[key];
    else cfg[key]=clamp(Math.round((cfg[key]+sign*step)*100)/100,min,max);
    if(key==='mute'){Sound.mute(cfg.mute);if(!cfg.mute)Sound.unlock();}
    if(key==='lite')resize();
    else views=UI.layout(overlay.width,overlay.height,cfg);
  }
  function closeControls(apply){
    if(apply){
      Object.assign(cfg,s.draft);
      save();refreshSensor();resize();
      if(!native&&s.stick?.mode==='gyro')browser.enable(true);
    }
    s.draft=null;
    transition(priorMode);eyeZero=s.gaze=null;
  }
  function activate(id){
    if(!id)return;
    Sound.unlock();Sound.event('select');
    lock=id;s.dwell=0;
    if(s.phase==='controls'){
      if(id==='apply'||id==='cancel')closeControls(id==='apply');
      else Controls.change(s.draft,id);
      return;
    }
    switch(id){
      case 'pause':pause();break;
      case 'center':
        if(s.stick?.mode==='gyro')Controls.tilt(s.stick,pose(true),0,true);
        break;
      case 'controls':
        priorMode=s.phase;s.draft={...cfg};transition('controls');break;
      case 'again':playback(1-s.angle);break;
      case 'skip':nextFlight();break;
      case 'start':
        used.clear();s.lives=5;s.score=s.tags=0;s.result=null;seed=(Math.random()*2147483647)|0;
        s.wrecks=Wrecks.create(map,seed);
        countdown();break;
      case 'settings':
        Object.assign(base,cfg);
        s.option=0;transition('settings');cfg.vr=true;resize();break;
      case 'plus':adjust(1);break;
      case 'minus':adjust(-1);break;
      case 'next':s.option=(s.option+1)%UI.options.length;break;
      case 'reset':
        Object.assign(cfg,{ipd:64,height:0,scale:92,warp:.09,lite:false,mute:false});
        Sound.mute(false);resize();break;
      case 'done':
        cfg.vr=base.vr;save();resize();transition('menu');break;
      case 'resume':countdown(true);break;
      case 'home':home();break;
      case 'exit':
        if(native)Android.exit();
        else{transition('exit');s.shade=.7;Sound.suspend();}
        break;
    }
  }
  function back(){
    if(s.phase==='controls')closeControls(false);
    else if(s.phase==='settings'){
      Object.assign(cfg,base);resize();Sound.mute(cfg.mute);transition('menu');
    }else if(s.phase==='replay'||s.phase==='result'&&s.clip)nextFlight();
    else if(s.phase==='flight'||s.phase==='countdown')pause();
    else if(s.phase==='menu')activate('exit');
    else if(s.phase==='paused')activate('resume');
    else home();
  }
  function pose(manual=false){
    if(manual&&!native)return browser.read();
    if(!native||(!manual&&!cfg.vr)||(s.phase==='settings'&&!base.vr))return null;
    try{
      const a=JSON.parse(Android.pose());
      if(a&&a.length>=3&&a.slice(0,3).every(Number.isFinite))return a;
    }catch(_){}
    return null;
  }
  function toUI(e){
    const x=e.clientX*overlay.width/innerWidth,y=e.clientY*overlay.height/innerHeight;
    const eye=views[views.length===2&&x>=overlay.width/2?1:0];
    return {x:(x-eye.cx)*640/eye.diameter,y:(y-eye.cy)*640/eye.diameter};
  }
  function hit(list,p){
    if(!p)return '';
    const b=list.find(b=>Math.abs(p.x-b.x)<=b.w/2&&Math.abs(p.y-b.y)<=b.h/2);
    return b?b.id:'';
  }
  function menuInput(dt){
    const a=s.sensor;
    if(a){
      // A centered look is deliberately over empty space on every page.
      if(!eyeZero&&Math.abs(a[1])<.56&&Math.abs(a[2])<.7)eyeZero=[a[0],0,0];
      if(eyeZero){
        const x=wrap(a[3]?a[2]-eyeZero[2]:a[0]-eyeZero[0]),y=eyeZero[1]-a[1];
        if(Math.abs(x)>.54||Math.abs(y)>.56){
          eyeZero=null;s.gaze=null;
        }else{
          const q=1-Math.exp(-dt*20),goal={x:x*595,y:y*595};
          if(!s.gaze)s.gaze=goal;
          s.gaze.x+=(goal.x-s.gaze.x)*q;s.gaze.y+=(goal.y-s.gaze.y)*q;
        }
      }else s.gaze=null;
    }else s.gaze=null;
    cooldown=Math.max(0,cooldown-dt);
    const id=hit(UI.actions(s),s.gaze||cursor);
    if(s.gaze&&!id)waitForClear=false;
    if(id!==s.hot){
      s.hot=id;s.dwell=0;lock='';
      if(id)Sound.event('hover');
    }
    if(s.gaze&&id&&lock!==id&&!waitForClear&&!cooldown){
      s.dwell+=dt/((id==='plus'||id==='minus') ? .7 : id==='exit' ? 1.5 : 1.04);
      if(s.dwell>=1)activate(id);
    }
  }
  function pilot(dt){
    const a=s.sensor;
    let desiredYaw,desiredPitch,roll=0;
    const stick=s.stick?Controls.input(s.stick,cfg):null;
    if(stick)inputYaw=wrap(inputYaw+stick.yaw*dt);
    if(keys.has('ArrowRight')||keys.has('KeyD'))inputYaw+=dt*1.14;
    if(keys.has('ArrowLeft')||keys.has('KeyA'))inputYaw-=dt*1.14;
    if(keys.has('ArrowUp')||keys.has('KeyW'))inputPitch+=dt*.64;
    if(keys.has('ArrowDown')||keys.has('KeyS'))inputPitch-=dt*.64;
    inputPitch=clamp(inputPitch,-1.2,1.2);
    if(a){
      if(!neutral)neutral=a;
      // A headset always follows the head 1:1, independent of the last
      // full-screen controller's sensitivity and inversion.
      const tilt=wrap(a[2]-neutral[2]),rel=a[1]-neutral[1];
      if(a[3])heading+=Math.sign(tilt)*Math.max(0,Math.abs(tilt)-.045)*dt*2.9;
      desiredYaw=heading+inputYaw+(a[3]?0:wrap(a[0]-neutral[0]));
      desiredPitch=inputPitch+rel;
      roll=clamp(tilt,-.7,.7)*(a[3] ? .55 : 1);
      s.lookUp=rel>.85?Math.min(1,s.lookUp+dt/.85):0;
      if(s.lookUp===1){pause();return;}
    }else{
      desiredYaw=heading+inputYaw;desiredPitch=inputPitch+(stick?.pitch||0);
    }
    if(s.lifting){
      liftClock=Math.min(liftClock+dt,Race.liftTime);
      s.speed=Race.takeoff(s.pos,s.origin,liftClock);
      Race.advance(s.cars,dt,s);
      s.grain=Race.noise(s.pos,s.origin)*(.35+.65*liftClock/Race.liftTime);
      s.yaw=wrap(desiredYaw);s.pitch=clamp(desiredPitch,-1.15,1.08);s.roll=roll;
      if(liftClock>=Race.liftTime)s.lifting=false;
      recorder.record(s,dt);
      Sound.mix(true,.25*s.speed/Race.speed,s.grain,s);
      return;
    }
    const turn=wrap(desiredYaw-s.yaw),k=1-Math.exp(-dt*(a?47:19));
    const lastPitch=s.pitch;
    s.yaw=wrap(s.yaw+turn*k);
    s.pitch+=(clamp(desiredPitch,-1.15,1.08)-s.pitch)*k;
    s.roll+=(roll-s.roll)*k;
    s.speed=Race.turnSpeed(s.speed,turn*k,s.pitch-lastPitch,(s.pitch+lastPitch)*.5,dt);
    flightTime+=dt;
    const r=Race.flight(s.pos,s.yaw,s.pitch,dt,s.cars,map,s);
    s.grain=Race.noise(s.pos,s.origin);
    recorder.record(s,r?.contactTime??dt,!!r);
    if(r){finish(r);return;}
    Aftershock.advance(s,flightTime,dt);
    if(s.show)Sound.approach(flightTime-s.show.when,s.cloud,s);
    if(s.pop){Sound.event('heavyBeat');s.pop=false;}
    if(flightTime>=burstAt&&(!s.show||flightTime<s.show.when-1.6||flightTime>s.show.when+4.8)){
      // Decorative distant bursts near the scenery. They never affect the player.
      const candidates=map.fires.filter(f=>{
        const d=Math.hypot(f.x-s.pos.x,f.z-s.pos.z);
        return d>22&&d<160;
      });
      const f=candidates[Math.floor(Math.random()*candidates.length)];
      const a=s.yaw+(Math.random()>.5?1:-1)*(.22+.39*Math.random());
      const b=f&&Math.random()>.6?f:{x:s.pos.x+Math.sin(a)*74,y:.3,z:s.pos.z+Math.cos(a)*74};
      s.bursts.push({...b,start:s.t});burstAt=flightTime+3+Math.random()*5;
      Sound.event('burst');
    }
    Sound.mix(true,Math.min(1,Math.abs(turn)*14),s.grain,s);
  }
  function update(dt,seconds){
    s.elapsed+=dt;
    if(s.phase!=='paused'&&s.phase!=='controls')s.t+=dt;
    if(s.phase==='flight'){
      // The backdrop follows actual display time even when physics has
      // to cap a slow frame. It stays frozen during pause and countdown.
      s.skyClock+=seconds;discharge(seconds);
    }
    if(s.stick&&(s.phase==='flight'||s.phase==='countdown')){
      if(s.stick.mode==='sliders')Controls.spring(s.stick,seconds);
      else if(s.stick.mode==='gyro')Controls.tilt(s.stick,pose(true),dt,s.phase==='countdown');
    }
    s.sensor=pose();
    if(s.sensor)lostAt=0;
    else if(neutral&&s.phase==='flight'){
      lostAt+=dt;if(lostAt>.24)pause();return;
    }
    if(s.phase==='flight')pilot(dt);
    else if(s.phase==='countdown'){
      const was=Math.ceil(s.count);s.count=Math.max(0,s.count-dt);
      if(!s.count){
        neutral=s.sensor;transition('flight');s.shade=0;Sound.event('go');
      }else if(Math.ceil(s.count)!==was)Sound.event('tick');
    }else if(s.phase==='result'){
      if(s.clip){if(s.elapsed>=.36)playback(0);}
      else if(s.elapsed>1.8)nextFlight();
    }else if(s.phase==='replay')replayStep(dt);
    else menuInput(dt);
    if(s.phase!=='flight')Sound.mix(false,0,0);
    if(s.bursts.length)s.bursts=s.bursts.filter(f=>s.t-f.start<2);
  }
  function frame(seconds){
    update(clamp(seconds,.001,.075),Math.max(0,seconds));
    if(s.phase!=='settings'){
      const slope=(s.phase==='menu'||s.phase==='exit') ? 0 : s.lifting ? -.045+.13*liftClock/Race.liftTime : .085;
      if(s.phase==='replay')render.draw({...s,...s.shot},sceneViews);
      else{
        const flash=s.phase==='result'&&s.clip?s.elapsed:null;
        render.draw({...s,pitch:s.pitch-slope,flash},sceneViews);
      }
    }
    hud.draw(s,views,UI.actions(s));
  }
  overlay.addEventListener('pointerdown',e=>{
    if(drag)return;
    const p=toUI(e);
    if(s.stick&&(s.phase==='flight'||s.phase==='countdown')){
      // A second finger can always pause while the thumb is steering.
      const action=hit(UI.actions(s),p);
      if(action){activate(action);return;}
      if(s.stick.mode==='sliders'){
        if(!Controls.slide(s.stick,e.pointerId,p,true))return;
      }else if(s.stick.mode==='joystick'){
        if(stickId!==null||Math.hypot(p.x-s.stick.x,p.y-s.stick.y)>s.stick.r*1.52)return;
        stickId=e.pointerId;Controls.move(s.stick,p);
      }else return;
      overlay.setPointerCapture?.(e.pointerId);return;
    }
    Sound.unlock();
    if(overlay.setPointerCapture)overlay.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,a:inputYaw,b:inputPitch,button:hit(UI.actions(s),toUI(e)),phase:s.phase};
  });
  overlay.addEventListener('pointermove',e=>{
    if(s.stick?.mode==='sliders'&&Controls.slide(s.stick,e.pointerId,toUI(e)))return;
    if(s.stick&&stickId===e.pointerId){
      Controls.move(s.stick,toUI(e));return;
    }
    cursor=toUI(e);
    if(drag&&drag.id===e.pointerId&&s.phase==='flight'){
      inputYaw=drag.a+(e.clientX-drag.x)*2.1/innerHeight;
      inputPitch=drag.b-(e.clientY-drag.y)*1.5/innerHeight;
    }
  });
  overlay.addEventListener('pointerup',e=>{
    if(s.stick&&Controls.release(s.stick,e.pointerId))return;
    if(stickId===e.pointerId){releaseStick();return;}
    if(!drag||drag.id!==e.pointerId)return;
    const d=drag;drag=null;cursor=null;
    if(d.phase!==s.phase)return;
    if(d.button&&d.button===hit(UI.actions(s),toUI(e)))activate(d.button);
    else if(s.phase==='flight'&&Math.hypot(d.x-e.clientX,d.y-e.clientY)<6)pause();
  });
  function cancelPointer(e){
    if(s.stick)Controls.release(s.stick,e.pointerId);
    if(stickId===e.pointerId)releaseStick();
    if(drag?.id===e.pointerId)drag=cursor=null;
  }
  overlay.addEventListener('pointercancel',cancelPointer);
  overlay.addEventListener('lostpointercapture',cancelPointer);
  G.addEventListener('blur',()=>{keys.clear();releaseStick();drag=cursor=null;});
  G.addEventListener('keydown',e=>{
    keys.add(e.code);if(e.repeat)return;
    Sound.unlock();
    if(e.code==='Escape')back();
    else if(s.phase==='replay'&&e.code==='KeyR')activate('again');
    else if(e.code==='KeyV'&&!native&&s.phase!=='settings'&&s.phase!=='controls'){cfg.vr=!cfg.vr;resize();}
    else if(e.code==='KeyC'&&s.phase==='menu')activate('settings');
    else if(e.code==='Enter'||e.code==='Space'){
      if(s.phase==='replay'||s.phase==='result'&&s.clip)nextFlight();
      else if(s.phase==='flight')pause();
      else if(s.phase==='settings')activate('done');
      else if(s.phase==='controls')activate('apply');
      else if(s.phase==='paused')activate('resume');
      else if(UI.actions(s).some(b=>b.id==='start'))activate('start');
    }else if(s.phase==='settings'){
      if(e.code==='ArrowRight')activate('plus');
      if(e.code==='ArrowLeft')activate('minus');
      if(e.code==='ArrowDown'||e.code==='ArrowUp')activate('next');
    }else if(e.code==='KeyR'&&s.phase==='flight'){
      if(s.stick?.mode==='gyro')Controls.tilt(s.stick,pose(true),0,true);
      neutral=s.sensor;inputYaw=inputPitch=0;heading=s.yaw;
    }
  });
  G.addEventListener('keyup',e=>keys.delete(e.code));
  G.addEventListener('resize',resize);
  G.onNativeBack=back;
  G.onNativePause=()=>{pause();if(s.phase==='replay')Sound.replay?.(false,0);keys.clear();eyeZero=null;drag=null;Sound.suspend();};
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)G.onNativePause();else{eyeZero=null;Sound.unlock();}
  });
  return {frame,state:s,activate};
}
function boot(){
  try{
    const map=Race.world(),renderer=createRenderer(screen,map),hud=UI.createHUD(overlay);
    const game=makeSession(renderer,hud,map);
    let last=0;
    document.addEventListener('visibilitychange',()=>{last=0;});
    function tick(now){
      if(stopped)return;
      const elapsed=last?(now-last)*.001:1/60;last=now;
      if(!document.hidden)game.frame(elapsed);
      status.hidden=true;requestAnimationFrame(tick);
    }
    screen.addEventListener('webglcontextlost',e=>{e.preventDefault();stopped=true;status.textContent='Восстановление изображения…';status.hidden=false;});
    screen.addEventListener('webglcontextrestored',()=>location.reload());
    requestAnimationFrame(tick);
  }catch(e){fail(e);}
}
requestAnimationFrame(boot);
})(window);
