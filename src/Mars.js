/* Local dispatches for a single operation. Only incoming messages count.
   A report and its acknowledgement are always displayed together. */
(function(G){
'use strict';
const pad=n=>String(n).padStart(2,'0');
function add(s,kind,trip,from,body,stamp,ref){
 const mail=s.mars, id=++mail.seq;
 mail.messages.push({id,kind,trip,from,body,stamp,read:kind==='report',ref:ref||0});
 return id
}
const disclosed=(mail,key)=>mail.revealed?.includes(key);
const siteNames={AA:'Установка ПВО',EW:'РЭБ ПВО','Radar-A':'Контрбатарейная РЛС','Radar-B':'Радар ПВО'};
const subjects=Object.keys(siteNames);
const knownType=(mail,type)=>type==='AA'||disclosed(mail,type);
function position(o){
 if(!o.active)return o.destroyedAt?.length===2&&o.destroyedAt.every(Number.isFinite)?o.destroyedAt.map(Math.round):null;
 if(!o.seen||![o.x,o.z].every(Number.isFinite))return null;
 const p=G.Campaign?.ring?.(o)||o;
 return [Math.round(p.x),Math.round(p.z)]
}
function siteLabel(s,o){
 if(o.type!=='EW')return siteName(s.mars,o.type);
 const peer=s.objects.find(q=>q.sector===o.sector&&q.type!=='EW');
 if(!knownType(s.mars,'EW'))return 'Неопознанный объект';
 if(!peer||peer.type==='AA')return siteNames.EW;
 if(!knownType(s.mars,peer.type))return 'Станция РЭБ';
 return peer.type==='Radar-A'?'РЭБ артрадара':'РЭБ радара ПВО'
}
const coordinates=pin=>'X '+pin[0]+' · Z '+pin[1];
function stage(s){
 if(s.won)return 'won';
 if(s.assaultReady)return 'assault';
 return (s.objects||[]).filter(o=>o.type==='AA'&&!o.active).length>=2?'search':'defence'
}
function targets(s){
 const rows=[],marks=[],bySector=new Map();
 const objects=s.objects||[];
 const phase=stage(s),final=phase==='won'||phase==='assault';
 if(final)rows.push(s.won?'✅ Дронск взят':'❗ Прикрыть штурм Дронска');
 // A contact may reveal a district. Never infer one from an unreported
 // object or from the destination of a replacement truck.
 for(const type of subjects){
  // After both launchers fall, show the remaining objectives even if the
  // player never lost a plane or battery. Leave their identity redacted.
  if(type==='EW'&&final)continue;
  if(!knownType(s.mars,type)&&!(phase!=='defence'&&type.startsWith('Radar-')))continue;
  const sites=objects.filter(o=>o.type===type);
  if(!sites.length&&type==='AA')sites.push({type,active:true},{type,active:true});
  sites.forEach((o,i)=>{
   const key=o.sector??i;
   if(!bySector.has(key))bySector.set(key,[]);
   bySector.get(key).push({o,type,pin:position(o)})
  })
 }
 for(const [key,sites] of [...bySector].sort(([a],[b])=>a-b)){
  sites.sort((a,b)=>Number(a.type==='EW')-Number(b.type==='EW'));
  const identified=sites.find(v=>v.pin&&v.o.group!=null);
  const known=identified?.o;
  const group=known?.active?known.group:known?.destroyedGroup??known?.group;
  const title=identified&&(G.Campaign?.district?.(group)||G.DronGame?.district?.(group));
  rows.push('Район '+(+key+1)+(title?' · '+title:''));
  for(const {o,pin} of sites){
   rows.push((o.active?'❗':'✅')+' '+siteLabel(s,o)+(pin?' · '+coordinates(pin):''));
   if(pin)marks.push(pin)
  }
 }
 if(!final&&disclosed(s.mars,'truck'))rows.push('❗ Грузовики с оборудованием');
 return {body:rows.join('\n'),marks}
}
// Preserve the same ID across discoveries, hits, repairs and reloads. No
// previous set of targets remains in the thread after a change of position.
function addOrder(s,stamp){
 const mail=s.mars,{body,marks}=targets(s);
 let item=mail.messages.find(m=>m.kind==='order');
 if(item&&item.body===body)return;
 mail.orderList=body;
 if(!item){
  add(s,'order',s.trips||0,'Командир',body,stamp);
  item=mail.messages.at(-1)
 }
 Object.assign(item,{body,marks,read:false,stamp,trip:s.trips||0,order:(item.order||0)+1});
 return item.id
}
function upgradeInbox(s,stamp){
 const mail=s.mars;
 if(mail.version44)return;
 const orders=mail.messages.filter(m=>m.kind==='order'),current=orders[0];
 for(const m of mail.messages){
  if(m.kind==='brief')m.body=m.body.replace(/^Борт,/, 'Банан,');
  if(m.kind==='report')m.from='Банан · Рапорт №'+pad(m.trip);
  if(m.kind==='reply')m.body='✅'
 }
 if(current){
  if(orders.length>1)mail.messages=mail.messages.filter(m=>m.kind!=='order'||m===current);
  Object.assign(current,targets(s),{stamp:orders.at(-1).stamp,order:orders.at(-1).order||1,read:orders.every(m=>m.read)});
  mail.orderList=current.body
 }else addOrder(s,stamp);
 mail.version44=true
}
const partners={
 mobileAA:{kind:'pilot',from:'Maverick86',
  ask:'Банан, на связи Маверик. Мобильная ПВО портит мне заход. Сними её — слетаю по твоей заявке ещё раз.',
  back:'Банан, мобильная ПВО снова на ходу. Уберёшь её — лишний вылет твой.',
  done:'Чистое небо, Банан! За мной ещё один вылет по твоей заявке.'},
 himars:{kind:'gunner',from:'NakedGun',
  ask:'Банан, это NakedGun. РСЗО гоняет нас с места на место. Разберись с ней, и один залп по твоей цели за мной.',
  back:'Банан, опять эта РСЗО. Приберёшь её — отработаем ещё по одной твоей цели.',
  done:'Вот теперь можно развернуться! Банан, батарея готова дать ещё один залп по твоей цели.'}
};
// Side requests stay in the corresponding private thread, never the brief.
function partner(s,key,phase,stamp,time){
 const person=partners[key],state=s.mars.partners??={};
 if(phase==='ask'?state[key]:phase==='back'?state[key]!=='down':state[key]==='down')return;
 state[key]=phase==='done'?'down':'requested';
 const until=phase==='done'&&time?' До '+String(time).replace(/^Сутки (\d+) · (.+)$/,'$2, сутки $1')+'.':'';
 add(s,person.kind,s.trips||0,person.from,person[phase]+until,stamp)
}
function requests(s,stamp){
 start(s,stamp);
 for(const key of Object.keys(partners))partner(s,key,'ask',stamp)
}
// Preserve the inbox, references and read state of previous builds.
function normalizeAmounts(s){
 const clean=text=>text.replace(/(\d)\s+(?:FPV\b|очк\.)/g,'$1')
  .replace('Не осталось дронов и FPV на пополнение','Нет дронов и средств на пополнение');
 s.reports=(s.reports||[]).map(clean);
 if(s.reason)s.reason=clean(s.reason);
 for(const m of s.mars?.messages||[])m.body=clean(m.body)
}
// Confirmed events unlock individual pages, independently of target state.
// Never retain a supply vehicle's destination or hidden target coordinates.
function confirmed(s){
 const state={};
 for(const o of s.objects||[]){
  if(!subjects.includes(o.type)||o.id==null)continue;
  state[o.id]=o.active?(o.seen?'mark':'unknown'):'down'
 }
 return state
}
function change(mail,stamp,key){
 mail.updated=stamp;mail.revision=(mail.revision||0)+1;
 mail.focus=key||'town'
}
function reveal(s,key,stamp){
 const mail=s.mars;
 if(disclosed(mail,key))return false;
 mail.revealed.push(key);
 if(key==='heli')mail.heliSeen=true;
 change(mail,stamp,key);
 mail.lastDiscovery={key,trip:s.trips||0};
 return true
}
function notice(s,body,stamp,key){
 add(s,'notice',s.trips||0,'Дежурный штаба',body,stamp);
 if(key)s.mars.messages.at(-1).topic=key
}
function event(s,kind,stamp,time){
 start(s,stamp);
 const mail=s.mars;
 const unit=kind.replace(/Ready$/,'');
 if(Object.hasOwn(partners,unit)){
  partner(s,unit,kind===unit?'done':'back',stamp,time);
  return
 }
 if(kind==='art'||kind==='avia'||kind==='artReady'||kind==='aviaReady'){
  const ready=kind.endsWith('Ready'),air=kind.startsWith('avia'),key=air?'Radar-B':'Radar-A';
  const unavailable=mail.unavailable??={};
  const eta=String(time||'через сутки').replace(/^Сутки/,'сутки');
  if(ready){
   if(unavailable[key]===false)return;
   unavailable[key]=false;
   notice(s,air?'Авиация снова на связи.':'Батарея снова в строю.',stamp,'radio');
   change(mail,stamp,'radio')
  }else{
   if(unavailable[key]&&unavailable[key]===eta)return;
   unavailable[key]=eta;
   if(!reveal(s,key,stamp))change(mail,stamp,key);
   notice(s,(air?'Самолёт потерян.':'Батарея выведена из строя.')+' Возвращение в строй — '+eta+'.',stamp,key);
   addOrder(s,stamp)
  }
  return
 }
 const topic={ew:'EW',truck:'truck',restore:'truck',heli:'heli'}[kind];
 if(!topic||!reveal(s,topic,stamp))return;
 const body={
  ew:'Причина потери связи установлена. Работает станция РЭБ. Район отмечен.',
  truck:'Груз опознан. Уничтожено оборудование для замены выведенных из строя установок.',
  restore:'Подтверждено восстановление обороны. Противник подвозит оборудование грузовиками.',
  heli:'Сводка обновлена. Получены сведения о действиях противника.'
 }[kind];
 notice(s,body,stamp,topic);
 addOrder(s,stamp)
}
function updateBrief(s,stamp){
 const mail=s.mars,prior=mail.intel,now=confirmed(s);
 const phase=stage(s),phaseChanged=mail.stage!==phase;
 mail.stage=phase;
 mail.intel=now;
 addOrder(s,stamp);
 if(!prior)return;
 let focus=null,restored=false;
 for(const o of s.objects||[]){
  const before=prior[o.id],next=now[o.id];
  if(!before||before===next)continue;
  if(before==='down')restored=true;
  focus=o.type==='AA'||disclosed(mail,o.type)?o.type:focus||'town'
 }
 if(restored)event(s,'restore',stamp);
 if(phaseChanged)change(mail,stamp,'town');
 else if(focus)change(mail,stamp,mail.lastDiscovery?.trip===s.trips?mail.lastDiscovery.key:focus)
}
function briefing(s={}){
 const mail=s.mars||{},all=s.objects||[],radio=!!G.Campaign?.hasRadio(s);
 const of=t=>all.filter(o=>o.type===t),gone=t=>of(t).filter(o=>!o.active).length;
 const known=t=>of(t).filter(o=>o.active&&o.seen).length;
 const aa=gone('AA'),ew=gone('EW'),loads=all.filter(o=>o.delivery).length;
 const reported=all.filter(o=>o.active&&o.seen).length;
 const stopped=all.some(o=>o.intercepted&&G.Campaign?.repairPending?.(s,o));
 const state=t=>gone(t)?'Вне строя':known(t)?'Позиция отмечена':'Позиция не установлена';
 const art=G.TabletArt?.mars||{},out=[];
 function card(title,key,status,body){
  const photo={radio:'radio/1',stock:'kit/1',assault:'drone/1'}[key];
  const src=photo?G.TabletArt?.pack?.[photo]:art[key];
  out.push({title,key,status,body,src:src||'',page:out.length+1})
 }
 const remaining=of('Radar-A').concat(of('Radar-B')).filter(o=>o.active).map(o=>siteName(mail,o.type));
 const progress=s.won?'Задача выполнена':s.lost?'Операция завершена':s.assaultReady?'Штурм Дронска':'Уничтожено ПВО · '+aa+' / 2';
 card('Обстановка','town',progress,
  s.won?'Дронск взят. Техника противника уничтожена или покинула город.':
  s.lost?s.reason+'. Отряд отведён.':
  s.assaultReady?'Банан, прикрой штурм Дронска. Уничтожай технику, которая задерживает наши танки и БТР. Дроны запускай с крыши пикапа. Запас не ограничен.':
  aa>=2?'Обе пусковые уничтожены. До начала штурма выведи из строя оставшиеся узлы обороны.'+(remaining.length?' '+totals(remaining)+'.':''):
  aa?'Одна пусковая остаётся в строю. Перехваты над Дронском продолжаются.':
  'Банан, готовим штурм Дронска. Найди и уничтожь две пусковые ПВО. Они сбивают наши ракеты и дальние дроны. У своих на крыше одна полоса, у противника две.');
 card('Пусковые ПВО','AA','Обнаружено '+known('AA')+' · Уничтожено '+aa+' / 2',
  aa>=2?'Обе позиции выведены из строя. Перехваты прекратились.':
  'Установки на колёсных треногах. '+(aa?'Вторая установка продолжает работу.':'До уничтожения обеих установок воздушный коридор закрыт.'));
 const summary=()=>({cards:out,stamp:mail.updated||mail.messages?.[0]?.stamp||'',reported,focus:out.some(c=>c.key===mail.focus)?mail.focus:'town',changed:(mail.revision||0)>(mail.ack||0)});
 if(s.won)return summary();
 if(s.assaultReady){
  card('Продвижение колонн','assault','Переправы через реку',
   'Пикап идёт за бронёй. Противник отводит машины за реку, танки прикрывают отход. Сопровождай колонну до полного освобождения города.');
  card('Огневая поддержка','radio','Работают по плану',
   'Авиация и артиллерия работают по городу без наших заявок. На нашем берегу колонны прикрывает вертолёт.');
  return summary()
 }
 const down=mail.unavailable||{};
 const waiting=[down['Radar-A']&&'Батарея — '+down['Radar-A'],down['Radar-B']&&'Авиация — '+down['Radar-B']].filter(Boolean);
 card('Огневая поддержка','radio',radio?'Р-5 на связи':'Радиостанции нет',
  'Связь с поддержкой по радиостанции. Без неё вызов невозможен. '+(waiting.length?waiting.join('. ')+'.':'Точность удара зависит от достоверности разведданных.'));
 card('Снабжение отряда','stock',mail.recentLoss?'Потеря · '+mail.recentLoss:'Личное снаряжение',
  'До выхода проверьте снаряжение, запас дронов, аптечек и продовольствия. Восполните недостающее.');
 for(const key of mail.revealed||[]){
  switch(key){
  case 'EW':card('Станции РЭБ',key,'Обнаружено '+known(key)+' · Отключено '+ew+' / '+of(key).length,
   ew===of(key).length?'Стационарные станции молчат. У самих установок ещё возможны помехи.':
   'В каждом районе своя станция на крыше. Вблизи неё связь с дроном пропадает. Даже после отключения станции у самих установок остаются слабые помехи.');break;
  case 'Radar-A':card('Контрбатарейная РЛС',key,state(key),
   gone(key)?'Станция выведена из строя. При ответном обстреле батарея прикроет выезд колонны дымом.':
   'Противник засёк батарею после первых залпов. В городе действует РЛС контрбатарейной борьбы. Ориентир — ребристый барабан на треноге.');break;
  case 'Radar-B':card('Радар ПВО',key,state(key),
   (gone(key)?'Радар отключён. Риск потери самолёта снижен.':'Радар дальнего обнаружения засёк нашу авиацию. Ориентир — светлый диск на крыше.')+' Пусковые могут перехватывать цели над городом и без радара.');break;
  case 'truck':card('Снабжение противника',key,loads?'Машин с грузом · '+loads:stopped?'Доставка отложена':'Открытый кузов',
   'Противник восполняет потери и меняет позиции. Новые установки везут в открытых кузовах грузовиков. До развёртывания оборудование уязвимо.');break;
  case 'heli':card('Охота на наводчиков',key,'Разбор налёта',
   'Противник выслеживает наводчиков. По позициям работают вертолёты и артиллерия. После вызова поддержки сразу смените позицию.');break;
  }
 }
 return summary()
}
function start(s,stamp){
 if(s.mars?.messages?.length){
  const mail=s.mars;
  for(const m of mail.messages)if(m.body?.includes('HIMARS'))
   m.body=m.body.replace(/этот HIMARS/g,'эта РСЗО').replace(/HIMARS/g,'РСЗО')
    .replace('Разберись с ним,','Разберись с ней,').replace('Приберёшь его','Приберёшь её');
  mail.intel??=confirmed(s);
  mail.heliSeen??=disclosed(mail,'heli')||mail.messages.some(m=>m.kind==='report'&&(m.incident==='heli'||/при нал[её]те вертол[её]та/i.test(m.body)));
  if(!Array.isArray(mail.revealed)){
   // Pre-0.38 summaries exposed everything. Carry over only documented incidents.
   mail.revealed=[];
   if(mail.heliSeen)mail.revealed.push('heli');
   const log=(s.reports||[]).join(' ');
   if(/Потеря самолёта/.test(log))mail.revealed.push('Radar-B');
   if(/Потеря артиллерии/.test(log))mail.revealed.push('Radar-A');
   if(/Доставка сорвана|Восстановлен объект|восстановлен объект/.test(log))mail.revealed.push('truck');
   for(const m of mail.messages)if(m.body)m.body=m.body
    .replace(/брифинг обновлён/gi,'Сводка обновлена')
    .replace(/брифинге/gi,'сводке').replace(/брифинг/gi,'сводка');
   delete mail.summary;
  }
  upgradeInbox(s,stamp);
  if(!mail.stage){
   // Older structured reports recorded the sorties, but omitted losses
   // from the property line. Use each trip's log, never today's cooldown.
   for(const m of mail.messages)if(m.kind==='report'&&m.structured&&!m.supportLosses){
    m.supportLosses=supportLosses(m.supportLog);
    const units=lostUnits(m.supportLosses);
    if(units)m.body=m.body.replace(/^Потери · (.+)$/m,(_,old)=>'Потери · '+(old==='нет'?'':old+', ')+units)
   }
   mail.stage=stage(s);
   if(mail.stage!=='defence')change(mail,stamp,'town');
   mail.version45=true;
   addOrder(s,stamp)
  }
  return
 }
 s.mars={version45:true,version44:true,seq:0,messages:[],heliSeen:false,revealed:[]};
 add(s,'brief',0,'Дежурный штаба','Банан, вскрой оборону противника и подготовь штурм Дронска.',stamp);
 updateBrief(s,stamp)
}
function service(s,body,stamp){
 start(s,stamp);
 const {seq,orderList}=s.mars;
 updateBrief(s,stamp);
 if(body&&seq===s.mars.seq&&orderList===s.mars.orderList)notice(s,body,stamp)
}
function reportMarks(s,prior,inbox){
 const before=inbox?.marks,marks=[];
 for(const o of s.objects||[]){
  const pin=position(o),down=!o.active;
  if(!pin)continue;
  if(before?.get){
   const code=down?'x/'+o.type+'/'+o.destroyedAt.join('/'):'o/'+o.type+'/'+o.x+'/'+o.z;
   if(before.get(o.id)===code)continue
  }else if(prior?.[o.id]===(down?'down':'mark'))continue;
  marks.push({id:o.id,pin,name:siteLabel(s,o),down})
 }
 return marks
}
function siteName(mail,type){
 return knownType(mail,type)?siteNames[type]||'Объект':'Неопознанный объект'
}
function totals(names){
 const counts=new Map();
 for(const n of names)counts.set(n,1+(counts.get(n)||0));
 return Array.from(counts,([name,n])=>n===1?name:name+' ×'+n).join(', ')
}
function support(log){
 if(log?.details?.length){
  const lines=[];
  for(const key of ['avia','art']){
   const list=log.details.filter(v=>v.key===key);
   if(!list.length)continue;
   const hit=list.filter(v=>v.hit).length,loss=list.filter(v=>v.fail).length,miss=list.length-hit-loss;
   lines.push([key==='avia'?'Авиация':'Артиллерия',hit&&'попаданий '+hit,
    miss&&'промахов '+miss,loss&&'потерь '+loss].filter(Boolean).join(' · '))
  }
  return lines
 }
 if(log&&(log.hit||log.miss||log.loss))return ['Попаданий '+log.hit+', промахов '+log.miss+', потерь '+log.loss];
 return []
}
function supportLosses(log){
 const result={avia:0,art:0};
 for(const {key,fail} of log?.details||[])if(fail&&(key==='avia'||key==='art'))result[key]++;
 return result
}
function lostUnits({avia,art}){
 const unit=(name,n)=>n&&(n===1?name:name+' ×'+n);
 return [unit('Самолёт',avia),unit('Артиллерийская батарея',art)].filter(Boolean).join(', ')
}
function afterAction(s,r,detected,supplies,status,stamp,losses){
 const list=down=>{
  const history=down?r.destroyedSites:r.foundSites,summary=[];
  for(const o of history||[])summary.push(siteLabel(s,o));
  // A new map pin may be absent from an old save's flight log. A vehicle
  // delivering a replacement can also erase a pin before the return home.
  for(const item of detected)if(item.down===down&&!(history||[]).some(o=>o.id===item.id))summary.push(item.name);
  return summary
 };
 const names=ids=>(ids||[]).map(id=>G.Campaign?.names?.[id]||'Машина');
 const when=r.departStamp||stamp;
 const loss=[r.lostGear,totals(names(r.lostVehicles)),lostUnits(losses)].filter(Boolean).join(', ')||'нет';
 const spend=[supplies.drone&&'дронов '+supplies.drone,supplies.kit&&'аптечек '+supplies.kit,supplies.ration&&'пайков '+supplies.ration].filter(Boolean);
 const lines=[(r.assault?'Штурм · ':'Выезд · ')+when,'Вылетов / попаданий · '+(r.launches||0)+' / '+(r.flightHits??r.hits??0),status,
  r.raidWounds&&'Ранения при атаке на пикап · '+r.raidWounds,
  'Потери · '+loss,spend.length&&'Расход · '+spend.join(', '),
  'Вскрыто · '+(totals(list(false))||'нет'),
  'Уничтожено · '+(totals([...list(true),...names(r.destroyedVehicles)])||'нет'),...support(r.supportLog)
 ];
 return lines.filter(Boolean).join('\n')
}
function submit(s,r,inv,reason,aid,stamp){
 start(s,stamp);
 const trip=s.trips,mail=s.mars;
 if(mail.lastTrip===trip)return;
 const detected=reportMarks(s,mail.intel,r.inbox),marks=detected.map(item=>item.pin);
 mail.recentLoss=r.lostGear||'';
 mail.lastTrip=trip;updateBrief(s,stamp);
 const wounded=/ранени|аптеч/i.test(reason)||r.result?.kind==='wound';
 const attacked=wounded&&r.reply==='Вертолёт'&&r.mode!=='ride';
 if(attacked){mail.heliTrip=trip;event(s,'heli',stamp)}
 if(r.lostGear&&!attacked&&mail.lastDiscovery?.trip!==trip)change(mail,stamp,'stock');
 addOrder(s,stamp);
 const cause=r.woundCause||(attacked?'налёт вертолёта':r.reply||'');
 const status=r.failedAssault?(r.failedAssault==='wound'?'Штурм сорван. Ранение без аптечки':'Штурм сорван. Резерв исчерпан'):
  wounded?'Ранен'+(cause?' · '+cause[0].toLowerCase()+cause.slice(1).replace(/\.$/,''):''):
  r.result?.kind==='friendly'?'Огонь по своим':s.won?'Задача выполнена. Дронск взят':s.assaultReady&&!r.assault?'Получен приказ на штурм':
  reason==='Выезд прерван'?'Выезд прерван':'';
 const used=r.consumed||{};
 const supplies={drone:r.assault?0:used.drone??r.launches??0,kit:used.kit??Number(wounded&&!s.lost),ration:used.ration||0};
 const losses=supportLosses(r.supportLog);
 const report=afterAction(s,r,detected,supplies,status,stamp,losses);
 const id=add(s,'report',trip,'Банан · Рапорт №'+pad(trip),report,stamp);
 const out=mail.messages.at(-1);
 Object.assign(out,{marks,markTitles:detected.map(t=>(t.down?'✅ ':'❗ ')+t.name),used:supplies,loss:r.lostGear||'',launches:r.launches||0,structured:true,
  flightHits:r.flightHits??r.hits??0,departStamp:r.departStamp||stamp,lostVehicles:r.lostVehicles||[],
  raidWounds:r.raidWounds||0,failedAssault:r.failedAssault||null,
  destroyedVehicles:r.destroyedVehicles||[],supportLog:r.supportLog||null,supportLosses:losses,assault:!!r.assault});
 if(attacked)out.incident='heli';
 add(s,'reply',trip,'Командир','✅',stamp,id);
 const discovery=mail.lastDiscovery?.trip===trip?mail.lastDiscovery.key:null;
 mail.messages.at(-1).topic=s.won||s.assaultReady?'town':attacked?'heli':discovery||(s.lost?'town':r.lostGear?'stock':marks.length?mail.focus:'town');
}
const count=letters=>letters.reduce((n,m)=>n+Number(!m.read),0);
const format=n=>n>99?'99+':String(n);
const groups=['Сводка','Командир','Штаб','Maverick86','NakedGun'];
const order=[1,0,2,3,4],initials=['С','К','Ш','M8','NG'];
const hues=['#a65942','#bc4625','#8c3533','#875078','#416274'];
const roles=['Оперативная обстановка','Цели','Рапорты и донесения','Авиация','Артиллерия'];
const clock=stamp=>stamp?.match(/\d{1,2}:\d{2}/)?.[0]||'';
// A report is a single outgoing message. Break long inventories into
// lines for both renderers, then page the text only when it exceeds one lens.
function pagesOfReport(body,limit=8){
 const pages=[[]];
 for(const row of body.split('\n')){
  const split=row.indexOf(' · '),lines=[];
  const prefix=split<0?'':row.slice(0,split+3);
  // Keep the entire field together where possible. Continuation lines
  // stay in the value column, even when a long list spans a second lens.
  let value='';
  for(const item of row.slice(prefix.length).match(/[^,]+,?/g)||[]){
   const chunk=item.trim();
   if(value&&value.length+chunk.length>30){
    lines.push(value);value=''
   }
   value+=value?' '+chunk:chunk
  }
  lines.push(value);lines[0]=prefix+lines[0];
  if(pages.at(-1).length&&pages.at(-1).length+lines.length>limit)pages.push([]);
  for(const line of lines){
   if(pages.at(-1).length>=limit)pages.push([]);
   pages.at(-1).push(line)
  }
 }
 return pages.map(lines=>lines.join('\n'))
}
// Never split a district heading from its installations. Long lists are
// still one message with a single receipt and a single update timestamp.
function orderPages(body){
 if(body.split('\n').length<=8)return [body];
 const pages=[];
 for(const district of body.split(/\n(?=Район )/)){
  const prev=pages.at(-1);
  if(prev&&prev.split('\n').length+district.split('\n').length<=7)pages[pages.length-1]+='\n'+district;
  else pages.push(district)
 }
 return pages
}
function reportPages(out){
 const parts=out.structured?pagesOfReport(out.body):paginate(out.body);
 // Legacy reports retain their original marks. Never look up an old
 // report's coordinates in today's (possibly relocated) installations.
 if(out.marks?.length){
  const pins=out.marks.map((p,i)=>(out.markTitles?.[i]||'Отметка '+(i+1))+' · '+coordinates(p));
  if(out.structured&&parts[0].split('\n').length+pins.length<=8)parts[0]+='\n'+pins.join('\n');
  else parts.splice(1,0,...pagesOfReport(pins.join('\n')))
 }
 return parts
}
function pinIndex(w,line){
 const offset=line.lastIndexOf(' · X ');
 if(offset<0)return -1;
 return w.marks.findIndex(p=>coordinates(p)===line.slice(offset+3))
}
function paginate(body){
 const parts=[];
 for(const sentence of (body||'').split(/\. (?=[А-ЯЁA-Z])/).filter(Boolean)){
  const line=sentence.endsWith('.')?sentence:sentence+'.';
  const chunks=line.length>136?line.split(' '):[line];
  for(const chunk of chunks){
   if(!parts.length||parts.at(-1).length+chunk.length>=136)parts.push(chunk);
   else parts[parts.length-1]+=' '+chunk
  }
 }
 return parts
}
const escape=str=>String(str).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let current=null,preview=null;
function letters(){
 if(GAME)return G.DronGame.mars();
 if(!preview){preview={};start(preview,'Сутки 1 · 19:15')}
 return preview.mars.messages
}
function sync(){
 const el=$('marsCount');if(!el)return;
 const n=GAME?(G.DronGame?.marsCount?.()??2):count(letters());
 el.hidden=!n;el.textContent=n?format(n):'';
 $('dock').querySelector?.('[data-app="mars"]')?.setAttribute?.('aria-label','МАРС. Непрочитанных сообщений '+n);
}
function open(action='open',messageId){
 if(action==='map'||/^pin[0-9]+$/.test(action)){
  const i=action==='map'?current?.markIndex:Number(action.slice(3));
  const pin=current?.marks?.[i];
  if(pin&&GAME&&pin.length===2&&pin.every(Number.isFinite)){
   const id=current.id;
   $('closeWindow')?.click?.();G.DronGame.intel(pin,id)
  }
  return
 }
 const inbox=letters(),pages=[],byId=new Map(),latest=[];
 const info=GAME&&G.DronGame.marsBrief?G.DronGame.marsBrief():briefing(preview||{});
 let leaf=action==='refresh'?(current?.leaf||0):0;
 for(const m of inbox){
  byId.set(m.id,m);
  if(m.kind==='report')continue;
  const group=m.kind==='brief'?0:m.kind==='order'?1:m.kind==='pilot'?3:m.kind==='gunner'?4:2;
  latest[group]=pages.length;pages.push({m,out:byId.get(m.ref),group})
 }
 let index=pages.findIndex(p=>p.m.id===(messageId??current?.id));
 const tab=/^[0-4]$/.test(action)?Number(action):action==='refresh'&&current?.empty?current.group:null;
 if(tab!=null){
  index=latest[tab]??-1;
 }else if(action==='unread'){
  const i=pages.findIndex(p=>!p.m.read);if(i>=0)index=i
 }else if(action==='open'&&messageId==null||index<0){
  // On first use show the briefing. After a trip open the latest reply.
  index=pages.length-1;
  if(pages.length===2&&!pages[0].m.read)index=0;
  else if(pages[index].m.read){const unread=pages.findIndex(p=>!p.m.read);if(unread>=0)index=unread;else if(info.changed)index=0}
 }else if(action==='summary'||action==='incident'){
  const topic=action==='incident'?'heli':current?.m?.topic;
  index=pages.findIndex(p=>p.group===0);
  leaf=Math.max(0,info.cards.findIndex(c=>c.key===topic))
 }else if(action==='prev'||action==='next'){
  const delta=action==='prev'?-1:1;
  if(pages[index].group===0&&current&&current.leaf+delta>=0&&current.leaf+delta<info.cards.length)
   leaf=current.leaf+delta;
  else{
   index+=delta;
   if(pages[index]?.group===0&&delta<0)leaf=info.cards.length-1
  }
 }
 const empty=tab!=null&&index<0;
 index=Math.max(0,Math.min(pages.length-1,index));
 const {m,out,group}=empty?{m:{kind:'empty',read:true,id:-1-tab},group:tab}:pages[index];
 if(group===0&&info.changed&&(action==='0'||action==='open'||action==='unread'))leaf=Math.max(0,info.cards.findIndex(c=>c.key===info.focus));
 leaf=Math.min(info.cards.length-1,leaf);
 if(group===0&&info.changed&&GAME)G.DronGame.ackBrief?.();
 if(!m.read){
  if(GAME)G.DronGame.readMars(m.id);else m.read=true
 }
 const counts=groups.map(()=>0);
 for(const p of pages)if(!p.m.read)counts[p.group]++;
 if(info.changed&&group!==0)counts[0]=1;
 const hasReports=pages.some(p=>p.group===2);
 const unread=count(inbox);
 const caption=group===0?'Сводка':group===1?'Цели':out?'Выход №'+pad(m.trip):'Донесение';
 const card=group===0?info.cards[leaf]:null;
 const backOff=empty||(!index&&!leaf),more=card&&leaf+1<info.cards.length;
 const nextOff=empty||(!more&&index===pages.length-1);
 const paging=empty?'':card?pad(leaf+1)+' / '+pad(info.cards.length):(index+1)+' / '+pages.length;
 const incident=!!(nextOff&&out&&(out.incident==='heli'||/при нал[её]те вертол[её]та/i.test(out.body))&&info.cards.some(c=>c.key==='heli'));
 const summary=!!(out||m.topic);
 const marks=(out||m).marks||[];
 const markIndex=marks.length&&current?.id===m.id&&(action==='mark'||action==='part'||action==='refresh')?
  ((current.markIndex||0)+Number(action==='mark'))%marks.length:0;
 const pin=marks[markIndex],mapLabel=pin?coordinates(pin):'';
 const contacts=order.map(i=>{
  const last=pages[latest[i]]?.m;
  return {i,last:!i?info.cards.find(c=>c.key===info.focus)?.title||'Обстановка':last?.body||roles[i],stamp:clock(!i?info.stamp:last?.stamp)}
 });
 const parts=out?reportPages(out):m.kind==='order'?orderPages(m.body):[];
 const part=parts.length&&current?.id===m.id&&(['mark','part','refresh'].includes(action)||messageId===m.id)?
  ((current.part||0)+Number(action==='part'))%parts.length:0;
 current={contacts,marks,empty,parts,part,more,summary,mapLabel,markIndex,incident,hasReports,id:m.id,index,total:pages.length,group,groups,counts,unread,caption,m,out,card,leaf,paging,backOff,nextOff,briefStamp:info.stamp};
 render(current);sync()
}
const check='<svg class="msSeal" viewBox="0 0 24 24" role="img" aria-label="Подтверждён"><path fill="#ff8758" d="M12 0l3.2 2.4 4-.1 1.1 3.8 3.2 2.4-1.3 3.8 1.1 3.8-3.3 2.2-1.2 3.8-4-.2L12 24l-3.2-2.2-4 .2-1.2-3.8-3.2-2.3 1.2-3.8L.4 8.3l3.2-2.2 1.2-3.9 4 .2z"/><path d="M6.7 12l3.6 3.5 7-7.3" stroke="#271510" stroke-width="2.7" fill="none"/></svg>';
const portraitKeys={0:'summary',1:'commander',2:'hq',3:'maverick',4:'nakedgun',5:'banana'};
const portrait=i=>portraitKeys[i]&&G.avatar44?.(portraitKeys[i]);
function avatar(i){
 const src=portrait(i);
 return '<span class="msPortrait" style="--disc:'+(hues[i]||'#7c4128')+'">'+
  (src?'<img alt="" draggable="false" src="'+src+'">':initials[i]||'Б')+'</span>'
}
const btn=(k,label,cls,off=false,attrs='')=>'<button data-go="mars-'+k+'" class="'+cls+'" '+(off?'disabled':'')+attrs+'>'+label+'</button>';
// Both renderers use a north contact strip, west/east paging and a south
// action strip. Don't allow the old scene's global <aside> style into chat.
function shortcuts(w){
 const a=[];
 if(w.parts.length>1)a.push(['Part',(w.out?'Рапорт ':'Цели ')+(w.part+1)+'/'+w.parts.length+' ›',151,'Следующая часть сообщения']);
 if(w.summary)a.push(['Summary','Сводка ›',108,'Перейти к сводке']);
 return a
}
function sender(t,w,own){
 return own?'Банан · Рапорт №'+pad(t.trip):t.ref?'Командир':t.kind==='order'?w.caption:t.from
}
function footer(w){
 return w.unread?'Новые · '+format(w.unread):w.card?w.briefStamp:w.empty?roles[w.group]:w.paging
}
function rowsHTML(body,own,w){
 return body.split('\n').map(line=>{
  if(line.startsWith('Район '))return '<strong class="msDistrict">'+escape(line)+'</strong>';
  const [title,...detail]=line.split(' · '),index=pinIndex(w,line);
  if(index>=0)return btn('pin'+index,'<b>'+escape(title)+'</b><span>'+escape(detail.join(' · '))+' ↗</span>',
   'msEntry msPin',false,' aria-label="Открыть в DroneMaps · '+escape(line)+'"');
  return '<div class="msEntry">'+(detail.length?'<b>'+escape(title)+'</b><span>'+escape(detail.join(' · '))+'</span>':own?'<span>'+escape(line)+'</span>':escape(line))+'</div>'
 }).join('')
}
function render(w){
 const {m,out,group,card,paging,counts,unread,parts,part}=w;
 const row=({i,stamp,last})=>{
  const count=counts[i],label=groups[i]+(count?', новых сообщений '+count:'');
  return btn(i,avatar(i)+'<span class="msName">'+groups[i]+'</span>'+(i<3?check:'')+
   '<time class="msTime">'+escape(stamp)+'</time><span class="msExcerpt">'+escape(last)+'</span>'+
   (count?'<span class="msBadge">'+format(count)+'</span>':''),'msRow',false,
   ' data-unread="'+!!count+'" aria-pressed="'+(i===group)+'" aria-label="'+label+'" title="'+escape([groups[i],stamp,last].filter(Boolean).join(' · '))+'"')
 };
 const bubble=(t,own)=>{
  const rows=own?t.structured||parts[part]?.includes(' · X '):t.kind==='order';
  const face=own?avatar(5):group>2?avatar(group):'';
  const value=parts[part]??t.body;
  return '<article class="msMsg '+(own?'out':'in')+'"'+(rows?' data-rows':'')+'><div class="msMeta">'+face+'<strong>'+escape(sender(t,w,own))+'</strong><time>'+escape(t.stamp)+'</time></div>'+
   (rows?'<div class="msRows">'+rowsHTML(value,own,w)+'</div>':'<div>'+escape(value)+'</div>')+
   (own?'<span class="msAck" role="img" aria-label="Реакция командира">'+escape(m.body)+'</span>':'')+'</article>'
 };
 let chat;
 if(w.empty)chat='<div class="msEmpty">'+avatar(group)+'<strong>'+groups[group]+'</strong>'+roles[group]+'<span>Пока нет сообщений</span></div>';
 else if(card)chat='<article class="msCard"><div class="msLead">'+
  (card.src?'<img src="'+card.src+'" alt="'+escape(card.title)+'" draggable="false">':'')+
  '<div><span class="msNumber">'+paging+'</span><strong>'+escape(card.title)+'</strong><span class="msStatus">'+escape(card.status)+'</span></div></div>'+
  '<div class="msCopy">'+escape(card.body)+'</div></article>';
 else chat=out?bubble(out,true):bubble(m,false);
 const arrow=(direction,off)=>btn(direction,direction==='prev'?'‹':'›','msNav '+direction,off,
  ' aria-label="'+(direction==='prev'?'Назад':card&&!w.more?'К целям':'Далее')+'"');
 const links=shortcuts(w).map(([key,label,width,hint])=>
  btn(key.toLowerCase(),label,'ms'+key,false,' aria-label="'+hint+' · '+label+'" style="--span:'+width+'"')).join('');
 $('windowTitle').textContent='Банан';
 $('pane').innerHTML='<div class="msChannels" role="group" aria-label="Чаты">'+w.contacts.map(row).join('')+'</div>'+
  '<div class="msThreadHead">'+avatar(group)+'<div><strong>'+groups[group]+'</strong><small>'+escape(roles[group])+'</small></div></div>'+
  '<div class="msArea" aria-live="polite">'+chat+'</div>'+arrow('prev',w.backOff)+arrow('next',w.nextOff)+
  '<div class="msActions">'+links+'</div>';
 $('winBar').innerHTML=unread?btn('unread',footer(w),'msJump'):'<span class="msPage">'+escape(footer(w))+'</span>'
}
// Native canvas fallback for headsets without DOM mirroring.
// The useful disk is 800 units across in a 952 × 952 lens.
function draw({g,box,text,paragraph,go,buttons,exitDesk,images,art,hover}){
 const w=current;if(!w)return;
 const white='#fff6ed',peach='#ffad81',soft='#e6bca9';
 box(0,0,952,952,'#180f11',null,0);
 box(0,0,788,790,'#191011','#fda77e61',38);
 box(0,-286,786,207,'#291918',null,26);
 box(0,-182,748,1,'#ffb08d22',null,0);
 box(0,0,590,345,'#191011',null,24);
 const button=(id,key,x,y,b,h,label,off=false,accent=false,size=20)=>{
  const hot=id===hover&&!off;
  box(x,y,b,h,hot?peach:off?'#332223':accent?'#b44623':'#543028',hot?'#fff3ce':'#f3ac7f3b',h/2);
  text(label,x,y,size,hot?'#2a1812':off?'#967872':white,b-10,650);
  if(!off)buttons.push({id,x,y,w:b,h,act:key?go('mars-'+key):exitDesk})
 };
 const disc=(i,x,y,r)=>{
  const key=i===5?'profileBanana':'mars-face/'+i;
  if(portraitKeys[i]&&!images.has(key)&&G.Image){
   const src=portrait(i);
   if(src){const img=new G.Image;images.set(key,img);img.src=src}
  }
  const face=art(key);
  if(face&&g.clip&&g.arc){
   g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.clip();
   g.drawImage(face,x-r,y-r,2*r,2*r);g.restore();return
  }
  box(x,y,r*2,r*2,hues[i]||'#7c4128',null,r);
  text(initials[i]||'Б',x,y,r*.95,white,r*1.6,680)
 };
 const tick=(x,y,len,color)=>{
  g.beginPath();g.moveTo(x-len,y);g.lineTo(x-len*.28,y+len*.66);g.lineTo(x+len,y-len*.74);
  g.lineWidth=2;g.strokeStyle=color;g.stroke()
 };
 // Some headset canvases have no emoji font. Match the two symbols in
 // the saved message visually there, keeping real emoji in the HTML.
 const symbol=(done,x,y)=>{
  if(done){
   box(x,y,21,21,'#2ea94b',null,5);
   tick(x,y,6,'#fff')
  }else{
   box(x,y-3,5,14,'#ff5949',null,3);
   box(x,y+8,5,5,'#ff5949',null,3)
  }
 };
 disc(5,-80,-347,22);
 text('Банан',-11,-346,23,white,80,750);
 button('back','',74,-346,68,64,'×',false,false,36);
 w.contacts.forEach(({i},k)=>{
  const x=(k-2)*110,y=-235,id='mars'+i,active=w.group===i;
  box(x,y,106,100,hover===id?'#bc4824':active?'#553026':'#291918',active?peach:null,21);
  buttons.push({id,x,y,w:106,h:100,act:go('mars-'+i)});
  disc(i,x,y-13,26);
  text(groups[i],x,y+29,17,active?white:soft,97,570);
  if(i<3){
   box(x+20,y+3,19,19,peach,null,10);
   tick(x+20,y+3,5,'#291411')
  }
  if(w.counts[i]){
   box(x+24,y-31,28,24,'#c74113','#ffb881',12);
   text(format(w.counts[i]),x+24,y-31,16,white,24,700)
  }
 });
 const {card,out,m,parts,part}=w;
 if(w.empty){
  disc(w.group,0,-58,42);text(groups[w.group],0,18,26,white,300,700);
  text('Пока нет сообщений',0,67,22,soft,320)
 }else if(card){
  const key='brief/'+card.key;
  if(!images.has(key)&&card.src&&G.Image){const img=new G.Image;images.set(key,img);img.src=card.src}
  const photo=art(key);
  box(0,0,562,322,'#36221f','#ffdfcb2d',24);
  if(photo)g.drawImage(photo,-263,-144,186,124);
  else disc(0,-173,-83,42);
  text(w.paging,-52,-127,18,soft,154,600,'left');
  paragraph(card.title,-52,-113,318,55,23,white);
  paragraph(card.status,-52,-62,318,46,19,peach);
  paragraph(card.body,-257,0,515,147,22,white)
 }else{
  const t=out||m,own=!!out,content=parts[part]??t.body;
  const rows=own?t.structured||content.includes(' · X '):t.kind==='order',lines=rows?content.split('\n'):[];
  const h=rows?Math.max(164,77+lines.length*32):234;
  const x=own?-252:-278,y=-h/2;
  box(x+265,0,530,h,own?'#aa3e22':'#422a24','#ffd8bd2d',20);
  const face=own||w.group>2;
  if(face)disc(own?5:w.group,x+33,y+28,20);
  text(sender(t,w,own),x+(face?62:17),y+28,19,own?white:peach,240,700,'left');
  text(t.stamp,x+511,y+28,17,own?'#ffe9d6':soft,200,500,'right');
  if(rows)lines.forEach((v,i)=>{
   const [title,...rest]=v.split(' · '),district=v.startsWith('Район ');
   const cy=y+65+32*i,idx=pinIndex(w,v);
   if(idx>=0){
    const id='marsPin'+idx,hot=hover===id;
    box(x+265,cy,505,30,hot?'#945035':'#250d0e59',hot?peach:null,8);
    buttons.push({id,x:x+265,y:cy,w:505,h:30,act:go('mars-pin'+idx)});
    const badge=/^(✅|❗)/.test(title);
    if(badge)symbol(title.startsWith('✅'),x+29,cy);
    text(badge?title.slice(2):title,x+49,cy,20,white,279,640,'left');
    text(rest.join(' · ')+' ↗',x+510,cy,20,'#ffcb94',171,660,'right');
    return
   }
   if(district){text(v,x+18,cy,21,peach,493,720,'left');return}
   if(!own){
    symbol(title.startsWith('✅'),x+29,cy);
    text(title.slice(2),x+49,cy,21,white,rest.length?285:462,640,'left')
   }else if(rest.length)text(title,x+18,cy,21,white,title.length>14?235:149,640,'left');
   if(rest.length||own){
    const limit=own?(rest.length?title.length>14?248:330:427):164;
    text(rest.length?rest.join(' · '):v,x+511,cy,21,own?'#ffede3':soft,limit,520,'right')
   }
  });
  else paragraph(content,x+18,y+59,494,h-79,23,white);
  if(own){
   box(x+477,h/2-2,60,37,'#4e2c21','#ffd8bd33',19);
   symbol(true,x+477,h/2-2)
  }

 }
 button('marsPrev','prev',-349,0,78,78,'‹',w.backOff,false,49);
 button('marsNext','next',349,0,78,78,'›',w.nextOff,false,49);
 const actions=shortcuts(w);
 let x=-actions.reduce((t,a)=>t+a[2]+6,0)/2;
 for(const [key,label,span] of actions){
  button('mars'+key,key.toLowerCase(),x+span/2+3,227,span,65,key==='Map'?w.mapLabel:label,false,key==='Summary',18);x+=span+6
 }
 if(w.unread)button('marsUnread','unread',0,341,190,69,footer(w),false,true,22);
 else text(footer(w),0,336,21,soft,320,600)
}
G.Mars={requests,event,briefing,updateBrief,normalizeAmounts,start,service,submit,count,format,open,sync,current:()=>current,draw};
})(globalThis);
