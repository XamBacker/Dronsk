/*
 * Run after node bundle.cjs. Requires @napi-rs/canvas (or D=/node_modules).
 * No display or Android device required. Pass --shots DIR to export stereo PNGs.
 */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const {createCanvas,Image:NativeImage}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
class Image extends NativeImage{
 set src(v){super.src=typeof v==='string'&&v.startsWith('data:image/webp')?Buffer.from(v.split(',')[1],'base64'):typeof v==='string'&&v.startsWith('data:image/svg+xml')?Buffer.from(decodeURIComponent(v.slice(v.indexOf(',')+1))):v}
 get src(){return super.src}
}
const shots=process.argv.includes('--shots')?process.argv[process.argv.indexOf('--shots')+1]:null;
if(shots)fs.mkdirSync(shots,{recursive:true});
const dom={},storage=new Map(),W=2160,H=1080,raf=new Map(),labels=[];
let seed=633,step=0,ms=1000;
const look={x:0,y:0};
Object.defineProperty(global,'performance',{configurable:true,value:{now:()=>ms}});
global.Android={
 battery:()=>JSON.stringify([42,false]),
 pose:()=>JSON.stringify([look.x/595,-look.y/595,0,0]),
 setHeadTracking(on){this.tracking=on},
 setInputActive(on){this.input=on},
 gamepadInput:()=>false
};
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
function events(target){
 const listeners={};
 Object.assign(target,{
  addEventListener(k,f){(listeners[k]??=new Set()).add(f)},
  removeEventListener(k,f){listeners[k]?.delete(f)},
  dispatchEvent(e){
   for(const f of listeners[e.type]||[])f.call(this,e);
   this['on'+e.type]?.(e);
   return true
  }
 });
 return target
}
function element(tag='div',node={}){
 const classes=new Set(),slots={},getSlot=k=>slots[k]??=element();
 Object.assign(node,{style:{setProperty(k,v){this[k]=v},getPropertyValue(k){return this[k]||""},removeProperty(k){delete this[k]}},
  tagName:tag.toUpperCase(),children:[],dataset:{},firstChild:{style:{}},className:'',
  hidden:false,clientWidth:W,clientHeight:H,scrollTop:0,textContent:'',open:false,
  append(...list){for(const x of list)this.appendChild(x)},
  appendChild(x){
   x.parentNode?.removeChild?.(x);x.parentElement=x.parentNode=this;
   this.children.push(x);if(!this.value)this.value=x.value;if(x.id)dom[x.id]=x;
   return x
  },
  add(a){this.append(a)},replaceChildren(){this.innerHTML=''},
  contains(x){return x===this||this.children.some(c=>c===x||c.contains?.(x))},
  removeChild(x){this.children=this.children.filter(c=>c!==x);x.parentNode=x.parentElement=null},
  remove(){this.parentNode?.removeChild(this)},
  querySelector(q){
   if(q.startsWith('#'))return get(q.slice(1));
   if(q==='h2')return get('missionTitle');
   if(q==='.packshot')return this; if(q==='svg')return this.svg;
   if(q==='canvas')return this.preview;
   if(q.endsWith(' svg'))return this.querySelector(q.slice(0,-4))?.svg;
   const b=q.match(/data-(cmd|go|input|app|sku)="([^"]+)"/);
   if(b)return this.querySelectorAll('[data-'+b[1]+']').find(v=>v.dataset[b[1]]===b[2])||getSlot(q);
   return getSlot(q)
  },
  querySelectorAll(q){
   if(q==='canvas[data-photo]')return this.children.map(x=>x.preview).filter(x=>x?.dataset?.photo);const attrs=[...q.matchAll(/\[data-([\w-]+)\]/g)].map(v=>v[1]);
   if(attrs.length)return this.children.filter(v=>attrs.some(k=>k in (v.dataset||{})));
   if(q.startsWith('p,'))return this.content||[];
   if(q==='canvas[data-model]')return this.children.map(x=>x.preview).filter(Boolean);
   if(q.includes('button'))return this.children.filter(v=>v.tagName==='BUTTON');
   return []
  },
  getBoundingClientRect(){return {x:0,y:0,left:0,top:0,width:W,height:H,right:W,bottom:H}},
  getAttribute(k){return this[k]},setAttribute(k,v){this[k]=String(v)},removeAttribute(k){delete this[k]},
  showModal(){this.open=true},close(){this.open=false;this.onclose?.()},
  click(){
   if(this.disabled)return;
   const evt={type:'click',target:this,preventDefault(){},stopPropagation(){}};
   this.dispatchEvent(evt);
   (this.parentNode===dom.mBody?dom.mBody:
     (this.parentNode===dom.pane||this.parentNode===dom.winBar)?dom.window:null)?.onclick?.(evt)
  },
  closest(q){return this},focus(){},scrollIntoView(){},
  classList:{add:(...ks)=>ks.forEach(k=>classes.add(k)),remove:(...ks)=>ks.forEach(k=>classes.delete(k)),contains:k=>classes.has(k),
   toggle(k,b=!classes.has(k)){if(b)classes.add(k);else classes.delete(k);return b}}
 });
 Object.defineProperty(node,'innerHTML',{get(){return this.inner||''},set(v){
  this.inner=v;this.children=[];this.value='';this.textContent=v.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
  if(!['mBody','pane','winBar','dock'].includes(this.id))return;
  for(const z of v.matchAll(/<(button|article|select|input)\b([^>]*)>/g)){
   const x=element(z[1]);x.disabled=/\bdisabled\b/.test(z[2]);
   for(const a of z[2].matchAll(/data-([\w-]+)="([^"]+)"/g))x.dataset[a[1]]=a[2];
   const inside=v.slice(z.index+z[0].length).split('</'+z[1]+'>')[0];
   x.textContent=inside.replace(/<[^>]+>/g,'').trim();
   const picture=inside.match(/<svg\b[\s\S]+?<\/svg>/)?.[0];
   if(picture)x.svg={outerHTML:picture};
   const model=inside.match(/<canvas[^>]*data-model="([^"]+)"/);
   if(model){x.preview=canvas(336,186);x.preview.dataset.model=model[1]}
   const photo=inside.match(/<canvas[^>]*data-photo="([^"]+)"/);
   if(z[1]==='article'&&photo){x.preview=canvas(496,320);x.preview.dataset.photo=photo[1]}
   const css=z[2].match(/class="([^"]+)"/);
   if(css)x.classList.add(...css[1].trim().split(' '));
   this.append(x)
  }
  if(this.id==='mBody'){
   this.content=Array.from(v.matchAll(/<p[^>]*>(.*?)<\/p>|<div class="(line|stat3|muted)">(.*?)<\/div>/g),m=>({classList:{contains:k=>k===m[2]},textContent:(m[1]||m[3]||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()}));
   const heading=v.match(/<h2[^>]*>(.*?)<\/h2>/);get('missionTitle').textContent=(heading?.[1]||'').replace(/<[^>]+>/g,'')
  }
 }});

 return events(node)
}
function canvas(w=24,h=24){
 const q=element('canvas',createCanvas(w,h)),get=q.getContext.bind(q);
 const c=get('2d'),text=c.fillText;
 c.fillText=function(s,...a){labels.push(String(s));return text.call(this,s,...a)};
 q.getContext=(kind,...a)=>kind==='2d'?get(kind,...a):null;
 return q
}
const get=id=>dom[id]??=Object.assign(element(),{id});
const body=element('body');
const doc=events({body,documentElement:element('html'),hidden:false,
 createElement:n=>n==='canvas'?canvas():element(n),createTextNode:v=>({textContent:v}),
 getElementById:get,querySelector(q){return q==='dialog[open]'?[dom.mission,dom.window].find(x=>x.open):null},
 querySelectorAll(q){return Object.values(dom).flatMap(x=>x.querySelectorAll?.(q)||[])}
});
Object.assign(global,{window:global,Image,innerWidth:W,innerHeight:H,devicePixelRatio:1,
 scrollTo(){},requestAnimationFrame(fn){raf.set(++step,fn);return step},cancelAnimationFrame(id){raf.delete(id)},
 localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
 Option:function(n,k){this.name=n;this.value=k},document:doc});
