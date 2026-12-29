'use strict';
// Run from the project directory. --bundle also compares all 25 media files
// against the generated HTML, without running the builder or writing files.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=file=>fs.readFileSync(file,'utf8');
const inline=(file,type='audio/mpeg')=>'data:'+type+';base64,'+fs.readFileSync('Media/'+file).toString('base64');
const samples=(name,n)=>Array.from({length:n},(_,i)=>inline(name+(i+1)+'.mp3'));
const DrinBeats=samples('beat',12),DronReload=samples('reload',4);
const DrinSpots=Array.from({length:10},(_,i)=>{
 const id='spot'+(i+2);
 return {id,title:id,src:inline(id+'.mp4','video/mp4')}
});
if(process.argv.includes('--bundle')){
 const html=source('Dronsk.html');
 for(const [name,list] of Object.entries({DrinBeats,DronReload,DrinSpots})){
  const mark='globalThis.'+name+'=',i=html.indexOf(mark);
  assert(i>=0,'missing '+name);
  const embedded=JSON.parse(html.slice(i+mark.length,html.indexOf(';\n',i)));
  assert.equal(embedded.length,list.length);
  list.forEach((v,k)=>assert(typeof v==='string'?v===embedded[k]:v.id===embedded[k].id&&v.src===embedded[k].src,'stale '+name+' slot '+k))
 }
}
const settle=()=>new Promise(done=>setImmediate(done));
const decode=uri=>Buffer.from(uri.slice(uri.indexOf(',')+1),'base64');
// Read gapless frame counts from the Info header of the supplied CBR files.
// The Web Audio mock checks byte identity and timing, not decoder fidelity.
function seconds(bytes){
 const i=bytes.indexOf('Info');
 assert(i>0&&bytes.toString('ascii',0,3)==='ID3');
 const frames=bytes.readUInt32BE(i+8),pad=bytes.readUIntBE(i+141,3);
 return (1152*frames-(pad>>12)-(pad&4095))/44100
}
async function mechanics(){
 const tap=require('./audio-test.cjs').install(),calls=[];
 const bytes=DronReload.map(decode),tags=['unclip','insert','load','latch'];
 class Context extends globalThis.AudioContext{
  decodeAudioData(data,done){
   const b=Buffer.from(data),idx=bytes.findIndex(x=>x.equals(b));
   calls.push(idx);
   const sound={idx,data:new Float32Array(Math.round(seconds(b)*24000))};
   return Promise.resolve(sound).then(result=>{done(result);return result})
  }
 }
 const env={atob,AudioContext:Context,DronReload};
 vm.runInNewContext(source('DronAudio.js'),env);
 vm.runInNewContext(source('DronVolley.js'),env);
 const audio=env.DronAudio.create(),v=env.DronVolley;
 audio.start(false);assert(!calls.length);
 audio.start();await settle();
 assert.deepEqual(calls,[0,1,2,3]);
 for(const weapon of [0,1,2]){
  const r={cam:{},pack:{weapon},cool:1},events=[];
  v.reset(r);r.spent=7;v.between(r);
  const monitor={play(tag){
   const before=tap.sources.size;
   audio.play(tag);events.push(tag);
   assert.equal(tap.sources.size,before+1);
   const voice=[...tap.sources].at(-1);
   assert.equal(voice.buffer.idx,tags.indexOf(tag),'wrong sample for '+tag);
   assert.equal(voice.playbackRate.value,1)
  }};
  for(let i=0;i<30;i++){v.tick(r,1/30,monitor,()=>{});tap.step(800)}
  assert.deepEqual(events,weapon===1?Array(5).fill('load').concat('latch'):['unclip','insert','latch']);
  assert.equal(tap.sources.size,0,'reload leaked into next encounter')
 }
 audio.stop();audio.start();audio.stop();await settle();
 assert.equal(calls.length,4,'samples must be decoded once per context')
}
async function viewer(){
 const movies=[],players=[],events=new Map(),raf=new Set(),urls=new Set();
 const settings={sound:1};
 let random=0,clock=1,gameSounds=0;
 const canvas=()=>({width:8,height:8,getContext(){return {drawImage(){},save(){},restore(){},clearRect(){},fillRect(){}}}});
 class Media{
  constructor(){this.readyState=4;this.paused=true;this.currentTime=0;this.duration=5}
  setAttribute(){}
  removeAttribute(k){delete this[k]}
  remove(){this.removed=true}
  load(){this.loaded=true}
  play(){this.paused=false;return Promise.resolve()}
  pause(){this.paused=true}
 }
 class Audio extends Media{constructor(){super();players.push(this)}}
 const listeners={addEventListener:(k,fn)=>events.set(k,fn),removeEventListener:k=>events.delete(k)};
 const document={...listeners,createElement(tag){
  if(tag==='canvas')return canvas();
  assert.equal(tag,'video');
  const film=Object.assign(new Media(),{videoWidth:544,videoHeight:736});
  movies.push(film);return film
 }};
 // Hydrate all seven player slots so the 12-song bag must refill.
 const clips=['hit','hit','hit','ride','ride','support','support'].map((type,seq)=>({
  id:type+seq,title:type+seq,type,seq,duration:.25,frames:[{t:0,tags:['shot','blast'],blob:new Blob(['frame'])}]
 }));
 const indexedDB={open(){
  const req={result:{transaction:()=>({objectStore:()=>({getAll(){
   const q={result:clips};queueMicrotask(()=>q.onsuccess());return q
  }})})}};
  queueMicrotask(()=>req.onsuccess());return req
 }};
 const env={...listeners,DrinBeats,DrinSpots,Audio,document,Blob,indexedDB,atob,
  Math:Object.assign(Object.create(Math),{random:()=>random}),
  Image:class{constructor(){this.complete=true;this.naturalWidth=9;this.naturalHeight=11}},
  URL:{createObjectURL(){const id=Symbol();urls.add(id);return id},revokeObjectURL:id=>urls.delete(id)},
  DronAudio:{create(){gameSounds++;return {start(){},stop(){},play(){gameSounds++}}}},
  FieldDesk:{inventory:()=>settings},cancelAnimationFrame:f=>raf.delete(f),requestAnimationFrame:f=>(raf.add(f),f)};
 vm.runInNewContext(source('DrinDron.js'),env);
 const nodes={canvas:canvas(),'.ddTrack i':{style:{}}},buttons=[{},{},{}];
 const root={append(){},querySelector:k=>nodes[k]??={},setAttribute(k,x){this[k]=x}};
 const pane={querySelector:()=>root,querySelectorAll:()=>buttons};
 const feed=env.DrinDron,tick=()=>{for(const f of [...raf]){raf.delete(f);f(clock+=130)}};
 const label=()=>root['aria-label'],pause=()=>buttons[1].onclick();
 const close=()=>{
  feed.close();
  assert.equal(events.size+urls.size+raf.size,0);
  assert(players.every(p=>p.paused&&!p.src&&p.loaded));
  assert(movies.every(m=>m.paused&&m.removed&&!m.src))
 };
 assert.equal(new Set(DrinBeats).size,12);
 assert(DrinBeats.every(uri=>{const t=seconds(decode(uri));return t>=8&&t<=13}));
 feed.open(pane);await settle();
 const player=players[0],labels=[],tracks=[];
 assert.equal(label(),clips.at(-1).title);
 for(let i=0;i<clips.length+DrinSpots.length;i++){
  const spot=label().startsWith('spot'),film=spot&&movies.at(-1);
  labels.push(label());tracks.push(player.src);
  assert(player.loop&&!player.paused&&!player.muted&&DrinBeats.includes(player.src));
  assert.equal(movies.filter(m=>!m.removed).length,+spot);
  if(spot)assert(film.loop&&!film.paused&&film.defaultMuted&&film.muted);
  pause();assert(player.paused&&(!film||film.paused));
  events.get('dronskpause')();events.get('dronskresume')();assert(player.paused);
  pause();await settle();assert(!player.paused&&(!film||!film.paused));
  events.get('dronskpause')();assert(player.paused&&(!film||film.paused));
  events.get('dronskresume')();await settle();assert(!player.paused);
  settings.sound=0;tick();assert(player.muted&&(!film||film.muted));
  settings.sound=1;tick();assert(!player.muted&&(!film||film.muted));
  player.currentTime=1;
  if(film){film.currentTime=4.8;tick();film.currentTime=.02;tick()}
  else{tick();tick();tick()}
  assert.equal(player.currentTime,0,'restart soundtrack on loop');
  assert(player.src===tracks.at(-1)&&!player.paused);
  feed.move(1);await settle()
 }
 assert.equal(new Set(labels).size,clips.length+DrinSpots.length);
 assert.equal(new Set(tracks.slice(0,12)).size,12);
 assert.equal(new Set(tracks.slice(12)).size,labels.length-12);
 random=.9999;
 for(let i=labels.length-1;i>=0;i--){
  feed.move(-1);await settle();
  assert.equal(label(),labels[i]);
  assert(player.src===tracks[i],'scrolling must keep the original soundtrack')
 }
 assert.equal(players.length,1);close();
 feed.open(pane);await settle();
 assert.equal(label(),labels[0]);
 assert(players.length===2&&players[1].src!==tracks[0],'new opening reshuffles the bag');
 // A rejected audio gesture must not leave the muted movie advancing.
 const other=players[1],play=other.play;
 other.play=()=>Promise.reject(new Error('Gesture needed'));
 feed.move(1);await settle();
 const movie=movies.at(-1),selected=other.src;
 assert.equal(buttons[1].textContent,'Смотреть');
 assert(movie.paused&&other.paused,'blocked audio must pause the movie too');
 other.play=play;pause();await settle();
 assert(movie.muted&&!movie.paused&&!other.paused&&other.src===selected);
 document.hidden=true;events.get('visibilitychange')();assert(movie.paused&&other.paused);
 document.hidden=false;events.get('visibilitychange')();await settle();
 assert(!movie.paused&&!other.paused);
 close();assert.equal(gameSounds,0,'no original replay audio')
}
(async()=>{await mechanics();await viewer();console.log('Media OK: 4 reload gestures, 3 weapons, 17 posts, 12 tracks, 2 sessions')})()
 .catch(e=>{console.error(e);process.exitCode=1});
