'use strict';
// Exercise the capture/retention/player path with real frame encoding and a
// memory-backed IDB shim. One browser page = one independent VM context.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {createCanvas,Image,Path2D}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
const source=fs.readFileSync('DrinDron.js','utf8');
const store=new Map();
const indexedDB={open(){
 const db={transaction:()=>({objectStore:()=>({
  getAll(){const q={};queueMicrotask(()=>{q.result=structuredClone([...store.values()]);q.onsuccess()});return q},
  delete(id){store.delete(id)},put(c){store.set(c.id,structuredClone(c))}
 })})};
 const q={result:db};queueMicrotask(()=>q.onsuccess());return q
}};
let coded=0,urls=new Map(),plays=[];
function page(persistent=true,roll=()=>0,DrinSpots=[],media=null,settings={sound:true}){
 const raf=new Map(),keys=new Map();
 let frame=0;
 const env={Path2D,DrinSpots,Blob,atob,Math:Object.assign(Object.create(Math),{random:roll}),document:{createElement(tag){
  if(tag==='video'&&media)return media();
  const c=createCanvas(8,8);
  c.toBlob=f=>{coded++;f(c.toBuffer('image/jpeg',75))};return c
 }},Image:class extends Image{set src(id){super.src=Buffer.from(urls.get(id))}},
 URL:{createObjectURL(blob){const id=Symbol();urls.set(id,blob);return id},revokeObjectURL(id){urls.delete(id)}},
 FieldDesk:{inventory:()=>settings},DronAudio:{create:()=>({play:id=>plays.push(id),start(){},stop(){}})},
 addEventListener:(k,fn)=>keys.set(k,fn),removeEventListener:k=>keys.delete(k),
 requestAnimationFrame:fn=>(raf.set(++frame,fn),frame),cancelAnimationFrame:n=>raf.delete(n),
 indexedDB:persistent?indexedDB:null};
 vm.runInNewContext(source,env);
 return {feed:env.DrinDron,raf,keys,tick(ms){
  for(const [id,f] of [...raf]){raf.delete(id);f(ms)}
 }}
}
const ground=createCanvas(320,160),hud=createCanvas(320,160),g=ground.getContext('2d');
const r={mode:'flight',cam:{hour:10,x:1,y:5,z:1,vr:true},traffic:{cars:[{x:999,y:5,z:1}]},t:4,total:0};
function advance(feed,n){
 for(let i=0;i<n;i++){
  r.t+=.12;r.total+=.12;r.elapsed+=.12;
  if(r.cinema)r.cinema.t+=.12;
  g.fillStyle=i%2?'#f00':'#0f0';g.fillRect(0,0,160,160);
  g.fillStyle='#00f';g.fillRect(160,0,160,160);
  feed.frame(r,ground,hud)
 }
}
function hit(feed,kind){
 Object.assign(r,{mode:'flight',elapsed:0,result:null,playback:null});
 r.traffic.cars[0].x=4;
 advance(feed,3);
 feed.hit(r,kind,'Target '+kind);
 r.result={};r.playback={};feed.sound('blast');
 advance(feed,3);feed.flush()
}
function ride(feed,h){
 Object.assign(r,{mode:'ride',result:null,playback:null,incoming:{}});
 r.cam.hour=h;advance(feed,8);feed.sound('shot');feed.intercept(r);r.incoming=null;advance(feed,12);feed.flush()
}
function support(feed,key,result={hit:true}){
 r.mode='cinema';r.cinema={key,t:0,result};advance(feed,14);feed.flush();r.cinema=null
}
function pane(){
 const nodes={canvas:createCanvas(8,8),'.ddTrack i':{style:{}}},buttons=[{},{},{}];
 const root={setAttribute(k,v){this[k]=v},append(){},querySelector:s=>nodes[s]??={}};
 return {root,buttons,nodes,querySelector:()=>root,querySelectorAll:()=>buttons}
}
const settle=()=>new Promise(done=>setImmediate(done));
(async()=>{
 const a=page(),feed=a.feed;
 feed.frame(null,ground,hud);
 advance(feed,60);assert.equal(coded,0);
 hit(feed,1);hit(feed,2);hit(feed,3);hit(feed,1);hit(feed,4);
 ride(feed,4);ride(feed,12);ride(feed,13);ride(feed,18);
 support(feed,'art');support(feed,'avia');support(feed,'art');
 await settle();
 assert.equal(store.size,7);
 assert.deepEqual([...store.keys()].sort(),['hit/1','hit/3','hit/4','ride/Вечер','ride/День','support/art','support/avia']);
 assert.equal(store.get('ride/День').clock,'13:00');
 const shot=store.get('hit/4');
 assert.equal(shot.frames.length,6);assert(shot.frames.some(f=>f.tags.includes('blast')));
 const b=page(),p=pane();
 b.feed.open(p);await settle();
 assert.equal(p.root['aria-label'],'Артиллерия');assert.equal(p.nodes['.ddBadge'].hidden,true);
 p.buttons[2].onclick();assert.equal(p.root['aria-label'],'Авиация');
 p.root.onpointerdown({target:{closest:()=>false},clientY:100});p.root.onpointerup({clientY:30});
 assert.equal(p.root['aria-label'],'Перехват с пикапа');
 b.keys.get('keydown')({key:'ArrowDown',preventDefault(){}});assert.equal(p.root['aria-description'],'День · 13:00');
 const counts=[0,1].map(k=>+p.nodes['.ddN'+k].textContent);
 b.tick(40);
 for(let i=0;i<36;i++){await new Promise(done=>setTimeout(done,3));b.tick(100+i*70)}
 assert(counts.every((count,k)=>+p.nodes['.ddN'+k].textContent>count),'organic growth');
 assert(plays.includes('shot'));assert(urls.size>0&&urls.size<=6);
 const [red,green,blue]=p.nodes.canvas.getContext('2d').getImageData(p.nodes.canvas.width>>1,p.nodes.canvas.height>>1,1,1).data;
 assert(blue<5&&red+green>245,'capture should extract the left eye only');
 p.buttons[1].onclick();assert.equal(p.buttons[1].textContent,'Смотреть');
 const cmds={};
 b.feed.draw(g,(id,x,y,w,h,label,cb)=>{assert(Math.hypot(Math.abs(x)+w/2,Math.abs(y)+h/2)<387);cmds[id]=cb});
 assert(cmds.ddExit&&cmds.ddToggle&&cmds.ddNext&&cmds.ddPrev);
 const regions={},frame=createCanvas(952,952).getContext('2d');
 frame.translate(476,476);
 b.feed.draw(frame,null,ground,(id,x,y,w,h,cb)=>{assert(Math.hypot(Math.abs(x)+w/2,Math.abs(y)+h/2)<387);regions[id]=cb});
 assert.deepEqual(Object.keys(regions),Object.keys(cmds));
 regions.ddToggle();assert.equal(p.buttons[1].textContent,'Пауза');
 b.keys.get('keydown')({code:'Space',preventDefault(){}});assert.equal(p.buttons[1].textContent,'Смотреть');
 cmds.ddNext();assert.equal(p.root['aria-label'],'Target 4');cmds.ddPrev();
 b.feed.close();assert.equal(urls.size+ b.keys.size + b.raf.size,0);
 // Skipping before the automatic replay reached contact must retain the hit.
 Object.assign(r,{mode:'flight',cam:{hour:9,x:1,y:5,z:1,vr:false},result:null,playback:null,elapsed:0});
 advance(feed,3);feed.hit(r,0,'Skipped');
 r.clip={contact:1,total:4};r.playback={age:-1};r.result={};
 let rendered=0;
 r.motion={play(_,at){assert(at>1&&at<4);r.playback.age=.22}};
 feed.finishHit(r,()=>rendered++,ground);feed.flush();await settle();
 assert.equal(rendered,1);
 assert(store.get('hit/0').frames.at(-1).tags.includes('blast'));assert.equal(store.size,7);
 const c=page(false),empty=pane();
 c.feed.open(empty);await settle();assert.equal(empty.nodes['.ddEmpty'].textContent,'Повторов пока нет');c.feed.close();
 hit(c.feed,5);await settle();c.feed.open(empty);await settle();assert.match(empty.root['aria-description'],/До закрытия/);c.feed.close();
 store.clear();
 let rolls=0,die=.5;
 const d=page(true,()=>{rolls++;return die});
 support(d.feed,'avia',{hit:false});support(d.feed,'art',{hit:true,fail:true});await settle();assert.equal(store.size,0);
 const triplet=()=>{hit(d.feed,6);ride(d.feed,12);support(d.feed,'avia')};
 const ids=()=>Array.from(store.values(),i=>i.seq);
 triplet();await settle();const first=ids();assert.equal(first.length,3);assert.equal(rolls,0);
 triplet();await settle();assert.deepEqual(ids(),first);assert.equal(rolls,3);
 die=.499;triplet();await settle();assert(ids().every((id,i)=>id>first[i]));assert.equal(rolls,6);
 hit(d.feed,7);hit(d.feed,8);await settle();assert.equal(rolls,6);
 die=.9;hit(d.feed,9);await settle();assert(!store.has('hit/9'));assert.equal(rolls,7);
 die=.1;hit(d.feed,9);await settle();assert(store.has('hit/9')&&!store.has('hit/6'));assert.equal(rolls,8);
 // Exercise the same native-video lifecycle as Safari and WebView with a
 // drawable media element and the actual local MP4 bytes, without networking.
 const spots=['spot2','spot3'].map((id,i)=>{
  const raw=fs.readFileSync('Media/'+id+'.mp4');
  assert.equal(raw.toString('ascii',4,8),'ftyp');assert(raw.includes('avc1'));
  return {id,title:'Spot '+(i+1),src:'data:video/mp4;base64,'+raw.toString('base64')}
 });
 const videos=[];
 let autoplayBlocked=true;
 function media(){
  const m=createCanvas(576,704),ctx=m.getContext('2d');
  ctx.fillStyle=videos.length?'#0080ff':'#fe1063';ctx.fillRect(0,0,m.width,m.height);
  videos.push(m);
  return Object.assign(m,{
   videoWidth:m.width,videoHeight:m.height,readyState:4,currentTime:0,duration:6.64,paused:true,
   play(){
    if(autoplayBlocked){autoplayBlocked=false;return Promise.reject(new Error('Gesture needed'))}
    this.paused=false;return Promise.resolve()
   },
   pause(){this.paused=true},setAttribute(){},removeAttribute(k){delete this[k]},
   load(){this.loaded=true},remove(){this.removed=true}
  })
 }
 store.clear();
 const settings={sound:1},e=page(true,()=>0,spots,media,settings),pv=pane();
 e.feed.open(pv);await settle();
 assert.equal(store.size,0);assert.equal(videos.length,1);assert.equal(urls.size,1);
 const firstFilm=videos[0];
 assert(!firstFilm.muted&&!firstFilm.defaultMuted&&firstFilm.loop&&firstFilm.playsInline&&!firstFilm.controls);
 assert.equal(pv.root['aria-label'],'Spot 1');assert.equal(pv.root['aria-description'],'Реклама');
 assert.equal(pv.buttons[1].textContent,'Смотреть');
 pv.buttons[1].onclick();assert(!firstFilm.paused&&!firstFilm.muted);
 e.tick(400);firstFilm.currentTime=3.32;e.tick(1160);
 assert.equal(pv.nodes['.ddTrack i'].style.transform,'scaleX(0.5)');
 const gaze={};
 for(let eye=0;eye<2;eye++){
  e.feed.draw(frame,null,ground,(id,x,y,w,h,fn)=>{
   assert(id==='ddExit'?x===255&&y>65:(x===0)!==(y===0),'exit below share, navigation centred');
   assert(Math.hypot(Math.abs(x)+w/2,Math.abs(y)+h/2)<387);gaze[id]=fn
  });
  assert.equal(frame.getImageData(476,476,1,1).data[0],254,'movie painted in both eyes');
  // 9:11 stage corners at (242,190) and (710,762). Footer fully opaque.
  assert.equal(frame.getImageData(685,199,1,1).data[0],254);
  assert.deepEqual([...frame.getImageData(700,755,1,1).data],[17,20,33,255]);
  const edge=frame.getImageData(781,331,1,1).data[0];
  assert(edge>45&&edge<240,'shared ambient fill on side margins');
  assert.equal(pv.nodes['.ddBadge'].hidden,false)
 }
 assert.equal(videos.length,1,'one decoder for both eyes');
 settings.sound=0;e.tick(1200);assert(firstFilm.muted);
 settings.sound=1;e.tick(1300);assert(!firstFilm.muted);
 settings.sound=0;
 e.keys.get('dronskpause')();assert(firstFilm.paused);
 e.keys.get('dronskresume')();assert(!firstFilm.paused&&firstFilm.muted);
 gaze.ddToggle();assert(firstFilm.paused);gaze.ddNext();
 assert(firstFilm.removed&&firstFilm.loaded&&!firstFilm.src);assert.equal(urls.size,1);
 assert.equal(pv.root['aria-label'],'Spot 2');
 const secondFilm=videos[1];assert(secondFilm.defaultMuted&&secondFilm.muted);secondFilm.onerror();
 assert.equal(urls.size,0);assert.equal(secondFilm.src,spots[1].src,'data URL fallback');
 e.feed.close();assert(secondFilm.removed&&secondFilm.paused);assert.equal(e.keys.size,0);
 hit(e.feed,1);hit(e.feed,2);hit(e.feed,3);await settle();
 e.feed.open(pv);await settle();
 const order=[];
 for(let i=0;i<5;i++){order.push(pv.root['aria-label']);e.feed.move(1)}
 assert.deepEqual(order,['Target 3','Spot 2','Target 2','Spot 1','Target 1']);
 assert.equal(store.size,3,'ads are not stored as clips');
 assert.equal(pv.root['aria-label'],'Target 3','wrap to first clip');
 e.feed.close();assert.equal(e.raf.size+e.keys.size+urls.size,0)
 const promos=Array.from({length:9},(_,i)=>({...spots[i%2],id:'spot'+(i+1),title:'Spot '+(i+1)}));
 const mixed=page(true,()=>0,promos,media),viewer=pane();
 mixed.feed.open(viewer);await settle();
 const queue=[],count=promos.length+store.size;
 for(let i=0;i<count;i++){
  queue.push(viewer.root['aria-label']);
  mixed.tick(100+i*100);
  assert.equal(viewer.nodes['.ddBadge'].hidden,!viewer.root['aria-label'].startsWith('Spot'));
  mixed.feed.move(1)
 }
 assert.equal(new Set(queue).size,count);
 assert.equal(viewer.root['aria-label'],queue[0]);
 mixed.feed.close();assert.equal(mixed.raf.size+mixed.keys.size+urls.size,0);
 // A 16:9 legacy recording with distinct side bars must use only its centre.
 store.clear();
 const wide=createCanvas(640,360),w=wide.getContext('2d');
 w.fillStyle='#00f';w.fillRect(0,0,640,360);w.fillStyle='#eedd11';w.fillRect(170,0,300,360);
 store.set('hit/4',{...shot,frames:shot.frames.map(f=>({...f,blob:wide.toBuffer('image/jpeg',96)}))});
 const old=page(),pp=pane();old.feed.open(pp);await settle();
 for(let i=0;i<24;i++){old.tick(i*10);await new Promise(done=>setTimeout(done,2))}
 old.feed.draw(frame,null,ground,()=>{});
 for(const x of [251,476,698]){
  const [r,g,b]=frame.getImageData(x,433,1,1).data;
  assert(r>200&&g>180&&b<40,'portrait crop of an existing wide clip');
 }
 assert(frame.getImageData(700,755,1,1).data[0]>200,'no extra mark on user recordings');
 old.feed.close();
 console.log('Drin Dron OK · '+coded+' real JPEG samples, no idle capture, 7 retained, 2 sessions, stereo, sound, gestures, private fallback, nine mixed ads, ambient fill and exit below share')
})().catch(err=>{console.error(err);process.exitCode=1});
