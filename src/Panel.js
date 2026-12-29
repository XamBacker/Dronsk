let planReady=false,resumePlan,releasePlan;
function openPlans(){
'use strict';
if(planReady){resumePlan();return}
planReady=true;
const compact=innerWidth<=950||!!globalThis.matchMedia?.('(pointer:coarse)').matches;
const resolution=compact?1800:2700,display=compact?1260:1800;
const canvas=$('atlas'),ctx=canvas.getContext('2d'),base=create(resolution,resolution),art=create(resolution,resolution),bx=base.getContext('2d'),ax=art.getContext('2d');
const town=townGraph(),o={inlet:0,outlet:2,yard:4,variant:0,paths:true,names:true,build:true,power:true,heat:true,gas:true,relief:true,points:true,zones:false,heights:false,director:false,pair:[6,3],unit:90};
let p,z=1,tx=0,ty=0,hold=null,trip,oldSat=false,historical=false,running=false,which=false,size=900,elapsed=0,stamp=0,rate=4,frameKey=0,clips=null;
const on=(id,f)=>$(id).onclick=f,track=$('track').firstChild;
canvas.width=canvas.height=display;
const places=town.sites.map(s=>[s.type==='tower'?('Водонапорка '+['у станции','на севере','на западе','на востоке'][town.sites.filter(t=>t.type==='tower').indexOf(s)]):s.name,[s.x,s.y]]);
places.push(['Шахтная ветка',[287,809]],['Железнодорожный мост',town.span],['Брод',town.ford],['Плотина',town.dam],...town.trusses.map(t=>[t.name,t.v]),['Северный переезд',town.rails[0]],['Проезд у станции',town.rails[2]],['Южный переезд',town.rails[3]]);
const firstExit=places.length;
town.exits.forEach((e,i)=>places.push([e.name+' · '+e.label,town.gates[i]]));
const firstStart=places.length;
town.starts?.forEach(({x,z},i)=>places.push(['Старт во дворе № '+(i+1),[x,z]]));
places.forEach(([s,v],j)=>$('poi').add(new Option(s,j)));
$('poi').value=String(places.findIndex(x=>x[0]==='Речной мост'));
function refresh(){
 let k=canvas.width;ctx.fillStyle='#242821';ctx.fillRect(0,0,k,k);ctx.save();ctx.translate(k/2,k/2);ctx.scale(k*z/size,k*z/size);ctx.translate(tx-size/2,ty-size/2);ctx.drawImage(art,0,0,size,size);
 if(p&&trip&&elapsed>0){
 let total=trip[0].seconds+trip[1].seconds,path=elapsed>=trip[0].seconds?1:0,route=trip[path],d=elapsed-(path?trip[0].seconds:0);
 let j=1;while(j<route.times.length-1&&route.times[j]<d)j++;
 let a=route.points[j-1],b=route.points[j],u=(d-route.times[j-1])/(route.times[j]-route.times[j-1]);
 let v=Geo.mix(a,b,Math.min(1,u)),angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
 ctx.save();ctx.translate(...v);ctx.rotate(angle);ctx.scale(1/Math.sqrt(z),1/Math.sqrt(z));ctx.fillStyle='#17211e';ctx.strokeStyle='#fff9db';ctx.lineWidth=1.8;ctx.fillRect(-10,-6,20,12);ctx.strokeRect(-10,-6,20,12);ctx.fillStyle='#ffcb59';ctx.fillRect(2,-5,5,10);ctx.restore();
 CityBridges.over(ctx,p,v,route.ids[j-1]);
 track.style.width=(100*elapsed/total)+'%';track.style.background=path?'#e98cb4':'#81bffa';
 $('running').textContent=(elapsed>=total?'Финиш':path?'Выезд':'К месту запуска')+'  ·  '+Math.floor(d)+' / '+route.seconds+' с  ·  '+rate+'×';
 if(clips)$('running').textContent=path?'2 / 2   ·   Под мостом   ·   1×':'1 / 2   ·   По мосту   ·   1×';
 }
 ctx.restore();$('fit').textContent=Number(z.toFixed(1))+'×';
}
function stop(reset=true){
 frameKey++;running=false;
 if(reset){clips=null;elapsed=0;track.style.width='0%';$('running').textContent='Путь '+(o.variant+1)+' из 6  ·  Скорость просмотра '+rate+'×'}
 $('ride').textContent=elapsed&&trip&&elapsed<trip[0].seconds+trip[1].seconds?'▶ Дальше':'▶ Проехать'
}
function play(key){
 if(key!==frameKey||!running)return;
 if(mode!==5){stop(false);return}
 let t=performance.now(),total=trip[0].seconds+trip[1].seconds;
 elapsed=Math.min(total,elapsed+Math.max(0,t-stamp)*(clips?1:rate)/1000);stamp=t;
 if(clips){
  if(elapsed>clips[0][1]&&elapsed<clips[1][0])elapsed=clips[1][0];
  if(elapsed>=clips[1][1]){
    stop();refresh();$('running').textContent='Оба уровня пройдены  ·  Путь '+(o.variant+1)+' из 6';return;
  }
 }
 refresh();
 if(elapsed>=total)stop(false);else requestAnimationFrame(()=>play(key));
}
function draw(rebuild=false){
 if(mode!==5)return;
 let ratio=base.width/size;
 if(rebuild){bx.setTransform(ratio,0,0,ratio,0,0);
 if(historical)Atlas.paper(bx,town);
 else if(p)Atlas.render(bx,p,o);
 else{let img=plates[+oldSat];if(!img.naturalWidth){img.addEventListener('load',()=>{if(!p&&mode===5)draw(true)},{once:true});return}
 let t=img.width/736;bx.drawImage(img,t*18,t*18,t*700,t*700,0,0,700,700)}}
 ax.setTransform(ratio,0,0,ratio,0,0);ax.drawImage(base,0,0,size,size);
 if(p){trip=Overlay.plot(ax,p,o);
 $('yi').value=String(o.yard);
 const shown=i=>p.gateNames[i]+' · '+p.gateInfo[i];
 $('approach').textContent=shown(o.inlet)+' → двор '+(o.yard+1)+' → '+shown(o.outlet);
 const launch=p.starts?.[o.yard];
 if(launch)$('approach').textContent+=' · От пикапа до старта '+Math.round(Geo.dist([launch.x,launch.z],p.yards[o.yard]))+' м. Жёлтым отмечена остановка, стрелкой — направление взлёта.';
 $('stats').innerHTML=trip.map((r,j)=>'<div><small>'+(j?'Обратно':'Туда')+'</small>'+r.total+' м · '+r.seconds+' с</div>').join('');
 $('measure').textContent=o.unit+' м';$('radii').textContent='Пунктир обозначает начало помех в '+o.unit+' м от центра. Сплошная граница показывает потерю связи в '+String(o.unit*.75).replace('.',',')+' м.';
 const calc=route=>Math.min(...o.pair.flatMap(id=>Geo.runs(route.points).map(([a,b])=>Geo.dist(p.groups[id].v,Geo.project(p.groups[id].v,a,b)))));
 $('testzone').textContent=trip.map((r,j)=>(j?'Обратно':'Туда')+' '+(calc(r)<=.75*o.unit?'• полные помехи':calc(r)<o.unit?'• частичные помехи':'• вне зон')).join('　');
 $('jam').classList.toggle('hide',!o.zones)}
 Overlay.scaleBar(ax,size);
 if(historical){
  ax.save();ax.fillStyle='#1f2b25e8';ax.fillRect(767,865,122,26);
  ax.textAlign='center';ax.fillStyle='#fff6d8';ax.font='bold 11px Arial';ax.fillText('ДРОНСК  ·  1991',828,882);ax.restore()
 }
 refresh()
}
function routeChange(){
 o.bridge=null;
 o.inlet=+$('gi').value;o.outlet=+$('go').value;o.yard=+$('yi').value;o.variant=0;stop();draw()
}
for(let [id,v1,k]of [['gi',town.gates,'inlet'],['go',town.gates,'outlet'],['yi',town.yards,'yard']]){
 const el=$(id);v1.forEach((v,j)=>el.add(new Option(id==='yi'?(j+1):town.gateNames[j],j)));el.onchange=routeChange;el.value=String(o[k])}
function zoneOptions(){
 for(let [k,id]of ['firstZone','secondZone'].entries()){
  let el=$(id);el.innerHTML='';
  town.groups.forEach((v,i)=>{if(i!==o.pair[1-k])el.add(new Option(v.name,i))});
  el.value=String(o.pair[k]);
  el.onchange=()=>{o.pair[k]=+el.value;zoneOptions();stop();draw()}
 }
}
zoneOptions();
function load(i){
 o.bridge=null;
 historical=i===2;p=i===1?town:null;size=i===0?700:900;trip=null;stop();which=false;z=1;o.viewZoom=1;tx=ty=0;hold=null;
 Array.from($('schemes').children).forEach((el,k)=>el.classList.toggle('active',i===k));
 canvas.setAttribute('aria-label',p?'Интерактивная карта. Масштаб и перемещение, выбор въезда, двора и выезда':historical?'Дронск в 1991 году. Масштаб и перемещение':'Исходная карта. Масштаб и перемещение');
 $('old').classList.toggle('hide',!!p||historical);$('rTools').classList.toggle('hide',!p);$('legend').classList.toggle('hide',!p);
 $('info').innerHTML=historical?'<small>900 × 900 М　/　СЕВЕР ↑</small><h2>Дронск · 1991</h2><p class="hint">На северной окраине вдоль старого проезда стоят дома с огородами и магазин. Железнодорожный мост соединяет оба берега.</p>':'<small>'+size+' × '+size+' М　/　СЕВЕР ↑</small><h2>'+(p?p.title:'Исходная карта')+'</h2>'+(p?'<p class="hint">6 блокпостов · 7 просёлков · 10 дворов запуска<br>3 автодорожных моста с проездами под ними</p>':'');
 draw(true)}
for(let [k,label]of Object.entries({points:'Въезды и дворы',paths:'Маршруты',names:'Подписи',build:'Застройка',heat:'Теплотрасса',gas:'Газопровод',power:'ЛЭП',relief:'Рельеф и сетка',heights:'Высотные объекты',zones:'Зоны РЭБ',director:'Объекты игры'})){
 let l=document.createElement('label'),ip=document.createElement('input');ip.type='checkbox';ip.id='opt-'+k;ip.checked=o[k];l.append(ip,document.createTextNode(label));$('layers').append(l);
 ip.onchange=()=>{
  o[k]=ip.checked;
  if(k==='zones'||k==='director'){o.bridge=null;stop()}
  if(k==='director'&&ip.checked){o.zones=true;$('opt-zones').checked=true}
  if(k==='zones'&&!ip.checked){o.director=false;$('opt-director').checked=false}
  draw(['build','relief','power','gas','heat'].includes(k))
 }}

$('length').oninput=()=>{o.unit=+$('length').value;draw()};
Array.from($('schemes').children).forEach((el,i)=>el.onclick=()=>load(i));
on('ride',()=>{if(running)stop(false);else{
 if(elapsed>=trip[0].seconds+trip[1].seconds)stop();running=true;stamp=performance.now();$('ride').textContent='Ⅱ Пауза';play(++frameKey)
}});
on('rate',()=>{rate=rate===1?4:rate===4?8:1;$('rate').textContent=rate+'×';if(!elapsed) $('running').textContent='Путь '+(o.variant+1)+' из 6  ·  Скорость просмотра '+rate+'×';refresh()});
on('shuffle',()=>{o.bridge=null;o.variant=(o.variant+1)%6;stop();draw()});
on('satView',()=>{oldSat=!oldSat;$('satView').textContent=oldSat?'Схема 1991':'Вид сверху';draw(true)});
on('saveMap',()=>{let link=document.createElement('a');link.download=(historical?'Dronsk-1991':p?'Dronsk-900':oldSat?'Original-Ortho':'Original-1991')+'.png';link.href=art.toDataURL();link.click()});
function zoomMap(k,dx=0,dy=0){let old=z;z=Math.min(6,Math.max(1,z*k));tx+=dx*(1/z-1/old);ty+=dy*(1/z-1/old);clampMap()}
function clampMap(){
 let lim=size/2*(1-1/z);tx=Math.min(lim,Math.max(-lim,tx));ty=Math.min(lim,Math.max(-lim,ty));
 if(p&&o.viewZoom!==z){o.viewZoom=z;draw()}else refresh()
}
on('fit',()=>zoomMap(1/z));on('minus',()=>zoomMap(.71));on('plus',()=>zoomMap(1.41));
const cards={radio:'Дорога проходит между опорами вышки под кабельной эстакадой.',slab:'Отдельный панельный корпус напротив двора. Доступен для расстановки объектов в редакторе.',mine:'Под транспортёрной галереей дорога поворачивает к арке машинного зала. С юга подходят два погрузочных пути.',spoil:'Террикон образует вторую вершину за шахтным двором.',cargo:'Проезд через пакгауз и под погрузочным навесом вдоль вагонов. По разные стороны путей стоят пятиэтажный корпус и водонапорная башня.',works:'Остовы перегородили центральную дорогу. Объезды проходят под парой козловых кранов и через оба цеха.',plant:'Две разрушенные градирни со сквозным проездом через основания. Второй путь проходит под фермами котельных цехов.',elevator:'Зернопровод пересекает проезд к складу. Сквозь склад можно выехать из хозяйственного двора.',hangars:'Между двумя рядами ангаров расположен погрузочный двор. Через проломы можно выехать на северную и южную улицы.',barge:'Полузатопленное судно под северным берегом, между железнодорожным мостом и плотиной.',construction:'Башенный кран у северного въезда. Дорога идёт под лесами и сквозь открытые секции панельного дома.',court:'Длинные секционные дома с подворотнями и сквозным проездом через двор.',station:'Перрон примыкает к путям. На привокзальную улицу можно въехать с обеих сторон.'};
function poiInfo(){
 const ix=+$('poi').value,exit=town.exits[ix-firstExit],bridge=town.trusses.some(t=>t.name===places[ix][0]);
 $('trussTrip').classList.toggle('hide',!bridge);
 let info=cards[town.sites[ix]?.type]||'';
 if(exit)info=['Открытая дорога без лесополос.','Лесополоса по одной обочине.','Лесополосы по обеим обочинам.'][exit.sides.length];
 if(ix>=firstStart)info='Выберите «Показать», чтобы приблизить двор. Пикап останется на дороге, дрон стартует с земли в стороне от проезда.';
 if(bridge)info='Верхняя дорога проходит по ферменному мосту. Нижний проезд идёт под ним, без поворота между ярусами.';
 if(places[ix][1]===town.span)info='Пролёт моста обрушился в реку вместе с вагонами.';
 $('detail').textContent=info
}
$('poi').onchange=poiInfo;poiInfo();
let enlarged=false;
function expandMap(state){enlarged=state;$('mapPane').classList.toggle('maximized',state);$('enlarge').textContent=state?'×':'⛶';$('enlarge').title=state?'Свернуть карту':'Развернуть карту'}
on('enlarge',()=>expandMap(!enlarged));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&enlarged)expandMap(false)});
// Select real routes crossing both decks, then replay just the two passages at 1x.
on('trussTrip',()=>{
 if(!p)return;
 const demo=CityBridges.example(p,p.trusses.findIndex(v=>v.name===places[+$('poi').value][0]));
 if(!demo){$('detail').textContent='Для этого моста нет проезда по обоим уровням.';return}
 const b=demo.bridge;
 Object.assign(o,demo,{paths:true,zones:false,director:false});
 $('gi').value=String(o.inlet);$('yi').value=String(o.yard);$('go').value=String(o.outlet);
 for(const key of ['paths','zones','director'])$('opt-'+key).checked=o[key];
 stop();z=5.8;tx=450-b.v[0];ty=450-b.v[1];clampMap();draw();
 clips=trip.map((leg,n)=>{
  let min=Infinity,sec=0;
  for(let m=0;m<leg.ids.length;m++){
   const a=leg.points[m],v=leg.points[m+1],q=Geo.project(b.underpass,a,v),d=Geo.dist(q,b.underpass);
   if(d<min){min=d;sec=leg.times[m]+(leg.times[m+1]-leg.times[m])*Geo.dist(a,q)/Geo.dist(a,v)}
  }
  const offset=n?trip[0].seconds:0;
  return [offset+Math.max(0,sec-3.1),offset+Math.min(leg.seconds,sec+3.1)]
 });
 elapsed=clips[0][0];$('ride').onclick()
});
on('look',()=>{
 stop();const ix=+$('poi').value,[x,y]=places[ix][1];
 z=ix>=firstStart?4.4:3.4;tx=450-x;ty=450-y;
 if(ix>=firstStart){
   $('yi').value=String(ix-firstStart);o.points=true;$('opt-points').checked=true;
   routeChange()
 }
 clampMap()
});
const loc=e=>[e.offsetX*size/canvas.clientWidth-size/2,e.offsetY*size/canvas.clientHeight-size/2];
canvas.onwheel=e=>{e.preventDefault();zoomMap(Math.exp(-e.deltaY*.0017),...loc(e))};
canvas.onpointerdown=e=>{hold=[...loc(e),tx,ty];canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(!hold)return;let [x,y]=loc(e);tx=hold[2]+(x-hold[0])/z;ty=hold[3]+(y-hold[1])/z;clampMap()};
canvas.onpointerup=e=>{let [x,y]=loc(e);if(hold&&p&&o.points&&Math.hypot(x-hold[0],y-hold[1])<6){let v=[size/2+x/z-tx,size/2+y/z-ty],i=globalThis.VitokStarts?VitokStarts.nearest(p,...v,16):p.yards.findIndex(a=>Geo.dist(a,v)<16),j=p.gates.findIndex(a=>Geo.dist(a,v)<18);if(i>=0)$('yi').value=String(i);if(j>=0){$(which?'go':'gi').value=String(j);which=!which}if(i>=0||j>=0)routeChange()}hold=null};
canvas.onpointercancel=()=>hold=null;
releasePlan=()=>{
 if(!compact)return;
 if(running)stop(false);
 base.width=base.height=art.width=art.height=canvas.width=canvas.height=1;
};
resumePlan=()=>{
 if(base.width!==1)return;
 base.width=base.height=art.width=art.height=resolution;
 canvas.width=canvas.height=display;draw(true)
};
load(1);

}
function townGraph(){return VitokStarts.prepare(plans[0].nodesList?plans[0]:Geo.prepare(plans[0]))}
FieldDesk.mount();
choose(4);
