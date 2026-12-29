/* One retained, fixed-FOV tablet in the Vitok coordinate system. The
   original DOM remains the authority for purchases, locks, settings and maps. */
(function(G){
'use strict';
if(!document.body?.appendChild)return;
const F=FieldDesk,inv=F.inventory(),native=G.Android,doc=document,buttons=[];
const {min,max,round,abs,hypot,sin,cos,PI,atan2}=Math,clamp=(n,a,b)=>min(b,max(a,n));
const layer=doc.createElement('canvas'),g=layer.getContext('2d'),prefs='dronsk.vr.lenses.1';
const gold='#ffc086',snow='#f5f5ee',muted='#bcc8d6',teal='#83e5cd',red='#ffac9a',black='#161d26';
const mono='Menlo,Consolas,monospace',sans='Arial,sans-serif',base={ipd:64,height:0,scale:92};
const params=[['ipd','Между центрами',54,76,1,' мм'],['height','Высота',-10,10,1,'%'],['scale','Размер',70,106,2,'%']];
let optics={...base},pending,axis=0,active=false,ticket=0,stamp=0,previous='',lock='',hover='',dwell=0;
let lastPose=null,zero=null,look={x:0,y:0},cursor=null,source='',page=0,scroll=0,cool=0,guard=null;
let axes=[0,0],drag=null,eyeSet=[],pauseSensor=false,wasDown=false,tClick=0,sub=0;
const tablet=G.StereoDesk?.create(mapTarget);
function flat(){inv.view=0;F.save();sync()}
const wrap=a=>Math.atan2(sin(a),cos(a)),sep=2400*25.4/405;
try{
 const o=JSON.parse(localStorage.getItem(prefs)||'{}');
 for(const [k,,lo,hi] of params)if(Number.isFinite(o[k]))optics[k]=clamp(o[k],lo,hi)
}catch{}
layer.id='dronStereo';layer.hidden=true;layer.setAttribute('aria-label','Планшет VR');
function fit(){
 if(!GAME)return;
 // The stereo scene and the flight HUD share the same canvas bounds.
 // Each half is centered on its lens and is at least one diameter wide.
 const p=$('play').style,{offset,y,size}=eyeFrame(innerWidth,innerHeight,optics);
 p.setProperty('--viewWidth',4*offset+'px');
 p.setProperty('--viewHeight',size+'px');p.setProperty('--viewMid',y+'px');
 p.setProperty('--eyeOffset',offset+'px');p.setProperty('--eyeRadius',size/2+'px')
}
function center(){
 zero=null;cursor=null;look={x:0,y:0};guard={...look};dwell=0;hover=lock='';cool=.25
}
function orientation(e){
 if(!active||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
 const k=PI/180,b=e.beta*k,h=e.gamma*k,x=-sin(h),y=sin(b)*cos(h),z=-cos(b)*cos(h);
 const angle=(G.screen?.orientation?.angle??G.orientation??0)*k;
 const right=-cos(b)*sin(h),top=sin(b),reach=hypot(x,y);
 if(reach<.015&&!lastPose)return;
 lastPose=[reach<.015?lastPose[0]:atan2(x,y)-(e.alpha||0)*k,atan2(z,reach),atan2(-right*cos(angle)+top*sin(angle),right*sin(angle)+top*cos(angle)),Number(!Number.isFinite(e.alpha))]
}
function listen(on){
 native?.setInputActive?.(on);native?.setHeadTracking?.(on);
 if(native?.pose)return;
 if(on)G.addEventListener('deviceorientation',orientation);
 else G.removeEventListener('deviceorientation',orientation)
}
function release(){
 if(!active)return;
 cancelAnimationFrame(ticket);ticket=0;active=false;pushRegions.length=0;layer.hidden=true;lastPose=drag=null;
 tablet?.dispose();doc.body.classList.remove('stereoMenu');$('phoneLayout').disabled=false;
 listen(false);axes=[0,0];buttons.length=0;previous='';stamp=0
}
function calibrate(){pending={...optics};axis=0;sync()}
function cancelTune(){pending=null;sync()}
function back(){if(pending){cancelTune();return true}return false}
function sync(){
 tablet?.invalidate();
 const owner=GAME&&$('mission').open?$('mission'):$('window').open?$('window'):doc.body;
 if(G.DronGame?.motionPending?.()||(!inv.view&&!pending)||doc.hidden||owner===doc.body&&G.DronGame?.active())return release();
 if(layer.parentNode!==owner)owner.appendChild(layer);
 if(!active){
  active=true;layer.hidden=false;recenter();doc.body.classList.add('stereoMenu');
  $('phoneLayout').disabled=true;listen(true);stamp=0;ticket=requestAnimationFrame(paint)
 }
 fit()
}
function route(){
 if(pending)return 'calibrate';
 if(GAME&&$('mission').open)return 'mission';
 if($('window').open)return F.panel().app;
 return mode===4?'home':'viewer'
}
function navigate(id){
 const node=$(id);if(!node?.disabled)node?.click?.()
}
function go(name){return ()=>$('window').onclick({target:{closest:()=>({dataset:{go:name}})}})}
function cmd(name){return ()=>$('mBody').onclick({target:{closest:()=>({dataset:{cmd:name}})}})}
function button(id,x,y,w,h,label,act,style='',size=21,disabled=false){
 const hot=hover===id&&!disabled,main=style==='gold',soft=style==='on',danger=style==='warn';
 if(!disabled)buttons.push({id,x,y,w,h,act});
 if(style==='berry'||style==='berrySoft'){
  const primary=style==='berry';
  let fill=disabled?'#2a2438':hot?'#5c2a68':'#382140';
  if(primary&&!disabled){
   fill=g.createLinearGradient(x-w/2,y-h*.3,x+w/2,y+h*.3);
   fill.addColorStop(0,'#dd008d');fill.addColorStop(.54,'#ae04c1');fill.addColorStop(1,'#7215d4')
  }
  box(x,y,w,h,fill,hot?'#ffdeff':disabled?'#4b3b58':primary?'#df69e8':'#9753a4',13);
  text(label,x,y+1,size,disabled?'#beafca':primary?'#fff':'#f6ceff',w-12,650);
  return
 }
 const fill=disabled?'#1a2236':hot?snow:main?gold:soft?'#524136':danger?'#482d2b':'#28314c';
 box(x,y,w,h,fill,hot?gold:soft?'#ffc888':disabled?'#30394d':'#505c73',13);
 text(label,x,y+1,size,disabled?'#98a4be':hot||main?black:danger?red:soft?'#ffcd97':snow,w-12,650)
}
function box(x,y,w,h,ink,line,r=13){
 g.beginPath();if(g.roundRect)g.roundRect(x-w/2,y-h/2,w,h,r);else g.rect(x-w/2,y-h/2,w,h);
 if(ink){g.fillStyle=ink;g.fill()}if(line){g.strokeStyle=line;g.lineWidth=1.5;g.stroke()}
}
function text(value,x,y,size,color=snow,limit=800,bold=500,align='center',face=sans){
 g.font=round(bold/100)*100+' '+size+'px '+face;g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';
 g.fillText(String(value??''),x,y,max(6,limit))
}
function time(){const n=Math.floor(nowMin);return ('0'+Math.floor(n/60)).slice(-2)+':'+('0'+n%60).slice(-2)}
function tag(s,x,y,tint=muted){text(s,x,y,16,tint,255,700,'center',mono)}
function exitDesk(){navigate('closeWindow')}
function switchApp(key){return ()=>F.open(key)}
function art(k){
 const icon=images.get(k);return icon?.complete&&icon.naturalWidth?icon:null
}
const images=new Map();
if(G.Image&&G.avatar44){
 const face=new Image;images.set('profileBanana',face);face.src=G.avatar44('banana')
}
function banana(x,y,diameter){
 const face=art('profileBanana');if(!face)return;
 g.save();g.beginPath();g.arc(x,y,diameter/2,0,Math.PI*2);g.clip();
 g.drawImage(face,x-diameter/2,y-diameter/2,diameter,diameter);g.restore()
}
function svgImage(k,node){
 if(!node||images.has(k)||!node.outerHTML||!G.Image)return;
 const height=k.startsWith('app')||k.startsWith('sym')?228:152;
 const src=node.outerHTML.replace(/^<svg([^>]*)>/,(_,a)=>'<svg xmlns="http://www.w3.org/2000/svg" width="228" height="'+height+'"'+a.replace(/ (?:width|height|xmlns)="[^"]*"/g,'')+'>');
 const im=new Image;images.set(k,im);im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(src)
}
// Rasterize one shared sheet per palette. In panorama coordinates it holds
// the hills (0..624), smoke and quad tiles, then the foreground (960..1600).
let backgroundSource,wall,backdrop,loadingSky=false,wallSlot=-1,driftFrame=-1;
const plumes=[],quads=[];
function skySheet(src){
 const defs=src.slice(0,src.indexOf('</defs>')+7);
 const clouds=src.slice(src.indexOf('<g class="frontClouds">'),src.indexOf('<g id="dayStar">'));
 const land=src.slice(src.indexOf('</g>',src.indexOf('id="moonStar"'))+4);
 const [hills,motion,town]=land.split(/<!--(?:drift|town)-->/);
 let sprites='';
 for(const [tag,x,y,i] of motion.matchAll(/<g class="fieldSmoke"[^>]+translate\((\S+) (\S+)\)"><g id="smokeMotion(\d+)">.*?<\/g><\/g>/g)){
  plumes[i]={x:+x,y:+y};
  sprites+=tag.replace(/translate\([^)]+\)/,'translate('+(i*224+160)+' 856) scale(.7)')
 }
 for(const [tag,i,x,y] of motion.matchAll(/<g id="airMotion(\d+)"><g transform="translate\((\S+) (\S+)\) .*?<\/g><\/g>/g)){
  quads[i]={x:+x,y:+y};
  sprites+=tag.replace(/translate\([^)]+\)/,'translate('+(i*160+80)+' 912)')
 }
 const sheet=defs.replace('1600 960','1600 1600').replace('<svg ','<svg width="1400" height="1400" ')+
  clouds+hills+sprites+'<g transform="translate(0 640)">'+town.replace('</svg>','</g></svg>');
 // Some Canvas SVG decoders paint object-bounds radial gradients solid
 // black. A transformed unit circle keeps the fog and river glint portable.
 return sheet.replace(/<radialGradient /g,'<radialGradient gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" ')
  .replace(/<ellipse ([^>]*?)cx="([^"]+)" cy="([^"]+)" rx="([^"]+)" ry="([^"]+)" fill="url\(#/g,
   (_,attrs,x,y,w,h)=>'<circle '+attrs+'transform="translate('+x+' '+y+') scale('+w+' '+h+')" r="1" fill="url(#')
}
function paintSky(g,seconds){
 g.save();g.translate(-704,-420);g.scale(1408/1600,906/960);
 g.drawImage(wall,0,0,1400,546,0,0,1600,624);
 for(let i=0;i<plumes.length;i++){
  const v=plumes[i],[shear,scale]=Horizon.drift(i,seconds,true);
  g.save();g.translate(v.x,v.y);g.transform(1,0,shear,scale,0,0);
  g.drawImage(wall,i*196,553,196,210,-160/.7,-224/.7,224/.7,240/.7);g.restore()
 }
 g.save();g.translate(888,442);g.scale(.47,.44);
 for(let i=0;i<quads.length;i++){
  const v=quads[i],[dx,dy]=Horizon.drift(i,seconds,false);
  g.drawImage(wall,i*140,763,140,70,v.x+dx-80,v.y+dy-40,160,80)
 }
 g.restore();
 g.drawImage(wall,0,840,1400,560,0,320,1600,640);
 g.restore()
}
// Both eyes sample the same frame at 20 Hz. A shop window occludes the
// formation and the central valley, so reuse the last view until it closes.
function wallpaper(live=true){
 const frame=Math.floor(stamp/50);
 if(!backdrop){backdrop=doc.createElement('canvas');backdrop.width=backdrop.height=952}
 if(driftFrame<0||live&&frame!==driftFrame){
  driftFrame=frame;
  renderBackdrop(backdrop.getContext('2d'),frame*.05)
 }
 g.drawImage(backdrop,-476,-476)
}
function renderBackdrop(g,seconds){
 g.setTransform(1,0,0,1,476,476);
 const hr=nowMin/60,slot=Math.floor(nowMin/5);
 if(!backgroundSource)backgroundSource=skySheet(Horizon.scenery());
 if(G.Image&&!loadingSky&&slot!==wallSlot){
  const el={style:{setProperty(k,v){this[k]=v}},querySelector(){return {style:{},setAttribute(){}}}};
  Horizon.colorize(el,hr);
  const svg=backgroundSource.replace(/var\((--p\d+)\)/g,(_,k)=>el.style[k]);
  loadingSky=true;wallSlot=slot;
  const pic=new Image();
  pic.onload=()=>{
   if(!wall){wall=doc.createElement('canvas');wall.width=wall.height=1400}
   const ctx=wall.getContext('2d');
   ctx.clearRect(0,0,1400,1400);ctx.drawImage(pic,0,0);
   driftFrame=-1;
   loadingSky=false;pic.onload=null
  };
  pic.onerror=()=>{loadingSky=false};
  pic.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  if(pic.complete&&pic.naturalWidth)pic.onload?.()
 }
 const colors=$('skyline').style;
 const p=i=>colors.getPropertyValue?.('--p'+i)||colors['--p'+i]||'#2f4c70';
 const grd=g.createLinearGradient(0,-265,0,85);
 [0,.28,.59,.78,.9,1].forEach((a,i)=>grd.addColorStop(a,p(i)));
 g.fillStyle=grd;g.fillRect(-476,-476,952,952);
 // The daytime panorama and the night sky use the same local game clock.
 const day=hr>=5&&hr<21,a=(day?hr-13:(hr+11)%24-12)*PI/(day?16:8);
 const x=18+63*sin(a),y=40-(day?162:148)*cos(a);
 if(!day){
  g.fillStyle='#fffe';
  for(let i=1;i<76;i++)g.fillRect(298*sin(i*155),-131+132*sin(i*91),1,1)
 }
 const glow=g.createRadialGradient(x,y,0,x,y,day?154:62);
 glow.addColorStop(0,day?p(4):'#e6f4ff80');glow.addColorStop(1,'#ffe0ad00');
 g.fillStyle=glow;g.fillRect(x-156,y-156,312,312);
 g.fillStyle=day?p(12):'#e4f2ff';g.beginPath();g.arc(x,y,day?38:14,0,PI*2);g.fill();
 if(!day){g.fillStyle=p(1);g.beginPath();g.arc(x+5,y-4,12,0,PI*2);g.fill()}
 if(wall)paintSky(g,seconds);
 const tint=g.createLinearGradient(0,-270,0,270);
 tint.addColorStop(0,'#00082052');tint.addColorStop(.42,'#040d1c10');tint.addColorStop(.76,'#060b21c9');tint.addColorStop(1,'#04091cf2');
 g.fillStyle=tint;g.fillRect(-476,-476,952,952)
}
function glyph(id,x,y,sz,color=snow){
 const key='sym'+id+color;
 if(!images.has(key)){
  const svg=id==='trophy'?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 3h10v5c0 11-10 11-10 0ZM7 5H3q0 7 5 7m9-7h4q0 7-5 7M12 16v5m-5 0h10"/></svg>':drawIcon(id);
  svgImage(key,{outerHTML:svg.replace(/currentColor/g,color)})
 }
 const image=art(key);if(image)g.drawImage(image,x-sz/2,y-sz/2,sz,sz)
}
function region(id,x,y,w,h,act){
 buttons.push({id,x,y,w,h,act});
 if(id===hover)box(x,y,w,h,'#ffffff14',gold,16)
}
function home(){
 const n=nowMin/60,day=n<5||n>=21?'Ночь':n<9?'Утро':n<17?'День':'Вечер';
 g.save();box(0,0,952,952,null,null,1);g.clip();wallpaper();
 const white='#fbfcff';
 region('flat',-185,-205,144,44,()=>{inv.view=0;F.save();sync()});
 box(-185,-205,144,44,'#0a142d59','#ffffff40',13);
 glyph('back',-234,-205,22);text('Экран',-178,-204,22,white,90,600);
 const meter=G.DeviceBattery,level=meter?.level(),charging=meter?.charging();
 glyph('wifi',87,-205,24);text(meter?.text()||'—',137,-204,19,white,59,700);
 box(187,-205,33,17,null,white,4);box(206,-205,3,7,white,null,2);
 if(level>0)box(174+13*level,-205,26*level,11,charging?teal:level<=.15?red:white,null,2);
 if(charging)text('ϟ',188,-204,16,level>.55?black:teal,14,800);
 region('full',238,-205,51,46,()=>navigate('fullTablet'));glyph('expand',238,-205,27);
 region('time',-148,-99,230,129,switchApp('time'));
 g.save();g.shadowColor='#081831b0';g.shadowBlur=10;
 text(time(),-146,-115,75,white,215,300);
 glyph(day==='Ночь'?'moon':day==='День'?'sun':'dusk',-237,-56,23,gold);
 text(day+' · Сутки '+F.getDay(),-133,-55,21,white,179,650);g.restore();
 box(136,-136,256,61,'#161d32ed','#f6c69188',16);
 region('bank',136,-136,256,61,switchApp('bank'));
 glyph('bank',33,-137,26,gold);text('FPV Банк',49,-136,19,snow,94,700,'left');
 text(F.money(inv.credit),249,-136,21,gold,103,700,'right');
 box(136,-61,256,72,'#161d32e6','#eaf1ff44',16);
 region('stock',136,-61,256,72,switchApp('market'));
 const supplies=[['drone',inv.drone,'#a1dbff'],['kit',inv.kit,'#ff989b'],['ration',inv.ration,'#ffe09f']];
 for(let i=0;i<3;i++){const x=54+i*82;glyph(supplies[i][0],x-14,-61,33,supplies[i][2]);text(supplies[i][1],x+17,-60,28,white,27,700)}
 const icons=[['mars','МАРС','#502027','#200e19'],['video','Drin Dron','#373744','#080812'],['market','ДронМаркет','#dd008d','#7215d4'],['maps','DroneMaps','#639451','#008582'],['master','ДронМастер','#5aebfe','#3d5ada'],['settings','Настройки','#cbd1db','#4d5568']];
 for(let i=0;i<icons.length;i++){
  const [k,s,c,v]=icons[i],x=(i-2.5)*92;
  const disabled=k==='video'&&!F.canWatch();
  if(!disabled)region(k,x,74,89,116,switchApp(k));
  const sg=g.createLinearGradient(x-32,21,x+32,97);sg.addColorStop(0,c);sg.addColorStop(1,v);
  g.save();if(disabled)g.globalAlpha=.6;box(x,61,68,68,sg,'#ffffff63',16);g.clip();
  svgImage('app'+k,$('dock').querySelector?.('[data-app="'+k+'"] svg'));
  const icon=art('app'+k),sz=k==='maps'||k==='mars'?68:62;if(icon)g.drawImage(icon,x-sz/2,61-sz/2,sz,sz);g.restore();
  if(k==='mars'){
   const n=$('marsCount');
   if(n&&!n.hidden&&n.textContent){
    box(x+27,30,n.textContent.length>1?39:28,28,'#fff2e8','#a82e1c',14);
    text(n.textContent,x+27,31,18,'#992610',34,800)
   }
  }
  if(disabled){
   box(x+26,86,24,24,'#212734','#ffffff66',12);glyph('lock',x+26,86,15,white);
   text('Нужен DroneLink',x,135,13,gold,90,600)
  }
  text(s,x,115,18,disabled?muted:white,82,650)
 }
 if(GAME){
  button('goOps',-163,189,190,68,'Операция',()=>navigate('goOps'),'gold',25);
  button('goHunt',57,189,233,68,'Свободная охота',()=>navigate('goHunt'),'',23);
  button('ranks',223,189,70,68,'',()=>navigate('ranks'));glyph('trophy',223,189,34,hover==='ranks'?black:gold)
 }else button('workshop',0,189,307,64,'Мастерская',switchApp('shelf'),'gold',25);
 glyph('pin',-45,244,18,muted);text('Дронск',9,245,17,muted,88,600);g.restore()
}
function heading(title,backAction,span=508,market=false){
 box(0,0,952,952,'#161d32','#61718e',22);
 text(title,-span/2,-216,29,snow,market?210:span-148,750,'left');
 if(backAction)button('back',span/2-53,-216,106,47,'Назад',backAction,market?'berrySoft':'',21);
 else text(time(),span/2,-216,20,gold,110,700,'right',mono);
 box(0,-181,span,1,'#435062',null,0)
}
function tabs14(titles,chosen,cmdName,y=-146,market=false){
 const step=520/titles.length;
 titles.forEach((v,i)=>button(cmdName+i,(i+.5)*step-260,y,step-7,50,v,go(cmdName+'-'+i),market?(chosen===i?'berry':'berrySoft'):chosen===i?'on':'',22))
}
function group14(m,[k,label,options],y){
 text(label,-253,y,21,muted,133,600,'left');
 const width=370/options.length;
 options.forEach((v,i)=>{
  const locked=m.app==='master'&&(!m.available(k,i)||k==='bag'&&!i&&inv.drone>5);
  const x=-114+(i+.5)*width;
  const crate=k==='load'&&G.TabletArt?.pack?.['load/'+i];
  if(crate&&!images.has('load'+i)&&G.Image){const img=new Image;images.set('load'+i,img);img.src=crate}
  const pic=crate&&art('load'+i);
  button(k+i,x,y,width-6,50,pic?'':v,go('set-'+k+'-'+i),m.draft[k]===i?'on':'',21,locked);
  if(pic){
   g.drawImage(pic,x-18,y-23,36,23);
   text(v,x,y+11,16,locked?muted:hover===k+i?black:snow,width-12,650)
  }
  if(locked)glyph('lock',x+width/2-11,y-16,13,'#abb3cc')
 })
}
function footer14(leftText,leftAct,disabled=false){
 button('aux',-129,209,246,59,leftText,leftAct,leftText==='ДронМаркет'?'berry':'',22,disabled);
 button('apply',129,209,246,59,'Сохранить',go('apply'),'gold',23)
}
function master(m){
 if(m.huntOnly){
  heading('ДронМастер · Охота',exitDesk);
  text('Снаряжение для свободной охоты',0,-146,21,muted,495);
  m.groups[0].forEach((row,i)=>group14(m,row,-88+i*57));
  return footer14('Отмена',go('cancel'))
 }
 heading('ДронМастер',exitDesk);tabs14(['Дрон','Пикап'],m.page,'tab');
 m.groups[m.page].forEach((row,i)=>group14(m,row,-88+i*57));
 if(m.page){
  const ready=m.available('radio',1),ink=ready?teal:muted;
  text('Рация Р-5',-253,140,21,muted,133,600,'left');
  box(71,140,364,47,ready?'#173438':'#131c2d',ready?'#368376':'#384461',12);
  glyph(ready?'check':'lock',1,140,21,ink);
  text(ready?'На связи':'Не куплена',84,140,21,ink,133,650)
 }
 footer14('ДронМаркет',go('market'))
}
function settings(m){
 const d=m.draft;heading('Настройки',exitDesk);
 tabs14(d.view?['Игра','Ввод']:['Игра','Ввод','Оси'],m.prefs,'prefs');
 if(!m.prefs){
  m.common.forEach((row,i)=>group14(m,row,-88+i*57));
  button('lenses',-128,143,246,48,'Настроить VR',calibrate,'',21);
  button('equipment',128,143,246,48,'ДронМастер',go('equipment'),'',21,!!$('pane').querySelector('[data-go="equipment"]')?.disabled)
 }else if(m.prefs===1){
  if(d.view){
   text('Обзор поворотом головы',0,-44,27,snow,500,700);
   text('Курсор центрируется при входе и на паузе.',0,18,21,muted,503);
   text('Пауза 0,85 с · в пикапе вниз, в полёте вверх.',0,63,21,muted,503)
  }else{
   m.manual.forEach((v,i)=>button('control'+i,0,-94+i*61,490,53,v,go('set-control-'+i),i===d.control?'on':'',23));
   if(d.control===0){
    button('slower',-165,98,93,53,'−',go('less-S'));text('Свайп '+d.sensitivity+'%',0,98,23);button('faster',165,98,93,53,'+',go('more-S'))
   }
  }
 }else{
  ['X','Y'].forEach((a,i)=>{
   const y=-53+i*87;
   text(i?'Высота':'Курс',-252,y,21,snow,98,600,'left');
   for(const k of [-1,1])button((k>0?'more-':'less-')+a,-28+80*k,y,58,56,k>0?'+':'−',go((k>0?'more-':'less-')+a));
   text(d['gain'+a]+'%',-28,y,20,gold,88,700);
   button('flip'+a,175,y,151,55,'Инверсия',go('flip-'+a),d['flip'+a]?'on':'',19)
  });button('neutral',0,126,262,53,'Сброс осей',go('neutral'))
 }
 footer14('По умолчанию',go('settingsReset'))
}
function market(m){
 const i=m.shopItems[m.shopIndex],p=m.catalog[i];
 const total=m.cart.reduce((n,v,i)=>n+m.priceOf(m.catalog[i])*v,0),full=total>inv.credit;
 const status=$('cartNote').textContent;
 const ink='#241b32',hint='#62576d',berry='#a00b92',line='#e5dcea';
 function wash(x,y,w,h,from,to){
  const fill=g.createLinearGradient(x-w/2,y-h/2,x+w/2,y+h/2);
  fill.addColorStop(0,from);fill.addColorStop(1,to);return fill
 }
 function itemButton(id,x,y,w,h,label,act,style,size,disabled=false){
  const hot=id===hover&&!disabled,main=style==='primary'||style==='basket',chosen=style==='selected',circle=style==='round';
  if(!disabled)buttons.push({id,x,y,w,h,act});
  const radius=circle?min(w,h)/2:21;
  const fill=disabled?'#eeeaf2':main?wash(x,y,w,h,'#cc007d','#7814c9'):hot?'#ffe0f4':chosen?'#fce5f6':'#fff';
  const fg=disabled?'#716679':main?'#fff':chosen||circle||style==='soft'?berry:ink;
  box(x,y,w,h,fill,main&&!disabled?null:chosen?'#f6b6e4':line,radius);
  if(chosen)box(x,y+h/2-9,43,5,berry,null,3);
  if(hot)box(x,y,w-6,h-6,null,main?'#fff':berry,radius-3);
  if(style==='basket'){glyph('bag',x-66,y,25,fg);text(label,x+16,y,size,fg,w-56,650)}
  else text(label,x,y-(chosen?2:0),size,fg,w-16,chosen||main?700:600)
 }
 wallpaper(false);
 g.fillStyle='#180e32a6';g.fillRect(-476,-476,952,952);
 box(0,-12,786,768,'#faf9fc',null,38);
 const top=wash(0,-340,786,112,'#c326b5','#7422c8');
 box(0,-340,786,112,top,null,38);g.fillStyle=top;g.fillRect(-393,-328,786,44);
 box(0,-4,548,370,'#fff',line,27);
 box(0,-84,532,195,wash(0,-84,532,195,'#fff0f6','#f3edff'),null,21);
 svgImage('appmarket',$('dock').querySelector?.('[data-app="market"] svg'));
 const logo=art('appmarket');
 if(logo)g.drawImage(logo,-136,-376,60,60);
 else text('DM',-106,-345,31,'#fff',72,800);
 text('ДРОНМАРКЕТ',-121,-304,19,'#fff',136,700);
 text('Баланс',100,-348,20,'#fff',104,550);
 text(F.money(inv.credit),100,-321,25,'#fff',110,700);
 itemButton('back',0,-335,84,82,'×',exitDesk,'round',44);
 const slots=[[-174,132],[-12,176],[163,162]];
 m.sections.forEach((s,j)=>itemButton('group'+j,slots[j][0],-233,slots[j][1],75,s.label,go('group-'+j),m.category===j?'selected':'tab',21));
 if(p){
  const n=m.cart[i],left=m.countLeft(p),off=!left;
  const preview=$('pane').querySelector('[data-sku="'+i+'"]')?.querySelector?.('.packshot');
  const svg=preview?.querySelector?.('svg'),key='m'+i;
  if(svg)svgImage(key,svg);
  const img=preview?.querySelector?.('canvas')||art(key);
  if(img?.width||img?.naturalWidth){
   const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
   const scale=min(412/iw,195/ih);
   g.drawImage(img,-iw*scale/2,-84-ih*scale/2,iw*scale,ih*scale)
  }
  text(p.name,0,45,36,ink,480,750);
  text(p.desc,0,81,23,hint,492,550);
  const availability=off?(p.key==='radio'?'На руках':p.once?'Куплено':'Запас полон'):
   p.boxed?'за коробку':p.once?'за штуку':inv[p.key]+' / '+(inv[p.key]+left);
  text(F.money(m.priceOf(p)),-10,124,36,off?hint:'#b20ea5',178,750,'right');
  text(availability,10,124,23,hint,180,550,'left');
  text((m.shopIndex+1)+' / '+m.shopItems.length,0,161,21,hint,136,600);
  for(const d of [-1,1])itemButton(d<0?'prevPage':'nextPage',d*335,0,84,92,d<0?'‹':'›',go(d<0?'shopPrev':'shopNext'),'round',46,m.shopItems.length<2);
  if(!n||p.once){
   const label=off?(p.once?'Нет в наличии':'Запас полон'):n?(p.boxed?'Убрать коробку':'Убрать из корзины'):'В корзину';
   itemButton((n?'minus':'buy')+i,-116,261,218,82,label,go((n?'dec-':'inc-')+i),n?'soft':off?'primary':'basket',23,off)
  }else{
   itemButton('minus'+i,-192,261,74,82,'−',go('dec-'+i),'soft',32);
   text(n,-116,261,26,ink,68,700);
   itemButton('plus'+i,-40,261,74,82,'+',go('inc-'+i),'primary',32,n>=left)
  }
 }else text('Ничего не найдено',0,0,26,ink);
 text(status||(!total?'Корзина пуста':'В корзине '+m.cart.reduce((a,b)=>a+b,0)+'  ·  '+F.money(total)),0,202,23,full?'#af2039':ink,424,650);
 if(total)itemButton('empty',335,-100,84,80,'Сброс',go('empty'),'round',18);
 itemButton('order',116,261,218,82,'Заказать',go('buy'),'primary',23,!total||full)
}
function tune(side){
 // Keep the lens alignment circles visible behind the controls.
 tag('КАЛИБРОВКА VR',0,-216,gold);
 const [k,title,lo,hi,d,unit]=params[axis];
 button('axis',0,-144,381,55,title+'   '+pending[k]+unit,()=>axis=(axis+1)%3);
 button('minus',-166,0,75,68,'−',()=>pending[k]=max(lo,pending[k]-d));
 button('plus',166,0,75,68,'+',()=>pending[k]=min(hi,pending[k]+d));
 g.strokeStyle=teal;g.lineWidth=4;g.beginPath();g.arc(0,0,57,0,2*PI);g.stroke();
 g.beginPath();g.moveTo(-44,0);g.lineTo(44,0);g.moveTo(0,-44);g.lineTo(0,44);g.stroke();
 tag(side<0?'L':'R',0,86,snow);
 text('Нажмите на параметр для смены',0,131,18,muted,443);
 button('cancel',-123,201,224,57,'Отмена',cancelTune);
 button('tuned',123,201,224,57,'Готово',()=>{optics=pending;try{localStorage.setItem(prefs,JSON.stringify(optics))}catch{}cancelTune()},'gold')
}
function paragraph(s,x,y,width,height,font=22,color=muted){
 if(!s)return;
 let lines,size=font;
 do{
  lines=[];let line='';
  g.font='500 '+size+'px '+sans;
  for(const a of s.trim().split(/\s+/)){
   const v=line?line+' '+a:a;
   if(line&&g.measureText(v).width>width){lines.push(line);line=a}else line=v
  }
  if(line)lines.push(line);
  if(lines.length*size*1.25<=height||size<=15)break;
  size--
 }while(true);
 const dy=min(size*1.25,height/lines.length);
 lines.forEach((v,i)=>text(v,x,y+(i+.5)*dy,size,color,width,500,'left'))
}
// sheet is the per-eye canvas, including the countryside outside the
// city. Only the playable part accepts a pin. Never select behind text
// or a locked command, even when dwelling on that spot.
function mapTarget(map,sheet,blocked){
 const area=map.layout().area;
 return {
  id:'location',x:sheet.x+area.x*sheet.w/900,y:sheet.y+area.y*sheet.h/900,
  w:area.w*sheet.w/900,h:area.h*sheet.h/900,
  accepts:(x,y)=>!blocked.some(b=>abs(x-b.x)<=b.w/2&&abs(y-b.y)<=b.h/2),
  act:(x,y)=>map.pick(.5+(x-sheet.x)/sheet.w,.5+(y-sheet.y)/sheet.h)
 }
}
// Canvas fallback uses the same radial layout as the mirrored HTML tablet.
function mapScreen(map,actions,title,stats,notes,closable){
 const sheet={x:0,y:0,w:952,h:952},scale=sheet.w/900;
 const bare=G.DronGame.clearMap(),layout=map.layout(),blocked=[];
 g.save();g.scale(scale,scale);g.drawImage($('planMap'),-450,-450,900,900);
 g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
 g.strokeStyle='#13202bea';
 function label(rect,value,color='#fff',id='',act=null){
  if(!rect||!value)return;
  const {x,y,w,h,size}=rect,over=act&&id===hover;
  const box={x:x*scale,y:y*scale,w:w*scale,h:h*scale};
  blocked.push(box);
  if(act)buttons.push({...box,id,act});
  // The actual icon is shared by the map canvas and the HTML overlay.
  if(id==='sat'){
   if(over){g.beginPath();g.arc(x,y,w*.47,0,Math.PI*2);g.strokeStyle='#90ffd1';g.lineWidth=2;g.stroke();g.strokeStyle='#13202bea'}
   return
  }
  const rows=value.split('\n'),dy=min(1.05*size,h/rows.length);
  g.font='bold '+size+'px '+sans;
  g.fillStyle=over?'#90ffd1':color;
  g.lineWidth=max(2,size*.18);
  rows.forEach((s,i)=>{
   const cy=y+(i-(rows.length-1)/2)*dy;
   g.strokeText(s,x,cy,w-3);g.fillText(s,x,cy,w-3)
  })
 }
 if(!bare){
  if(closable)label(layout.buttons.back,'Назад','#fff','back',()=>navigate('dismiss'));
  label(layout.title,title);label(layout.note,notes)
 }
 for(const b of actions){
  const key=b.dataset.cmd;
  if(bare&&key!=='focusMap')continue;
  const color=b.disabled?'#d1d6db':b.classList.contains('chosen')||b.classList.contains('hot')?'#ffdc8c':'#fff';
  label(layout.buttons[key],b.textContent,color,key,b.disabled?null:cmd(key))
 }
 g.restore();
 if(G.DronGame.tab()==='support')buttons.push(mapTarget(map,sheet,blocked))
}
function mission(){
 const mb=$('mBody'),map=G.DronGame.menuMap();
 const title=mb.querySelector?.('h2')?.textContent||'Дронск';
 const actions=Array.from(mb.querySelectorAll('button[data-cmd]'));
 const content=Array.from(mb.querySelectorAll('p,.stats3 .stat3,.line,.muted:not(.stat3 .muted)'));
 const value=n=>n.children?.length>1?Array.from(n.children).map(c=>c.textContent).join('   '):n.textContent;
 const closable=!$('dismiss').classList.contains('hide');
 const node=(n,x,y,w,h,alias)=>n&&button(n.dataset.cmd,x,y,w,h,alias||n.textContent,cmd(n.dataset.cmd),n.classList?.contains('hot')?'gold':n.classList?.contains('chosen')?'on':n.classList?.contains('danger')?'warn':'',21,n.disabled);
 const by=id=>actions.find(n=>n.dataset.cmd===id);
 const notes=content.filter(n=>!n.classList?.contains('stat3')).map(value).join('  ');
 const stats=content.filter(n=>n.classList?.contains('stat3')).map(value);
 if(map)return mapScreen(map,actions,title,stats,notes,closable);
 heading(title,closable?()=>navigate('dismiss'):null);
 if(by('hunt')){
  banana(-184,-218,51);
  const list=content.map(value),split=max(0,list.length-6);
  text('Рейтинг',-247,-149,22,gold,213,700,'left');text('Достижения',17,-149,22,gold,223,700,'left');
  if(split===1&&!content[0].classList?.contains('line'))paragraph(list[0],-247,-100,227,234);
  else list.slice(0,split).forEach((v,i)=>text(v,-247,-99+i*47,18,snow,230,550,'left'));
  list.slice(split).forEach((v,i)=>text(v,17,-99+47*i,18,snow,234,550,'left'));
  node(by('hunt'),0,208,484,57);return
 }
 if(stats.length)stats.forEach((v,i)=>{
  const x=(i-1)*174;
  box(x,-150,166,43,'#ffffff0d',null,10);text(v,x,-149,19,snow,150,650)
 });
 const start=stats.length?-114:-157;
 const h=65,last=208;
 paragraph(notes,-246,start+13,492,last-h*(actions.length-1)-start-60,24);
 if(!actions.length)text('•••',0,8,35,gold);
 actions.forEach((n,i)=>node(n,0,last-h*(actions.length-1-i),484,55))
}
function marsThread(){
 Mars.draw({g,box,text,paragraph,go,buttons,exitDesk,images,art,hover})
}
function other(name){
 if(name==='bank'){
  heading('FPV Банк',exitDesk);banana(0,-120,70);
  text('Банан · Баланс операции',0,-49,23,muted,470,600);
  text(F.money(inv.credit),0,7,51,gold,456,700);
  text('Игровая валюта',0,62,20,muted,450,500);
  text('В охоте начисляются очки рейтинга.',0,126,21,snow,490,500);
  button('market',0,207,470,57,'ДронМаркет',go('market'),'berry',23)
 }else if(name==='time'){
  heading('Время суток',exitDesk);text(time(),0,-102,74,gold,368,650,'center',mono);
  tag('ДЕНЬ '+F.getDay()+'   /   ПАЙКИ  '+inv.ration,0,-21);
  if(!GAME)['Ночь','Утро','День','Вечер'].forEach((s,i)=>button('phase'+i,(i-1.5)*144,58,136,51,s,go('phase-'+i),'',18));
  if(!GAME)button('speed',0,123,340,50,loop?'Обычная скорость':'Ускорить время',go('speed'));
  button('wait',0,206,411,61,'До утра · 1 паёк',go('wait'),'gold',23,!inv.ration)
 }else if(name==='shelf'){
  heading('Разделы',exitDesk);
  const sections=[['Модели',2],['DroneMaps',5],['Небо',1],['Перехват',0],['Время суток','time']];
  sections.forEach(([s,k],i)=>button('page'+k,0,-142+i*83,421,60,s,go('page-'+k)))
 }else{
  const area=mode===5?$('atlas'):cv;
  const wide=area.width/(area.height||1),w=min(528,wide*386),h=w/wide;
  if(area.width&&area.height)g.drawImage(area,-w/2,-h/2,w,h);
  button('home',-132,-226,246,52,'На планшет',()=>choose(4));
  if(mode===2||mode===0){
   const opt=pick.options;
   const shift=j=>()=>{pick.selectedIndex=(pick.selectedIndex+j+opt.length)%opt.length;restart()};
   button('prev',-227,226,65,52,'‹',shift(-1),'',30);
   button('next',227,226,65,52,'›',shift(1),'',30);
   button('action',0,226,375,52,(opt?.[pick.selectedIndex]?.text||'Модель')+(frozen?'  ▶':'  Ⅱ'),()=>navigate('action'));
   button('again',134,-226,252,52,'Сначала',()=>navigate('again'))
  }else if(mode===1)button('loop',134,-226,252,52,loop?'Остановить':'Цикл суток',()=>navigate('loop'));
  else if(mode===5)button('schemes',134,-226,252,52,'Сменить карту',()=>{
   const tabs=Array.from($('schemes').children);
   if(tabs.length)tabs[(tabs.findIndex(b=>b.classList.contains('active'))+1)%tabs.length].click()
  })
 }
}
function sensor(){
 if(!native?.pose)return lastPose;
 try{const a=JSON.parse(native.pose());if(a?.slice(0,3).every(Number.isFinite))return a}catch{}
 return null
}
let settle=0;
function recenter(gesture=false){center();lastPose=null;source='';axes=[0,0];settle=gesture?1.45:0}
// The full 952-unit square spans one Vitok diameter. Interactive content
// stays within 401, leaving a 16-unit cursor ring before the 88% falloff.
function eyeFrame(W,H,cfg){
 const offset=W*cfg.ipd/(2*sep),y=H*(.5+cfg.height*.01);
 const fit=min(2*offset,W-2*offset,2*y,2*(H-y));
 const size=min(fit,min(W/2,H)*cfg.scale*.01);
 return {offset,y,size,sc:size/952}
}
let rimKey='',rim;
function surround(x,y,size){
 if(rimKey!==size){
  rimKey=size;
  rim=g.createRadialGradient(0,0,0,0,0,size/2);
  rim.addColorStop(0,'#1a2b3f');rim.addColorStop(.78,'#101f2e');
  rim.addColorStop(.89,'#0d1a26');rim.addColorStop(1,'#0d1a26')
 }
 g.save();g.translate(x,y);g.fillStyle=pending?rim:'#141c2f';g.fillRect(-size/2,-size/2,size,size);g.restore()
}
const pushRegions=[];
function hit(x,y){return pushRegions.find(b=>abs(x-b.x)<b.w/2&&abs(y-b.y)<b.h/2)||buttons.find(b=>abs(x-b.x)<b.w/2&&abs(y-b.y)<b.h/2&&(!b.accepts||b.accepts(x,y)))}
function invoke(b,x,y){
 if(!active||!b||performance.now()-tClick<175)return;
 tClick=performance.now();dwell=0;lock=b.id;guard={x,y};cool=.37;
 b.act(x,y);
 if(active)sync()
}
function location(e){
 const b=layer.getBoundingClientRect(),x=(e.clientX-b.left)*layer.width/b.width,y=(e.clientY-b.top)*layer.height/b.height;
 const v=eyeSet[x<layer.width/2?0:1];
 if(!v)return null;
 return {x:(x-v.x)/v.s,y:(y-v.y)/v.s}
}
function select(){const p=cursor||look;invoke(hit(p.x,p.y),p.x,p.y)}
function wheel(d){
 if(route()==='video')return G.DrinDron?.move(d);
 if(route()==='market'&&d)F.panel().scrollSku(d)
}
function handleBack(){
 if(back())return;
 if(GAME){G.DronGame.back();return}
 if($('window').open)exitDesk();else choose(4)
}
function pads(dt){
 if(native?.gamepadInput?.())return;
 try{
  const pads=G.navigator?.getGamepads?.();
  const p=pads&&Array.from(pads).find(Boolean);if(!p)return;
  axes=[p.axes[0]||0,-(p.axes[1]||0)];
  const down=p.buttons[0]?.pressed||p.buttons[7]?.pressed;
  if(down&&!wasDown)select();wasDown=down
 }catch{}
}
function paint(ms){
 if(!active)return;
 const dt=stamp?clamp((ms-stamp)/1000,0,.09):0;stamp=ms;
 const d=min(devicePixelRatio||1,2400/innerWidth,1280/innerHeight),W=2*round(innerWidth*d/2),H=round(innerHeight*d);
 if(layer.width!==W||layer.height!==H){layer.width=W;layer.height=H}
 const r=route(),state=F.panel(),key=r==='mission'?r+'-'+($('missionTitle').textContent||'')+'-'+G.DronGame.tab():r+(r==='viewer'?mode:'');
 if(key!==previous){sub=page=scroll=0;previous=key;hover=lock='';guard={...look};dwell=0;cool=.21}
 const pose=sensor();pads(dt);if(!active)return;
 if(settle>0){
  settle=max(0,settle-dt);
  if(pose&&abs(pose[1])<.43)settle=0;
  if(settle>0){zero=null;look.x=look.y=0;dwell=0}
 }
 if(pose&&!zero&&!settle)zero=pose;
 const manual=abs(axes[0])+abs(axes[1])>.16;
 if(manual){
  look.x+=axes[0]*dt*459;look.y-=axes[1]*dt*459;source='pad';cursor=null
 }
 if(pose&&zero&&!manual&&!drag){
  if(source==='pad'||source==='drag'){
   const v=pose[3]?2:0;
   zero=pose.slice();zero[v]-=look.x/595;zero[1]+=look.y/595;
  }
  source='sensor';
  const k=1-Math.exp(-dt*20),goalX=595*wrap(pose[3]?pose[2]-zero[2]:pose[0]-zero[0]),goalY=595*wrap(zero[1]-pose[1]);
  look.x+=k*(goalX-look.x);look.y+=k*(goalY-look.y);
  if(abs(goalX-look.x)+abs(goalY-look.y)>5)cursor=null
 }
 const travel=hypot(look.x,look.y);
 if(travel>401){look.x*=401/travel;look.y*=401/travel}
 const pos=cursor||look;
 const showPointer=hypot(pos.x,pos.y)<=402;
 if(guard&&hypot(pos.x-guard.x,pos.y-guard.y)>30){guard=null;lock=''}
 const cfg=pending||optics,{offset,y,sc,size}=eyeFrame(W,H,cfg);
 const previousPush=pushRegions[0]?.id;
 pushRegions.length=0;
 const live=tablet?.present(layer.parentNode,r,buttons,hover,flat,offset,y,sc,W,H);
 g.setTransform(1,0,0,1,0,0);
 if(live)g.clearRect(0,0,W,H);
 else{g.fillStyle='#101b28';g.fillRect(0,0,W,H)}

 for(let i=0;i<2;i++){
  const side=i*2-1;
  const x=W/2+side*offset;
  eyeSet[i]={x,y,s:sc};if(!live)buttons.length=0;
  g.save();g.beginPath();g.rect(i*W/2,0,W/2,H);g.clip();
  if(!live){surround(x,y,size);g.beginPath();g.rect(x-size/2,y-size/2,size,size);g.clip()}
  g.translate(x,y);
  if(pending){
   g.save();g.scale(size/640,size/640);
   for(const radius of [251,231]){
    g.beginPath();g.arc(0,0,radius,0,2*PI);
    g.strokeStyle=radius===251?'#42636a':'#29434e';g.lineWidth=1.5;g.stroke()
   }
   g.restore()
  }
  g.scale(sc,sc);
  if(!live){
  if(pending)tune(side);
  else if(r==='home')home();
  else if(r==='video'&&G.DrinDron)G.DrinDron.draw(g,button,art('appvideo'),region);
  else if(r==='mars')marsThread();
  else if(r==='master')master(state);
  else if(r==='settings')settings(state);
  else if(r==='market')market(state);
  else if(r==='mission')mission();
  else other(r);
  if(!pending){
   const toast=$('toast');
   if(toast.classList.contains('present')&&r==='home'){
    box(0,-7,437,45,'#132738');text(toast.textContent,0,-7,19,teal,410)
   }
  }
  }
  if(r==='home'||r==='market')G.TabletPush?.draw(g,ms,i?null:pushRegions);
  if(!showPointer){g.restore();continue}
  g.beginPath();g.arc(pos.x,pos.y,5.5,0,PI*2);g.fillStyle='#fffef9';g.fill();g.lineWidth=2;g.strokeStyle='#101320';g.stroke();
  if(hover){
   g.beginPath();g.arc(pos.x,pos.y,14,0,2*PI);g.lineWidth=4;g.strokeStyle='#071421';g.stroke();
   g.beginPath();g.arc(pos.x,pos.y,14,-PI/2,-PI/2+2*PI*min(1,dwell));g.strokeStyle=gold;g.lineWidth=3.5;g.stroke()
  }
  g.restore()
 }
 cool=max(0,cool-dt);
 const b=showPointer&&hit(pos.x,pos.y),id=b?.id||'';
 // A card can slide under a stationary gaze. Require a deliberate turn or tap.
 if((previousPush!==pushRegions[0]?.id&&id.startsWith('push'))||(!pushRegions.length&&hover.startsWith('push')))guard={...pos};
 if(id!==hover){hover=id;dwell=0;if(!id)lock=''}
 if(id==='location'){
  if(!pauseSensor||hypot(pos.x-pauseSensor.x,pos.y-pauseSensor.y)>13){pauseSensor={...pos};dwell=0}
 }else pauseSensor=false;
 if(b&&!settle&&!guard&&!cool&&!drag&&lock!==id&&pose&&!cursor&&!manual){
  const limit=['strike','skip','confirmStrike','confirmSkip','reset','order','location','wait'].includes(id)?1.5:['minus','plus','up','down'].includes(id)?.7:1.04;
  dwell+=dt/limit;
  if(dwell>=1)invoke(b,pos.x,pos.y)
 }
 if(active)ticket=requestAnimationFrame(paint)
}
layer.addEventListener('pointerdown',e=>{
 if(!active||e.button>0)return;
 e.preventDefault();layer.setPointerCapture?.(e.pointerId);
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,a:look.x,b:look.y,moved:false};cursor=location(e)
});
layer.addEventListener('pointermove',e=>{
 if(!active)return;
 if(!drag){cursor=location(e);return}
 if(drag.id!==e.pointerId)return;
 const x=e.clientX-drag.x,y=e.clientY-drag.y;if(hypot(x,y)<6&&!drag.moved)return;
 const v=eyeSet[0];if(!v)return;
 drag.moved=true;cursor=location(e)
});
layer.addEventListener('pointerup',e=>{
 if(!active||!drag||e.pointerId!==drag.id)return;
 const dy=drag.y-e.clientY,dx=drag.x-e.clientX;
 const tap=!drag.moved,p=location(e);drag=null;cursor=null;
 if(!tap&&route()==='video'&&abs(dy)>28&&abs(dy)>abs(dx))G.DrinDron?.move(Math.sign(dy));
 if(!tap&&route()==='market'&&abs(dx)>28&&abs(dx)>abs(dy))go(dx>0?'shopNext':'shopPrev')();
 if(tap&&p)invoke(hit(p.x,p.y),p.x,p.y)
});
layer.addEventListener('pointercancel',()=>{drag=cursor=null});
layer.addEventListener('wheel',e=>{if(active){e.preventDefault();wheel(Math.sign(e.deltaY))}},{passive:false});
G.addEventListener('keydown',e=>{
 if(!active)return;
 const key=e.code;
 if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','Space','KeyC','Escape','PageUp','PageDown'].includes(key))return;
 e.preventDefault();e.stopImmediatePropagation();
 if(key==='Enter'||key==='Space'){if(!e.repeat)select();return}
 if(key==='KeyC')return recenter();
 if(key==='Escape')return handleBack();
 if(key==='PageUp'||key==='PageDown')return wheel(key==='PageUp'?-1:1);
 look.x+=22*((key==='ArrowRight')-(key==='ArrowLeft'));look.y+=22*((key==='ArrowDown')-(key==='ArrowUp'));cursor=null;source='pad'
},true);
G.addEventListener('dronskstick',e=>{if(active&&Array.isArray(e.detail))axes=e.detail});
G.addEventListener('dronskcenter',()=>{if(active)recenter()});
G.addEventListener('dronskmenu',()=>{if(active)handleBack()});
G.addEventListener('dronskfire',()=>{if(active)select()});
G.addEventListener('resize',()=>{fit();if(active)center()});
doc.addEventListener('visibilitychange',sync);
for(const e of ['pageshow','dronskresume'])G.addEventListener(e,()=>{sync();if(active)recenter()});
G.DronMenu={invalidate:()=>tablet?.invalidate(),sync,calibrate,fit,release,back,recenter,ready:true};
sync()
})(globalThis);
