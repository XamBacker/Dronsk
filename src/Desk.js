(function(G){
'use strict';
const ui=$('window'),pane=$('pane'),bar=$('winBar'),icon=drawIcon,storeName=GAME?'dron.city.v1.pack':'vitok.tablet.demo.06';
const apps={mars:'МАРС',video:'Drin Dron',market:'ДронМаркет',maps:'DroneMaps',master:'ДронМастер',settings:'Настройки'};
const more={bank:'FPV Банк',shelf:'Разделы',time:'Игровое время'};
const defaults={credit:GAME?2400:50000,drone:GAME?5:4,kit:2,ration:1,frame:0,cell:0,video:0,cam:0,load:0,car:0,bag:0,night:0,radio:0,weapon:0,view:0,control:1,gainX:100,gainY:100,flipX:0,flipY:0,trigger:0,stab:1,sound:1,sensitivity:60};
let state={...defaults};
try{
 const keep=JSON.parse(localStorage.getItem(storeName));
 if(keep){
  for(const k in defaults)if(Number.isInteger(keep[k])&&keep[k]>=0)state[k]=keep[k];

 }
}catch{}
if(state.control>2)state.control=defaults.control;
if(state.trigger>1)state.trigger=defaults.trigger;
for(const k of ['gainX','gainY'])state[k]=Math.max(30,Math.min(200,10*Math.round(state[k]/10)));
for(const k of ['flipX','flipY'])state[k]=Number(!!state[k]);
if(state.view>1)state.view=0;
const settingsKeys=['view','control','gainX','gainY','flipX','flipY','trigger','stab','sound','sensitivity'];
const products=[['drone','Дроны'],['kit','Аптечки'],['ration','Пайки']];
const guns=[['ak','АК','Тактический · чёрный полимер'],['shotgun','МР-153','Орех · дозарядка между атаками'],['saiga','Сайга','12 калибр · чёрный пластик']];
const number=v=>v.toLocaleString('ru-RU').replace(/^(\d)(\d{3})$/,'$1 $2');
const money=number,points=number;
const btn=(a,t,cls='',disabled=false)=>'<button data-go="'+a+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+t+'</button>';
let huntOnly=false;
let last=0,timer=0,toastTimer,day=1,oldTime=-1,cart=[],app='',page=0,draft={},dragTime=false;
// The operation owns DroneLink. Neither the video transmitter nor
// equipment unlocked in free hunt grants access to the feed.
function canWatch(){
 return !!G.DrinDron&&(GAME?!!G.DronGame?.owned?.()?.includes('sat'):demo.run.open.includes('sat'))
}
function syncVideoAccess(){
 const button=$('dock').querySelector?.('[data-app="video"]');
 if(!button)return;
 const off=!canWatch();
 button.disabled=off;
 button.setAttribute?.('aria-disabled',String(off));
 button.setAttribute?.('aria-label',off?'Drin Dron. Нужен DroneLink':'Drin Dron');
 if(off&&app==='video')close()
}
function refresh(){
 syncVideoAccess();
 G.Mars?.sync();
 $('creditHome').textContent=money(state.credit);
 $('fpvBank').setAttribute('aria-label','FPV Банк · '+money(state.credit));
 $('supplies').innerHTML=products.map(([k,label])=>'<span class="statUnit">'+icon(k,'c-'+k)+'<em>'+state[k]+'</em><span>'+label+'</span></span>').join('');
 $('stock').setAttribute('aria-label','Открыть ДронМаркет. '+products.map(([k,l])=>l+' '+state[k]).join(', '))
}
function save(){
 try{localStorage.setItem(storeName,JSON.stringify(GAME?state:{...state,demoOpen:demo.run.open}))}catch{}
 refresh()
}
function toast(text){const node=$('toast');clearTimeout(toastTimer);node.textContent=text;node.classList.add('present');toastTimer=setTimeout(()=>node.classList.remove('present'),2350)}
function showTime(){
 let minutes=Math.floor(nowMin),h=minutes/60;
 if(minutes===oldTime)return;
 oldTime=minutes;
 if(GAME)G.DronGame?.menuMap?.()?.refreshTime?.();
 let label=[Math.floor(h),minutes%60].map(n=>String(n).padStart(2,'0')).join(':'),phase=h<5||h>=21?['Ночь','moon']:h<9?['Утро','dusk']:h<17?['День','sun']:['Вечер','dusk'];
 $('hr').textContent=$('mainTime').textContent=label;$('hour').value=minutes;
 $('smallSun').innerHTML=icon(phase[1]);$('skyPhase').textContent=phase[0];
 $('gameDay').textContent='Сутки '+day;
 $('faceTime').setAttribute('aria-label',label+', '+phase[0]+'. Игровое время');
 Horizon.colorize($('skyline'),nowMin/60);
 if(app==='time'&&$('demoTime')){
  $('demoTime').textContent=label;
  if(!dragTime&&$('demoHour'))$('demoHour').value=minutes;
  $('demoPhase').textContent=phase[0]+' · день '+day
 }
}
// 3 minutes for dawn and dusk, 4 for daylight and night.
let frameId;
function skyHour(t){
 if(mode!==4||document.hidden||GAME&&G.DronGame?.active())return nowMin/60;
 const quiet=nowMin<300||nowMin>=1260||nowMin>=540&&nowMin<1020;
 const sub=dragTime?0:Math.max(0,Math.min(.8,(t-last)*.001))*(loop?15:1)*(quiet?2:4/3);
 return ((nowMin+sub)%1440)/60
}
function lights(t){
 if(mode!==4||document.hidden||GAME&&G.DronGame?.active())return;
 if(!state.view)Horizon.move($('skyline'),skyHour(t));
 frameId=requestAnimationFrame(lights)
}
function clock(reset=false){
 if(reset)cancelAnimationFrame(frameId);
 clearTimeout(timer);
 if(mode!==4||document.hidden||GAME&&G.DronGame?.active())return;
 const t=performance.now(),dt=reset?0:Math.min(1.7,(t-last)*.001);last=t;
 const quiet=nowMin<300||nowMin>=1260||nowMin>=540&&nowMin<1020;
 if(!dragTime)nowMin+=dt*(loop?15:1)*(quiet?2:4/3);
 if(nowMin>=1440){day++;nowMin%=1440}
 if(GAME)G.DronGame?.checkSupport?.();
 showTime();
 if(reset)frameId=requestAnimationFrame(lights);
 timer=setTimeout(()=>clock(),loop?160:540)
}
function leave(){G.TabletPush?.clear();cancelAnimationFrame(frameId);clearTimeout(timer);if(ui.open)close();$('toast').classList.remove('present')}
function close(){
 if(app==='video')G.DrinDron?.close();
 const backToHunt=huntOnly;huntOnly=false;
 if(ui.open)ui.close();
 app='';dragTime=false;pane.replaceChildren();bar.replaceChildren();G.DronMenu?.sync?.();G.TabletPush?.sync();
 if(backToHunt)G.DronGame.hunt()
}
function launch(i,id){close();choose(i);if(id){pick.value=id;restart()}}
function windowFor(key,messageId,hunting=false){
 if(app==='video')G.DrinDron?.close();
 huntOnly=!!(GAME&&key==='master'&&hunting);
 if((key==='video'&&!canWatch())||(GAME&&key==='shelf'))return;
 if(GAME&&key==='maps'){G.DronGame.intel();return}
 if(key==='maps'){launch(5);return}
 if(!GAME&&(key==='market'||key==='master'||key==='settings'))Campaign.sanitize(demo,state);
 app=key;ui.dataset.app=key;
 $('windowTitle').textContent=key==='mars'?'Банан':huntOnly?'ДронМастер · Охота':apps[key]||more[key];
 const profile=key==='mars'&&G.avatar44?.('banana');
 $('appBadge').innerHTML=profile?'<img class="msProfile" src="'+profile+'" alt="Банан" draggable="false">':apps[key]?appImage(key):icon(key==='bank'?'bank':key==='time'?'time':'apps');
 $('topCredits').innerHTML=key==='market'?points(state.credit):'';
 $('topCredits').classList.toggle('hide',key!=='market');
 bar.innerHTML='';pane.innerHTML='';pane.scrollTop=0;
 if(key==='shelf'){
  pane.innerHTML='<div class="shelfGrid">'+[[2,'box','3D-модели'],[5,'map',GAME?'DroneMaps':'Планировки'],[1,'sky','Небо'],[0,'play','Перехват'],...(GAME?[]:[[3,'pin','Карта поддержки']]),['time','time','Время суток']].map(([n,k,t])=>btn('page-'+n,icon(k)+t)).join('')+'</div>'
 }else if(key==='mars'){G.Mars.open('open',messageId)}
 else if(key==='market'){market()}
 else if(key==='video')G.DrinDron.open(pane);
 else if(key==='master'){draft=huntOnly?G.DronGame.huntPack():{...state};page=0;master()}
 else if(key==='settings'){draft={...state};prefs=0;settings()}
 else if(key==='time')timePanel();
 else if(key==='bank')bankPanel();
 if(!ui.open)ui.showModal();G.DronMenu?.sync?.();G.TabletPush?.sync()
}
// The workshop has its own demo wallet. The standalone game always uses the
// operation ledger, separately from the free-hunt best equipment.
const demo={run:{open:[]},unlocked:{},hangar:[]};
if(!GAME){
 try{const kept=JSON.parse(localStorage.getItem(storeName));if(Array.isArray(kept?.demoOpen))demo.run.open=kept.demoOpen}catch{}
}
// A boxed SKU unlocks the selected variant once. Its contents are not consumed per flight.
const boxedModules=new Set(['frame','cell','cam','load']);
const catalog=[
 ['drone',1,'Дрон FPV','Вылет на выбранной раме','Запасы'],
 ['kit',1,'Аптечка','На одно ранение','Запасы'],
 ['ration',1,'Паёк','Dronster и FPVeakers','Запасы'],
 ['bag',1,'Рюкзак MOLLE','Ещё 2 места для дронов','Снаряжение'],
 ['frame',1,'Скоростная рама','62–72 км/ч','Дрон'],
 ['cell',1,'Аккумулятор 75','75 секунд полёта','Дрон'],
 ['cell',2,'Аккумулятор 90','90 секунд полёта','Дрон'],
 ['cam',1,'Тепловизор','Камера для дрона','Дрон'],
 ['video',1,'Передатчик М','Усиленный сигнал','Дрон'],
 ['video',2,'Передатчик L','Большая дальность','Дрон'],
 ['load',1,'Кумулятивный','Боеприпас для дрона','Дрон'],
 ['load',2,'Тандемный','Боеприпас для дрона','Дрон'],
 ['night',1,'ПНВ','Для ночных поездок','Пикап'],
 ['car',1,'Автомобильная РЭБ','Модуль на крышу пикапа','Пикап'],
 ['weapon',1,'МР-153','Орех · полуавтомат','Пикап'],
 ['weapon',2,'Сайга','Чёрный полимер · 12 калибр','Пикап'],
 ['sat',1,'DroneLink','Спутниковая карта, Drin Dron, компас и связь с командиром','Карты'],
 ['radio',1,'Рация Р-5','Для вызова поддержки','Пикап']
].map(([key,v,name,desc,section])=>{
 const boxed=boxedModules.has(key);
 return {key,v,name,desc,section:boxed?'Модули дрона':products.some(([k])=>k===key)?'Запасы':'Снаряжение',boxed,once:!products.some(([k])=>k===key)};
});
const gear=catalog.filter(p=>p.once&&p.key!=='sat');
const owned=()=>GAME?G.DronGame.owned():demo.run.open;
const available=(k,v)=>huntOnly?G.DronGame.huntOwns(k,v):!v||(k==='radio'?Campaign.hasRadio({open:owned()}):owned().includes(Campaign.tag(k,v)));
const bagIndex=catalog.findIndex(p=>p.key==='bag'),droneIndex=catalog.findIndex(p=>p.key==='drone');
const hasBag=()=>state.bag||cart[bagIndex];
const countLeft=p=>p.once?Number(!available(p.key,p.v)):Math.max(0,Campaign.capacity(p.key,{bag:hasBag()})-state[p.key]);
const priceOf=p=>Campaign.prices[p.key][p.v];
// The thumbnails are local, rendered once. The mesh previews are static
// snapshots; no animation frame or 3D scene is active inside the catalogue.
const stills={};
function thumbnail(p){
 const sku=p.key+'/'+p.v;
 if(G.TabletArt?.pack?.[sku]){
  return '<canvas width="496" height="320" data-photo="'+sku+'" aria-hidden="true"></canvas>'
 }
 const k=p.key,l=p.v,id=k+l;
 const model=k==='load'?'item'+l:k==='weapon'?guns[l][0]:k==='car'?'aerial':'';
 if(model)return '<canvas width="336" height="186" data-model="'+model+'" aria-hidden="true"></canvas>';
 const box=(x,y,w,h,r,c)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>';
 const poly=(d,c)=>'<path d="'+d+'" fill="'+c+'"/>';
 const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
 const line=(d,c,w)=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 const group=(t,s)=>'<g transform="'+t+'">'+s+'</g>';
 const metal='#2d3138',edge='#656875',silver='#c5ccd0',coal='#15171f',strap='#424933',weave='#85815e';
 const sheen='url(#'+id+'sheen)',lens='url(#'+id+'lens)';
 const glass=(x,y,r)=>dot(x,y,r,metal)+dot(x,y,r-.9,edge)+dot(x,y,r-2,coal)+dot(x,y,r-4,lens)+dot(x-r*.29,y-r*.35,r*.15,'#afe0ff')+dot(x+r*.34,y+r*.24,.9,'#b592f3');
 const label=(x,y,w,txt,c)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="'+c+'" font-size="'+w+'" font-family="Arial,sans-serif" font-weight="800">'+txt+'</text>';
 let art='';
 if(k==='drone'||k==='frame'){
  const fast=k==='frame';
  art=group('translate(100 56) rotate(-13) scale(.87 .61)',
   line('M-54-43 54 43 M54-43-54 43',coal,13)+line('M-54-43 54 43 M54-43-54 43',metal,9)+
   repeat(4,i=>group('translate('+(i%2?54:-54)+' '+(i<2?-43:43)+')',
    dot(0,0,12,coal)+dot(0,-3,11,fast?'#c96336':edge)+dot(0,-4,9,coal)+
    (fast?repeat(6,j=>group('rotate('+60*j+')',line('M0-3V-8','#c96336',1.8))):repeat(3,j=>group('rotate('+(i*37+j*120)+')',poly('M-1 0Q-8-26-1-36Q6-34 5-27L2 0Z','#3c4248'))))+
    dot(0,-4,3,silver)))+
   box(-16,-42,32,89,6,coal)+box(-14,-44,28,82,5,edge)+box(-12,-44,24,80,3,metal)+
   (fast?repeat(5,i=>box(-8,-33+i*14,16,6,2,coal)):
     line('M-5-25Q-24-63 2-61L16-44','#b43c28',4)+box(-17,-31,34,52,5,coal)+box(-16,-33,32,51,4,'#485662')+
     box(-19,-24,38,10,2,metal)+box(-19,0,38,10,2,metal)+glass(0,39,11)))
 }else if(k==='kit'){
  art=group('rotate(-10 100 59)',line('M74 32V16H126V32',metal,7)+box(42,27,118,71,13,'#6a2330')+box(40,22,118,71,13,'#bf3842')+
    box(42,26,114,64,11,'#aa2930')+box(46,27,106,58,8,'#ca3b42')+repeat(2,i=>box(50+82*i,23,14,69,2,'#802931'))+
    box(81,50,36,12,2,'#fff9f3')+box(93,38,12,36,2,'#fff9f3')+line('M72 30H119','#eb6765',2))
 }else if(k==='ration'){
  art=group('rotate(11 130 58)',box(105,12,44,86,8,metal)+box(105,19,44,72,5,'#3f5055')+box(107,11,40,4,2,silver)+box(107,94,40,4,2,silver)+
   poly('M130 30 113 58 125 58 121 77 140 48 129 48Z','#f4e857')+box(105,14,44,80,7,sheen))+
   group('rotate(-25 73 57)',box(49,16,44,82,2,'#57332e')+box(49,21,44,71,2,'#8b4e34')+
   box(49,21,44,9,0,'#e69638')+box(49,84,44,8,0,'#e69638')+group('translate(74 56) rotate(-90)',label(0,2,14,'КАКАО','#ffecc7'))+box(49,16,44,82,1,sheen))
 }else if(k==='bag'){
  art=group('rotate(-8 100 56)',line('M83 19V9H115V19',strap,6)+box(47,45,103,50,8,strap)+box(56,15,85,87,13,'#484632')+
   box(57,12,80,87,14,'#777654')+box(62,18,70,31,9,weave)+box(84,23,26,13,2,strap)+box(62,50,70,45,7,'#4e4e38')+box(62,49,70,43,7,'#766e4a')+
   repeat(4,j=>box(65,49+j*11,64,6,1,'#545336')+repeat(5,i=>box(66+i*13,48+j*11,10,6,1,weave)))+
   repeat(2,i=>box(55+i*77,38,8,38,2,strap)+box(53+i*77,44,12,10,2,metal)))
 }else if(k==='cell'){
  const tint=l===1?'#236778':'#735898',w=72+l*9;
  art=group('rotate(-13 95 59)',line('M53 51Q24 15 71 13L123 20','#b13d39',5)+line('M56 59Q14 22 65 21L123 26',metal,4)+
   box(113,15,20,16,3,'#da9130')+box(129,16,8,14,1,'#f8b13f')+box(49,35,w,57,7,coal)+box(48,31,w,56,6,metal)+box(55,32,w-15,54,4,tint)+
   repeat(2,i=>box(53+i*(w-17),31,9,56,2,coal))+box(62,38,w-26,42,3,'#21232a')+label(48+w/2,64,21,l===1?'75':'90','white')+label(48+w/2,74,7,'СЕК',silver)+box(48,31,w,56,6,sheen))
 }else if(k==='night'||k==='cam'){
  art=group('rotate(-9 100 58)',k==='cam'?box(60,33,76,62,7,metal)+box(80,22,65,58,6,edge)+poly('M62 36 83 22H141L119 36Z','#575965')+
   repeat(6,i=>box(87+i*9,24,5,7,2,metal))+box(61,31,65,63,7,'#25272e')+glass(93,62,26)+dot(68,37,2,silver)+dot(118,87,2,silver):
   box(79,20,42,35,6,metal)+box(42,31,115,31,6,edge)+box(83,18,33,11,2,edge)+
   repeat(2,i=>{const x=69+62*i;return box(x-21,23,42,60,10,metal)+repeat(4,j=>box(x-22,29+6*j,44,4,2,'#41474c'))+glass(x,69,28)}))
 }else if(k==='video'){
  art=group('rotate(-8 92 64)',repeat(l,i=>group('translate('+(i?119:75)+' 32) rotate('+(i?21:-14)+')',box(-3,-22,6,39,3,coal)+box(-4,7,8,13,2,'#bd8338')+box(-14,-23,28,10,5,metal)))+
    box(51,46,99,51,6,coal)+box(50,41,98,51,5,metal)+repeat(9,i=>box(56+i*8,46,4,37,1,edge))+box(128,49,15,21,2,'#aba78d')+
    dot(135,79,3,l===1?'#9aeacb':'#9da4fd')+box(65,54,44,22,2,'#252830')+label(87,71,16,l===1?'М':'L','#eeebd6'))
 }else if(k==='radio'){
  // Rubber antenna, ribbed volume knob, side push-to-talk key and LCD.
  const led='#bfe58e',ink='#21322b';
  const display=box(3,8,44,17,2,coal)+box(5,9,40,14,1,'#93b76c')+box(5,9,40,11,1,led)+
   repeat(4,i=>box(7+i*2,14-i,1.3,1+i,0,ink))+line('M7 17H13M7 19H11',ink,1)+
   label(25,19,9,'Р–5',ink)+box(36,12,6,3,0,ink)+box(42,13,1,1,0,ink)+box(37,13,4,1,0,led);
  const keys=['A','▲','▼','B','1','2','3','*','4','5','6','#','7','8','9','0'];
  const keyboard=repeat(keys.length,j=>{
   const x=4+j%4*10.8,y=51+Math.floor(j/4)*8;
   return box(x,y,9.7,7.3,1.9,'#0b0e13')+box(x+.4,y+.2,9,5.9,1.5,j===0?'#d67939':j===3?'#763d3f':'#464d53')+
    line('M'+(x+2)+' '+(y+.6)+'h5',j===0?'#ffbf6b':'#75808a',.6)+label(x+4.9,y+5,4.7,keys[j],'#f4f4e9')
  });
  art=group('translate(98 45) rotate(-53) translate(-25 -14)',
   box(5,-72,6,59,3,coal)+box(6,-71,1.8,58,1,'#555a61')+
   poly('M5-29H11L14-6H2Z',metal)+box(1,-12,14,13,2,coal)+repeat(4,i=>box(2,-11+i*2.7,12,1,0,'#434951'))+
   box(21,-6,9,7,2,edge)+box(34,-14,14,16,2,coal)+box(35,-14,12,12,2,metal)+
   repeat(5,i=>box(35+i*2.6,-13,1.2,9,0,'#626974'))+
   poly('M43 0 52-2 57 1V78L53 82 44 85Z','#161820')+box(4,-2,49,85,5,metal)+
   box(-3,6,9,9,2,'#ac5330')+box(-4,19,9,28,2,coal)+repeat(7,i=>box(-3,21+i*3.5,4,1.5,.4,'#58616c'))+
   repeat(2,i=>box(-2,51+i*10,8,8,2,metal))+
   box(0,0,50,86,5,coal)+box(1,1,47,83,4,'#484e56')+box(2,2,45,81,3,metal)+
   box(4,3,8,3,1,'#89cd7f')+label(27,6.6,4.2,'Р А Д И О',silver)+display+
   repeat(6,i=>box(4,27+i*3.6,41,2.4,.9,'#080d14')+box(5,29+i*3.6,39,.7,.3,'#656c72'))+
   box(2,50,46,33,3,coal)+keyboard+box(1,1,47,83,4,sheen)+
   repeat(5,j=>box(49,22+j*11,3,7,1,'#444950')))
 }else if(k==='sat'){
  art=group('rotate(-8 100 56)',poly('M39 17 81 26 121 14 162 25V98L121 87 81 99 39 88Z','#769366')+poly('M39 17 81 26V99L39 88Z','#b5b28a')+
   poly('M121 14 162 25V98L121 87Z','#a3ac85')+line('M65 24Q52 42 91 54T143 91','#5e919e',10)+line('M42 70 86 41 126 60 158 39 M108 20 100 88','#f2d394',4)+
   poly('M114 57Q83 24 114 23Q145 24 114 57Z','#d63667')+dot(114,36,5,'#fff'))
 }
 return '<svg viewBox="0 0 200 112" aria-hidden="true"><defs><linearGradient id="'+id+'sheen"><stop stop-color="#fff" stop-opacity=".05"/><stop offset=".35" stop-color="#fff" stop-opacity=".21"/><stop offset="1" stop-opacity=".08"/></linearGradient><radialGradient id="'+id+'lens" cx=".35" cy=".35"><stop stop-color="#326691"/><stop offset=".7" stop-color="#173553"/><stop offset="1" stop-color="#11131b"/></radialGradient></defs>'+art+'</svg>'
}
// Each product is drawn once, without animation. The same image supplies both
// eyes in stereo. Keep image decoding off the startup path.
const tabletPictures=new Map();
function readPicture(key){
 if(!tabletPictures.has(key))tabletPictures.set(key,new Promise((resolve,reject)=>{
  const im=new Image();
  im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Invalid image '+key));
  im.src=G.TabletArt.pack[key]
 }));
 return tabletPictures.get(key)
}
function containPicture(ctx,img,x,y,w,h){
 const sc=Math.min(w/img.naturalWidth,h/img.naturalHeight);
 const width=img.naturalWidth*sc,height=img.naturalHeight*sc;
 ctx.drawImage(img,x+(w-width)/2,y+(h-height)/2,width,height)
}
function drawTabletArt(target){
 const id=target.dataset.photo;
 const keys=id==='ration/1'?['dronster-original','dronster-white','fpveakers']:[id];
 Promise.all(keys.map(readPicture)).then(images=>{
  const ctx=target.getContext('2d');
  ctx.imageSmoothingQuality='high';
  if(images.length===1){
   const im=images[0];
   containPicture(ctx,im,0,0,target.width,target.height);
   // VR tiles are almost square. Mark only the padding added by containPicture.
   if(im.naturalWidth===im.naturalHeight)target.dataset.squarePhoto='1';
  }
  else{
   // Leave the two can labels readable, with the chocolate bar in front.
   containPicture(ctx,images[0],49,0,253,253);
   containPicture(ctx,images[1],185,0,253,253);
   containPicture(ctx,images[2],81,155,334,192)
  }
 }).catch(()=>readPicture(id).then(im=>containPicture(target.getContext('2d'),im,0,0,target.width,target.height))).then(()=>{if(target.isConnected)G.DronMenu?.invalidate?.()})
}
function loadThumbnails(){
 for(const canvas of pane.querySelectorAll('canvas[data-photo]'))drawTabletArt(canvas);
 for(const target of pane.querySelectorAll('canvas[data-model]')){
  const id=target.dataset.model;
  if(!stills[id]){
   const img=create(target.width,target.height),g=img.getContext('2d');
   const model=VitokStage.create({[id]:weaponData(id)},create);
   const antenna=id==='aerial';
   model.draw(g,id,168,93,antenna?143:270,antenna?.88:1.55,antenna?.17:.09,antenna?0:.28,[263,261,261]);
   stills[id]=img
  }
  target.getContext('2d').drawImage(stills[id],0,0)
 }
}
let category=0,prefs=0;
const sections=[{label:'Запасы',items:[0,1,2]},{label:'Снаряжение',items:[8,9,12,13,14,15,17,3,16]},{label:'Модули дрона',items:[4,5,6,7,10,11]}];
let shopItems=[],shopIndex=0;
function market(){
 category=0;
 cart=catalog.map(()=>0);
 const list=catalog.map((p,i)=>
  '<article class="dmItem" data-sku="'+i+'" hidden><div class="packshot tone-'+p.key+'">'+thumbnail(p)+'</div>'+
  '<strong>'+p.name+'</strong><span class="dmDetails">'+p.desc+'</span>'+
  '<div class="dmPrice"><span>'+points(priceOf(p))+'</span><span class="availability"></span></div>'+
  '<div class="basketAction"></div></article>'
 ).join('');
 pane.innerHTML='<div class="dmSections" role="group" aria-label="Категории">'+sections.map((s,i)=>btn('group-'+i,'<svg class="dmCategoryIcon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+["M4 7h16v13H4z M3 4h18v3H3z M9 11h6 M12 11v5 M9.5 13.5h5","M5 19V9a7 7 0 0 1 14 0v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z M8 20v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6 M9 8h6 M3 12v5 M21 12v5","M9 10 5 6 M15 10l4-4 M9 14l-4 4 M15 14l4 4 M9 9h6v6H9z M8 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M22 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M8 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M22 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0"][i]+'"/></svg><span>'+s.label+'</span>')).join('')+'</div>'+
 '<label class="dmSearch"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>'+
 '<input type="search" aria-label="Поиск по товарам" id="searchMarket" placeholder="Искать в ДронМаркете" autocomplete="off"></label>'+
 '<div class="dmIndex" id="productCount"></div>'+
 '<button class="dmArrow" data-go="shopPrev" aria-label="Предыдущий товар">'+icon('next')+'</button>'+
 '<div class="catalogGrid dmSingle" aria-live="polite">'+list+'</div>'+
 '<button class="dmArrow" data-go="shopNext" aria-label="Следующий товар">'+icon('next')+'</button>'+
 '<p id="noProducts" hidden>Ничего не найдено</p>';
 bar.innerHTML='<div role="status" id="cartNote"></div>'+
 '<div class="dmBill"><span id="cartCount"></span><span id="cartTotal"></span></div>'+
 '<div class="dmCheckout"><button data-go="empty" aria-label="Очистить корзину" title="Очистить корзину">'+
 '<svg class="symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"/></svg></button>'+
 btn('buy','Заказать','dmOrder',true)+'</div>';
 loadThumbnails();updateOrder();filter('');
 const grid=pane.querySelector('.dmSingle');
 let drag;
 grid.onpointerdown=e=>{
  if(e.button!==0||e.target.closest('button'))return;
  drag={x:e.clientX,y:e.clientY,id:e.pointerId};
  grid.setPointerCapture?.(e.pointerId)
 };
 grid.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=drag.x-e.clientX,dy=drag.y-e.clientY;drag=null;
  if(Math.abs(dx)>28&&Math.abs(dx)>Math.abs(dy))showSku(Math.sign(dx))
 };
 grid.onpointercancel=()=>{drag=null};
 grid.onwheel=e=>{
  if(!e.deltaY||e.ctrlKey)return;
  e.preventDefault();scrollSku(e.deltaY)
 };
}
function filter(search){
 const term=search.trim().toLowerCase().replace(/ё/g,'е');
 shopItems=term?catalog.flatMap((p,i)=>[p.name,p.desc,p.section].join(' ').toLowerCase().replace(/ё/g,'е').includes(term)?[i]:[]):sections[category].items;
 sections.forEach((v,i)=>pane.querySelector('[data-go="group-'+i+'"]').setAttribute('aria-pressed',String(!term&&category===i)));
 shopIndex=0;showSku(0)
}
let shopTurn=0;
function scrollSku(d){
 const time=performance.now();
 if(time<shopTurn)return;
 shopTurn=time+220;
 showSku(Math.sign(d))
}
function showSku(step){
 if($('cartNote').dataset.receipt==='yes')updateOrder();
 const n=shopItems.length;
 shopIndex=n?(shopIndex+step+n)%n:0;
 const sku=shopItems[shopIndex];
 for(const row of pane.querySelectorAll('[data-sku]'))row.hidden=+row.dataset.sku!==sku;
 $('productCount').textContent=n?(shopIndex+1)+' / '+n:'';
 $('noProducts').hidden=!!n;
 for(const key of ['shopPrev','shopNext'])pane.querySelector('[data-go="'+key+'"]').disabled=n<2
}
function updateOrder(msg=''){
 let count=0,cost=0;
 for(const el of pane.querySelectorAll('[data-sku]')){
  const i=+el.dataset.sku,p=catalog[i],n=cart[i],left=countLeft(p);
  count+=n;cost+=n*priceOf(p);
  const flag=el.querySelector('.availability'),control=el.querySelector('.basketAction');
  const status=left?(p.boxed?'1 коробка':p.once?'1 шт.':state[p.key]+' / '+(state[p.key]+left)):(p.key==='radio'?'На руках':p.once?'Куплено':'Запас полон');
  el.classList.toggle('sold',!left);el.classList.toggle('chosen',!!n);
  flag.textContent=status;
  const action=!left?btn('sold',p.once?'Нет в наличии':'Запас полон','soldBtn',true):
   !n?btn('inc-'+i,icon('bag')+'В корзину','basketBtn'):
   p.once?btn('dec-'+i,p.boxed?'Убрать коробку':'<span>Убрать<br>из корзины</span>','basketBtn'):
   '<div class="counter"><button data-go="dec-'+i+'" aria-label="Убрать, '+p.name+'">'+icon('minus')+'</button>'+
   '<output aria-label="В корзине">'+n+'</output><button data-go="inc-'+i+'" aria-label="Добавить, '+p.name+'" '+(n>=left?'disabled':'')+'>'+icon('plus')+'</button></div>';
  if(control._markup!==action){control.innerHTML=action;control._markup=action}
 }
 const buy=bar.querySelector('[data-go="buy"]'),empty=bar.querySelector('[data-go="empty"]');
 buy.disabled=!cost||cost>state.credit;
 empty.hidden=!count;
 $('cartCount').textContent=count?'В корзине '+count:'Корзина пуста';
 $('cartTotal').innerHTML=count?points(cost):'';
 $('cartNote').dataset.receipt=msg?'yes':'no';
 $('cartNote').textContent=msg||(cost>state.credit?'Не хватает '+money(cost-state.credit):'');
 $('cartNote').classList.toggle('short',!msg&&cost>state.credit);
 bar.querySelector('.dmBill').hidden=!!msg||cost>state.credit||(!GAME&&!cost);
 if(!GAME&&!msg&&!cost)$('cartNote').innerHTML=btn('demoReset','Сбросить демо','plain');
 $('topCredits').innerHTML=points(state.credit)
}
function changeCount(i,d){
 const p=catalog[i];if(!p)return;
 cart[i]=Math.max(0,Math.min(countLeft(p),cart[i]+d));
 // Changing the backpack quantity immediately changes the available space.
 cart[droneIndex]=Math.min(cart[droneIndex],countLeft(catalog[droneIndex]));
 updateOrder()
}
function order(){
 const items=catalog.flatMap((p,i)=>cart[i]?[[p.key,p.v,cart[i]]]:[]);
 if(!items.length)return;
 const before=state.credit;
 const ok=GAME?G.DronGame.buy(items):Campaign.buy(demo,state,items);
 if(!ui.open)return;
 if(!ok){updateOrder('Заказ недоступен');return}
 if(!GAME){save();G.TabletPush?.payment(state.credit-before,state.credit)}
 cart.fill(0);updateOrder('Заказ получен')
}
const groups=[
 [['frame','Рама',['Обычная','Скоростная']],['cell','Батарея',['60 с','75 с','90 с']],['video','Передатчик',['Базовый','Усиленный','Дальний']],['cam','Камера',['День / ПНВ','Тепловизор']],['load','Боеприпас',['Осколочный','Кумулятивный','Тандемный']]],
 [['weapon','Оружие',['АК','МР-153','Сайга']],['night','ПНВ',['Выкл','Вкл']],['car','РЭБ',['Выкл','Вкл']],['bag','Рюкзак',['На 5','На 7']]]
];
const common=[['view','Экран',['Весь экран','VR']],['trigger','Стрельба',['Кнопка','Удержание']],['stab','Горизонт',['Свободный','Стабильный']],['sound','Звук',['Выкл','Вкл']]];
const manual=['Свайп','Джойстик','Гироскоп'];
function tabs(key,values,index){
 return '<div class="tabButtons">'+values.map((name,i)=>btn(key+'-'+i,name,index===i?'current':'')).join('')+'</div>'
}
function options([k,label,values]){
 return '<div class="optionLine"><strong>'+label+'</strong><div class="optionGroup">'+values.map((name,i)=>{
  const busy=k==='bag'&&state.drone>5&&i===0,locked=app==='master'&&!available(k,i);
  return '<button data-go="set-'+k+'-'+i+'" aria-pressed="'+(draft[k]===i)+'" '+(locked||busy?'disabled title="'+(busy?'В запасе больше пяти дронов':'закрыто · ДронМаркет')+'"':'')+'>'+(locked?icon('lock'):'')+
   ((k==='weapon'||k==='load')&&G.TabletArt?.pack?.[k+'/'+i]?'<img class="gearPhoto" alt="" draggable="false" src="'+G.TabletArt.pack[k+'/'+i]+'">':'')+name+'</button>'
 }).join('')+'</div></div>'
}
function master(){
 if(huntOnly){
  pane.innerHTML='<div class="huntCaption">Снаряжение для свободной охоты</div><div class="optionBoard">'+groups[0].map(options).join('')+'</div>';
  bar.innerHTML=btn('cancel','Отмена','plain')+btn('apply',icon('check')+'Сохранить','primary');
  return
 }
 const ready=available('radio',1);
 const radio='<div class="optionLine"><strong>Рация Р-5</strong><div class="optionGroup"><output class="radioStatus '+(ready?'ready':'unavailable')+'">'+
  (ready?icon('check')+'На связи':icon('lock')+'Утрачена')+'</output></div></div>';
 pane.innerHTML=tabs('tab',['Дрон','Пикап'],page)+'<div class="optionBoard">'+groups[page].map(options).join('')+(page?radio:'')+'</div>';
 bar.innerHTML=btn('market',icon('bag')+'ДронМаркет','soft')+btn('apply',icon('check')+'Сохранить','primary')
}
function settings(){
 const open=gear.filter(p=>available(p.key,p.v)).length;
 const mode=draft.view?'Пауза · взгляд вниз в пикапе, вверх в полёте. Удерживайте 0,85 с.':['Проведите пальцем по экрану.',draft.trigger?'Правый стик управляет курсом и высотой.':'Джойстик справа, кнопка «Огонь» слева.','Для калибровки нажмите «Центр».'][draft.control];
 const disabled=settingsKeys.some(k=>draft[k]!==state[k]);
 const tuning=(label,a,value,lo,hi)=>'<div class="optionLine"><strong>'+label+'</strong><div class="optionGroup">'+btn('less-'+a,'−','',value<=lo)+'<output>'+value+'%</output>'+btn('more-'+a,'+','',value>=hi)+(a==='S'?'':btn('flip-'+a,'Инверсия',draft['flip'+a]?'current':''))+'</div></div>';
 if(draft.view&&prefs===2)prefs=1;
 const general=()=>common.map(options).join('')+'<div class="deskLinks">'+btn('calibrate','Настроить VR','soft')+btn('equipment','ДронМастер','soft',disabled)+'</div>';
 const controls=()=> (draft.view?'':options(['control','Ввод',manual]))+'<div class="ctrlHint">'+mode+'</div>'+
 (draft.control===0&&!draft.view?tuning('Свайп','S',draft.sensitivity,10,100):'')+
 '<span class="ctrlHint">Геймпад · A или RT для выстрела, Start для паузы.</span>';
 const tuningPage=()=>tuning('Курс · X','X',draft.gainX,30,200)+tuning('Высота · Y','Y',draft.gainY,30,200)+btn('neutral','Сброс осей','plain');
 pane.innerHTML=tabs('prefs',draft.view?['Игра','Ввод']:['Игра','Ввод','Оси'],prefs)+'<div class="optionBoard" aria-label="Открыто '+open+' из '+gear.length+' улучшений">'+[general,controls,tuningPage][prefs]()+'</div>';
 bar.innerHTML=btn('settingsReset',icon('reset')+'По умолчанию','plain')+btn('apply','Сохранить','primary')
}
function setOption(k,v){
 if(!Number.isInteger(v))return;
 const limits=app==='master'?groups.flat():[...common,['control','Ввод',manual]];
 const values=limits.find(r=>r[0]===k)?.[2];
 if(!values||!values[v]||k==='control'&&draft.view)return;
 if(app==='master'&&(!available(k,v)||k==='bag'&&!v&&state.drone>5))return;
 draft[k]=v;
 if(app==='master')master();else settings()
}
function bankPanel(){
 const deposit=G.DronGame?.lastVideo?.();
 pane.innerHTML='<div class="wallet"><span>'+(G.avatar44?'<img class="bananaFace" src="'+G.avatar44('banana')+'" alt="">Банан · ':'')+'Баланс операции</span><strong>'+money(state.credit)+'</strong><span>'+(deposit?'Drin Dron · за видео  +'+money(deposit.amount):'Игровая валюта')+'</span></div>'+
  '<p class="note">Drin Dron переводит деньги за загруженные видео после выхода. Очки свободной охоты идут в рейтинг.</p>';
 bar.innerHTML=btn('cancel','Назад','plain')+btn('market',icon('bag')+'ДронМаркет','primary')
}
function timePanel(){
 pane.innerHTML='<div class="clockSelect"><output id="demoTime">'+$('mainTime').textContent+'</output><span id="demoPhase">'+$('skyPhase').textContent+' · день '+day+'</span></div>'+
 (GAME?'': '<input aria-label="Игровое время" type="range" id="demoHour" min="0" max="1439" value="'+Math.floor(nowMin)+'"><div class="tabs phases">'+['Ночь','Утро','День','Вечер'].map((s,i)=>btn('phase-'+i,s)).join('')+'</div>'+
 '<div class="timeRow"><span>Цикл суток</span>'+btn('speed',loop?'Ускоренный ×15':'Обычный ×1','soft')+'</div>')+(GAME?'<p class="note">Пропустить время можно за один паёк.</p>':'');
 bar.innerHTML='<span class="sumline">'+icon('ration')+' Пайки · '+state.ration+'</span>'+btn('wait','До утра · 1 паёк','primary',!state.ration)
}
function timeSet(n){nowMin=n;loop=false;$('loop').classList.remove('active');oldTime=-1;clock(true);if(app==='time'&&!GAME)$('window').querySelector('[data-go="speed"]').textContent='Обычный ×1'}
function action(val){
 const [a,k,t]=val.split('-');
 switch(a){
 case 'mars':if(app==='mars')G.Mars.open(k);break;
 case 'set':if(app==='master'||app==='settings')setOption(k,+t);break;
 case 'shopPrev':case 'shopNext':if(app==='market')showSku(a==='shopPrev'?-1:1);break;
 case 'group':if(app==='market'&&sections[k]){category=+k;$('searchMarket').value='';filter('');pane.scrollTop=0}break;
 case 'prefs':if(app==='settings'&&+k>=0&&+k<=2){prefs=+k;settings()}break;
 case 'page':if(GAME)return;if(k==='time')windowFor(k);else launch(+k);break;
 case 'calibrate':if(app==='settings')G.DronMenu?.calibrate();break;
 case 'less':case 'more':case 'flip':case 'neutral':
 if(app!=='settings'||draft.view)return;
 if(k==='S')draft.sensitivity=Math.max(10,Math.min(100,draft.sensitivity+(a==='more'?5:-5)));
 else if(a==='neutral')Object.assign(draft,{gainX:100,gainY:100,flipX:0,flipY:0});
 else if(k==='X'||k==='Y'){
  if(a==='flip')draft['flip'+k]=Number(!draft['flip'+k]);
  else draft['gain'+k]=Math.max(30,Math.min(200,draft['gain'+k]+(a==='more'?10:-10)))
 }
 settings();break;
 case 'equipment':if(app==='settings'){
   windowFor('master')
  }break;
 case 'market':windowFor('market');break;
 case 'demoReset':if(!GAME){demo.run.open=[];demo.hangar=[];demo.unlocked={};G.FieldDesk.resetPack();market();pane.scrollTop=0}break;
 case 'inc':case 'dec':changeCount(+k,a==='inc'?1:-1);break;
 case 'empty':cart.fill(0);updateOrder();break;
 case 'buy':order();break;
 case 'tab':if(!huntOnly&&app==='master'&&(+k===0||+k===1)){page=+k;master()}break;
 case 'gun':if(guns[k]&&available('weapon',+k)){draft.weapon=+k;master()}break;

 case 'cancel':close();break;
 case 'apply':
 if(app!=='master'&&app!=='settings')return;
 if(huntOnly){if(G.DronGame.configureHunt(draft))close();return}
 const keys=app==='master'?['frame','cell','video','cam','load','car','bag','night','weapon']:settingsKeys;
 if(app==='master'&&(keys.some(k=>!available(k,draft[k]))||(!draft.bag&&state.drone>5)))return;
 if(app==='master'&&GAME&&(!page||groups[0].some(([k])=>state[k]!==draft[k])))G.DronGame?.configureHunt?.(draft);
 const selected=draft,permission=app==='settings'&&G.DronGame?.askMotion?.(selected);
 const commit=allowed=>{
  if(draft!==selected||!app)return;
  const message=allowed?'Изменения сохранены':G.DronGame.useStick(selected);
  for(const key of keys)state[key]=selected[key];
  save();G.DronGame?.persist();close();toast(message)
 };
 if(permission)permission.then(commit);else commit(true);
 break;
 case 'settingsReset':for(let k of settingsKeys)draft[k]=defaults[k];settings();break;
 case 'phase':timeSet([90,389,780,1155][+k]);break;
 case 'speed':$('loop').onclick();timePanel();break;
 case 'wait':if(state.ration){if(nowMin>=300)day++;state.ration--;G.DronGame?.rationUsed?.();save();timeSet(300);G.DronGame?.save();close();toast('Наступило утро  ·  −1 паёк')}break;
 }
}

function mount(){
 if(GAME){$('shelf').style.visibility='hidden';$('gesture').style.display='none'}
 $('skyline').innerHTML=Horizon.scenery();
 for(const tag of $('fieldDesk').querySelectorAll('[data-ink]'))tag.innerHTML=icon(tag.dataset.ink);
 $('dock').innerHTML=Object.entries(apps).map(([k,label])=>{
  const off=k==='video'&&!canWatch();
  const badge=k==='video'?'<span class="locked" aria-hidden="true">'+icon('lock')+'</span>':
   k==='mars'?'<b id="marsCount" aria-live="polite" hidden></b>':'';
  return '<button class="shortcut" data-app="'+k+'"'+(off?' disabled aria-disabled="true"':'')+'>'+
   '<span class="iconFit">'+appImage(k)+badge+'</span><span>'+label+'</span>'+
   (k==='video'?'<small class="linkHint" aria-hidden="true">Нужен DroneLink</small>':'')+'</button>'
 }).join('');
 $('dock').onclick=e=>{const b=e.target.closest('button[data-app]');if(b&&!b.disabled)windowFor(b.dataset.app)};
 $('stock').onclick=()=>windowFor('market');
 $('fpvBank').onclick=()=>windowFor('bank');
 $('faceTime').onclick=()=>windowFor('time');
 $('shelf').onclick=$('gesture').onclick=()=>windowFor('shelf');
 $('closeWindow').onclick=close;
 ui.addEventListener('cancel',e=>{e.preventDefault();close()});
 ui.onclick=e=>{if(e.target===ui){const b=ui.getBoundingClientRect();if(e.clientX<b.left||e.clientY<b.top||e.clientX>b.right||e.clientY>b.bottom)close();return}
 const b=e.target.closest('[data-go]');if(b&&!b.disabled)action(b.dataset.go)};
 ui.oninput=e=>{
  const t=e.target,k=t.dataset.input;
  if(app==='market'&&t.id==='searchMarket'){filter(t.value);return}
  if(k&&(app==='master'||app==='settings'))setOption(k,t.type==='checkbox'?Number(t.checked):+t.value);
  if(t.id==='demoHour'){dragTime=true;timeSet(+t.value)}
 };
 ui.onchange=e=>{if(e.target.id==='demoHour')dragTime=false};
 const full=$('fullTablet'),root=document.documentElement;
 const expanded=()=>document.fullscreenElement||document.webkitFullscreenElement;
 const installed=!!G.navigator?.standalone||!!G.matchMedia?.('(display-mode: standalone)').matches;
 const apple=/iPhone|iPad|iPod/.test(G.navigator?.userAgent||'')||(G.navigator?.platform==='MacIntel'&&G.navigator?.maxTouchPoints>1);
 const mobile=apple||/Android|Mobile/.test(G.navigator?.userAgent||'')||G.navigator?.userAgentData?.mobile;
 const embedded=!!G.Android||installed||!!(mobile&&!expanded()&&G.matchMedia?.('(display-mode: fullscreen)').matches);
 // Only the bundled Wi-Fi launcher exposes a manifest at this path.
 const here=G.location;
 if(!G.Android&&here?.port==='8748'&&/^\/[A-Za-z0-9_-]{12}$/.test(here.pathname)){
  const link=document.createElement('link');
  link.rel='manifest';link.href=here.pathname+'.webmanifest';document.head.appendChild(link)
 }
 const canExpand=()=>!embedded&&!!(root?.requestFullscreen||root?.webkitRequestFullscreen)&&
  (document.fullscreenEnabled??document.webkitFullscreenEnabled??true);
 let wasFull=!!expanded(),manual=false,busy=false,resizeFrame=0;
 function fitScreen(){
  if(resizeFrame||G.Android)return;
  resizeFrame=G.requestAnimationFrame(()=>{
   resizeFrame=0;
   G.DronMenu?.fit?.();
   G.DronGame?.menuMap?.()?.resize?.()
  })
 }
 const refreshFullscreen=()=>{
  const active=!!expanded(),lost=wasFull&&!active;
  wasFull=active;
  full.innerHTML=icon(active?'shrink':'expand');
  full.setAttribute('aria-label',full.title=active?'Свернуть':'Во весь экран');
  if(lost)manual=true;
  G.DronGame?.screenChanged?.(lost);if(mobile&&G.visualViewport)fitScreen()
 };
 async function changeScreen(auto=false){
  if(busy||embedded)return;
  const active=expanded();
  if(auto&&(active||manual||!canExpand()))return;
  const fn=active?(document.exitFullscreen||document.webkitExitFullscreen):(root?.requestFullscreen||root?.webkitRequestFullscreen);
  if(fn&&(active||canExpand())){
   busy=true;
   try{
    if(!active&&fn===root.requestFullscreen)await root.requestFullscreen({navigationUI:'hide'});
    else await fn.call(active?document:root);
    manual=!!active;
    if(!!expanded()!==wasFull)refreshFullscreen();
    return
   }catch{if(auto)manual=true}finally{busy=false}
  }
  if(!auto)toast(apple?'На iPhone откройте «Поделиться» → «На экран Домой» → «Открыть как веб-приложение».':'Полноэкранный режим недоступен в этом браузере')
 }
 G.DronScreen={available:()=>!!expanded()||canExpand(),active:()=>!!expanded(),toggle:()=>changeScreen()};
 if(embedded)full.hidden=true;
 full.onclick=()=>{if(!G.DronGame?.active?.())return changeScreen()};
 // Mobile browsers need a direct user gesture. Respect an intentional exit,
 // including the system Back/Escape key, until the player opts back in.
 if(mobile&&!embedded){
  const firstTap=e=>{
   if(manual||busy||expanded()||e.isTrusted===false||!canExpand())return;
   const node=e.target;
   if(!node?.closest?.('#fieldDesk,#mission,#play,#dronStereo')||
      node.closest('#fullTablet,[data-cmd="screenMode"],input,select,textarea'))return;
   // Let a button receive its click before the viewport moves. A canvas
   // may suppress click while tracking a joystick, so also accept touchend.
   if(e.type==='touchend'&&(e.touches?.length||node.closest('button,a,label')))return;
   changeScreen(true)
  };
  document.addEventListener('touchend',firstTap,{capture:true,passive:true});
  document.addEventListener('click',firstTap,true)
 }
 if(mobile&&!G.Android){
  G.visualViewport?.addEventListener?.('resize',fitScreen);
  G.addEventListener('orientationchange',fitScreen)
 }
 document.addEventListener('fullscreenchange',refreshFullscreen);
 document.addEventListener('webkitfullscreenchange',refreshFullscreen);
 document.addEventListener('visibilitychange',()=>clock(true));
 window.addEventListener('resize',()=>{if(mode===4){oldTime=-1;clock(true)}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mode!==4&&!document.querySelector('dialog[open]')&&!document.querySelector('.maximized')&&!document.fullscreenElement)choose(4)},true);
 refresh()
}
function enter(){
 oldTime=-1;clock(true);G.TabletPush?.sync()
}
G.FieldDesk={canWatch,syncVideoAccess,money,skyHour,panel:()=>({app,page,huntOnly,draft,catalog,cart,priceOf,countLeft,available,category,sections,shopIndex,shopItems,scrollSku,groups,common,manual,prefs}),mount,enter,leave,clock,inventory:()=>state,save,open:windowFor,toast,refresh,resetPack(){const keep=Object.fromEntries(settingsKeys.map(k=>[k,state[k]]));Object.assign(state,defaults,keep);save()},getDay:()=>day,setDay:d=>{day=d}};
})(globalThis);
