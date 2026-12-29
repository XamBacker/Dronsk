/* One delivery clock for the tablet, the open shop and both headset views.
   Notifications are receipts for committed events. They never mutate the ledger. */
(function(G){
'use strict';
const colors={mars:'#ffae83',bank:'#ffd292',maps:'#89dacf'};
const names={mars:'МАРС',bank:'FPV Банк',maps:'DroneMaps'};
const pad=n=>String(n).padStart(2,'0'),amount=n=>G.FieldDesk.money(n);
const W=486,H=126,step=44,travel=360,interval=1640,lifetime=3900,fade=340;
const clamp=t=>Math.max(0,Math.min(1,t)),ease=t=>1-(1-clamp(t))**3;
const pending=[],stack=[],icons=new Map();
let serial=0,canvas,timer=0,frame=0,due=0,left=0,paused=null,swipe;
const now=()=>performance.now();
function pulse(){
 try{
  if(typeof G.Android?.notifyPulse==='function')G.Android.notifyPulse();
  else G.navigator?.vibrate?.(24)
 }catch{}
}
function route(){
 if(document.hidden||mode!==4||G.DronGame?.active()||GAME&&$('mission').open)return '';
 if(!$('window').open)return 'home';
 return $('window').dataset.app==='market'?'market':''
}
function remember(s){
 return {mail:s.mars.seq,orderStamp:s.mars.orderList,marks:G.DronMap.markers(s.objects)}
}
function post(card){
 pending.push({...card,id:++serial});
 sync();
 if(paused!==null||pending.length!==1)return;
 const t=now(),delay=stack.length?Math.max(0,interval-(t-stack[0].born)):card.amount<0?90:340;
 if(!timer||due>t+delay)schedule(delay)
}
function payment(delta,balance,trip){
 if(!Number.isFinite(delta)||!delta)return;
 const income=delta>0;
 post({app:'bank',amount:delta,context:income?'Перевод':'Списание',
  title:income?'Перевод от Drin Dron':'Оплата в ДронМаркете',
  body:(income?'За загруженные видео · ':'')+'Баланс '+amount(balance)})
}
function dispatch(s,prior,reward=0,balance=0){
 if(!prior)return;
 if(reward>0)payment(reward,balance,s.trips);
 const after=G.DronMap.markers(s.objects),before=prior.marks;
 let added=0,changed=0,removed=0;
 for(const [id,value] of after){
  if(!before.has(id))added++;
  else if(before.get(id)!==value)changed++
 }
 for(const id of before.keys())if(!after.has(id))removed++;
 if(added+changed+removed){
  const tally=[added&&'Добавлено '+added,changed&&'Изменено '+changed,removed&&'Снято '+removed].filter(Boolean).join('   ·   ');
  post({app:'maps',context:'Дронск',title:changed||removed?'Метки обновлены':added===1?'Новая метка':'Новые метки',body:tally})
 }
 // The order keeps its original ID, the text changes in place.
 const fresh=s.mars.messages.filter(m=>(m.id>prior.mail||m.kind==='order'&&s.mars.orderList!==prior.orderStamp)&&m.kind!=='report'&&!m.read);
 fresh.sort((a,b)=>Number(b.kind==='reply')-Number(a.kind==='reply'));
 for(const m of fresh){
  post({app:'mars',message:m,context:m.kind==='order'?'Цели':m.kind==='pilot'?'Авиация':m.kind==='gunner'?'Артиллерия':m.kind==='reply'?'Выход №'+pad(m.trip):'Штаб',
   title:m.from,body:m.body})
 }
}
function schedule(wait){
 clearTimeout(timer);left=wait;
 if(paused!==null)return;
 due=now()+wait;
 timer=setTimeout(advance,wait);
 // Desktop test runners may shut down as soon as the game has stopped.
 timer?.unref?.()
}
function advance(){
 timer=0;
 if(!route()){left=0;sync();return}
 while(pending[0]?.message?.read)pending.shift();
 if(pending.length){
  if(stack[0]?.out)stack.length=0;
  const card=pending.shift();card.born=now();stack.unshift(card);stack.length=Math.min(4,stack.length);
  card.stamp=$('mainTime').textContent||'сейчас';
  pulse();paint();
  schedule(pending.length?interval:lifetime)
 }else if(stack.length&&!stack[0].out){
  stack[0].out=now();paint();schedule(fade+18)
 }else clear()
}
function clear(){
 clearTimeout(timer);timer=0;left=due=0;paused=null;
 if(frame)cancelAnimationFrame(frame);frame=0;
 stack.length=pending.length=0;swipe=null;
 if(canvas)canvas.hidden=true
}
function sync(){
 if(!stack.length&&!pending.length)return;
 const path=route(),t=now();
 if(!path){
  if(paused===null){
   paused=t;if(timer)left=Math.max(0,due-t);
   clearTimeout(timer);timer=0;if(frame)cancelAnimationFrame(frame);frame=0
  }
  if(canvas)canvas.hidden=true;
  return
 }
 if(paused!==null){
  for(const a of stack){a.born+=t-paused;if(a.out)a.out+=t-paused}
  paused=null;schedule(left||200)
 }
 if(stack.length)paint()
}
function open(id){
 const card=stack.find(q=>q.id===id);
 if(!card||!route())return;
 // Opening a delivered receipt must not discard the rest of the batch.
 stack.length=0;
 if(canvas)canvas.hidden=true;
 if(!pending.length)clear();
 if(route()==='market'&&card.amount<0)return;
 if(route()==='market')$('closeWindow').click();
 G.FieldDesk.open(card.app,card.message?.id)
}
// Keep the app tile on the desktop. Notifications identify the sender.
function icon(app,message){
 const face=app==='mars'&&message&&({pilot:'maverick',gunner:'nakedgun',order:'commander',
  reply:'commander',brief:'summary',notice:'hq',report:'banana'})[message.kind];
 if(face&&G.avatar44){
  if(!icons.has(face)){
   const img=new Image();icons.set(face,img);
   img.onload=()=>{if(stack.length&&!frame)frame=requestAnimationFrame(paint)};
   img.src=G.avatar44(face)
  }
  return icons.get(face)
 }
 if(!icons.has(app)){
  const src=app==='bank'?drawIcon('bank').replaceAll('currentColor','#ffda99'):appImage(app);
  const svg=src.match(/<svg[\s\S]*?<\/svg>/)?.[0];
  const img=new Image();icons.set(app,img);
  if(svg){
   img.onload=()=>{if(stack.length&&!frame)frame=requestAnimationFrame(paint)};
   img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="92" height="92" '))
  }
 }
 return icons.get(app)
}
function tile(g,x,y,w,h,r,fill,line){
 g.beginPath();
 if(g.roundRect)g.roundRect(x,y,w,h,r);
 else{
  g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);
  g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r)
 }
 g.closePath();g.fillStyle=fill;g.fill();
 if(line){g.lineWidth=1;g.strokeStyle=line;g.stroke()}
}
function label(g,value,x,y,sz,weight,ink,width,align='left'){
 g.font=weight+' '+sz+'px -apple-system, system-ui, Arial, sans-serif';
 g.fillStyle=ink;g.textAlign=align;g.textBaseline='middle';
 let s=String(value);
 if(g.measureText(s).width>width){
  let lo=0,hi=s.length;
  while(lo<hi){
   const mid=(lo+hi+1)>>1;
   if(g.measureText(s.slice(0,mid)+'…').width<=width)lo=mid;else hi=mid-1
  }
  s=s.slice(0,lo).trimEnd()+'…'
 }
 g.fillText(s,x,y)
}
function drawCard(g,c,back){
 const tone=colors[c.app],x=-W/2,y=-H/2;
 const background=g.createLinearGradient(x,y,x+W*.82,y+H);
 background.addColorStop(0,back?'#222b40':'#263249');background.addColorStop(1,back?'#141c2b':'#111b2dfc');
 g.save();g.shadowColor='rgba(2,7,17,.43)';g.shadowBlur=15;g.shadowOffsetY=6;
 tile(g,x,y,W,H,21,background,'#ffffff3b');g.restore();
 const image=icon(c.app,c.message);
 g.save();tile(g,x+16,y+10,27,27,8,{mars:'#2d1720',maps:'#227d77',bank:'#323a4f'}[c.app]);
 g.clip();
 if(image.complete&&image.naturalWidth){
  const inset=c.app==='bank'?3:0;
  g.drawImage(image,x+16+inset,y+10+inset,27-inset*2,27-inset*2)
 }else label(g,{bank:'Б',mars:'М',maps:'●'}[c.app],x+29.5,y+24,16,700,tone,24,'center');
 g.restore();
 label(g,names[c.app],x+52,y+24,17,700,tone,124);
 const offset=g.measureText(names[c.app]).width+66;
 label(g,c.context,x+offset,y+24,16,500,'#c1ccdc',W-offset-121);
 if(c.amount){
  const positive=c.amount>0;
  label(g,(positive?'+':'−')+amount(Math.abs(c.amount)),W/2-18,y+24,22,700,positive?'#82ebbd':'#ffb8ab',118,'right')
 }else label(g,c.stamp,W/2-18,y+24,16,500,'#c1ccdc',87,'right');
 label(g,c.title,x+18,y+57,21,700,'#fbfcff',W-36);
 g.font='500 18px -apple-system, system-ui, Arial, sans-serif';
 const words=c.body.split(' ');let line=words.shift()||'';
 while(words.length&&g.measureText(line+' '+words[0]).width<=W-38)line+=' '+words.shift();
 label(g,line,x+18,y+84,18,500,'#e1e7f2',W-36);
 if(words.length)label(g,words.join(' '),x+18,y+106,18,500,'#e1e7f2',W-36)
}
function draw(g,t,regions){
 if(!stack.length||paused!==null)return;
 const top=stack[0],reduced=G.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
 const enter=ease((t-top.born)/travel),leave=top.out?clamp((t-top.out)/fade):0;
 const depth=Math.min(2,stack.length-1);
 const height=depth*step-(depth&&stack.length<=3&&!reduced?(1-enter)*step:0);
 for(let i=stack.length-1;i>=0;i--){
  const card=stack[i],s=1-.042*(i&&!reduced?i-1+enter:i);
  const pos=height*.5-(i?step*(reduced?i:i-1+enter):0);
  const y=pos+(reduced?0:(i?0:26*(1-enter))-15*leave);
  const a=(1-leave)*(i===3?1-enter:i?1:enter);
  if(a<=0)continue;
  g.save();g.globalAlpha*=a;g.translate(0,y);g.scale(s,s);drawCard(g,card,i>0);g.restore();
  if(regions&&i<3){
   const h=i?step:H;
   regions.unshift({id:'push'+card.id,x:0,y:y-H*s/2+h/2,w:W*s,h,act:()=>open(card.id)})
  }
 }
}
function bind(){
 if(canvas)return;
 canvas=document.createElement('canvas');canvas.id='tabletPush';canvas.hidden=true;
 canvas.setAttribute('role','status');canvas.setAttribute('aria-live','polite');
 canvas.onpointerdown=e=>{
  e.stopPropagation();swipe=[e.clientX,e.clientY];canvas.setPointerCapture?.(e.pointerId)
 };
 canvas.onpointercancel=()=>{swipe=null};
 canvas.onpointerup=e=>{
  if(!swipe)return;
  const [x,y]=swipe;swipe=null;
  if(Math.hypot(x-e.clientX,y-e.clientY)>26){clear();return}
  const b=canvas.getBoundingClientRect();
  const px=((x-b.left)/b.width-.5)*526,py=((y-b.top)/b.height-.5)*canvas.logicalH;
  const card=canvas.targets.find(a=>Math.abs(a.x-px)<a.w/2&&Math.abs(a.y-py)<a.h/2);
  if(card)card.act()
 };
 canvas.onclick=e=>e.stopPropagation()
}
function paint(){
 if(frame)cancelAnimationFrame(frame);frame=0;
 if(!stack.length||paused!==null)return;
 if(G.FieldDesk.inventory().view){if(canvas)canvas.hidden=true;return}
 const path=route();if(!path)return;
 bind();
 const owner=$(path==='market'?'window':'fieldDesk');
 if(canvas.parentNode!==owner)owner.appendChild(canvas);
 canvas.hidden=false;
 const top=stack[0],t=now(),h=H+step*Math.min(2,stack.length-1)+44;
 if(canvas.head!==top.id){
  canvas.head=top.id;
  canvas.setAttribute('aria-label',[names[top.app],top.title,top.amount,top.body].filter(Boolean).join('. '))
 }
 const size=Math.max(1,Math.min((owner.clientWidth||innerWidth)-12,Math.min(580,((owner.clientHeight||innerHeight)-8)*526/h*.82)));
 const d=Math.min(2.5,G.devicePixelRatio||1);
 canvas.style.width=size+'px';canvas.style.height=size*h/526+'px';canvas.logicalH=h;
 const width=Math.round(size*d),height=Math.round(size*d*h/526);
 if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
 const g=canvas.getContext('2d');g.setTransform(width/526,0,0,height/h,width/2,height/2);g.clearRect(-263,-h/2,526,h);
 canvas.targets=[];draw(g,t,canvas.targets);
 if(t-top.born<travel||top.out&&t-top.out<fade)frame=requestAnimationFrame(paint)
}
document.addEventListener('visibilitychange',sync);
G.addEventListener('resize',sync);
G.TabletPush={remember,dispatch,payment,clear,sync,draw,visible:()=>!!stack.length&&paused===null};
})(globalThis);