events(global);
dom.schemes=element();dom.schemes.children=[element(),element()];
for(const k of ['cv','atlas','osd','flight','planMap','profileGun']){
 dom[k]=k==='planMap'?canvas(1800,1800):k==='profileGun'?canvas(1000,340):canvas(640,360);
 dom[k].id=k
}
for(const k of ['mission','window','fieldDesk','play'])body.append(get(k));
dom.window.append(get('pane'),get('winBar'));dom.mission.append(get('mBody'));
dom.play.append(dom.osd,dom.flight);
let source=fs.readFileSync('Dronsk.html','utf8').split('<script>')[1].split('</script>')[0];
// A temporary unbundled preview is opt-in. The normal run tests only the shipped HTML.
if(process.argv.includes('--draft')){
 const a=source.indexOf('/* One retained,'),b=source.indexOf('})(globalThis);',a);
 assert(a>0&&b>a);source=source.slice(0,a)+fs.readFileSync('DronMenu.js','utf8')+source.slice(b+15)
}
vm.runInThisContext(source.replace('G.DronGame={',`
G.sceneProbe={get r(){return run},get s(){return s},get p(){return p},get map(){return map},get aim(){return aim},
 inv,actions,simulate,drawScene,finish,fire,pause,end,hide,onReturn,time(t){nowMin=t}};G.DronGame={`)
.replace('G.DronMenu={','G.vrProbe={paint,get layer(){return layer},get active(){return active},get buttons(){return buttons},get optics(){return optics},eyeFrame, get frames(){return eyeSet},get look(){return look},get hover(){return hover},get route(){return route()}};G.DronMenu={'));
const t=global.sceneProbe,game=global.DronGame,desk=global.FieldDesk,vr=global.DronMenu;
const frames=[];
function cycle(){
 const row=Array.from(raf).find(([,fn])=>fn===vrProbe.paint);
 assert(row,'no scheduled VR menu draw');
 raf.delete(row[0]);ms+=33;
 row[1](ms)
}
const neutral={x:0,y:0};
function hold(x,y,n=44){
 Object.assign(look,{x:x+neutral.x,y:y+neutral.y});
 for(let i=0;i<n&&vrProbe.active;i++)cycle()
}
function gaze(id){
 hold(0,0,9);hold(16,12,8);
 const button=vrProbe.buttons.find(b=>b.id===id);
 assert(button,'missing gaze target '+id);
 hold(button.x,button.y,['strike','skip','confirmStrike','confirmSkip','reset','order','location','wait'].includes(id)?61:44);
 hold(0,0,8)
}
function touchEye(eye,x,y){
 const q=vrProbe.layer,v=vrProbe.frames[eye],rect=q.getBoundingClientRect();
 const event={pointerId:5,button:0,preventDefault(){},
  clientX:rect.left+(v.x+x*v.s)*rect.width/q.width,
  clientY:rect.top+(v.y+y*v.s)*rect.height/q.height};
 q.dispatchEvent({...event,type:'pointerdown'});
 q.dispatchEvent({...event,type:'pointerup'});
 hold(0,0,9)
}
function verifyMap(name){
 const layout=t.map.layout(),controls=vrProbe.buttons.filter(b=>b.id!=='location');
 const target=vrProbe.buttons.find(b=>b.id==='location');
 assert.equal(!!target,game.tab()==='support');
 if(game.clearMap())assert.deepEqual(controls.map(b=>b.id),['focusMap']);
 for(const a of controls){
  const pos=layout.buttons[a.id];
  assert(pos,'unmapped '+name+' action '+a.id);
  const el=a.id==='back'?dom.dismiss:dom.mBody.querySelector('[data-cmd="'+a.id+'"]');
  for(const key of ['x','y','w','h']){
   assert(Math.abs(a[key]-pos[key]*952/900)<.01,'radial menu mismatch '+a.id);
   const vmin=parseFloat(el.style.getPropertyValue('--dial-'+key));
   assert(Math.abs(a[key]-vmin*9.52)<.01,'stereo HTML / canvas mismatch '+a.id+' '+key)
  }
  for(const b of controls)if(a!==b)assert(Math.abs(a.x-b.x)>=(a.w+b.w)/2-.01||Math.abs(a.y-b.y)>=(a.h+b.h)/2-.01,'overlap '+name+' '+a.id+' / '+b.id);
  if(target)assert(!target.accepts(a.x,a.y),'the action also selects a pin '+a.id)
 }
}
function image(name){
 vr.sync();cycle();labels.length=0;cycle();
 const q=vrProbe.layer;
 assert(q?.width&&q.height&&!q.hidden&&body.contains(q),'inactive VR menu '+name);
 const ctx=q.getContext('2d'),{width:w,height:h}=q;
 const pixels=ctx.getImageData(0,0,w,h).data;
 let ink=[0,0];
 for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){
  const i=4*(y*w+x);if(pixels[i+3]&&pixels[i]+pixels[i+1]+pixels[i+2]>375)ink[Number(x>=w/2)]++
 }
 assert(Math.min(...ink)>30,'blank eye '+name);
 assert(Math.min(...ink)/Math.max(...ink)>.70,'unbalanced views '+name);
 assert(vrProbe.active);
 if(t.map)verifyMap(name);
 const actions=vrProbe.buttons.map(v=>v.id);
 for(const b of vrProbe.buttons){
  assert(Math.hypot(Math.abs(b.x)+b.w/2,Math.abs(b.y)+b.h/2)<=401,'outside '+name+' '+b.id);
  for(const [w,h] of [[640,320],[820,380],[2400,1080],[360,780]])for(const height of [-10,10])for(const ipd of [54,76])for(const scale of [70,106]){
   const f=vrProbe.eyeFrame(w,h,{height,ipd,scale});
   const halfX=(Math.abs(b.x)+b.w/2)*f.sc,halfY=(Math.abs(b.y)+b.h/2)*f.sc;
   assert(Math.hypot(halfX,halfY)+16*f.sc<=.44*f.size,"outside lens "+name+" "+b.id);
   assert(halfX<=f.offset&&halfX<=w/2-f.offset&&halfY<=f.y&&halfY<=h-f.y,b.id);
  }
 }
 console.log(name,w,h,ink,actions.join(' '),labels.slice(0,8).join(' | ').slice(0,120));
 if(shots)fs.writeFileSync(path.join(shots,name+'.png'),q.toBuffer('image/png'));
 const miniature=createCanvas(242,242),ctxMini=miniature.getContext('2d');
 ctxMini.drawImage(q,0,0,w/2,h,0,0,242,242);
 ctxMini.putImageData(ctxMini.getImageData(0,0,242,242),0,0);
 frames.push({name,miniature})
}
function done(){
 if(shots){
  const sheet=createCanvas(2*278,Math.ceil(frames.length/2)*278),c=sheet.getContext('2d');
  c.fillStyle='#192137';c.fillRect(0,0,sheet.width,sheet.height);
  c.fillStyle='#d5e0ff';c.font='15px Menlo';
  frames.forEach(({name,miniature},i)=>{
   const x=278*(i%2)+14,y=Math.floor(i/2)*278;
   c.drawImage(miniature,x,y+24);c.fillText(name,x,y+18)
  });
  fs.writeFileSync(path.join(shots,'eyes.png'),sheet.toBuffer('image/png'))
 }
}
assert.equal(vm.runInThisContext('mode'),4);desk.inventory().view=1;
function app(id){
 desk.open(id);if(vr)image(id);
 if(vr&&id==='market'){
  assert.equal(t.inv.credit,2400);
  gaze('group1');image('equipment');gaze('prevPage');gaze('prevPage');image('moreGear');
  gaze('buy3');assert.equal(desk.panel().cart[3],1);
  assert(!vrProbe.buttons.some(b=>b.id==='order'),'VR allowed an unaffordable order');
  gaze('empty');assert.equal(t.inv.credit,2400);
  t.inv.credit=5000;
  const money=t.inv.credit;
  gaze('buy3');assert.equal(desk.panel().cart[3],1);
  assert.equal(t.inv.credit,money);
  gaze('order');assert.equal(t.inv.credit,money-Campaign.prices.bag[1]);
  assert(!vrProbe.buttons.some(b=>b.id==='buy3'),'sold-out upgrade is still available');
  assert.equal(desk.panel().cart[3],0);
  for(let j of [2,1,0]){
   gaze('group'+j);assert.equal(desk.panel().category,j);
   assert(vrProbe.buttons.some(b=>b.id==='group0'));
   if(j===1){
    for(let n=0;n<3;n++)gaze('prevPage');
    const radio=desk.panel().catalog.findIndex(p=>p.key==='radio');
    image('pickupMarket');assert(labels.includes('Рация Р-5'));
    assert(!vrProbe.buttons.some(b=>b.id==='buy'+radio));
    assert(Campaign.hasRadio(t.s));Campaign.loseGear(t.s,t.inv);cycle();
    assert(!Campaign.hasRadio(t.s));
    const credit=t.inv.credit;
    gaze('buy'+radio);gaze('order');
    assert.equal(t.inv.credit,credit-Campaign.prices.radio[1]);
    assert(Campaign.hasRadio(t.s)&&t.inv.radio===1);
    assert(!vrProbe.buttons.some(b=>b.id==='buy'+radio))
   }
  }console.log('VR market order and category tabs OK')
 }
 if(id==='master'){
  assert(!vrProbe.buttons.some(b=>['inspect','tab2'].includes(b.id)));
  gaze('tab1');assert.equal(desk.panel().page,1);image('pickup');
  assert(labels.includes('Рация Р-5')&&labels.includes('На связи'));
  gaze('tab0')
 }
 if(id==='maps')t.actions.close();else dom.closeWindow.click()
}
const command=cmd=>{
 const node=dom.mBody.querySelector('[data-cmd="'+cmd+'"]');
 assert.equal(node.dataset.cmd,cmd,'missing '+cmd);
 assert(!node.disabled);node.click()
};
function drive(){
 command('depart');
 // Invoke only the two startup rAF callbacks. No 3D animation loop is needed.
 for(let i=0;i<2;i++){
  const cb=[...raf.entries()].find(([id,f])=>f.name===''&&String(f).startsWith('()=>'));
  assert(cb,'missing load callback');
  raf.delete(cb[0]);cb[1](performance.now())
 }
 for(let k=0;t.r?.passage&&k<360;k++)t.simulate(1/60);
 assert(t.r&&!t.r.passage&&!t.r.frozen&&t.r.cam.vr);
 assert(CityTrips.clearStart(t.p,t.r.yard,t.s.objects),'unsafe departure');
 look.x=108;look.y=-76;t.pause();if(vr)image('pause');
 assert(Math.hypot(vrProbe.look.x,vrProbe.look.y)<.01,'pause cursor was not reset');
 const pausedRoute=t.r.route;
 Object.assign(neutral,look);
 gaze('focusMap');assert(game.clearMap());image('pauseMap');
 gaze('focusMap');assert(!game.clearMap()&&t.r.frozen&&t.r.route===pausedRoute);
 neutral.x=neutral.y=look.x=look.y=0;
 command('resume');t.finish('Прибыли','arrive',false);
 for(let i=0;i<90&&!t.r.frozen;i++)t.simulate(1/60);
 assert(t.r.frozen);
 if(dom.mission.classList.contains('stereo'))dom.mBody.onclick({});
 assert(vrProbe.active&&vrProbe.route==='mission');
 image('yard');
 const before=t.inv.kit;
 gaze('leave');gaze('skip');image('confirm-skip');
 assert(vrProbe.buttons.some(b=>b.id==='confirmSkip'));
 gaze('cancelSkip');gaze('cancelLeave');
 assert.equal(t.inv.kit,before);assert(t.r.frozen&&t.r.atYard);
 gaze('support');assert.equal(game.tab(),'support');gaze('art');
 image('support');
 const cost=t.inv.credit,drones=t.inv.drone;
 assert(!vrProbe.buttons.some(b=>b.id==='strike'));
 const disabled=t.map.layout().buttons.strike;
 touchEye(0,disabled.x*952/900,disabled.y*952/900);
 assert.equal(t.aim,null,'locked action selected a point behind it');
 gaze('focusMap');assert(game.clearMap());image('support-clear');
 const city=vrProbe.buttons.find(b=>b.id==='location');
 touchEye(1,city.x+city.w*.48,city.y-city.h*.48);
 assert(!game.clearMap());
 assert(Math.hypot(t.aim[0]-882,t.aim[1]-18)<.01,'right eye picked the wrong point');
 gaze('focusMap');assert(game.clearMap());
 hold(city.x-city.w*.48,city.y+city.h*.48,63);
 assert(!game.clearMap());
 assert(Math.hypot(t.aim[0]-18,t.aim[1]-882)<1,'gaze picked the wrong point');
 hold(0,0,9);
 assert(vrProbe.buttons.some(b=>b.id==='strike'),'gaze did not select a point');
 assert.equal(t.inv.credit,cost);
 image('selected');
 gaze('strike');
 assert.equal(t.inv.credit,cost);
 assert(vrProbe.buttons.some(b=>b.id==='confirmStrike'));
 image('confirm');gaze('cancelStrike');
 assert.equal(t.inv.credit,cost);
 gaze('strike');gaze('confirmStrike');
 assert.equal(t.r.mode,'cinema');
 assert(!vrProbe.active&&vrProbe.layer.hidden,'VR menu remains during support');
 assert(t.inv.credit===cost&&t.inv.drone===drones);
 const cutFrames=Math.ceil(60*(t.r.cinema.duration+1));
 for(let i=0;i<cutFrames&&!t.r.frozen;i++)t.simulate(1/60);
 assert(t.r.frozen&&vrProbe.active);
 image('after');
 assert(vrProbe.buttons.some(b=>b.id==='support'));
 assert(vrProbe.buttons.some(b=>b.id==='launch'));
 t.r.yard=t.p.starts.findIndex(v=>t.s.objects.every(o=>o.type!=='EW'||Campaign.dist(v,o)>130));
 gaze('launch');assert.equal(t.r.mode,'flight');
 assert(!vrProbe.active&&!t.r.frozen&&t.r.cam.vr);
 console.log('VR transition, map point, order, observer, debrief and relaunch OK');
 t.end('Проверка');t.actions.close()
}
if(vr){
 const originalPose=Android.pose;
 delete Android.pose;
 vr.sync();
 const orient=(alpha,beta=90)=>global.dispatchEvent({type:'deviceorientation',alpha,beta,gamma:0});
 orient(359);cycle();orient(1);cycle();
 assert(Math.abs(vrProbe.look.x)<25,'yaw crossed 360 with a jump');
 orient(317,127);for(let i=0;i<14;i++)cycle();
 assert(vrProbe.look.x>=273&&vrProbe.look.y<=-255,'browser gaze cannot reach tablet edges');
 vr.recenter();cycle();assert(Math.hypot(vrProbe.look.x,vrProbe.look.y)<.01);
 console.log('Browser head pose, yaw wrap and tablet margins OK');
 vr.release();Android.pose=originalPose;
 vr.sync();hold(0,0,8);image('home');assert(labels.includes('42%'),'device level absent in VR');
 const shortcut=dom.dock.querySelector('[data-app="video"]');
 assert(shortcut.disabled&&shortcut.svg&&labels.includes('Drin Dron'));
 assert(!vrProbe.buttons.some(b=>b.id==='video'));
 desk.open('video');assert.equal(vrProbe.route,'home');
 const beforeLink=t.s.open.slice();
 t.s.open.push('sat');desk.refresh();cycle();
 assert(!shortcut.disabled&&vrProbe.buttons.some(b=>b.id==='video'));
 gaze('video');image('drin');assert.equal(vrProbe.route,'video');
 gaze('ddExit');assert.equal(vrProbe.route,'home');assert(!dom.window.open);
 t.s.open=beforeLink;desk.refresh();cycle();
 assert(shortcut.disabled&&!vrProbe.buttons.some(b=>b.id==='video'));
 assert.equal(dom.marsCount.textContent,'2');
 gaze('mars');assert.equal(vrProbe.route,'mars');image('mars-brief');
 assert.equal(Mars.current().m.kind,'brief');assert.equal(dom.marsCount.textContent,'1');
 gaze('marsUnread');assert.equal(Mars.current().m.kind,'order');image('mars-order');
 assert(dom.marsCount.hidden);
 gaze('mars0');assert.equal(Mars.current().m.kind,'brief');
 for(let i=1;i<=4;i++){
  const c=Mars.current().card;
  assert.equal(c.page,i);assert(c.src.startsWith('data:image/webp'));
  gaze('marsNext')
 }
 assert.equal(Mars.current().m.kind,'order');
 gaze('back');assert.equal(vrProbe.route,'home');
 const key=vrProbe.buttons.find(b=>/settings/.test(b.id))?.id;
 if(key){
  gaze(key);assert.equal(desk.panel().app,'settings');
  console.log('Selected settings via head pose');
  gaze('lenses');assert.equal(vrProbe.route,'calibrate');
  const start=vrProbe.optics.ipd;
  image('calibrate');
  gaze('plus');gaze('tuned');
  assert.equal(vrProbe.optics.ipd,start+1);
  assert.equal(JSON.parse(storage.get('dronsk.vr.lenses.1')).ipd,start+1);
  console.log('Saved changed lens separation');
  gaze('back');assert.equal(vrProbe.route,'home')
 }
}
gaze('bank');assert.equal(desk.panel().app,'bank');image('bank');
gaze('back');assert.equal(vrProbe.route,'home');
for(const id of ['settings','market','master','time'])app(id);
desk.open('maps');
const gone=[t.s.objects[0],t.s.objects[4]];
for(const o of gone)Campaign.damage(t.s,o);
Mars.updateBrief(t.s,'00:00');
const opened=t.s.open.slice();t.s.open.push('sat');
t.actions.close();desk.open('maps');image('maps');
const inkMap=t.map;
gaze('focusMap');image('clearMap');assert(game.clearMap()&&vrProbe.buttons.length===1);
const menu=vrProbe.buttons[0];touchEye(0,menu.x,menu.y);assert(!game.clearMap());
const layer=vrProbe.buttons.find(b=>b.id==='sat');touchEye(1,layer.x,layer.y);image('satellite');
assert.notEqual(t.map,inkMap);
command('sat');t.s.open=opened;
const beforeRepair=t.map;
t.s.left-=86400*12;t.onReturn();
assert(t.map!==beforeRepair,'open map did not refresh after offline recovery');
assert(gone.every(o=>o.active&&!o.destroyedAt),'old map pins survived recovery');
t.actions.close();t.s.reports.length=0;
console.log('Map refreshed on offline return. Scheme and satellite checked.');
dom.goOps.click();if(vr)image('operation');
assert.equal(dom.marsCount.textContent,'2','offline repair notice and order');
assert.equal(game.mars().filter(m=>m.kind==='order').length,1);assert(!game.mars().find(m=>m.kind==='order').read);
drive();
assert.equal(vrProbe.route,'home');const pending=game.mars().filter(m=>!m.read).length;
assert(pending>=3);assert.equal(dom.marsCount.textContent,String(pending));
gaze('mars');image('mars-reply');
assert.equal(Mars.current().m.kind,'reply');assert.equal(dom.marsCount.textContent,String(pending-1));
assert.equal(Mars.current().m.ref,Mars.current().out.id);
gaze('marsUnread');assert.equal(Mars.current().m.kind,'order');
for(let i=2;i<pending;i++)gaze('marsUnread');
assert(dom.marsCount.hidden);
gaze('mars1');assert.equal(Mars.current().m.kind,'order');
gaze('mars2');assert.equal(Mars.current().m.kind,'reply');
gaze('marsSummary');assert.equal(Mars.current().m.kind,'brief');
gaze('back');assert.equal(vrProbe.route,'home');
dom.goHunt.click();if(vr)image('hunt');t.actions.close();
dom.ranks.click();if(vr)image('ranks');t.actions.close();
assert(vr,'bundle does not include DronMenu yet');
hold(0,0,9);gaze('flat');
assert(!t.inv.view&&!vrProbe.active&&vrProbe.layer.hidden,'VR overlay did not turn off');
done();process.exit(0);
