(function(G){
'use strict';
const C=Campaign,F=FieldDesk,inv=F.inventory(),store='dron.city.v1.career',screen=$('play'),hud=$('osd'),ctx=hud.getContext('2d'),dlg=$('mission'),body=$('mBody');
const audio=DronAudio.create(),input=DronInput.create(hud,fire,pause);
const phone=!!G.Android||/Android|iPhone|iPad|iPod|Mobile/i.test(G.navigator?.userAgent||'')||G.navigator?.userAgentData?.mobile===true;
// Keep drag-based stereo available on desktop. The native APK owns its sensors.
const mobileBrowser=!G.Android&&(phone||G.navigator?.platform==='MacIntel'&&G.navigator?.maxTouchPoints>1);
const wantsMotion=cfg=>mobileBrowser&&!!(cfg.view||cfg.control===2);
const motionPending=()=>wantsMotion(inv)&&input.motionState()!==true;
function askMotion(cfg){return wantsMotion(cfg)?input.ask():null}
function useStick(cfg){
 cfg.view=0;cfg.control=1;
 return G.isSecureContext===false?'Для гироскопа нужен HTTPS. Включён джойстик.':'Нет доступа к гироскопу. Включён джойстик.'
}
let afterMotion=null;
function restoreMotion(after){
 if(!motionPending())return after?.();
 if(input.motionState()===false){F.toast(useStick(inv));F.save();return after?.()}
 tab='motion';afterMotion=after;
 // A restored headset menu would otherwise ask before a tap and remain
 // inaccessible to head tracking. Keep this one dialog in normal 2D.
 const mode=inv.view?'VR':'гироскоп';
 panel('ДРОНСК',title('Управление')+note('Для сохранённого режима нужен доступ к датчикам движения.')+
  row(btn('useStick','Джойстик'),btn('allowMotion','Включить '+mode,'hot')),actions.useStick)
}
function finishMotion(allowed){
 if(tab!=='motion')return;
 tab='';
 if(!allowed){F.toast(useStick(inv));F.save()}
 const done=afterMotion;afterMotion=null;close();done?.()
}
let cachedGun=null,screenLines=null;
const renderItems=[],renderLights=[];
const rnd=(a,b)=>a+(b-a)*Math.random(),idx=n=>Math.floor(Math.random()*n),wrap=v=>Math.atan2(Math.sin(v),Math.cos(v)),clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
const pad=v=>String(Math.floor(v)).padStart(2,'0'),clock=()=>pad(nowMin/60)+':'+pad(nowMin%60),night=()=>nowMin<300||nowMin>=1260;
const money=n=>F.money(n),awardStat=r=>r.hunt?['Очки','+'+r.score]:['Доход','+'+money(r.score)];
const title=t=>'<h2 id="missionTitle">'+t+'</h2>',note=t=>'<p>'+t+'</p>',line=(a,b)=>'<div class="line"><span>'+a+'</span><strong>'+b+'</strong></div>';
const btn=(a,t,c='',off=false)=>'<button data-cmd="'+a+'" class="'+c+'" '+(off?'disabled':'')+'>'+t+'</button>';
const row=(...a)=>'<div class="bottom">'+a.join('')+'</div>',stats=a=>'<div class="stats3">'+a.map(([name,n])=>'<div class="stat3"><span class="muted">'+name+'</span><strong>'+n+'</strong></div>').join('')+'</div>';
let profile,p,s,renderer,world,fleet,run=null,closeAct=null,frameId=0,stamp=0,loading=false,map=null,tab='plan',supportKey='',aim=null,satMode=false;
const flightOSD=VitokOSD.create(hud,()=>run,replayAction);
let advanceTimer=0,clearMap=false;
let route=null,badgeText=['Первое попадание','Три цели за охоту','Пять перехватов в кузове','Сорванная доставка','Ночная смена','Обе установки ПВО'];
try{profile=JSON.parse(localStorage.getItem(store))}catch{}
if(!profile?.run?.objects){profile={run:null,unlocked:{},hangar:[],scores:[],badges:[]}}
else{if(Number.isFinite(profile.time))nowMin=profile.time;F.setDay(profile.day||1);F.enter()}
const dispatchTime=()=>'Сутки '+F.getDay()+' · '+clock();
const absoluteMinutes=()=>F.getDay()*1440+nowMin;
function checkSupport(){
 if(s&&!run?.hunt)C.setGameTime(s,absoluteMinutes());
 if(!s||(!s.supportUntil&&!s.special)||s.lost||s.won||run?.hunt)return;
 const ready=C.recover(s,absoluteMinutes());
 if(!ready.length)return;
 const prior=!run&&TabletPush.remember(s);
 for(const key of ready)Mars.event?.(s,key+'Ready',dispatchTime());
 save();
 if(prior)TabletPush.dispatch(s,prior)
}
function supportLabel(key,title){
 const until=C.availableAt(s,key),left=C.supportLeft(s,key,absoluteMinutes());
 const label=title+'\n'+(until?'до '+C.eta(until).split(' · ')[1]:left+'/'+C.supportLimit(s,key,absoluteMinutes()));
 return btn(key,label,supportKey===key?'chosen':'',!left||!!until)
}
function disclosed(type){
 return type==='AA'||s.mars?.revealed?.includes(type)
}
function offline(...args){
 const prior=!run&&TabletPush.remember(s);
 const before=s.objects.filter(v=>v.active).length;
 C.setGameTime(s,absoluteMinutes());C.offline(s,...args);
 const restored=s.objects.filter(v=>v.active).length-before;
 if(restored){
  const first=!s.mars?.revealed?.includes('truck');
  if(first)Mars.event?.(s,'restore',dispatchTime());
  Mars.service(s,first?'':'Подтверждено восстановление обороны.',dispatchTime())
 }
 if(prior&&restored)TabletPush.dispatch(s,prior)
}
const droneKeys=['frame','cell','video','cam','load'];
const huntOwns=(k,v)=>droneKeys.includes(k)&&Number.isInteger(v)&&(v===0||
 !!(C.prices[k][v]&&profile.hangar.includes(C.tag(k,v))));
function huntPack(){
 const h={...inv,radio:0};
 for(const k of droneKeys){
  const v=profile.huntGear[k];
  h[k]=huntOwns(k,v)?v:inv[k]
 }
 return h
}
function configureHunt(gear){
 if(run||loading||!gear||!droneKeys.every(k=>huntOwns(k,gear[k])))return false;
 for(const k of droneKeys)profile.huntGear[k]=gear[k];
 save();return true
}
function load(){
 if(p)return;
 p=townGraph();C.district=id=>p.groups[id]?.name;s=profile.run??=C.fresh(p);
 // Bring ongoing pre-issue campaigns forward once. An actual loss must survive reload.
 if(s.wounds==null){s.wounds=0;if(!C.hasRadio(s))(s.open??=[]).push('radio1')}
 C.sanitize(profile,inv);C.migrateCampaign(s);
 settleVideos();
 C.refillReserve(s,inv);
 // Import the selected levels, including deliberately selected basic gear.
 // Older completed operations have only the permanent unlock list.
 if(!profile.huntGear)profile.huntGear=Object.fromEntries(droneKeys.map(k=>
  [k,s.open.some(t=>t.startsWith(k))?inv[k]:profile.unlocked[k]||0]));
 if(!s.won&&!s.lost&&C.stranded(inv))C.emergency(s,inv);
 // Reload returns to the tablet, not to the previous launch position.
 C.clearReply(s);
 C.setGameTime(s,absoluteMinutes());C.migrateRoads(p,s);
 Mars.normalizeAmounts(s);
 for(const o of s.objects)if(!o.active&&!o.destroyedAt&&!o.delivery&&o.seen)o.destroyedAt=[o.x,o.z];
 Mars.start(s,dispatchTime());offline();
 if(profile.route?.assigned&&CityTrips.valid(p,profile.route))route=profile.route;
 save()
}
function save(){
 if(!profile.run)return;
 if(run&&!run.hunt&&run.traffic)C.snapshot(s,run.traffic);
 profile.run.left=Date.now()/1000;profile.day=F.getDay();profile.time=G.DronGame?.clockValue?.()??nowMin;profile.route=route;
 try{localStorage.setItem(store,JSON.stringify(profile))}catch{}
 F.save()
}
load();
function readMars(id){
 const m=s.mars.messages.find(v=>v.id===id);
 if(!m||m.read)return;
 m.read=true;save()
}
function persist(){
 if(!profile.run)return;
 if(!run&&!s.won&&!s.lost){
  const help=C.emergency(s,inv);
  if(help){const prior=TabletPush.remember(s);C.report(s,help);Mars.service(s,s.lost?s.reason+'. Операция проиграна.':'Выдан резерв снабжения.',dispatchTime());TabletPush.dispatch(s,prior)}
 }
 save()
}
function award(id){if(!profile.badges.includes(id)){profile.badges.push(id);if(run)run.newBadge=badgeText[id]}}
function close(){clearInterval(advanceTimer);map=null;closeAct=null;if(dlg.open)dlg.close();body.replaceChildren();G.DronMenu?.sync();TabletPush.sync()}
function dismiss(){if(clearMap&&map){toggleMap();return}if(closeAct)closeAct()}
function toggleMap(){
 if(!map)return;clearMap=!clearMap;dlg.classList.toggle('bareMap',clearMap);
 const b=body.querySelector?.('[data-cmd="focusMap"]');if(b)b.textContent=clearMap?'К меню':'Скрыть';
 map.resize?.()
}
function panel(label,content,act=close,large=false){
 clearInterval(advanceTimer);dlg.classList.remove('stereo');$('dismiss').setAttribute('aria-label','Закрыть');map=null;closeAct=act;$('missionStamp').textContent=label;$('dismiss').classList.toggle('hide',!act);
 dlg.classList.toggle('large',large);dlg.classList.toggle('bareMap',large&&clearMap);dlg.dataset.screen=large?tab:'card';body.innerHTML=content;body.scrollTop=0;if(!dlg.open)dlg.showModal();dlg.scrollTop=0;G.DronMenu?.sync();TabletPush.sync()
}
function ranks(){
 load();panel('ДРОНСК   /   БАНАН','<div class="leaderboard"><div>'+title(G.avatar44?'<img class="bananaFace" src="'+G.avatar44('banana')+'" alt="">Банан · Рейтинг':'Банан · Рейтинг')+(profile.scores.length?profile.scores.map((n,i)=>line((i+1)+'.  '+n.date+'  ·  целей '+n.hits,n.score)).join(''):note('Сыграйте в охоту, чтобы попасть в пятёрку лучших.'))+ '</div><div><h3>Достижения</h3>'+badgeText.map((t,i)=>line(t,profile.badges.includes(i)?'✓':'—')).join('')+'</div></div>'+row(btn('hunt','На охоту','hot')))
}
function hunt(){
 load();if(s.lost)return finalPanel();
 const h=huntPack();tab='hunt';
 panel('ДРОНСК   /   СВОБОДНАЯ ОХОТА',title('Пять дронов')+note(['Осколочный','Кумулятивный','Тандемный'][h.load]+' · '+['Базовый передатчик','Передатчик М','Передатчик L'][h.video]+' · '+(h.cam?'Тепловизор':'День / ПНВ'))+
 stats([['Полёт',(60+15*(h.cell||0))+' с'],['Рама',h.frame?'Быстрая':'Обычная'],['Рекорд',profile.scores[0]?.score||0]])+
 row(btn('ranks','Рейтинг'),btn('huntGear','ДронМастер'),btn('flyFree','Начать охоту','hot')))
}
function finalPanel(){
 if(s.lost&&!s.won){
  tab='defeat';clearMap=false;
  const reason=s.reason==='Ранение без аптечки'?'Вы получили ранение. В запасе не было аптечки.':
   s.reason==='Нет дронов и средств на пополнение'?'Дроны закончились. На новый нужно '+money(C.prices.drone[1])+'.':
   s.reason==='Попадание по своим'?s.reason:'Продолжить операцию невозможно.';
  panel('МАРС   /   ШТАБ ОТРЯДА',title('Операция проиграна')+note(reason)+
   stats([['Баланс',money(inv.credit)],['Дроны',inv.drone],['Аптечки',inv.kit]])+
   row(btn('reset','Начать сначала','hot')),null);
  return
 }
 tab='victory';
 panel('ДРОНСК   /   ОПЕРАЦИЯ',title('Победа — Дронск взят')+
  row(btn('close','На планшет'),btn('credits','Титры','hot'),btn('reset','Новая операция')))
}
// The reserve resets on the operation clock, including overnight waits.
// Losing a sortie never replaces the campaign or its ledger.
function regroup(){
 tab='regroup';
 const info=s.assaultCause==='wound'?'Ранение. В пикапе не осталось аптечек.':'Бронетехника потеряна. Резерв исчерпан.';
 panel('ДРОНСК   /   ПЕРЕГРУППИРОВКА',title('Штурм сорван')+
  note(info)+note('Повторный штурм — '+C.exactTime(s.assaultUntil)+'.')+
  row(btn('close','На планшет'),btn('regroupTime','Время суток','hot')));
 advanceTimer=setInterval(()=>{
  if(tab==='regroup'&&dlg.open&&absoluteMinutes()>=s.assaultUntil)plan()
 },500)
}
let returnMessage=null;
function plan(which='plan',coords,messageId){
 returnMessage=which==='intel'?messageId:null;
 load();if(which==='plan')persist();if(which==='plan'&&(s.won||s.lost))return finalPanel();
 // Assign only when the player commits to departure.
 map=null;tab=which;clearMap=false;supportKey='';
 if(which==='plan'&&s.assaultReady){
  if(absoluteMinutes()<s.assaultUntil)return regroup();
  tab='assault';
  return panel('ДРОНСК   /   ФИНАЛЬНЫЙ ВЫЕЗД',title('Штурм Дронска')+
   note('Колонны входят с трёх соседних улиц. Прикройте их в промзоне и у переправ. Противник после залпа меняет позицию.')+
   note('Дроны без тепловизора, запас не ограничен. Между запусками защищайте пикап из ПКП «Печенег». Аптечек — '+inv.kit+'.'+(!inv.load?' Для бронетехники нужен кумулятивный или тандемный выстрел.':''))+
   row(btn('close','На планшет'),btn('depart','Начать штурм','hot')))
 }
 aim=which==='intel'&&Array.isArray(coords)&&coords.length===2&&coords.every(Number.isFinite)?coords:null;
 brief(aim?{x:aim[0],z:aim[1],k:3}:null)
}
// A trip is drawn once. Returning to the tablet, opening the map or
// pausing cannot move the player to a different courtyard.
function assignment(){
 if(!route||!CityTrips.clearStart(p,route.yard,s.objects)){
  route=CityTrips.random(p,profile.previousTrip,Math.random,s.objects);save()
 }
 return route
}
function routes(){const trip=assignment();return CityTrips.trips(p,trip.inlet,trip.yard,trip.outlet,trip.variant,s.objects)}
function backToYard(){
 if(!run?.frozen||run.hunt||!run.atYard)return;
 run.manualBreak=true;debrief(run.heading||'Место запуска')
}
function supportButton(){
 const ready=C.hasRadio(s);
 return btn('support',ready?'Поддержка':'Поддержка · нет Р-5','',!ready)
}
function support(){
 if(!run?.frozen||run.hunt||!run.atYard||run.cinema||!C.hasRadio(s))return;
 plan('support')
}
function placeMapMenu(dial,short){
 // Source and both mirrored HTML documents use the short side of the
 // viewport. Keep hit regions aligned with the projected canvas positions.
 function pin(el,rect){
  if(!el?.style?.setProperty||!rect)return;
  for(const key of ['x','y','w','h','size']){
   // Mobile browser chrome can change the visible height without changing vmin.
   const value=short?(rect[key]*short/900).toFixed(3)+'px':(rect[key]/9).toFixed(4)+'vmin';
   if(el.style.getPropertyValue?.('--dial-'+key)!==value)el.style.setProperty('--dial-'+key,value)
  }
 }
 pin($('dismiss'),dial.buttons.back);
 pin($('missionTitle'),dial.title);
 pin(body.querySelector?.('.mapCard p'),dial.note);
 for(const el of body.querySelectorAll?.('button[data-cmd]')||[])pin(el,dial.buttons[el.dataset.cmd])
}
function brief(oldView=map?.view?.()){
 const paused=tab==='pause',intel=tab==='intel',ordering=tab==='support',huntMode=run?.hunt;
 let text='',stamp='ДРОНСК    /    '+clock()+'   ·   ДЕНЬ '+F.getDay();
 if(paused){
  text=title('Пауза');
  const view=G.DronScreen;
  const display=view?.available()?btn('screenMode',view.active()?'Свернуть\nэкран':'На весь\nэкран'):'';
  text+=row(btn('resume','Продолжить','hot'),run.reply?'':btn('leave',huntMode?'Завершить':'Вернуться'),display);
 }else if(ordering){
  text=title('Поддержка')+'<div class="pair">'+supportLabel('art','Арта')+supportLabel('avia','Авиация')+'</div>';
  if(supportKey)text+=row(btn('strike',aim?'Вызвать':'Укажите точку','hot',!aim));
  else{
   const keys=['art','avia'],today=keys.filter(k=>C.supportLeft(s,k,absoluteMinutes()));
   const ready=today.filter(k=>!C.availableAt(s,k));
   text+=note(!today.length?'Лимит до 00:00':!ready.length?'Нет поддержки':
    aim?'Выберите вид поддержки.':'Выберите вид и точку.')
  }
 }else if(intel){
  stamp='DroneMaps';text=title('Дронск')
 }else{
  text=title('Дронск');
  text+=row(inv.drone?btn('depart','Выехать','hot'):btn('market','Купить дрон','hot'))
 }
 const unlocked=s.open.includes('sat');
 const toggle=btn('sat',satMode&&unlocked?'Схема 1991':unlocked?'Спутник':'Спутник\nзакрыто','',!unlocked);
 const focus=btn('focusMap',clearMap?'К меню':'Скрыть','mapFocus');
 const card='<div class="mapCard">'+text+'</div>';
 const sheet='<div class="mapSheet"><canvas id="planMap" width="1800" height="1800" aria-label="Дронск"></canvas></div>';
 panel(stamp,'<div class="mapStage">'+sheet+card+'<div class="mapSwitch">'+toggle+focus+'</div></div>',ordering?backToYard:paused?resume:intel&&returnMessage!=null?()=>{
  const id=returnMessage;returnMessage=null;close();F.open('mars',id)
 }:close,true);
 $('dismiss').setAttribute('aria-label',paused?'Продолжить игру':ordering?'К месту запуска':'Закрыть');
 // The assault uses the original atlas with the standard pause commands.
 // Keep intelligence and support annotations on their own screens.
 const sites=ordering||intel?s.objects:huntMode||run?.assault?[]:s.objects.filter(o=>!o.active);
 map=DronMap.show($('planMap'),p,{full:!inv.view,clock,mode:tab,vr:!!inv.view,bare:()=>clearMap,
  selected:!!supportKey,place:placeMapMenu,caption:type=>disclosed(type)?null:'Объект',view:oldView,
  sat:unlocked&&satMode,satUnlocked:unlocked,mark:ordering||intel?aim:null},sites,null,ordering?(x,z)=>{
  if(tab==='support'&&run?.atYard&&run.frozen){aim=[x,z];clearMap=false;brief()}
 }:null);

}
G.addEventListener('resize',()=>{if(dlg.open&&map)map.resize()});
function frozen(){
 cancelAnimationFrame(frameId);releaseFire();input.disable();audio.stop();if(run)run.frozen=true;save()
}
function resume(){
 if(!run||run.cinema||run.victory)return;
 if(run.atYard)return backToYard();
 tab=run.mode;close();G.DronMenu?.release();run.lookUp=0;if(run.mode==='ride')run.dwell=0;if(!run.passage)input.enable(!!inv.view,inv.control);audio.start(!!inv.sound);run.frozen=false;stamp=performance.now();cancelAnimationFrame(frameId);frameId=requestAnimationFrame(loopFrame)
}
function pause(fromGaze=false){
 if(run?.victory)return;
 if(run?.cinema||run?.passage)return;
 if(run?.clip&&!run.frozen)return replayAction('skip');
 if(!run||run.frozen||run.result)return;
 frozen();plan('pause');G.DronMenu?.recenter?.(fromGaze===true)
}
function back(){
 if(run?.victory){finishCredits();return true}
 if(run?.cinema||run?.passage||G.DronMenu?.back())return true;
 if(dlg.open){dismiss();return true}
 if(run){if(run.frozen)recoverMenu();else pause();return true}
 if($('window').open){$('closeWindow').click();return true}
 if(mode!==4){choose(4);return true}
 return false
}
function ensureRenderer(){
 if(renderer)return;
 try{renderer=DronRender.create($('flight'),p)}catch(error){
  const alt=$('flight').cloneNode();$('flight').replaceWith(alt);renderer=DronRender.create(alt,p,{software:true})
 }
 world=p.liveWorld=renderer.world
}
function depart(huntMode){
 if(loading||run)return;load();
 if(s.lost)return finalPanel();
 if(!huntMode&&s.won)return finalPanel();
 const assault=!huntMode&&s.assaultReady;
 if(assault&&absoluteMinutes()<s.assaultUntil)return regroup();
 if(!huntMode&&!assault&&!assignment())return panel('ДРОНСК',title('Нет свободных дворов')+row(btn('close','На планшет')));
 loading=true;
 G.DronMenu?.release();audio.start(!!inv.sound);F.leave();
 panel('ДРОНСК',title('Подготовка')+'<div class="loading"></div>',null);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
 try{
  ensureRenderer();
  fleet??=DronFleet.create(artwork());
  const pack=huntMode?huntPack():assault?{...inv,cam:0,weapon:3}:inv;
  checkSupport();
  // Free hunt has a separate roster. Its score never alters the operation.
  const roster=huntMode?(profile.huntRoster??={}):s;
  const traffic=DronTraffic.create(p,world,audio,true,kind=>C.canSpawnSpecial(roster,kind,absoluteMinutes()));
  run={hunt:huntMode,roster,departStamp:dispatchTime(),flightHits:0,lostVehicles:[],destroyedVehicles:[],foundSites:[],destroyedSites:[],
   inbox:huntMode?null:TabletPush.remember(s),pack,traffic,air:DronAir.create(p,world,fleet,audio),yard:huntMode||assault?0:route.yard,legs:huntMode||assault?[]:routes(),wrecks:[],blasts:[],score:0,hits:0,defended:0,left:5,total:0,
   cam:{x:0,y:0,z:0,pitch:0,yaw:0,vr:!!inv.view,fov:1.13,optic:0,hour:nowMin/60},frozen:true};
  screen.classList.remove('cinematic');screen.classList.toggle('vr',!!inv.view);G.DronMenu?.fit();
  run.motion=DronFleet.flightBridge(world,audio,fleet,p.starts);traffic.wrecks=run.wrecks=run.motion.scatter(p,Math.floor(Math.random()*0xffffffff));
  // Check the approach before consuming the sortie or advancing the campaign.
  const approach=!huntMode&&!assault?chooseRide(run,0):null;
  if(!huntMode&&!assault&&!approach){
   run=null;audio.stop();F.enter();
   return panel('ДРОНСК',title('Проезд к месту запуска перекрыт')+row(btn('close','На планшет')))
  }
  run.used=new Set();run.cam.fov=2*Math.atan(inv.view?.8:.62);
  if(!huntMode){
   C.clearReply(s);
   s.trips++;if(!assault)Mars.requests?.(s,run.departStamp);run.launches=0;run.consumed={drone:0,kit:0,ration:s.usedRations||0};s.usedRations=0;
   if(assault){
    const r=run;
    delete s.assaultUntil;delete s.assaultCause;
    r.assault=G.AssaultRoads.create(p,world,audio,traffic,{
     onKill:combatLoss,onEvent:key=>r.comms.post(key),
     onMove(type,c,time,data){
      if(type==='rollOut'&&r.cinema?.live)r.cinema.contact(c,traffic.cars.find(v=>v.id===data.target),false)
     },
     onFire(a,b){r.cinema?.contact?.(a,b,true)}
    });
    r.comms=G.AssaultComms.create(r.assault.bank,()=>{r.bankFilmDue=true});
    r.assaultAir=G.AssaultAir.create(p,world,fleet,audio,r.air,r.assault,r);
    r.nextRaid=0
   }else profile.previousTrip=route;
   if(cachedGun?.key!==pack.weapon)cachedGun={key:pack.weapon,value:paintGun(pack.weapon)};
   run.gun=cachedGun.value
  }
  screen.classList.remove('hide');$('fieldDesk').classList.add('hide');
  if(assault){
   run.t=0;run.blasts.length=0;
   beginCinema(G.AssaultCinema.opening(run,night()))
  }else if(huntMode)launch();else drive(0,approach)
 }catch(error){console.error(error);run=null;audio.stop();screen.classList.add('hide');$('fieldDesk').classList.remove('hide');F.enter();panel('ДРОНСК',title('Не удалось открыть город')+note(String(error.message)))}
 finally{loading=false}
 }))
}
function startPhase(mode){
 G.DrinDron?.flush();
 screen.classList.remove('cinematic');screen.classList.toggle('fpv',mode==='flight');
 Object.assign(run,{delivery:'',deliveryUntil:0,passage:null,exitFilm:null,atYard:false,heading:'',mode,t:0,speed:0,clip:null,replayWreck:null,flash:0,result:null,shot:0,jam:0,dwell:0,incoming:null,threat:0,lag:0,reply:null,replyStarted:false,counter:null,departReply:null,departure:null,safeUntil:0});
 // The link is personal equipment. Re-check ownership at each launch,
 // including after a loss or a repurchase. Never carry a cue across flights.
 run.droneLink=mode==='flight'&&s.open.includes('sat')?{}:null;
 flightOSD.reset();hud.style.cursor='default';$('pauseGame').classList.remove('hide');
 run.cam.blast=null;run.cam.wrecks=null;run.playback=null;run.pop=null;run.falls=[];run.encounters=0;run.headRoll=0;run.elapsed=0;run.lookUp=0;
 DronVolley.reset(run);run.cam.roll=run.cam.grain=0;run.pilot=null;run.blasts.length=0;
 $('shootGame').classList.toggle('hide',mode!=='ride'||!!inv.trigger);
}
// The support observer and the road camera have independent timelines.
// Neither traffic encounters nor weapon input run under the pickup cut.
function beginPassage(shot){
 const r=run;
 shot.prior=r.cam;shot.cam.hour=nowMin/60;shot.cam.optic=night()&&inv.night?1:0;
 r.passage=shot;r.cam=shot.cam;r.incoming=null;r.dwell=r.threat=0;
 releaseFire();input.disable();screen.classList.add('cinematic');
 $('shootGame').classList.add('hide')
}
function endPassage(){
 const r=run,shot=r.passage;
 r.passage=null;r.cam=shot.prior;screen.classList.remove('cinematic');
 if(shot.leg){
  r.t=r.route.seconds;
  if(night())award(4);
  finish('Возвращение на базу','home',false);resolve();return
 }
 r.t=shot.cutTime;r.chassis=null;r.car=r.traffic.ride(r.route,r.t);
 r.cam.yaw=r.car.yaw;r.cam.hour=nowMin/60;r.cam.optic=shot.cam.optic;
 updateRide(0);r.traffic.update(0,r.cam,r.t);
 $('shootGame').classList.toggle('hide',!!inv.trigger);input.enable(!!inv.view,inv.control)
}
// First try another street from the assigned gate. A different gate is
// preferable to a collision, but the selected launch yard must not change.
function chooseRide(r,leg){
 const available=path=>path&&CityTrips.passable(p,path,!!leg,choice=>{
  r.traffic.ride(choice,0);
  return RideAvoidance.penalty(choice)
 },s.objects);
 let path=available(r.legs?.[leg]);
 for(let gate=0;gate<p.gids.length&&!path;gate++){
  const alternate=CityTrips.trips(p,gate,r.yard,gate,0,s.objects);
  path=available(alternate?.[leg]);
  if(path&&!r.legs)r.legs=alternate
 }
 return path
}
function drive(leg,entry){
 if(!run||run.cinema||run.assault||run.hunt||run.victory)return;
 const r=run,path=entry||chooseRide(r,leg);
 if(!path){
  tab='leave';
  return panel('ДРОНСК   /   ВОЗВРАЩЕНИЕ',title('Проезд перекрыт')+
   row(btn('cancelLeave','Назад'),btn('skip','Без поездки','danger')),cancelLeave)
 }
 // Keep the response armed until the return crosses the 30 m boundary.
 r.directReturn=!!(leg&&r.atYard&&!r.hunt);
 startPhase('ride');r.leg=leg;
 if(r.directReturn&&s.pending)r.departReply=s.pending;
 r.route=r.legs[leg]=path;
 r.underRoof=r.sheltered=false;r.clearAt=0;
 r.cool=3;r.car=r.traffic.ride(r.route,0);r.cam.yaw=r.car.yaw;r.cam.pitch=.03;
 // Save a haul before detaching its truck, even on a mid-flight return.
 C.snapshot(s,r.traffic);r.traffic.beginRide(r.route,r.yard);
 updateRide(0);r.traffic.update(0,r.cam);
 const shot=GateFilm.create(p,world,fleet,r.route,leg,r.cam,!!r.pack.car);
 if(leg)r.exitFilm=shot;else if(shot)beginPassage(shot);
 // Only a live artillery response to this departure can be screened.
 // The film is free and does not advance the road or the first encounter.
 if(r.departReply==='Арта'&&s.objects.some(o=>o.type==='Radar-A'&&!o.active)){
  r.departReply=null;C.clearReply(s);
  return beginCinema(DronCinema.smoke(p,world,fleet,audio,{vr:r.cam.vr,hour:nowMin/60},p.starts[r.yard],night()))
 }
 save();resume()
}
// Only the pickup uses the road. Hunt sorties rotate between distinct yards.
function launch(){
 const r=run;if(!r||r.cinema||r.victory||r.incoming||(!r.hunt&&!r.assault&&!inv.drone)||(r.hunt&&!r.left))return;
 if(r.mode==='ride'&&!r.assault&&!r.atYard)return;
 if(r.assault){
  const first=!r.launches&&r.mode!=='ride',{x,y,z,yaw}=r.assault.pickup;
  if(!first&&(r.mode!=='ride'||r.result||r.t<r.readyAt||r.underRoof))return;
  releaseFire();input.disable();
  r.fallingBrass=r.cases;
  startPhase('flight');tab='flight';
  Object.assign(r.cam,{x,y:y+2.12,z,yaw,pitch:.045});
  r.home={x,y:r.cam.y,z};r.duration=60+r.pack.cell*15;r.cruise=r.pack.frame?72:65;
  // The bed countdown is the entire preparation, not a second FPV timer.
  r.t=first?-3:0;r.launches++;s.stats.launches++;
  r.cam.optic=night()?3:0;r.injuryFlash=0;
  r.motion.begin(r);r.pilot.show=null;r.roofYaw=yaw;
  save();
  if(r.frozen)resume();
  else input.enable(!!inv.view,inv.control);
  return
 }
 if(!r.hunt){
  const home=p.starts[r.yard];
  // A pre-flight signal check only after reaching the yard. No reveal on the route screen.
  const blocked=s.objects.find(q=>q.active&&q.type==='EW'&&[0,3,6,9,12].some(d=>
   VitokRules.sense({x:home.x+Math.sin(home.yaw)*d,z:home.z-Math.cos(home.yaw)*d},q,1.5,s.objects).jam>=.9999));
  if(blocked){
   if(!blocked.seen)siteLog(r.foundSites,blocked);blocked.seen=true;r.manualBreak=true;
   return debrief('Нет сигнала · дрон сохранён')
  }
 }
 startPhase('flight');
 if(r.hunt){
  const pool=p.starts.map((_,i)=>i).filter(i=>!r.used.has(i));r.yard=r.traffic.pickYard(pool);r.used.add(r.yard)
 }
 const {x,z,yaw}=p.starts[r.yard],y=world.floor(x,z)+.25;
 Object.assign(r.cam,{x,y,z,yaw,pitch:0});
 r.home={x,y,z};r.duration=60+r.pack.cell*15;r.t=-3;r.speed=0;r.cruise=r.pack.frame?72:65;
 r.motion.begin(r);r.cam.pitch=.045;
 if(r.traffic.beginFlight(r.home,r.yard)&&!r.hunt)C.resume(s,r.traffic);
 if(!r.hunt){
  r.launches++;s.stats.launches++;inv.drone--;if(r.consumed)r.consumed.drone++;
  if(s.pending==='Вертолёт'){
   s.quickExit=null;
   if(C.airCover(s)){
    // Start the countdown only after the observer reel. No extra drone,
    // support slot, clock advance or damage during the cut.
    r.traffic.update(0,r.cam);
    return beginCinema(DronCinema.escort(p,world,fleet,audio,{vr:r.cam.vr,hour:nowMin/60},p.starts[r.yard],night()))
   }
   r.reply='Вертолёт';s.pending=false;s.airborne=true
  }else if(s.pending){
   r.reply=s.pending;s.pending=false;
   if(r.reply==='Арта'){s.shelling=true;DronResponse.arm(r,p.starts[r.yard],world)}
  }
 }else r.left--;
 r.traffic.update(0,r.cam);save();resume()
}
function score(n){
 const r=run;r.score+=n;
 if(!r.hunt)s.pendingVideo=r.score
}
function settleVideos(){
 const gross=s.pendingVideo||0;
 if(!gross)return;
 inv.credit+=gross;s.total+=gross;s.pendingVideo=0;
 s.lastVideo={trip:s.trips,amount:gross}
}
// The winning report and ledger are committed before the first frame.
// Replaying the credits must never submit a second report.
function credits(){
 if(!s.won||run?.victory||loading)return;
 ensureRenderer();
 F.leave();
 const r=run??={total:0,wrecks:[],pack:inv};
 r.victory=G.DronVictory.create(s,F.panel().catalog,!!inv.view,nowMin/60);
 r.cam=r.victory.cam;r.mode='victory';r.result=r.clip=r.playback=r.pilot=null;
 tab='credits';close();G.DronMenu?.release();input.disable();
 screen.classList.remove('hide');screen.classList.remove('fpv');screen.classList.add('cinematic');
 screen.classList.toggle('vr',!!inv.view);$('fieldDesk').classList.add('hide');G.DronMenu?.fit();
 r.frozen=false;stamp=performance.now();audio.start(!!inv.sound);audio.play('success');
 cancelAnimationFrame(frameId);frameId=requestAnimationFrame(loopFrame)
}
function finishCredits(){
 if(!run?.victory)return;
 frozen();run=null;screen.classList.add('hide');screen.classList.remove('cinematic');
 $('fieldDesk').classList.remove('hide');F.enter();finalPanel()
}
function failAssault(cause){
 if(!run?.assault||run.victory||s.won||s.lost)return;
 s.assaultCause=cause;s.assaultUntil=absoluteMinutes()+1440;
 run.failedAssault=cause;
 end('Штурм сорван')
}
function cityTaken(){
 if(!run?.assault?.done||s.won||s.lost)return;
 if(!run.exitObserved){
  // The replay, if any, has finished. The credits and the campaign
  // report must be committed only once, after the last observer frame.
  run.exitObserved=true;run.result=run.clip=run.playback=null;
  return beginCinema(G.AssaultCinema.withdrawal(p,world,fleet,audio,run,night()))
 }
 s.cityTaken=s.won=true;s.assaultReady=false;s.reason='Дронск взят';
 end(s.reason)
}
function end(reason){
 G.DrinDron?.flush();
 if(!run)return;
 if(run.victory)return finishCredits();
 const r=run;frozen();
 if(r.hunt){
  profile.scores.push({date:new Date().toLocaleDateString('ru-RU'),score:r.score,hits:r.hits});
  profile.scores.sort((a,b)=>b.score-a.score);profile.scores.length=Math.min(5,profile.scores.length)
 }else{
  if(r.directReturn&&r.mode==='ride'&&r.leg===1&&
     (r.result?.kind==='home'||r.result?.kind==='wound')&&C.exitByPickup(s))r.avoidedHeli=true;
  C.clearReply(s);
  settleVideos();C.refillReserve(s,inv);if(!s.open.includes('sat'))satMode=false;
  route=null;if(reason)C.report(s,reason);if(s.won)award(5);
  const help=C.emergency(s,inv);if(help)C.report(s,help);
  Mars.submit(s,r,inv,reason,help&&!s.lost,dispatchTime())
 }
 save();
 if(!r.hunt&&s.won)return credits();
 run=null;screen.classList.add('hide');screen.classList.remove('cinematic');$('fieldDesk').classList.remove('hide');F.enter();
 if(!r.hunt){
  if(s.lost&&!s.won){TabletPush.clear();return finalPanel()}
  close();
  if(r.failedAssault){TabletPush.clear();return regroup()}
  TabletPush.dispatch(s,r.inbox,r.score,inv.credit);
  if(s.assaultReady&&!r.assault)plan();
  return
 }
 panel('ДРОНСК    /    СВОБОДНАЯ ОХОТА',title(reason||'Возвращение')+stats([['Цели',r.hits],awardStat(r),['Место',profile.scores.findIndex(x=>x.score===r.score)+1||'6+']])+
 (r.newBadge?'<p class="gold">Достижение · '+r.newBadge+'</p>':'')+row(btn('close','На планшет'),btn('flyFree','Ещё раз','hot')))
}
function debrief(heading){
 G.DrinDron?.flush();
 const r=run;frozen();r.atYard=!r.hunt;r.heading=heading;tab='yard';
 if(r.hunt&&!r.left)return end(heading);
 if(!r.hunt&&(s.assaultReady||s.won||s.lost))return end(heading);
 const remaining=r.hunt?r.left:inv.drone;
 if(heading.startsWith('Нет сигнала'))return panel('ДРОНСК    /    ДВОР '+(r.yard+1),
  title(heading)+row(btn('return','К пикапу','hot'),supportButton()),leave);
 if(r.cam.vr&&!r.manualBreak&&!G.DronMenu?.ready){
  let remainingTime=5;
  const caption=()=>'<div class="vrNext"><strong>'+heading+'</strong><p>'+(remaining?'Взлёт':'Выезд')+' через '+remainingTime+' с</p><small>Коснитесь экрана для паузы</small></div>';
  function stop(){r.manualBreak=true;debrief(heading)}
  panel('ДРОНСК','',stop);dlg.classList.add('stereo');
  function showNext(){body.innerHTML=caption()+caption()}
  showNext();
  advanceTimer=setInterval(()=>{
   if(document.hidden||!run||run!==r||!r.frozen)return;
   if(--remainingTime>0){showNext();return}
   clearInterval(advanceTimer);remaining?launch():drive(1)
  },1000);
  return
 }
 r.manualBreak=false;
 panel(r.hunt?'ДРОНСК    /    ОХОТА':'ДРОНСК    /    ДВОР '+(r.yard+1),title(heading)+stats([['Дроны',remaining],['Цели',r.hits],awardStat(r)])+
 row(btn('leave',r.hunt?'Завершить':'Возвращение'),r.hunt?'':supportButton(),remaining?btn('launch','Взлёт','hot'):btn('return','К пикапу','hot')),leave)
}
function leave(){
 if(!run?.frozen||run.cinema||run.victory)return;
 if(run.reply&&!run.result&&!run.atYard)return resume();
 if(run.hunt)return end('Охота завершена');
 if(tab==='pause')run.pauseView=map?.view?.();
 tab='leave';
 if(run.assault)return panel('ДРОНСК   /   ШТУРМ',title('Прервать штурм?')+
  note('При следующем выезде колонны начнут движение заново.')+
  row(btn('cancelLeave','Назад'),btn('abortAssault','На планшет','danger')),cancelLeave);
 const canRide=run.mode!=='ride'||run.leg===0&&run.result?.kind==='arrive';
 panel('ДРОНСК   /   ВОЗВРАЩЕНИЕ',title('На базу')+
 row(btn('cancelLeave','Назад'),btn('skip','Без поездки','danger'),canRide?btn('return','На пикапе','hot'):''),cancelLeave)
}
function cancelLeave(){
 if(tab!=='leave'||!run?.frozen)return;
 if(run.atYard)return backToYard();
 if(run.result)return debrief(run.result.text);
 tab='pause';brief(run.pauseView)
}
function askSkip(){
 if(tab!=='leave'||!run?.frozen||run.hunt||run.cinema)return;
 tab='confirmSkip';
 panel('ДРОНСК   /   ВОЗВРАЩЕНИЕ',title('Вернуться без поездки?')+
  note('Отказ от противодействия дронам противника может привести к ранению.')+
  row(btn('cancelSkip','Отмена'),btn('confirmSkip','Подтвердить','danger')),leave)
}
function confirmSkip(){
 if(tab!=='confirmSkip'||!run?.frozen||run.hunt||run.cinema)return;
 if(Math.random()<.35){
  run.woundCause='Атака дрона при возвращении';end(C.wound(s,inv,run))
 }else end('Возвращение без поездки')
}
function burst(pos,size=1){run.blasts.push({x:pos.x,y:pos.y,z:pos.z,t:0,size});audio.play('blast')}
// The last 240 ms before the existing 1.08 s debrief are completely black.
const pickupBlackAt=.84;
function pickupImpact(g,w,h,t){
 // Cover both eyes after the optics pass so night vision cannot tint the red.
 const rise=clamp(t/.08,0,1);
 const u=clamp((t-.10)/(pickupBlackAt-.10),0,1);
 const light=1-u*u*(3-2*u);
 const opacity=1-(.44-.22*rise*(2-rise))*light;
 g.clearRect(0,0,w,h);
 g.fillStyle='rgba('+Math.round(204*light)+','+Math.round(7*light)+','+Math.round(10*light)+','+opacity+')';
 g.fillRect(0,0,w,h)
}
// A lost feed covers the full screen, including the instruments. Sample the
// same moving patch of RF snow for each eye without touching simulation RNG.
let snow;
function signalLoss(g,W,H,eyes,time){
 if(!snow){
  snow=create(768,512);
  const c=snow.getContext('2d'),frame=c.createImageData(snow.width,snow.height),p=frame.data;
  let seed=6842;
  const noise=()=>{
   seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
   return seed>>>24
  };
  for(let y=0,i=0;y<snow.height;y++){
   // Noisy scan lines with occasional horizontal sync streaks.
   const line=(y%2?7:-7)+(noise()>>4)-8;
   const streak=noise()<24?noise()*3:-256,span=32+(noise()>>1);
   for(let x=0;x<snow.width;x++){
    const v=line+((noise()*3+noise())>>2)+(x>=streak&&x<streak+span?48:0);
    p[i++]=v;p[i++]=v;p[i++]=v;p[i++]=255
   }
  }
  c.putImageData(frame,0,0)
 }
 const tick=Math.floor(time*30),w=Math.min(512,Math.round(270*W/(H*eyes)));
 const h=Math.min(320,Math.round(w*H*eyes/W));
 const sx=(tick*113)%(snow.width-w),sy=(tick*83)%(snow.height-h);
 g.save();g.imageSmoothingEnabled=false;
 for(let e=0;e<eyes;e++){
  const x=Math.round(e*W/eyes),end=Math.round((e+1)*W/eyes);
  g.drawImage(snow,sx,sy,w,h,x,0,end-x,H)
 }
 g.restore()
}
function finish(text,kind='lost',flash=true){
 const r=run;if(r.result)return;
 if(kind==='wound')r.woundCause=r.mode==='ride'?'Удар дрона по пикапу':
  r.reply==='Вертолёт'?'Налёт вертолёта':r.reply==='Арта'?'Артиллерийский обстрел':text;
 r.result={text,kind,t:0,pickupHit:r.mode==='ride'&&kind==='wound',points:r.lastAward||0,reason:text.split('  +')[0],friendly:kind==='friendly',
  blocked:!!r.clip?.blocked,depleted:kind==='lost'&&!flash};
 r.lastAward=0;
 if(r.mode==='flight'){
  if(!r.hunt)C.count(s,'lost','Дрон FPV');
  screen.classList.add('cinematic');audio.update('static');
  audio.play(flash?'blast':'alarm')
 }else if(r.result.pickupHit){
  r.incoming=null;r.threat=0;r.shot=0;
  releaseFire();input.disable();screen.classList.add('cinematic');
  audio.update('impact');audio.play('blast')
 }else if(flash){burst(r.cam,1.3);r.flash=.48}
 else audio.play(kind==='success'||kind==='arrive'?'success':'alarm');
 save()
}
function resolve(){
 if(!run||run.frozen||!run.result)return;
 if(run.clip){run.motion.settle(run);flightOSD.reset();hud.style.cursor='default'}
 let {text,kind}=run.result;
 if(kind==='wound'&&run.assault)return failAssault('wound');
 if(kind==='wound')return end(C.wound(s,inv,run));
 if(kind==='friendly'){if(!run.hunt)C.end(s,inv,text);return end(text)}
 if(kind==='home')return end(text);
 if(run.assault){
  run.assault.step(0,run.cam);
  if(run.assault.done)return cityTaken();
  if(run.assault.failed)return failAssault('column');
  return prepareLaunch()
 }
 debrief(text)
}
function fire(e){
 if(run?.cinema||run?.passage||run?.frozen)return;
 if(run?.clip)return flightOSD.tap(e);
 // On glass the left control owns fire. Lifting a thumb elsewhere must
 // never produce a shot. Mouse, headset and gamepad events still work.
 if(!run?.cam.vr&&(e?.pointerType==='touch'||e?.pointerType==='pen'))return;
 const r=run;if(r&&r.mode==='ride'&&!inv.trigger)DronVolley.push(r,audio)
}
const nextWave=()=>rnd(1,9);
function intercept(b){
 const r=run;if(r.result||r.incoming!==b)return;
 DronPursuit.down(r,b,world,audio);r.cool=nextWave();r.incoming=null;DronVolley.between(r);r.threat=0;
 C.count(s,'destroyed','Ударный дрон');
 G.DrinDron?.intercept(r);r.defended++;score(C.interceptReward(r.defended));if(r.defended>=5)award(2)
}
// The camera returns to the very same vehicle. Convoy position is an
// odometer in metres, unlike the regular, time-indexed campaign route.
function prepareLaunch(){
 const r=run,c=r.assault.pickup;
 releaseFire();input.disable();startPhase('ride');tab='ride';
 r.route=c.route;r.car={...c};r.chassis=r.wind=null;
 r.readyAt=rnd(8,12);r.underRoof=r.sheltered=false;r.clearAt=0;
 r.cool=r.total>=r.nextRaid ? .48 : Infinity;
 r.injuryFlash=0;r.cam.yaw=c.yaw;r.cam.pitch=.04;
 r.cam.optic=night()&&inv.night?1:0;
 input.enable(!!inv.view,inv.control);updateRide(0);save()
}
function assaultHit(r){
 // Use the ordinary campaign equipment and treatment rules. With no
 // kit available the player can regroup, not lose the entire operation.
 const treated=inv.kit>0;
 r.raidWounds=(r.raidWounds||0)+1;
 C.wound(s,inv,r);
 Object.assign(r.pack,inv,{cam:0,weapon:3});
 if(!treated){
  // Persist the regroup deadline with the black-out, even if the app
  // is closed before the impact animation has finished.
  s.assaultUntil=absoluteMinutes()+1440;s.assaultCause='wound';
  return finish('Ранение без аптечки','wound')
 }
 burst(r.car,1);r.injuryFlash=.64;r.comms.wound(inv.kit);
 r.incoming=null;r.dwell=r.threat=0;r.cool=Infinity;
 DronVolley.between(r);save()
}
function updateRide(dt){
 const r=run,a=r.cam,car=r.assault?r.assault.pickup:r.traffic.ride(r.route,r.t);
 // A wreck left by a new hit can invalidate the exit camera's final segment.
 if(r.exitFilm&&RideAvoidance.penalty(r.route)===Infinity)r.exitFilm=null;
 if(run.exitFilm&&run.t>=run.exitFilm.cutTime){
  const shot=run.exitFilm;run.exitFilm=null;run.t=shot.cutTime;
  return beginPassage(shot)
 }
 DronPursuit.cover(r,world,car);
 a.yaw+=wrap(car.yaw-r.car.yaw);
 if(r.assault){
  const {x,y,z,yaw,speed,edgeId}=car;
  Object.assign(r.car,{x,y,z,yaw,speed,edgeId})
 }else{
  r.car=car;
  // Stop at the launch yard without ending the active encounter.
  if(!r.leg&&r.t>=r.route.seconds)car.speed=0
 }
 r.speed=car.speed*3.6;
 DronChassis.step(r,dt,inv.stab,world,p);DronWind.step(r,dt);
 DronPursuit.drift(r,dt,world);
 if(!r.assault&&car.blocked){
  r.incoming=null;r.directReturn=false;
  return finish('Проезд перекрыт. Возвращаемся на базу.','home',false)
 }
 if(r.assault){
  r.injuryFlash=Math.max(0,r.injuryFlash-dt);
  if(r.assault.failed||r.assault.done)return;
  // Keep the gun and the pursuit clock live until the encounter resolves.
  if(r.t>=r.readyAt&&!r.underRoof&&!r.incoming)return launch()
 }else if(r.t>=r.route.seconds&&(r.leg||!r.incoming)){
  if(night())award(4);
  return finish(r.leg?'Возвращение на базу':'На месте запуска',r.leg?'home':'arrive',false)
 }
 if(r.departReply){
  const origin=p.starts[r.yard];
  if(Math.hypot(car.x-origin.x,car.z-origin.z)>=30){
   r.departure=DronResponse.departure(r,origin,world,fleet,audio,r.departReply);
   r.departReply=null;
   if(C.exitByPickup(s))r.avoidedHeli=true;
   C.clearReply(s);save()
  }
 }
 if(r.departure?.step(dt))r.departure=null;
 r.cool-=dt;
 const spawned=!r.loading&&!r.sheltered&&!r.incoming&&r.cool<=0&&r.t>=r.safeUntil&&
  (!r.assault||!r.encounters&&r.t<r.readyAt-3.5);
 if(spawned){
  r.incoming=DronPursuit.start(r,world);
  if(r.assault)r.nextRaid=r.total+rnd(40,70);
  audio.play('alarm')
 }
 const b=r.incoming;
 if(!b){r.dwell=0;r.threat=0;DronVolley.tick(r,dt,audio,intercept);return}
 const f=DronPursuit.advance(r,b,world,spawned?0:dt);
 if(b.scraped&&!r.assault){
  DronPursuit.down(r,b,world,audio);
  r.cool=nextWave();r.incoming=null;DronVolley.between(r);r.threat=0;r.dwell=0;
  DronVolley.tick(r,dt,audio,intercept);return
 }
 DronVolley.tick(r,dt,audio,intercept);
 if(inv.trigger)DronVolley.automatic(r,dt,audio);
 if(r.incoming&&!b.scraped&&f>=1){
  if(r.assault)return assaultHit(r);
  if(!b.ally)return finish('Попадание в пикап','wound');
  if(DronPursuit.allyImpact(r,b)){lostVehicle(b.ally);burst(b.ally,1.5)}
  else DronPursuit.down(r,b,world,audio);
  r.cool=nextWave();r.incoming=null;DronVolley.between(r);r.threat=0;r.dwell=0;r.tracking=null
 }
}
function siteLog(log,q){
 const {id,group,type,sector,x,z}=q;
 if(!log.some(o=>o.id===id&&o.x===x&&o.z===z))log.push({id,group,type,sector,x,z,seen:true})
}
function lostVehicle(v){
 run.lostVehicles.push(v.kind);
 if(!run.hunt)C.count(s,'lost',C.names[v.kind])
}
function combatLoss(v){
 const r=run;
 if(v.friendly)lostVehicle(v);
 else C.count(s,'allied',C.names[v.kind]);
 r.wrecks.push({x:v.x,y:v.y,z:v.z,yaw:v.yaw,kind:v.kind,edgeId:v.edgeId,birth:r.total});
 burst(v,1.5)
}
function destroy(q,car){
 let r=run,name=car?C.names[q.kind]:disclosed(q.type)?C.unitNames[q.type]:'Объект';
 if(car&&q.friendly){lostVehicle(q);r.motion.crash(r,q);return finish('Попадание по своим','friendly')}
 const heavy=car&&(q.kind===7||q.kind===5);

 if(heavy&&!r.pack.load){r.motion.crash(r,q,false,true);return finish('Броня выдержала удар')}
 let n=car?(q.cargo?C.payout.cargo:C.reward[q.kind]):q.type==='AA'?C.payout.AA:C.payout.site;
 r.flightHits++;
 let nearby=[];
 if(car){
  G.DrinDron?.hit(r,q.kind,C.names[q.kind]);
  nearby=C.adjacentCars(q,r.traffic.cars,r.traffic.vehicleSize);
  for(const v of [q,...nearby]){
   if(v.cargo&&!r.hunt){
    C.setGameTime(s,absoluteMinutes());C.intercept(s,v);Mars.event?.(s,'truck',dispatchTime());award(3);
    if(v===q)name='Доставка сорвана'
   }
   if(v!==q)n+=v.cargo?C.payout.cargo:C.reward[v.kind];
   r.destroyedVehicles.push(v.kind);
   if(!r.hunt)C.count(s,'destroyed',C.names[v.kind]);
   if(v.kind===9||v.kind===10){
    const bonus=C.specialDown(r.roster,v.kind,absoluteMinutes());
    if(bonus&&!r.hunt)Mars.event(s,bonus.type,dispatchTime(),C.exactTime(bonus.until))
   }
   (r.assault||r.traffic).kill(v)
  }
 }else {siteLog(r.destroyedSites,q);C.setGameTime(s,absoluteMinutes());C.damage(s,q)}
 if(night())award(4);award(0);
 r.hits+=1+nearby.length;if(r.hunt&&r.hits>=3)award(1);
 if(!r.hunt)s.kills+=1+nearby.length;
 r.motion.crash(r,q,!car);r.lastAward=n;
 if(nearby.length){
  name+=' · целей '+(1+nearby.length);
  r.clip.nearby=nearby;
  for(const v of nearby)r.wrecks.push({x:v.x,y:v.y,z:v.z,yaw:v.yaw,kind:v.kind,edgeId:v.edgeId,birth:r.total,pairedWith:r.replayWreck})
 }
 score(n);burst(q,1.5);finish(name+'  +'+(r.hunt?n:money(n)),'success')
}
function tickTraffic(dt){
 if(run.assault){
  const r=run,roads=r.assault;
  roads.step(dt,r.cam,r.mode==='flight'&&r.t>0);r.assaultAir.step(dt);
  if(r.total>=3.3)r.comms.post('enter');
  if(r.t>=0)r.comms.step(dt);
  if(r.mode==='ride')return;
  const c=roads.pickup;
  r.home.x=c.x;r.home.z=c.z;r.home.y=c.y+2.12;
  if(r.t<0){
   const yaw=c.yaw;r.speed=c.speed*3.6;
   Object.assign(r.cam,r.home,{yaw});r.look.yaw=yaw;r.roofYaw=yaw;
   Object.assign(r.pilot.pos,{x:c.x,z:c.z,y:r.home.y-world.floor(c.x,c.z)})
  }
  const m=r.pilot.origin;
  Object.assign(m,{x:c.x,z:c.z,y:r.home.y-world.floor(c.x,c.z),yaw:Math.PI-r.roofYaw});
  return
 }
 if(run.hunt||run.traffic.travelling)return run.traffic.update(dt,run.cam);
 const before=s.restoredCount;
 C.setGameTime(s,absoluteMinutes());C.advance(p,s,run.traffic,dt,run.cam,Math.random,p.starts[run.yard]);
 if(s.restoredCount!==before){
  Mars.event?.(s,'restore',dispatchTime());
  if(run.mode==='flight')run.deliveryUntil=run.total+4
 }
 if(run.mode==='flight')run.delivery=run.total<run.deliveryUntil?'Оборудование доставлено':
  s.objects.some(o=>o.delivery)?'Противник доставляет оборудование':''
}
function stepFlight(dt){
 const r=run,a=r.cam,b=r.pack,home=r.home;
 if(r.counter){
  tickTraffic(dt);
  if(DronResponse.approach(r,dt,audio))return finish('Артиллерийский обстрел','wound');
  return
 }
 if(r.t<0){
  // Ease the launch view into the open side of the high-rise courtyard
  // before the end of the countdown, including in stereo.
  if(r.reply==='Вертолёт'&&r.yard===2){
   const f=clamp(1+r.t/1.6,0,1);
   a.yaw=p.starts[r.yard].yaw+.60*f*f*(3-2*f)
  }
  tickTraffic(dt);return
 }
 if(r.reply&&!r.replyStarted){r.replyStarted=true;r.air.retaliate(r.reply,{...a,yaw:p.starts[r.yard].yaw})}
 if(r.t>=r.duration+1.65)return finish('Батарея разряжена','lost',false);
 const contact=r.motion.step(r,dt,tickTraffic,input.sensor());
 if(r.droneLink&&!r.hunt&&!r.assault)RideCompass.track(r,s.objects);
 if(r.reply==='Вертолёт'){
  r.air.approach(a,r.t);
  if(r.t>=1.58)return finish('Вертолёт · ответный удар','wound');
  return
 }
 if(contact?.guard){r.motion.crash(r,contact.car,false,true);return finish('Защитная решётка')}
 if(contact?.car)return destroy(contact.car,true);
 if(contact)return finish(contact.reason);
 let link=C.dist(a,home)/[535,740,1060][b.video];
 r.jam=clamp((link-.83)/.17,0,1);
 if(!r.hunt&&!r.assault)for(let q of s.objects){
  if(!q.active)continue;
  q.y=C.unitY(q,world);
  const intel=VitokRules.sense(a,q,1.5,s.objects,b.video);
  if(intel.mark&&!q.seen){siteLog(r.foundSites,q);q.seen=true;C.report(s,(disclosed(q.type)?C.unitNames[q.type]:'Объект')+' · отметка на карте')}
  if(q.type==='EW'&&q.seen&&intel.jam>=.9999&&link<1)Mars.event?.(s,'ew',dispatchTime());
  r.jam=Math.max(r.jam,intel.jam);
  if(q.type!=='EW'&&intel.mark&&C.dist(a,q)<2.05&&Math.abs(q.y+1.5-a.y)<1.9)return destroy(q,false)
 }
 for(const q of r.traffic.cars)if(q.jam&&!q.friendly)r.jam=Math.max(r.jam,VitokRules.mobileJam(a,q,b.video));
 if(r.jam>=.9999)return finish('Сигнал потерян','static',false)
}
function showReplay(r,angle=0){
 r.replayAngle=angle;r.elapsed=0;r.replayLook={yaw:0,pitch:0};
 r.replayAudio=false;r.secondaryFlash=false;r.blasts.length=0;flightOSD.reset();
 $('pauseGame').classList.add('hide');screen.classList.remove('cinematic');
 r.motion.play(r,0,angle)
}
function replayAction(id){
 const r=run;
 if(!r?.playback||r.frozen||r.cinema)return;
 if(id==='skip'||id==='again')G.DrinDron?.finishHit?.(r,drawScene,$('flight'));
 if(id==='again')return showReplay(r,1-(r.replayAngle||0));
 if(id==='skip')resolve()
}
function replayStep(r,dt){
 if(!r.playback){
  if(r.result.t>=.36)showReplay(r);
  return
 }
 const next=r.elapsed+dt;
 if(next>=r.clip.total&&(!flightOSD.hot()||next>=r.clip.total+1.08))return resolve();
 const echo=r.motion.play(r,next,r.replayAngle);
 if(!r.replayAudio&&r.playback.age>=0){
  r.replayAudio=true;audio.play(r.clip.blocked?'hit':'blast')
 }
 if(!r.secondaryFlash&&r.playback.age>=.175&&r.clip.nearby){
  r.secondaryFlash=true;for(const v of r.clip.nearby)burst(v,1.5)
 }
 if(echo)audio.play('blast')
}
function advanceClock(dt){
 const daylit=(nowMin>=540&&nowMin<1020)||night();
 nowMin+=dt*(daylit?2:4/3);if(nowMin>=1440){nowMin-=1440;F.setDay(F.getDay()+1)}
 checkSupport();
}
function simulate(dt){
 const r=run;
 if(!r||r.frozen)return;
 if(r.victory){if(r.victory.step(dt))finishCredits();return}
 if(r.passage){if(r.passage.step(dt))endPassage();return}
 if(r.cinema){
  const film=r.cinema;
  if(film.live){
   // Entry is real gameplay. Advance one road clock even in stereo,
   // without steering an FPV or counting a launch behind the overlay.
   advanceClock(dt);r.total+=dt;film.cam.hour=nowMin/60;
   r.assault.step(dt,film.cam,false);
   r.assaultAir.step(dt);DronShock.step(r,dt,audio);
   if(r.assault.failed)return failAssault('column');
   if(film.step(dt))endCinema();
   return
  }
  if(!film.smoke){
   const ended=film.step(dt);
   if(film.assault==='exit')r.assault.endingSignals(film.t,film.items,film.cam);
   if(ended)endCinema();
   return
  }
  // The battery fires before departure. Keep the world clock continuous
  // across the cut, starting road time only when the pickup starts rolling.
  const part=Math.min(dt,Math.max(0,film.duration-film.t));
  advanceClock(part);r.total+=part;film.cam.hour=nowMin/60;
  if(!film.step(part))return;
  endCinema();r.cam.hour=nowMin/60;
  r.cam.optic=night()&&inv.night?1:0;
  dt-=part;if(dt<=0)return
 }
 if(r.result){
   r.result.t+=dt;r.total+=dt;
   if(r.clip)replayStep(r,dt);
   else if(r.result.t>(r.result.kind==='success'?2.15:1.08))resolve();
   return
 }
 if(r.fallingBrass?.length)DronVolley.fallCases(r.fallingBrass,dt,audio);
 advanceClock(dt);r.t+=dt;r.total+=dt;r.lag-=dt;r.shot-=dt;DronShock.step(r,dt,audio);
 if(r.mode==='ride')tickTraffic(dt);
 r.cam.hour=nowMin/60;r.cam.optic=r.mode==='flight'?(r.pack.cam?2:night()?3:0):night()&&inv.night?1:0;
 if(r.mode==='ride')updateRide(dt);else stepFlight(dt);
 if(r.assault&&!r.result){
  if(r.assault.done)return cityTaken();
  if(r.assault.failed)return failAssault('column');
  if(r.bankFilmDue&&!r.incoming&&r.t>=0){
   r.bankFilmDue=false;
   const shot=G.AssaultCinema.transfer(p,world,fleet,audio,r,night());
   if(shot)return beginCinema(shot)
  }
 }
 if(!r.hunt&&Math.floor(r.total/8)!==Math.floor((r.total-dt)/8))save()
}
function paintGun(k){
 // Bake the original three-dimensional catalogue model once per departure.
 // Perspective converges on the centre of each eye. The end ring determines
 // both the bore axis and the exact tracer / flash origin for each variant.
 const key=['ak','shotgun','saiga','pkp'][k],img=create(1120,1120),g=img.getContext('2d'),extent=1.53;
 const stage=VitokStage.create({[key]:weaponData(key)},create);
 const {v:points,span}=stage.models[key],end=points.reduce((z,p)=>Math.max(z,p[2]),-Infinity);
 const tip=points.filter(v=>v[2]===end);
 const mid=i=>{const a=tip.map(p=>p[i]);return (Math.max(...a)+Math.min(...a))*.5};
 const ax=.119,ay=.158,cx=mid(0),cy=mid(1);
 const v=points.map(([x,y,z,r,g,b])=>{
  const depth=1/(1-.89*(end-z)/span);
  // The workshop looks from +Z. This camera sees the stock first, so
  // reverse width around the muzzle axis when reversing the depth.
  return [(ax-.87*(x-cx)/span)*depth,(-ay+.87*(y-cy)/span)*depth,depth*.196,r,g,b]
 });
 // The only triangles extending past the right edge in the middle of
 // the receiver belong to the handle. Preserve the material coordinates
 // and bake this small silhouette separately, behind the cover.
 const skin=stage.models[key].skin,part=[],uv=[],mag=[],magUV=[];
 // Split the box magazines and the assault belt box at whole triangles.
 // Keep the foregrip, trigger guard and receiver with the body.
 // PKP tin starts at -43 in art space. Leave the mount and links attached.
 const onMag=k===3?([x,y,z])=>y<=-.143&&z>-.25&&z<.048:
                   k===0?([x,y,z])=>y<-.054&&z>-.221&&z<.42&&(z<.338||y<-.47)&&(z<.13||y<-.14):
                   ([x,y,z])=>y<-.044&&z>-.243&&z<.29;

 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 for(let j=0;j<v.length;j+=3){
  const A=points[j],B=points[j+1],C=points[j+2];
  const front=Math.max(A[2],B[2],C[2]);
  const boxFace=k===2 && (
   // The wide upper sleeve shares a height with the slimmer handguard.
   ((front<.21||Math.min(A[2],B[2],C[2])<0)&&Math.max(Math.abs(A[0]),Math.abs(B[0]),Math.abs(C[0]))>.087)||
   (Math.min(A[1],B[1],C[1])<-.115&&front>-.22)
  );
  if((k===0||k===3||boxFace)&&onMag(A)&&onMag(B)&&onMag(C)){
   for(let n=j;n<j+3;n++){
    mag.push(v[n]);
    if(skin)magUV.push(skin.uv[2*n],skin.uv[2*n+1])
   }
   v[j+1]=v[j+2]=v[j];continue
  }
  if(Math.min(A[0],B[0],C[0])>-.102||Math.min(A[2],B[2],C[2])<-.44||Math.max(A[2],B[2],C[2])>-.25)continue;
  for(let n=j;n<j+3;n++){
   const q=v[n];
   x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,-q[1]);y1=Math.max(y1,-q[1]);
   part.push(q);
   if(skin)uv.push(skin.uv[2*n],skin.uv[2*n+1])
  }
  // Suppress that triangle without reindexing any of the surface UVs.
  v[j+1]=v[j+2]=v[j]
 }
 const light=[247,245,242];
 // The old tight crop clipped the stock during the lateral swing.
 const m=img.width/2;
 stage.draw(g,{center:[extent/2,-extent/2,0],span:extent/1.68,v,skin},m,m,img.width/1.68,0,0,0,light);
 let magazine;
 if(mag.length){
  const bounds=mag.reduce(([l,b,r,t],[x,y])=>[Math.min(x,l),Math.min(-y,b),Math.max(x,r),Math.max(-y,t)],[Infinity,Infinity,-Infinity,-Infinity]);
  const [l,b,r,t]=bounds,x=(l+r)/2,y=(b+t)/2;
  const span=Math.max(r-l,t-b)+.009,w=Math.ceil(span*img.width/extent);
  magazine={img:create(w,w),x,y,span};
  stage.draw(magazine.img.getContext('2d'),{center:[x,-y,0],span:span/1.68,v:mag,skin:skin&&{uv:magUV,wood:false}},
             w/2,w/2,w/1.68,0,0,0,light)
 }
 if(!part.length)return {img,ax,ay,extent,magazine};
 const w=64,scale=w*.84/615,x=(x0+x1)*.5,y=(y0+y1)*.5;
 const bolt={img:create(w,w),x,y,scale};
 const detail={center:[x,-y,0],span:scale,v:part,skin:skin&&{uv,wood:false}};
 stage.draw(bolt.img.getContext('2d'),detail,w/2,w/2,w/1.68,0,0,0,light);
 return {img,ax,ay,extent,magazine,bolt}
}
function smoke(items,q,age,k){
 for(let i=0;i<14;i++){
  const t=(age*1.6+i*.214)%3;
  if(t>age*1.6)continue;
  items.push({x:q.x+k*t*(.6+.39*Math.sin(i)),y:q.y+k*(1+t*2.6),z:q.z+k*t*.72*Math.cos(i),yaw:age+i,scale:k*(.86+t*.49)*(1-t*.23),plume:'smoke',alpha:.86*(1-t/3)})
 }
}
function drawScene(dt,expose){
 const r=run,a=r.cam,items=renderItems,fx=renderLights;
 // Keep the fire layout through all shots of the same assault, even
 // when the live window tracers are suppressed for the observation camera.
 a.assaultFires=!!r.assault&&!r.victory;
 a.assault=a.assaultFires&&(!r.cinema||r.cinema.live)&&!r.playback;
 items.length=fx.length=0;
 const add=(mesh,q,scale=1,hot=0)=>items.push({mesh,x:q.x,y:q.y,z:q.z,yaw:q.yaw||0,scale,hot});
 a.frameDT=dt;a.hiResReplay=!!r.playback;
 if(r.victory){
  renderer.draw(a,items,fx);drawHUD();return
 }
 // Skip the hidden 3D and optics passes until replay or debrief.
 if(r.mode==='flight'&&r.result&&!r.playback){drawHUD(expose);return}
 if(r.result?.pickupHit&&r.result.t>=pickupBlackAt){drawHUD(expose);return}
 if(r.passage){
  const shot=r.passage;
  a.time=r.total+shot.t;renderer.draw(a,shot.items,shot.lights);
  audio.update('passage',shot.pose.speed*3.6,0,0,null,r);drawHUD(expose);return
 }
 const objects=r.hunt?[]:s.objects;
 for(const o of objects){
  // The truck's destination may already have moved. The old tripod stays
  // on the recorded roof or ground pad only until this slot is restored.
  if(!o.active){
   if(!o.destroyedAt||r.cinema?.result?.hit===o&&r.cinema.t<r.cinema.impact||
      r.playback&&r.clip?.fixed&&r.clip.actorModel===o&&r.playback.age<.175)continue;
   const [x,z]=o.destroyedAt;
   if(Math.hypot(x-a.x,z-a.z)<(r.cinema?345:186)){
    const site={x,z,type:o.type};site.y=C.unitY(site,world);
    add(fleet.wreck,site)
   }
   continue
  }
  o.y=C.unitY(o,world);
  if(C.dist(o,a)<345)add(fleet.object(o.type),o,1,1)
 }
 a.time=r.playback?.t??r.total;
 a.replayRate=r.playback?.rate||1;
 if(r.cinema&&!r.cinema.live){
  const shot=r.cinema;
  if(!shot.assault)for(const q of r.traffic.cars)if((!shot.escort||q.kind!==8)&&C.dist(q,a)<340)fleet.draw(items,q,C.dist(q,a),r.total,fx,p);
  if(shot.result.hit&&shot.t<shot.impact)add(fleet.object(shot.result.hit.type),shot.point,1,1);
  items.push(...shot.items);fx.unshift(...shot.lights);if(!shot.smoke)a.time+=shot.t;a.wrecks=r.wrecks;
  renderer.draw(a,items,fx);audio.update('observer',0,0,0,null,{cam:a,air:{flyby:shot.plane}});drawHUD(expose);return
 }
 if(r.playback)r.motion.drawPlayback(items,r,fx,p);
 else for(let q of r.traffic.cars){
  const d=C.dist(q,a);if(d>(q.kind===8?460:295))continue;
  fleet.draw(items,q,d,r.total,fx,p)
 }
 if(!r.playback&&r.assault){
  const car=r.assault.pickup,d=C.dist(car,a);
  if(r.mode!=='ride'&&d<295)fleet.draw(items,car,d,r.total,fx,p);
  r.assault.draw(items,fx,fleet,a);r.assaultAir.draw(items,fx,a)
 }
 if(!r.playback)r.traffic.dust?.(items,a);
 for(let q of r.wrecks){
  if(q.pairedWith&&q.pairedWith===r.replayWreck&&r.playback){
   if(r.playback.age<.175)continue;
   q.birth=r.total-r.playback.age
  }
  if(q===r.replayWreck&&r.playback&&r.playback.age<(r.clip.drop?0:.175))continue;
  const age=r.total-q.birth;r.motion.wreckPose(q,age);
  if(C.dist(q,a)>186)continue;
  // A fixed hit contributes its replay-timed smoke here. The persistent
  // campaign site above owns its mesh, also after loading a save.
  if(q.kind==null){
   if(age<16&&!(r.playback&&q===r.replayWreck&&a.blast))smoke(items,q,age,1);
   continue
  }
  if(q.falling){fleet.draw(items,q,0,q.rotorTime);smoke(items,q,age,1);continue}
  for(const b of q.fragments||[])items.push({x:b.x,z:b.z,y:world.floor(b.x,b.z)+(b.rise||0),roll:-(b.tumble||0),yaw:Math.PI-b.yaw,mesh:fleet.remnant(b)});
  items.push({mesh:fleet.remnant(q),x:q.x,y:q.y,z:q.z,yaw:q.yaw||0,roll:q.roll||0,hot:age<8?1:0});
  if(q.debris)items.push({...q.debris,mesh:fleet.remnant(q.debris)});
  if(age<16&&!(r.playback&&q===r.replayWreck&&a.blast))smoke(items,q,age,1)
 }
 DronShock.select(r.counter||r.departure||r,fx);
 if(r.mode==='ride'){
  if(r.departure){items.push(...r.departure.items);fx.push(...r.departure.lights)}
  DronChassis.draw(items,r,r.pack.car?fleet.equippedBed():fleet.bed);
  DronPursuit.draw(items,r,fleet);
  if(r.shot>0)fx.push({x:a.x+1.6*Math.sin(a.yaw),z:a.z-1.6*Math.cos(a.yaw),y:a.y,power:r.shot*5})
 }
 for(let b of r.blasts){
  b.t+=dt;const v=b.t;
  if(v<.55)fx.push({x:b.x,y:b.y+1,z:b.z,power:Math.max(0,1-v*1.9),nvAge:v,reach:82*b.size,gain:.88});
  for(let i=0;i<14;i++){
   const k=b.size*(1-Math.exp(-v*2))*(3+i%6);
   add(i%4||v>.39?fleet.debris:fleet.spark,{x:b.x+Math.sin(i*17)*k,y:b.y+(i%6+3)*v*b.size-6*v*v,z:b.z+Math.cos(i*17)*k,yaw:i+v*6},Math.max(.16,.88-v*.51))
  }
 }
 if(r.blasts.length&&r.blasts[0].t>=1.6)r.blasts=r.blasts.filter(b=>b.t<1.6);
 if(!r.playback&&!r.result?.pickupHit)r.air.step(dt,r.assault?[]:objects,items,fx,a,r.assault?null:r.traffic.cars);
 else if(r.playback)r.air.replay?.(items,r.playback.age);
 a.wrecks=r.wrecks;renderer.draw(a,items,fx);
 if(!r.result?.pickupHit)audio.update(r.cinema?'observer':r.playback?'replay':r.mode,r.speed,r.incoming?Math.sin(r.incoming.a-a.yaw):0,r.threat,r.playback,r);
 drawHUD(expose)
}
// Keep the compass on the calibrated 640-unit stereo dial.
function rideInstruments(g,r,w,h){
 const unit=Math.min(w,h)/640;
 g.save();g.translate(w/2,h/2);g.scale(unit,unit);g.translate(-268,-320);
 RideCompass.draw(g,r,536,640,130,1,w/h);
 g.restore()
}
function drawHUD(expose){
 const r=run,a=r.cam,ride=r.mode==='ride',eyes=a.vr?2:1,sw=hud.clientWidth||innerWidth,sh=hud.clientHeight||innerHeight;
 // Keep HUD resolution stable when the 3D view changes quality.
 // Two samples per CSS pixel suffice for the fixed 2D layer on a phone.
 // Leave the original instrument overlay and stereo calibration untouched.
 const ratio=Math.min(devicePixelRatio||1,2400/sw,1280/sh,phone&&ride&&!a.vr&&!r.cinema?2:Infinity);
 const W=Math.round(sw*ratio),H=Math.round(sh*ratio);
 if(hud.width!==W||hud.height!==H){
  if(hud.width!==W)hud.width=W;if(hud.height!==H)hud.height=H;
 }
 if(r.victory)return r.victory.paint(ctx,W,H);
 r.hudTime=clock();
 const g=ctx,w=sw/eyes,h=sh,k=clamp(Math.min(h/495,w/815),.69,1.42);
 g.setTransform(1,0,0,1,0,0);
 // Sample the optical layer synchronously, after screen-space effects but
 // before the instruments. The encoder reads the same pixels as the display.
 const optical=(painted=false)=>{
  const grain=DronRender.sensorNoise(g,W,H,a,r.mode==='flight'&&!r.cinema);
  expose?.(painted||grain?hud:null)
 };
 if(r.mode==='flight'&&r.result&&!r.playback){
  signalLoss(g,W,H,eyes,r.result.t);
  expose?.(hud);return
 }
 if(r.result?.pickupHit){
  pickupImpact(g,W,H,r.result.t);
  expose?.(hud);return
 }
 if(r.passage){
  g.clearRect(0,0,W,H);
  if(r.passage.cover>0){g.fillStyle='rgba(0,0,0,'+r.passage.cover+')';g.fillRect(0,0,W,H)}
  return
 }
 if(r.cinema)return DronCinema.overlay(g,W,H,a,r.cinema,clock(),()=>optical(true));
 if(!ride){
  flightOSD.paint(r,input.sensor(),()=>{
   if(!r.playback&&r.jam>.02){
    g.fillStyle='rgba(20,25,33,'+r.jam*.88+')';g.fillRect(0,0,W,H);
    if(phone){
     // Animate a cached interference texture rather than submitting up to
     // 1,600 translucent rectangles per frame. Keep both eyes in phase.
     if(!screenLines){
      const texture=create(512,512),cg=texture.getContext('2d');
      let seed=6842;const roll=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      for(let j=0;j<1600;j++){
       const v=Math.floor(roll()*230);
       cg.fillStyle='rgba('+v+','+v+','+v+',.48)';
       cg.fillRect(roll()*547-35,roll()*512,4+roll()*213,1+roll()*1.7)
      }
      screenLines=texture
     }
     const start=(Math.floor(r.total*31)*83)%256;
     g.save();g.globalAlpha=Math.min(1,r.jam*1.35);
     for(let e=0;e<eyes;e++)g.drawImage(screenLines,0,start,512,256,e*W/eyes,0,W/eyes,H);
     g.restore()
    }else for(let j=0;j<800*r.jam;j++){
     let v=idx(230);g.fillStyle='rgba('+v+','+v+','+v+',.48)';
     const x=rnd(-35,W/eyes),y=Math.random()*H,d=rnd(4,W*.42/eyes),t=rnd(1,6);
     for(let e=0;e<eyes;e++)g.fillRect(e*W/eyes+x,y,d,t)
    }
   }
   if(r.counter?.flash){
    g.save();g.globalAlpha=r.counter.flash;
    g.fillStyle=a.optic===3?'#ffe9ff':a.optic===2?'#f7f6f1':'#fff0c8';
    g.fillRect(0,0,W,H);g.restore()
   }
   optical(!r.playback&&r.jam>.02||r.counter?.flash)
  });
  if(r.assault&&!r.playback&&r.t>=0)r.comms.draw(g,r,W,H);
  return
 }
 g.setTransform(W/sw,0,0,H/sh,0,0);g.clearRect(0,0,sw,sh);
 for(let e=0;e<eyes;e++){
  g.save();g.translate(w*e,0);g.beginPath();g.rect(0,0,w,h);g.clip();
  DronWind.draw(g,r,w,h,a.vr?e-.5:0);
  DronVolley.draw(g,r,w,h,k,a.vr?e-.5:0);
  if(r.flash>0&&r.result){g.fillStyle=(a.optic===3?'rgba(248,226,255,':a.optic===2?'rgba(255,255,255,':a.optic===1?'rgba(187,255,206,':'rgba(255,172,78,')+Math.max(0,.84-r.result.t*2.7)+')';g.fillRect(0,0,w,h)}
  g.restore()
 }
 optical(true);
 const ty=Math.max(h*.064,29);
 for(let e=0;e<eyes;e++){
  g.save();g.translate(w*e,0);g.beginPath();g.rect(0,0,w,h);g.clip();
  if(r.car?.blocked&&r.result){
   g.save();g.font='700 '+Math.round(20*k)+'px system-ui';g.textAlign='center';
   g.fillStyle='white';g.strokeStyle='#120f0c';g.lineWidth=3*k;
   g.strokeText(r.result.text,w*.5,h*.45,w*.72);g.fillText(r.result.text,w*.5,h*.45,w*.72);g.restore()
  }
  if(a.vr){rideInstruments(g,r,w,h);g.restore();continue}
  RideCompass.draw(g,r,w,h,ty,k);
  if(!r.result&&input.stick()?.mode==='joystick')input.paint(g,w,h);
  g.restore()
 }
 if(r.assault)r.comms.draw(g,r,W,H)
}
function recordFrame(layer){G.DrinDron?.frame(run,$('flight'),layer)}
function loopFrame(ms){
 if(!run||run.frozen)return;
 try{
  const dt=clamp((ms-stamp)/1000,0,.15);stamp=ms;
  if(!run.victory&&!run.cinema&&!run.passage&&!run.result){
   const flying=run.mode==='flight';
   input.step(dt,flying?run.look:run.cam,{view:inv.view,control:inv.control,cfg:inv,sensitivity:inv.sensitivity,flight:flying,countdown:flying&&run.t<0});
   if(!run||run.frozen)return;run.stick=input.stick();
   if(!flying)run.headRoll=run.cam.roll||0;
   if(inv.view&&run.t>0&&!run.reply){
    run.lookUp=(input.head()?.tilt||0)*(flying?1:-1)>.85?Math.min(1,run.lookUp+dt/.85):0;
    if(run.lookUp>=1){run.lookUp=0;pause(true);return}
   }
  }else if(!run.cinema&&run.playback){
   input.step(dt,run.replayLook,{view:inv.view,control:inv.control,cfg:inv,replay:true,sensitivity:inv.sensitivity});
   if(!run||run.frozen)return;
   flightOSD.look(run,dt,input.head())
  }
  if(!run||run.frozen)return;
  const n=Math.max(1,Math.ceil(dt*45));
  for(let i=0;i<n&&run&&!run.frozen;i++)simulate(dt/n);
  if(!run||run.frozen)return;
  drawScene(dt,recordFrame);
  if(run&&!run.frozen){cancelAnimationFrame(frameId);frameId=requestAnimationFrame(loopFrame)}
 }catch(err){
  console.error(err);frozen();panel('ДРОНСК',title('Игра приостановлена')+note(err.message)+row(btn('recover','На планшет')),()=>end('Выезд прерван'))
 }
}
function canOrder(screen='support'){return C.hasRadio(s)&&tab===screen&&run?.atYard&&run.frozen&&!run.hunt&&!run.cinema}
function pickSupport(key){
 if(!canOrder()||C.availableAt(s,key)||!C.supportLeft(s,key,absoluteMinutes()))return;
 supportKey=key;brief()
}
function askSupport(){
 if(!canOrder()||!aim||!supportKey)return;
 const air=supportKey==='avia';
 const warning=air?'Самолёт может быть потерян из-за активной ПВО противника.':
  'Артиллерия может быть потеряна из-за ответного огня противника.';
 run.supportView=map?.view?.();
 tab='confirmStrike';
 panel('ДРОНСК   /   ПОДДЕРЖКА',title(air?'Вызвать авиацию?':'Вызвать артиллерию?')+
  note(warning+(C.markedTarget(s,...aim)?'':' Без отметки высок риск промаха.'))+row(btn('cancelStrike','Отмена'),btn('confirmStrike','Подтвердить','hot')),cancelStrike)
}
function cancelStrike(){
 if(tab!=='confirmStrike'||!run?.frozen)return;
 tab='support';brief(run.supportView)
}
function confirmSupport(){
 if(!canOrder('confirmStrike')||!aim||!supportKey)return;
 const r=run,key=supportKey,order=C.support(s,inv,key,...aim,Math.random,absoluteMinutes());
 if(!order)return;
 const tally=r.supportLog??={hit:0,miss:0,loss:0};
 const target=order.marked&&order.subject&&disclosed(order.subject.type)?C.unitNames[order.subject.type]:'Объект';
 (tally.details??=[]).push({key,fail:!!order.fail,hit:!!order.hit,target});
 if(order.hit){siteLog(r.destroyedSites,order.hit);r.hits++;s.kills++;tally.hit++}
 else if(order.fail){
  tally.loss++;Mars.event?.(s,key,dispatchTime(),C.eta(C.availableAt(s,key)))
 }
 else tally.miss++;
 const shot=DronCinema.create(p,world,fleet,audio,{...r.cam,hour:nowMin/60},key,order,aim,night());
 if(order.fail&&key==='art')C.report(s,DronCinema.distress);
 beginCinema(shot)
}
function beginCinema(shot){
 G.DrinDron?.flush();
 const r=run;
 releaseFire();tab='cinema';screen.classList.add('cinematic');input.disable();close();G.DronMenu?.release();audio.start(!!inv.sound);
 $('shootGame').classList.add('hide');$('pauseGame').classList.add('hide');
 shot.prior={mode:r.mode,cam:r.cam};r.cinema=shot;r.mode='cinema';r.cam=shot.cam;
 supportKey='';aim=null;r.frozen=false;save();
 stamp=performance.now();cancelAnimationFrame(frameId);frameId=requestAnimationFrame(loopFrame)
}
function endCinema(){
 G.DrinDron?.flush();
 const r=run,shot=r.cinema;
 screen.classList.remove('cinematic');Object.assign(r,shot.prior);r.cinema=null;r.manualBreak=true;
 if(shot.assault){
  r.manualBreak=false;
  if(shot.assault==='exit')return cityTaken();
  if(shot.assault==='entry'){
   // An industrial gate or pipe may now be above the moving pickup.
   // Preserve the roof check from the usual launch preparation.
   const c=r.assault.pickup;
   if(world.roof(c.x,c.z)>c.y+2.55||world.pipeCover?.(c.x,c.y+2.55,c.z)){
    prepareLaunch();r.readyAt=3;r.cool=Infinity;return
   }
   return launch()
  }
  // Bank insert has its own timeline. Return the exact camera, FPV
  // battery, input mode and vehicle pose that preceded it.
  tab=r.mode;r.lookUp=0;
  $('pauseGame').classList.remove('hide');
  $('shootGame').classList.toggle('hide',r.mode!=='ride'||!!inv.trigger);
  input.enable(!!inv.view,inv.control);save();return
 }
 if(shot.smoke){
  r.manualBreak=false;r.cool=r.safeUntil=10;
  r.departure=DronResponse.screen(r,p.starts[r.yard],world,audio);
  $('pauseGame').classList.remove('hide');$('shootGame').classList.toggle('hide',!!inv.trigger);
  input.enable(!!inv.view,inv.control);r.lookUp=0;tab='ride';save();return
 }
 if(shot.escort){
  C.releaseHeli(s);r.escorted=true;r.manualBreak=false;
  $('pauseGame').classList.remove('hide');tab='yard';
  // This executes within simulate(), so keep the current animation loop.
  input.enable(!!inv.view,inv.control);r.lookUp=0;save();return
 }
 debrief('На позиции')
}
const actions={
 regroupTime:()=>{if(tab==='regroup'&&!run){close();F.open('time')}},
 credits,abortAssault:()=>{if(tab==='leave'&&run?.assault&&run.frozen)end('Штурм прерван')},
 useStick:()=>finishMotion(false),allowMotion:()=>input.ask().then(finishMotion),
 close,hunt,ranks,huntGear:()=>{close();F.open('master',null,true)},mars:()=>{close();F.open('mars')},radio:support,support,yard:backToYard,plan:()=>plan(),market:()=>{close();F.open('market')},atlas:()=>{close();choose(5)},reset:()=>{TabletPush.clear();F.resetPack();s=profile.run=C.fresh(p);C.sanitize(profile,inv);Mars.start(s,dispatchTime());route=null;satMode=false;save();restoreMotion(plan)},
 flyFree:()=>depart(true),depart:()=>depart(false),launch,leave,cancelLeave,return:()=>drive(1),resume,recover:()=>end('Выезд прерван'),
 skip:askSkip,cancelSkip:leave,confirmSkip,
 screenMode:()=>{if(tab==='pause'&&run?.frozen)return G.DronScreen?.toggle()},
 focusMap:toggleMap,
 sat:()=>{if(!s.open.includes('sat'))return;satMode=!satMode;brief()},
 minus:()=>map.zoom(1/1.6),plus:()=>map.zoom(1.6),center:()=>map.center(),
 art:()=>pickSupport('art'),avia:()=>pickSupport('avia'),strike:askSupport,cancelStrike,confirmStrike:confirmSupport
};
body.onclick=e=>{
 if(dlg.classList.contains('stereo')){dismiss();return}
 const b=e.target?.closest?.('button[data-cmd]');
 if(!b||b.disabled||(tab==='defeat'&&b.dataset.cmd!=='reset'))return;
 actions[b.dataset.cmd]?.()
};
$('dismiss').onclick=dismiss;dlg.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
// A native dismissal on mobile must never leave a frozen scene with no UI.
function recoverMenu(){
 if(dlg.open||!run?.frozen||document.hidden||run.cinema||run.passage||run.victory)return;
 if(run.atYard)return backToYard();
 if(run.result){run.manualBreak=true;return debrief(run.heading||run.result.text)}
 // A system dismissal while switching apps must not resume a moving vehicle.
 plan('pause')
}
dlg.addEventListener('close',recoverMenu);
$('goOps').onclick=()=>plan();$('goHunt').onclick=hunt;$('ranks').onclick=ranks;
$('pauseGame').onclick=pause;
const fireButton=$('shootGame');
let pressed=null;
function releaseFire(e){
 if(e?.pointerId!=null&&e.pointerId!==pressed)return;
 pressed=null;fireButton.classList.remove('pressed')
}
fireButton.onpointerdown=e=>{
 if(e.button!==0||pressed!==null||run?.mode!=='ride'||run.frozen||run.passage||run.result||run.cam.vr||inv.trigger)return;
 e.preventDefault();pressed=e.pointerId;
 try{fireButton.setPointerCapture(pressed)}catch{}
 fireButton.classList.add('pressed');fire()
};
fireButton.onpointerup=fireButton.onpointercancel=fireButton.onlostpointercapture=releaseFire;
fireButton.oncontextmenu=e=>e.preventDefault();
fireButton.onclick=e=>{
 // Only keyboard, assistive click or a browser without pointer events.
 if(!e?.detail||!G.PointerEvent)fire()
};
G.addEventListener('blur',releaseFire);
function hide(){if(run?.victory||run?.cinema||run?.passage){frozen();return}if(dlg.classList.contains('stereo')&&dlg.open)dismiss();if(run&&!run.frozen&&!run.result)pause();save()}
function onReturn(){
 if((run?.victory||run?.cinema||run?.passage)&&run.frozen&&!document.hidden){audio.start(!!inv.sound);run.frozen=false;stamp=performance.now();frameId=requestAnimationFrame(loopFrame);return}
 if(run?.frozen&&!dlg.open)return recoverMenu();
 if(!s||Date.now()/1000-s.left<86400)return;
 const protect=run&&!run.hunt;
 offline(Date.now()/1000,Math.random,protect?run.cam:null,protect?p.starts[run.yard]:null,
  protect&&run.mode==='ride'?o=>!!(CityTrips.occupancy(p,[{...o,active:true}])&run.route.sites):null);save();
 if(map&&dlg.open&&!run?.hunt)brief();
 if($('window').open&&F.panel().app==='mars'&&Mars.current()?.group<=1)Mars.open('refresh')
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();else onReturn()});
G.addEventListener('dronskresume',onReturn);G.addEventListener('pageshow',onReturn);
G.addEventListener('dronskpause',hide);G.addEventListener('pagehide',hide);
function screenChanged(lost){
 if(tab==='pause'&&dlg.open&&map)brief();
 else if(lost&&run&&!run.frozen&&!run.clip&&!run.result)pause()
}
G.DronGame={district:C.district,screenChanged,askMotion,useStick,motionPending,huntPack,huntOwns,configureHunt,hunt,mars:()=>s.mars.messages,marsBrief:()=>Mars.briefing(s),ackBrief(){s.mars.ack=s.mars.revision;save()},marsCount:()=>Mars.count(s.mars.messages),readMars,clockValue:()=>previewTime??nowMin,persist,active:()=>!!run||loading,menuMap:()=>map,clearMap:()=>clearMap,tab:()=>tab,checkSupport,lastVideo:()=>s.lastVideo,rationUsed(){s.usedRations=(s.usedRations||0)+1},intel:(coords,messageId)=>plan('intel',coords,messageId),owned(){load();return profile.run?.open||[]},buy(k,v){
 load();const before=inv.credit;
 if(run||loading||!C.buy(profile,inv,k,v))return false;
 // Buying equips new parts. Preserve any other deliberate hunt selections.
 for(const [key] of Array.isArray(k)?k:[[k]])if(droneKeys.includes(key))profile.huntGear[key]=inv[key];
 TabletPush.payment(inv.credit-before,inv.credit);persist();
 if(s.lost){F.leave();F.enter();finalPanel()}
 return true
},back,save}
F.syncVideoAccess();Mars.sync();
if(s.lost)finalPanel();else restoreMotion();
})(globalThis);
