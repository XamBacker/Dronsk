(function(G){
'use strict';
const DAY=86400,T=840;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const pick=a=>a[Math.floor(Math.random()*a.length)];
const prices=Object.freeze({
 drone:[0,100],kit:[0,120],ration:[0,80],
 frame:[0,6200],cell:[0,2400,4800],video:[0,2300,4600],cam:[0,4600],load:[0,1800,3600],
 car:[0,3400],bag:[0,2800],weapon:[0,2500,4600],night:[0,3000],sat:[0,600],radio:[0,300]
});
const supplies=['drone','kit','ration'];
const capacity=(k,inv)=>k==='drone'?(inv.bag?7:5):k==='kit'?3:k==='ration'?2:0;
const tag=(k,level)=>k==='sat'?'sat':k+level;
// An issued or repurchased radio is not a
// selectable loadout and free-hunt equipment never authorizes a request.
const hasRadio=s=>!!(Array.isArray(s?.open)&&s.open.includes(tag('radio',1)));
const gear=Object.keys(prices).filter(k=>!supplies.includes(k)&&k!=='sat'&&k!=='radio');
function sanitize(profile,inv){
 const s=profile.run;
 if(!Array.isArray(s.open))s.open=[];
 inv.radio=Number(hasRadio(s));
 if(!Array.isArray(profile.hangar))profile.hangar=[];
 profile.unlocked??={};
 for(const k of gear){
  if(inv[k]&&(!prices[k][inv[k]]||!s.open.includes(tag(k,inv[k]))))inv[k]=0;
  // A past run contributes to free hunt only. It never grants ownership
  // in the current operation, even when the last used loadout was saved.
  let best=0;
  for(let level=1;level<prices[k].length;level++){
   const code=tag(k,level);
   if(s.open.includes(code)&&!profile.hangar.includes(code))profile.hangar.push(code);
   if(profile.hangar.includes(code))best=level
  }
  profile.unlocked[k]=best;
 }
}
// Validate a complete order before writing anything. This also supports a
// full backpack plus its two extra drones in a single transaction.
function buy(profile,inv,key,value){
 const s=profile.run;
 if(!s||s.won||s.lost)return false;
 const items=Array.isArray(key)?key:[[key,value,1]],seen=new Set(),equip={},refill={};
 let total=0;
 for(const entry of items){
  if(!Array.isArray(entry))return false;
  const [k,v,n]=entry;
  if(!Object.prototype.hasOwnProperty.call(prices,k)||!Number.isInteger(v)||!prices[k][v]||
     !Number.isInteger(n)||n<1||n>7)return false;
  const code=tag(k,v);
  if(seen.has(code))return false;
  seen.add(code);total+=prices[k][v]*n;
  if(supplies.includes(k))refill[k]=inv[k]+n;
  else{
   if(n!==1||s.open.includes(code))return false;
   if(k!=='sat')equip[k]=Math.max(equip[k]||0,v)
  }
 }
 if(!total||!Number.isFinite(inv.credit)||inv.credit<total)return false;
 const next={...inv,...equip,...refill};
 for(const k of supplies)if(next[k]>capacity(k,next))return false;
 for(const [k,v]of items){
  if(supplies.includes(k))continue;
  const code=tag(k,v);
  s.open.push(code);
  if(k!=='sat'&&k!=='radio'){
   if(!profile.hangar.includes(code))profile.hangar.push(code);
   profile.unlocked[k]=Math.max(profile.unlocked[k]||0,v)
  }
 }
 for(const [k,v,n] of items)count(s,'purchased',tag(k,v),n);
 Object.assign(inv,equip,refill,{credit:inv.credit-total});refillReserve(s,inv);
 return true
}
// All newly earned points, including free hunt, use the same scale.
// Old saves contain already credited amounts and are never rescaled.
const earnings=base=>Math.round(base*1.5);
const reward=Object.freeze([140,170,210,270,300,390,0,600,820,820,820].map(earnings));
const payout=Object.freeze({cargo:earnings(560),AA:earnings(1200),site:earnings(760)});
function interceptReward(count){
 // Alternate 98 and 97 so two interceptions pay 195 exactly.
 return earnings(count*65)-earnings((count-1)*65)
}
const unitNames={EW:'Помехи',AA:'ПВО','Radar-A':'Артрадар','Radar-B':'Радар ПВО'};
const names=['Пикап','Внедорожник','Фургон','Тяжёлый грузовик','Бортовой грузовик','Бронетранспортёр','','Танк','Вертолёт','Мобильная ПВО','РСЗО'];
// Dronsk pads indexed by the same site IDs as campaign saves. Each pair
// uses different structures. The map can be rolled before the 3D world loads.
const pads=(EW,radar)=>({EW,'Radar-B':radar});
const roofPairs={
 0:pads([[226,617],[236,615],[242,613]],[[220,572.2],[228.3,570.55]]),
 1:pads([[801,174],[807,174],[813,175]],[[814,225],[807,225],[823,225]]),
 2:pads([[340,671],[346,671],[352,671]],[[341,640],[341,634]]),
 3:pads([[732,580],[732,591]],[[734,629],[727,629],[743,629]]),
 4:pads([[155,743],[160,744],[165,743]],[[116,744],[122,744]]),
 9:pads([[249,211],[249,229],[249,235]],[[216,225],[216,243],[218,237]]),
 10:pads([[261,710],[259,700],[262,705]],[[216,675],[218,692],[218,685]]),
 11:pads([[619,714],[623,708],[616,719]],[[631,765],[624,765],[615,766]]),
 12:pads([[643,734],[662,726],[664,719]],[[699,736],[696,743],[696,750]])
};
roofPairs[5]=roofPairs[9];roofPairs[7]=roofPairs[10];roofPairs[8]=roofPairs[11];
function unitY(o,world){
 return o.type==='EW'||o.type==='Radar-B'?world.roof(o.x,o.z):world.floor(o.x,o.z)
}
const preferred=g=>g.v[0]>100&&g.v[1]>145&&g.v[1]<795;
function unit(id,sector,group,type,[x,z]){
 return {id,sector,group,type,x,z,active:true,allowed:0,delivery:null,seen:false}
}
// Place each radar in a separate district with a dedicated jammer. Leave
// enough space for both sites to move locally without overlapping even
// the outer interference bands (2 x 60 m x 1.5 map units, plus 2 x 24).
function radarDistricts(p,launchers){
 const anchors=launchers.flatMap(o=>[p.groups[o.group].v,[o.x,o.z]]);
 const free=pt=>anchors.every(v=>Geo.dist(pt,v)>230);
 const artillery=p.groups.map((g,i)=>i).filter(i=>preferred(p.groups[i])&&free(p.groups[i].v));
 const air=[];
 for(const id of Object.keys(roofPairs).map(Number)){
  const pads=roofPairs[id].EW;
  if(!pads.every(free))continue;
  const other=artillery.filter(i=>i!==id&&pads.every(v=>Geo.dist(v,p.groups[i].v)>230));
  if(other.length)air.push([id,other])
 }
 const [b,choices]=pick(air);
 return [pick(choices),b]
}
function positions(p){
 const side=pick([0,1]),prefer=p.groups.filter(preferred);
 const west=prefer.filter(t=>t.v[0]<400),east=prefer.filter(t=>t.v[0]>540);
 const a=pick(side?west:east),b=pick((side?east:west).filter(t=>Geo.dist(a.v,t.v)>300));
 const [i,j]=[a,b].map(g=>p.groups.indexOf(g));
 const e=unit('0-EW',0,i,'EW',a.v),f=unit('1-EW',1,j,'EW',b.v);
 const [k,l]=radarDistricts(p,[e,f]),air=roofPairs[l];
 // Keep the existing IDs and order so old dispatches and replays still
 // refer to the same installation. Sector, not ID, identifies its district.
 return [
  e,unit('0-AA',0,i,'AA',a.targets[0]),unit('0-Radar-A',2,k,'Radar-A',p.groups[k].targets[1]),
  f,unit('1-AA',1,j,'AA',b.targets[0]),unit('1-Radar-B',3,l,'Radar-B',pick(air['Radar-B'])),
  unit('2-EW',2,k,'EW',p.groups[k].v),unit('3-EW',3,l,'EW',pick(air.EW))
 ]
}
// The former mine radar pad is on the shoulder of the new side road.
// Move the saved installation once. A destroyed marker stays at its last location.
function migrateRoads(p,s){
 if(!(s.streetRevision>=2))for(const o of s.objects){
  const g=p.groups?.[o.group];
  if(g?.type!=='mine'||!['Radar-A','Radar-B'].includes(o.type)||Math.hypot(o.x-162,o.z-755)>.02)continue;
  const [x,z]=g.targets[1];
  if(!o.active&&o.seen&&!o.destroyedAt&&!o.delivery)o.destroyedAt=[o.x,o.z];
  o.x=x;o.z=z
 }
 s.streetRevision=2;
 if(s.defenseRevision>=1)return;
 const launchers=s.objects.filter(v=>v.type==='AA');
 const guards=launchers.map(v=>s.objects.find(o=>o.type==='EW'&&o.sector===v.sector));
 const art=s.objects.find(o=>o.type==='Radar-A'),air=s.objects.find(o=>o.type==='Radar-B');
 if(art&&air&&launchers.length===2&&guards.every(Boolean)&&s.objects.length===6){
  const [k,l]=radarDistricts(p,guards);
  for(const [o,index,sector,at] of [[art,k,2,p.groups[k].targets[1]],[air,l,3,pick(roofPairs[l]['Radar-B'])]]){
   if(!o.active){
    o.destroyedGroup=o.group;
    if(!o.destroyedAt&&o.seen&&!o.delivery)o.destroyedAt=[o.x,o.z]
   }
   o.group=index;o.sector=sector;[o.x,o.z]=at;delete o.y;
   // Old freight paths end at the wrong site. Replan on resume while
   // retaining the saved age, object ID and state of the delivery.
   if(o.delivery?.route)o.delivery.route.roadRevision=-1
  }
  s.objects.push(unit('2-EW',2,k,'EW',p.groups[k].v),unit('3-EW',3,l,'EW',pick(roofPairs[l].EW)))
 }
 // Older saves have no absolute timestamp for a lost installation.
 // Start a full cooldown on import once. Never reset a truck in transit.
 for(const o of s.objects)if(!o.active&&!o.delivery&&o.repairAt==null)delayRepair(s,o);
 s.defenseRevision=1
}
// Counters follow the operation, independent of the capped MARS history.
function ledger(){return {destroyed:{},purchased:{},lost:{},allied:{},launches:0}}
function count(s,section,key,amount=1){
 const box=(s.stats??=ledger())[section];
 if(amount>0&&key)box[key]=(box[key]||0)+amount
}
function migrateCampaign(s){
 for(const box of [s.stats?.destroyed,s.stats?.allied])if(box?.HIMARS){
  box['РСЗО']=(box['РСЗО']||0)+box.HIMARS;
  delete box.HIMARS
 }
 if(!s.stats){
  s.stats=ledger();s.stats.partial=!!s.trips;
  for(const o of s.objects)if(!o.active)count(s,'destroyed',unitNames[o.type]);
  for(const m of s.mars?.messages||[])if(m.kind==='report'){
   s.stats.launches+=m.launches||0;
   if(m.used?.drone>0)count(s,'lost','Дрон FPV',m.used.drone);
   for(const kind of m.destroyedVehicles||[])count(s,'destroyed',names[kind]);
   for(const kind of m.lostVehicles||[])count(s,'lost',names[kind]);
   if(m.loss)count(s,'lost',m.loss);
   for(const d of m.supportLog?.details||[])if(d.fail)count(s,'lost',d.key==='art'?'Артиллерийская батарея':'Самолёт')
  }
 }
 if(s.won&&!s.cityTaken){s.won=false;s.reason=''}
 if(!s.won&&!s.lost&&VitokRules.victory(s.objects))unlock(s)
}
function unlock(s){
 s.assaultReady=true;s.reason='Открыт штурм Дронска';
 for(const o of s.objects)o.delivery=null;
 clearReply(s)
}
function fresh(p){return {stats:ledger(),assaultReady:false,cityTaken:false,streetRevision:2,defenseRevision:1,objects:positions(p),won:false,lost:false,open:['radio1'],wounds:0,left:Date.now()/1000,clock:0,missed:0,aid:false,pending:false,nextCheck:40,known:[],total:0,kills:0,trips:0,reason:'',reports:[]}}
function report(s,t){s.reports.unshift(t);s.reports.length=Math.min(5,s.reports.length)}
// The pickup and launch courtyard persist even when the camera travels.
function reserved(o,player,yard){
 const radius=G.CityTrips?.startRadius||110;
 return !!(yard&&dist(o,yard)<radius||player&&dist(o,player)<radius)
}
// Calendar time includes driving, waiting until morning and tablet use.
// Tests and standalone simulations without a calendar use the 840 s cycle.
function setGameTime(s,minute){if(Number.isFinite(minute))s.gameMinute=minute}
const minuteOf=s=>s.gameMinute??(s.clock||0)*1440/T;
function delayRepair(s,o,minutes=minuteOf(s)){
 o.repairAt=minutes+1440;
 o.allowed=(s.clock||0)+T
}
function repairPending(s,o){
 return !o.active&&!o.delivery&&(o.repairAt!=null?minuteOf(s)+1e-8<o.repairAt:(s.clock||0)<(o.allowed||0))
}
function repairBudget(s){
 const day=Math.floor(minuteOf(s)/1440);
 // A truck sent yesterday still reserves a slot today. A destroyed
 // shipment uses its slot until midnight, preventing replacement spam.
 if(s.repairDay?.day!==day)s.repairDay={day,used:s.objects.filter(o=>o.delivery).length};
 return s.repairDay
}
function restore(s,o){
 o.active=true;o.seen=false;o.delivery=null;o.destroyedAt=null;o.allowed=0;
 delete o.destroyedGroup;delete o.repairAt;delete o.intercepted;
 s.restoredCount=(s.restoredCount||0)+1
}
function offline(s,stamp=Date.now()/1000,rng=Math.random,player=null,yard=null,protectedRoute=null){
 if(s.assaultReady||s.won||s.lost)return;
 const days=Math.max(0,Math.floor((stamp-s.left)/DAY));
 // Real days keep the original recovery chance. Both offline completions
 // and in-game dispatches draw from the same saved daily allowance.
 const budget=repairBudget(s);
 for(let i=1;i<=Math.min(40,days)&&budget.used<2;i++){
  const a=s.objects.filter(v=>!v.active&&!v.delivery&&!reserved(v,player,yard)&&!protectedRoute?.(v)&&
    (v.repairAt!=null?v.repairAt<=minuteOf(s)+i*1440:(v.allowed||0)<=(s.clock||0)+i*T));
  if(!a.length)continue;
  if(rng()<VitokRules.odds[Math.min(4,s.missed||0)]){
   restore(s,a[Math.floor(rng()*a.length)]);budget.used++;s.missed=0;
   report(s,'За время отсутствия восстановлен объект.')
  }else s.missed=(s.missed||0)+1
 }
 if(days)for(const o of s.objects){
  o.allowed=Math.max(0,(o.allowed||0)-days*T);
  if(o.repairAt!=null)o.repairAt-=days*1440
 }
 s.left=stamp
}
function damage(s,o,minutes=minuteOf(s)){
 if(!o.active)return;
 count(s,'destroyed',unitNames[o.type]);
 o.destroyedAt=[o.x,o.z];o.active=false;o.seen=true;o.delivery=null;delayRepair(s,o,minutes);
 report(s,unitNames[o.type]+' · выведено из строя');
 if(VitokRules.victory(s.objects)){unlock(s);report(s,s.reason)}
}
function nextPlace(p,s,o,player,yard){
 // Reserve inactive slots too. An offline repair may use them while a truck is in transit.
 const hub=o.type==='EW',group=p.groups[o.group],world=p.liveWorld;
 const near=s.objects.filter(v=>v!==o&&v.sector===o.sector);
 const peers=hub?near:near.filter(v=>v.type==='EW');
 const paired=o.type==='Radar-B'||near.some(v=>v.type==='Radar-B');
 const pair=paired&&roofPairs[o.group];
 if(paired&&!pair)return false;
 if(pair&&pair[o.type]){
  const pads=pair[o.type].filter(([x,z])=>{
   const q={x,z};
   return dist(q,o)>=3.65&&!reserved(q,player,yard)&&near.every(v=>dist(q,v)>=5)&&peers.every(v=>dist(q,v)<=59)
  });
  if(!pads.length)return false;
  [o.x,o.z]=pick(pads);delete o.y;
  return true
 }
 const base=hub?group.v:group.targets[o.type==='AA'?0:1];
 const slots=[],height=([x,z])=>world?world.roof(x,z)-world.floor(x,z):0;
 function consider(x,z,priority=0){
  const q={x,z},a=[x,z],shift=dist(q,o);
  if(reserved(q,player,yard)||shift<3.65||near.some(v=>dist(q,v)<5)||peers.some(v=>dist(q,v)>59))return;
  if(hub&&Geo.dist(a,base)>24)return;
  // A move should never prevent the other elements from being repaired later.
  if(hub){
   if(group.targets.some(t=>Geo.dist(a,t)>59))return
  }else{
   // A narrow tower roof has only a few alternate slots at 4–6 m
   // from its centre. Leave them reachable on the next repair.
   const radius=group.type==='tower'?6:0,d=Geo.dist(a,group.v);
   if(d<5+radius||d>59-radius)return
  }
  if(Geo.bank(p,a)<2)return;
  let merit=priority+Math.min(shift,12)*.23;
  if(hub){
   if(world){
    const h=height(a);if(h<7)return;
    merit+=Math.min(h,23)*.32;
    for(const [u,v]of [[1,0],[-1,0],[0,1],[0,-1]])if(height([x+u,z+v])>h-1.6)merit+=.9
   }
  }else{
   if(world){
    const floor=world.floor(x,z);
    if(height(a)>.5)return;
    for(const [u,v]of [[1.4,0],[-1.4,0],[0,1.4],[0,-1.4]])if(world.hit(x+u,floor+1,z+v))return
   }
   for(const e of p.edges){
    if(x<Math.min(e.a[0],e.b[0])-6||x>Math.max(e.a[0],e.b[0])+6||z<Math.min(e.a[1],e.b[1])-6||z>Math.max(e.a[1],e.b[1])+6)continue;
    if(Geo.dist(a,Geo.project(a,e.a,e.b))<[5.9,4.7,3.8,3.3][e.i])return
   }
  }
  slots.push({x,z,merit})
 }
 if(hub)for(const h of p.groups)consider(...h.v,9);
 else for(const t of group.targets)consider(...t,3);
 for(const radius of (hub?[4,6,9,13,18,24]:[6,9,13,18,24])){
  for(let i=0;i<24;i++){
   const a=i*Math.PI/12;
   consider(base[0]+radius*Math.cos(a),base[1]+radius*Math.sin(a),-radius*(hub ? .19 : .33))
  }
 }
 if(!slots.length)return false;
 slots.sort((a,b)=>b.merit-a.merit);
 const at=pick(slots.filter(v=>v.merit>=slots[0].merit-2.8));
 o.x=at.x;o.z=at.z;
 return true
}
function advance(p,s,traffic,dt,player,rng=Math.random,yard=null){
 if(s.assaultReady)return;
 s.clock+=dt;
 const budget=repairBudget(s);
 for(let car of traffic.update(dt,player)){
  let o=s.objects.find(v=>v.id===car.objectId);
  if(o&&o.delivery&&car.age>=(G.DronTraffic?.MIN_HAUL??200)&&!s.won&&!s.lost){
    if(reserved(o,player,yard)){
     // Traffic already retired the truck. A new haul needs a fresh check and route.
     o.delivery=null;delete o.repairAt;o.allowed=s.clock+24;continue
    }
    restore(s,o);report(s,'Доставка завершена. Восстановлен объект.')
  }
 }
 if(s.clock<s.nextCheck||s.won||s.lost)return;
 const missing=s.objects.filter(q=>!q.active&&!q.delivery&&!repairPending(s,q));
 s.nextCheck=s.clock+24;
 if(budget.used>=2||!missing.length||s.objects.filter(q=>q.delivery).length>=2||rng()>.52)return;
 const o=pick(missing),next={...o};
 if(!nextPlace(p,s,o,player,yard))return;
 const c=traffic.cargo(o,o.type,o.id);
 if(!c){Object.assign(o,next);return}
 budget.used++;delete o.intercepted;delete o.repairAt;
 o.delivery={age:0,route:c.route,gate:c.gate};o.seen=false;
 report(s,'Замечен грузовой транспорт.')
}
function snapshot(s,traffic){
 for(let car of traffic.cars)if(car.cargo){
  let o=s.objects.find(v=>v.id===car.objectId);
  if(!o?.delivery)continue;
  const d=o.delivery;
  d.age=car.age;d.route=car.route;d.gate=car.gate;
  if(car.phase>car.age+1e-8)d.phase=car.phase;else delete d.phase;
  if(car.slip)d.slip=car.slip;else delete d.slip;
 }
}
function resume(s,traffic){
 for(let o of s.objects)if(o.delivery&&!o.active&&!traffic.cargo(o,o.type,o.id,o.delivery.gate,o.delivery)){
  o.delivery=null;delete o.repairAt;o.allowed=(s.clock||0)+24
 }
}
function intercept(s,car){
 let o=s.objects.find(q=>q.id===car.objectId);
 if(o?.delivery){o.delivery=null;o.active=false;delayRepair(s,o);o.intercepted=true;o.seen=false;report(s,'Доставка сорвана. Повторный рейс отложен на сутки.')}
}
function risk(s,key){return s.objects.some(o=>o.active&&o.type===(key==='art'?'Radar-A':'Radar-B'))?(key==='art'?.26:.18):.04}
// The hand-drawn rings on both map layers and support selection share
// one geometry. Crosses and unconfirmed deliveries never confer accuracy.
const pinKinds=['EW','AA','Radar-A','Radar-B'];
function ring(o){
 const code=pinKinds.indexOf(o.type),phase=code*5.59+o.x*.7+o.z*.14;
 return {x:o.x+5*Math.sin(phase),z:o.z+5*Math.cos(phase),phase,r:code===0?25:18}
}
function markedTarget(s,x,z){
 let selected=null,best=Infinity;
 for(const o of s.objects){
  if(!o.active||!o.seen||!pinKinds.includes(o.type))continue;
  const p=ring(o),dx=x-p.x,dz=(z-p.z)/.89,d=Math.hypot(dx-.14*dz,dz);
  // A small margin includes the uneven pen stroke and finger taps.
  if(d<=p.r*1.1&&d<best){best=d;selected=o}
 }
 return selected
}
// One response per position. A helicopter takes priority over shelling.
function airCover(s){
 return s.objects.some(o=>o.type==='Radar-B'&&!o.active)
}
function armReply(s,key,hit){
 const waiting=s.pending==='Вертолёт';
 s.quickExit=null;
 if(key==='avia'){
  s.pending='Вертолёт';
  if(!waiting&&hit&&['EW','Radar-A','Radar-B'].includes(hit.type))
   s.quickExit={trip:s.trips,target:hit.id};
 }else if(!waiting)s.pending='Арта'
}
function clearReply(s){
 s.pending=false;s.quickExit=null;s.airborne=false;s.shelling=false;
 delete s.artReply // remove the retired second slot from old saves
}
function releaseHeli(s){
 if(s.pending!=='Вертолёт')return;
 clearReply(s)
}
function exitByPickup(s){
 if(s.pending!=='Вертолёт'||!s.quickExit||s.quickExit.trip!==s.trips)return false;
 releaseHeli(s);return true
}
// Absolute game minutes include time on the desktop and waiting for dawn.
function availableAt(s,key){return s.supportUntil?.[key]||0}
// Destruction and expiry use absolute game minutes. Spending the extra
// mission does not bring its vehicle back. Midnight resets only base uses.
const specialType={9:'mobileAA',10:'himars'};
const supportKind={avia:9,art:10};
function canSpawnSpecial(state,kind,min){
 return !!specialType[kind]&&!(state.special?.[kind]?.until>min)
}
function specialDown(state,kind,min){
 if(!canSpawnSpecial(state,kind,min))return null;
 const until=min+1440;
 (state.special??={})[kind]={until,spent:false};
 return {type:specialType[kind],until}
}
function supportLeft(s,key,minutes){
 const token=s.special?.[supportKind[key]],log=s.supportDay;
 const used=log?.day===Math.floor(minutes/1440)?log[key]||0:0;
 return Math.max(0,2-used)+Number(!!token&&minutes<token.until&&!token.spent)
}
function supportLimit(s,key,minutes){
 // Show all calls used today, including yesterday’s bonus if spent after midnight.
 const log=s.supportDay;
 const used=log?.day===Math.floor(minutes/1440)?(log[key]||0)+(log[key+'Extra']||0):0;
 return supportLeft(s,key,minutes)+used
}
function exactTime(min){
 const m=Math.floor(min);
 return 'Сутки '+Math.floor(m/1440)+' · '+String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
}
function eta(min){
 const hour=Math.ceil(min/60);
 return 'Сутки '+Math.floor(hour/24)+' · '+String(hour%24).padStart(2,'0')+':00'
}
function recover(s,minutes){
 const ready=[];
 for(const key of ['art','avia'])if(availableAt(s,key)&&minutes>=availableAt(s,key)){
  delete s.supportUntil[key];ready.push(key)
 }
 for(const kind of [9,10])if(s.special?.[kind]&&canSpawnSpecial(s,kind,minutes)){
  delete s.special[kind];ready.push(specialType[kind])
 }
 return ready
}
function support(s,pack,key,x,z,rng=Math.random,minutes=minuteOf(s)){
 if(availableAt(s,key)>minutes||!supportLeft(s,key,minutes))return null;
 if(!hasRadio(s)||s.assaultReady||s.won||s.lost||!['art','avia'].includes(key))return null;
 // Each confirmed call consumes one slot, independent of outcome or volleys.
 const day=Math.floor(minutes/1440);
 if(s.supportDay?.day!==day)s.supportDay={day,art:0,avia:0};
 if((s.supportDay[key]||0)<2)s.supportDay[key]=(s.supportDay[key]||0)+1;
 else {
  s.special[supportKind[key]].spent=true;
  s.supportDay[key+'Extra']=(s.supportDay[key+'Extra']||0)+1
 }

 const fail=rng()<risk(s,key);
 const marked=markedTarget(s,x,z);
 // Keep the existing capture radius for a blind pin. Do not expose a
 // nearby hidden object in the preview, the miss film or the report.
 let subject=marked;
 if(!subject){
  let near=42;
  for(const o of s.objects){
   if(!o.active||!pinKinds.includes(o.type))continue;
   const d=Math.hypot(x-o.x,z-o.z);
   if(d<near){subject=o;near=d}
  }
 }
 const roll=fail?null:rng(),missRate=marked ? .25 : .95;
 const hit=!fail&&roll>=missRate?subject:null;
 if(fail){
  (s.supportUntil??={})[key]=minutes+1440;
  count(s,'lost',key==='art'?'Артиллерийская батарея':'Самолёт')
 }
 else if(hit)damage(s,hit,minutes);
 if(!s.assaultReady)armReply(s,key,hit);
 const msg=fail?(key==='art'?'Потеря артиллерии':'Потеря самолёта')+' · до '+eta(availableAt(s,key)):
  hit&&hit.type!=='AA'&&!s.mars?.revealed?.includes(hit.type)?'Объект уничтожен':hit?({EW:'Помехи в секторе сняты',AA:'Установка ПВО уничтожена','Radar-A':'Артрадар уничтожен','Radar-B':'Радар ПВО уничтожен'})[hit.type]:'Промах · цель не поражена';
 report(s,msg);
 return {fail,hit,subject:hit||marked,marked:!!marked,miss:!fail&&!hit,msg}
}
function end(s,inv,why){s.lost=true;s.reason=why}
const personal={radio1:'Радиостанция Р-5',video1:'Передатчик М',video2:'Передатчик L',car1:'Автомобильная РЭБ',bag1:'Рюкзак MOLLE',night1:'ПНВ',weapon1:'МР-153',weapon2:'Сайга',sat:'DroneLink'};
function loseGear(s,inv,rng=Math.random){
 const first=!s.wounds;
 s.wounds=(s.wounds||0)+1;
 const options=(s.open||[]).filter(code=>personal[code]&&(code==='sat'||code==='radio1'||inv[code.slice(0,-1)]===Number(code.slice(-1))));
 if(!options.length||(!first&&rng()>=.30))return '';
 const code=first&&options.includes('radio1')?'radio1':options[Math.floor(rng()*options.length)];
 s.open=s.open.filter(t=>t!==code);
 if(code!=='sat')inv[code.slice(0,-1)]=0;
 if(code==='bag1'&&inv.drone>5){
  s.reserveDrones=(s.reserveDrones||0)+inv.drone-5;inv.drone=5
 }
 count(s,'lost',personal[code]);return personal[code]
}
function refillReserve(s,inv){
 const n=Math.max(0,Math.min(s.reserveDrones||0,capacity('drone',inv)-inv.drone));
 if(n){s.reserveDrones-=n;inv.drone+=n}
}
function wound(s,inv,run,rng=Math.random){
 const lost=loseGear(s,inv,rng);
 if(run)run.lostGear=run.assault?[run.lostGear,lost].filter(Boolean).join(', '):lost;
 if(inv.kit<1){
  if(!run?.assault)end(s,inv,'Ранение без аптечки');
  return 'Нет аптечек'
 }
 if(run?.consumed)run.consumed.kit++;
 inv.kit--;inv.credit=Math.max(0,inv.credit-100);return 'Ранение · −1 аптечка · −100'
}
const stranded=inv=>inv.drone<1&&inv.credit<prices.drone[1];
function emergency(s,inv){
 if(s.assaultReady||s.won||s.lost)return '';
 if(stranded(inv)){end(s,inv,'Нет дронов и средств на пополнение');return s.reason}
 if(!s.aid&&inv.credit<400&&(inv.kit<3||inv.ration<2)){
  s.aid=true;inv.kit=Math.min(3,inv.kit+1);inv.ration=Math.min(2,inv.ration+1);return 'Помощь командования · пополнение запасов'
 }return ''
}
// One hop only. Measure the physical gap between oriented bodies, not
// pivot points. Long trucks can be alongside without sharing a centre.
function adjacentCars(a,cars,sizes){
 if(a.kind===8||a.friendly||!sizes?.[a.kind])return [];
 function box(c){
  const [w,,l]=sizes[c.kind],u=Math.cos(c.yaw),v=Math.sin(c.yaw);
  return {x:c.x,z:c.z,u,v,w:w/2,l:l/2}
 }
 function corners(A,B){
  let d=Infinity;
  for(let i of [-A.w,A.w])for(let j of [-A.l,A.l]){
   const x=A.x-B.x+i*A.u-j*A.v,z=A.z-B.z+i*A.v+j*A.u;
   d=Math.min(d,Math.hypot(Math.max(0,Math.abs(x*B.u+z*B.v)-B.w),Math.max(0,Math.abs(z*B.u-x*B.v)-B.l)))
  }
  return d
 }
 const A=box(a);
 return cars.filter(b=>{
  if(b===a||b.friendly||(b.kind>4&&b.kind!==10&&b.kind!==9)||!sizes[b.kind]||Math.abs(b.y-a.y)>=3||dist(a,b)>14)return false;
  const B=box(b);
  return Math.hypot(Math.min(corners(A,B),corners(B,A)),b.y-a.y)<3
 })
}
G.Campaign={count,migrateCampaign,setGameTime,repairPending,specialDown,canSpawnSpecial,supportLimit,exactTime,payout,interceptReward,adjacentCars,availableAt,supportLeft,clearReply,eta,recover,loseGear,refillReserve,airCover,exitByPickup,releaseHeli,ring,markedTarget,unitY,stranded,prices,tag,hasRadio,capacity,buy,sanitize,fresh,migrateRoads,offline,report,damage,advance,snapshot,resume,intercept,risk,support,wound,emergency,dist,names,unitNames,reward,end}
})(globalThis);
