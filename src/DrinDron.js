/* Local replay journal. Capture the finished WebGL view before
   its drawing buffer is discarded. No camera, microphone or network access. */
(function(G){
'use strict';
const limits={hit:3,ride:2,support:2},phase=h=>h<5||h>=21?'Ночь':h<9?'Утро':h<17?'День':'Вечер';
const time=h=>[Math.floor(h)%24,Math.floor(h*60)%60].map(n=>String(n).padStart(2,'0')).join(':');
let clips=[],sequence=0,waiting=0,temporary=false,ready,db,ui;
// Keep the embedded spots out of IndexedDB, replay quotas and replacement rolls.
// Their objects remain stable when game recordings finish saving in the background.
const spots=(G.DrinSpots||[]).filter(s=>s.src?.startsWith('data:video/mp4;base64,')).map((s,i)=>({
 id:s.id,title:s.title,src:s.src,type:'spot',seq:1087+283*i
}));
// The order belongs to the viewer session. Saves, back and forward keep the same neighbours.
function shuffle(){
 const first=spots[0];
 for(let i=spots.length-1;i>0;i--){
  const j=i-Math.floor(Math.random()*(i+1));
  [spots[i],spots[j]]=[spots[j],spots[i]]
 }
 if(opened&&spots.length>1&&spots[0]===first)spots.push(spots.shift());
 opened=true
}
let opened=false;
const beats=G.DrinBeats||[];
// One sound player per open feed. The soundtrack never enters the
// recording, the ad file, or the player's persistent replay store.
function assignTrack(v,clip){
 if(!beats.length||!G.Audio)return;
 const m=v.trackAudio??=new G.Audio();
 // Assign lazily and keep this shuffle only until the feed is closed.
 // A late IndexedDB load or a new recording never remaps existing clips.
 if(!v.tracks.has(clip)){
  if(!v.bag.length)v.bag=beats.slice();
  const i=Math.floor(Math.random()*v.bag.length);
  v.tracks.set(clip,v.bag.splice(i,1)[0])
 }
 v.starting=false;v.playId=(v.playId||0)+1;
 m.pause();m.volume=.62;m.muted=!soundOn();m.loop=true;
 m.src=v.tracks.get(clip)
}
function latest(){
 const list=clips.slice().sort((a,b)=>b.seq-a.seq);
 const n=list.length;
 // Keep the most recent replay first. Without replays all spots are still available.
 spots.forEach((s,i)=>list.splice(i+Math.ceil((i+1)*n/(spots.length+1)),0,s));
 return list
}
function insert(clip,live=false){
 const rest=clips.filter(c=>c.id!==clip.id);
 const same=rest.filter(c=>c.type===clip.type).sort((a,b)=>b.seq-a.seq);
 if(same.length>=limits[clip.type]&&same[limits[clip.type]-1].seq>clip.seq)return;
 if(clips.some(c=>c.id===clip.id&&c.seq>clip.seq))return;
 // Hydration and filling genuinely empty slots never roll for replacement.
 if(live&&(rest.length!==clips.length||same.length>=limits[clip.type])&&Math.random()>=.5)return;
 clips=[clip,...rest.filter(c=>c.type!==clip.type),...same.slice(0,limits[clip.type]-1)];
 return same.slice(limits[clip.type]-1).map(c=>c.id)
}
// IndexedDB is separate from the small campaign save. Private browsing and
// file: viewers can disable it. Always keep the session feed usable.
function storage(){
 if(!ready)ready=new Promise(done=>{
  function fallback(){temporary=true;db=null;done()}
  try{
   if(!G.indexedDB)return fallback();
   const q=G.indexedDB.open('dronsk.reels.v1',1);
   q.onupgradeneeded=()=>q.result.createObjectStore('reels',{keyPath:'id'});
   q.onerror=q.onblocked=fallback;
   q.onsuccess=()=>{
    if(temporary){q.result.close();return}
    db=q.result;db.onversionchange=()=>{db?.close();fallback()};
    try{
     const read=db.transaction('reels').objectStore('reels').getAll();
     read.onerror=fallback;
     read.onsuccess=()=>{
      for(const row of read.result)if(limits[row.type]&&row.frames?.length&&row.frames[0].blob){
       insert(row);sequence=Math.max(sequence,row.seq)
      }
      done()
     }
    }catch{fallback()}
   }
  }catch{fallback()}
 });
 return ready
}
function persist(c,remove){
 if(!db)return;
 try{
  const tx=db.transaction('reels','readwrite'),table=tx.objectStore('reels');
  tx.onabort=tx.onerror=()=>{temporary=true;refresh()};
  for(const id of remove)table.delete(id);
  table.put(c)
 }catch{temporary=true}
}
let grab,pending=0,history=[],interval=0,record=null,cues=[],idleCheck=0,near=false;
// Record the actual scene pixels. Device or renderer downscaling is final,
// otherwise the encoder would just invent detail and consume extra memory.
const mobile=!!G.Android||/Android|iPhone|iPad|iPod|Mobile/i.test(G.navigator?.userAgent||'')||
 G.navigator?.userAgentData?.mobile===true||(G.navigator?.platform==='MacIntel'&&G.navigator?.maxTouchPoints>1);
const small=!!G.navigator?.deviceMemory&&G.navigator.deviceMemory<=4;
const edge=small?1280:mobile?1600:1920,area=edge*edge*9/16;
// Width and height describe one view. Share this budget with the replay
// renderer so it can resolve real detail even after a slow stretch in town.
function renderScale(w,h,eyes=1){
 return Math.min(edge/Math.max(w,h),Math.sqrt(area/(w*h)),eyes===2?1200/Math.max(w,h):Infinity)
}
const cadence=small?12:mobile?15:20;
const maxSamples=small?166:mobile?200:250;
function sound(tag){
 if(!ui&&cues.length<7)cues.push(tag)
}
function capture(source,overlay,cam,t,last=false){
 // Bounded queue. Skip a sample on slow devices rather than queueing work
 // behind the game renderer or forcing a synchronous toDataURL conversion.
 if(!source?.width||!source.height||pending>=(last?3:2)||!G.document?.createElement)return;
 const eyes=cam.vr?2:1,sw=Math.floor(source.width/eyes),sh=source.height;
 if(!sw)return;
 // Limit the longer edge and total area. Square VR eyes retain their height,
 // and a portrait source remains portrait. The player supplies ambient fill.
 const k=Math.min(1,renderScale(sw,sh,eyes));
 const width=Math.max(1,Math.round(sw*k)),height=Math.max(1,Math.round(sh*k));
 if(!grab)grab=document.createElement('canvas');
 if(!grab?.toBlob)return;
 if(grab.width!==width)grab.width=width;
 if(grab.height!==height)grab.height=height;
 const g=grab.getContext('2d',{alpha:false});
 if(!g)return;
 g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
 g.drawImage(source,0,0,sw,sh,0,0,width,height);
 if(overlay?.width&&overlay.height)
  g.drawImage(overlay,0,0,Math.floor(overlay.width/eyes),overlay.height,0,0,width,height);
 pending++;
 const encoded=new Promise(done=>{
  try{grab.toBlob(blob=>{pending--;done(blob)},'image/jpeg',last ? .92 : .90)}
  catch{pending--;done(null)}
 });
 return {t,encoded,tags:cues.splice(0)}
}
function start(r,type,slot,name){
 const h=r.cam.hour||0;
 sequence=Math.max(sequence+1,Date.now());
 record={id:type+'/'+slot,seq:sequence,type,title:name,day:phase(h),clock:time(h),frames:history.slice()};
 history=[];interval=0;storage()
}
function hit(r,kind,name){
 if(!r?.cam)return;
 start(r,'hit',kind,name||'Техника')
}
function intercept(r){
 if(!r?.cam)return;
 if(record)commit();
 start(r,'ride',phase(r.cam.hour),'Перехват с пикапа');
 record.end=r.total+1.05
}
function commit(){
 const item=record;record=null;
 if(!item?.frames.length)return;
 waiting++;
 const samples=item.frames;
 Promise.all([storage(),...samples.map(f=>f.encoded)]).then(([_,...blobs])=>{
  const frames=[];let previous=-1,lastTime=0;
  for(let i=0;i<samples.length;i++){
   const blob=blobs[i],f=samples[i];if(!blob)continue;
   const dt=previous<0?0:Math.min(.24,Math.max(1/40,f.t-lastTime));
   lastTime=f.t;
   previous=previous<0?0:previous+dt;
   frames.push({blob,t:previous,tags:f.tags})
  }
  if(!frames.length)return;
  item.frames=frames;item.duration=previous+.18;delete item.end;
  const remove=insert(item,true);if(remove)persist(item,remove)
 }).catch(()=>{temporary=true}).finally(()=>{waiting--;refresh()})
}
// The player may leave the in-game replay before the first impact frame.
// Keep the contact in the feed without extending the replay timer or score.
function finishHit(r,render,scene){
 if(record?.type!=='hit'||!r?.clip||!r.playback||record.impact||!scene?.width||!G.document?.createElement)return;
 const at=Math.min(r.clip.total,r.clip.contact+.73);
 if(!Number.isFinite(at)||r.elapsed>=at)return;
 r.motion.play(r,at,r.replayAngle);
 let exposed=false;
 function take(layer){
  exposed=true;cues.push('blast');
  const sample=capture(scene,layer,r.cam,r.total+.16,true);
  if(sample)record.frames.push(sample)
 }
 render(0,take);
 if(!exposed)take(null);
 commit()
}
function flush(){
 commit();grab=null;history=[];interval=idleCheck=0;near=false;cues=[]
}
function frame(r,scene,hud){
 if(!r?.cam||r.passage||r.frozen)return;
 const t=r.cinema?r.cinema.t:r.total;
 if(!Number.isFinite(t))return;
 if(r.cinema){
  const shot=r.cinema;
  if(shot.escort||shot.result?.fail||!shot.result?.hit||!['art','avia'].includes(shot.key))return;
  if(!record)start(r,'support',shot.key,shot.key==='art'?'Артиллерия':'Авиация')
 }else if(record?.type==='hit'){
  // Between the last live image and the external replay, the opaque
  // loss-of-signal layer is itself the entire frame.
  if(!r.playback){
   if(!hud||r.result?.kind!=='success')return
  }else{
   // A tap on "again" must not create another post or duplicate the action.
   if(r.elapsed+0.01<(record.elapsed||0)){commit();return}
   record.elapsed=r.elapsed
  }
 }else if(record?.type==='ride'){
  if(t>record.end){commit();return}
 }else if(r.mode==='ride'){
  if(!r.incoming||r.result){history=[];cues=[];return}
 }else if(r.mode==='flight'&&!r.result&&r.t>0){
  if(t>=idleCheck){
   idleCheck=t+.22;
   near=r.traffic?.cars?.some(q=>!q.friendly&&(q.x-r.cam.x)**2+(q.z-r.cam.z)**2<45*45&&Math.abs(q.y-r.cam.y)<36)
  }
  if(!near){history=[];cues=[];return}
 }else{cues=[];return}
 if(t+.0001<interval)return;
 // Reserve the entire ending for long artillery scenes and helicopter falls.
 // Advance on a time grid so display refresh (e.g. 90 Hz) does not reduce FPS.
 const duration=r.cinema?.duration||(r.playback&&r.clip?.total);
 const preroll=r.playback?Math.ceil(cadence*(2.15+.36))+3:0;
 const fps=r.cinema?Math.min(cadence,mobile?12:15):cadence;
 const step=Math.max(1/fps,(duration||0)/(maxSamples-preroll-2));
 if(record?.frames.length>=maxSamples)return;
 const impact=record?.type==='hit'&&!record.impact&&r.playback?.age>=.1;
 let f;
 try{f=capture(scene,hud,r.cam,t,impact)}catch{return}
 if(!f)return;
 interval=interval&&t-interval<step?interval+step:t+step;
 if(record){
  record.frames.push(f);
  if(impact)record.impact=true
 }else{
  history.push(f);while(history.length>Math.ceil(cadence*2.15)+1||history[0]?.t<t-2.15)history.shift()
 }
}
let audio;
function mute(){ui?.trackAudio?.pause();audio?.stop()}
function soundOn(){return !!(G.FieldDesk?.inventory?.()?.sound??true)}
function audible(){
 return !!(ui&&!ui.suspended&&!ui.paused&&!G.document.hidden&&soundOn())
}
function unmute(){
 if(!audible()||!ui.item)return;
 if(ui.trackAudio){
  const v=ui,m=v.trackAudio,id=v.playId;
  if(!m.paused||v.starting)return;
  v.starting=true;
  const blocked=()=>{if(ui===v&&m===v.trackAudio&&v.playId===id&&audible()&&m.paused){v.paused=true;v.movie?.pause();mute();syncToggle(v)}};
  try{Promise.resolve(m.play()).catch(blocked).finally(()=>{if(v.trackAudio===m&&v.playId===id)v.starting=false})}
  catch{v.starting=false;blocked()}
  return
 }
 if(ui.movie||!G.DronAudio?.create)return;
 try{audio??=G.DronAudio.create();audio.start(true)}catch{}
}
function dispose(v,closing=false){
 if(closing&&v.trackAudio){
  const m=v.trackAudio;v.trackAudio=null;v.starting=false;
  m.pause();m.removeAttribute('src');m.load()
 }
 for(const f of v.images.values())URL.revokeObjectURL(f.url);
 v.images.clear();
 const movie=v.movie;
 if(movie){
  v.movie=null;
  movie.onerror=movie.onloadeddata=null;
  movie.pause();movie.removeAttribute('src');movie.load();movie.remove();
  if(v.movieURL){URL.revokeObjectURL(v.movieURL);v.movieURL=null}
 }
}
// Decode just one short H.264 file at a time. Blob URLs allow local byte-range
// reads in WebKit. Keep data URLs as a fallback for restricted browser viewers.
function localFilm(src){
 try{
  const data=src.slice(src.indexOf(',')+1);
  let bytes;
  if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(data);
  else{
   const raw=atob(data);
   bytes=new Uint8Array(raw.length);
   for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  }
  return URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}))
 }catch{return null}
}
function playFilm(v){
 const movie=v.movie;
 if(!movie||v.paused||v.suspended||G.document.hidden)return;
 movie.muted=!!v.trackAudio||!soundOn();
 function blocked(){
  if(ui!==v||movie!==v.movie||v.suspended||v.paused||G.document.hidden||!movie.paused)return;
  // Some devices allow playback only after a gesture on the video itself.
  v.paused=true;mute();syncToggle(v)
 }
 try{movie.play()?.catch(blocked);unmute()}catch{blocked()}
}
function attachFilm(v,spot){
 mute();
 const movie=document.createElement('video');
 if(!movie.play){
  v.empty.textContent='Видео недоступно';v.empty.hidden=false;
  return
 }
 v.movie=movie;
 // Use the original player and a single audio track for both eyes. If a
 // browser requires a gesture, the ordinary play button retries with sound.
 movie.defaultMuted=movie.muted=!!v.trackAudio||!soundOn();
 movie.loop=movie.playsInline=true;
 movie.preload='auto';movie.controls=false;
 movie.setAttribute('playsinline','');movie.setAttribute('webkit-playsinline','');
 movie.setAttribute('aria-label',spot.title);
 movie.disablePictureInPicture=true;
 movie.onerror=()=>{
  if(ui!==v||v.movie!==movie)return;
  if(v.movieURL){
   URL.revokeObjectURL(v.movieURL);v.movieURL=null;
   movie.src=spot.src;playFilm(v);return
  }
  v.empty.textContent='Видео недоступно';v.empty.hidden=false;
  v.paused=true;mute();syncToggle(v)
 };
 movie.onloadeddata=()=>{if(v.movie===movie)v.empty.hidden=true};
 v.root.append(movie);
 v.movieURL=localFilm(spot.src);
 movie.src=v.movieURL||spot.src;
 playFilm(v)
}
function suspend(){
 if(!ui)return;
 ui.suspended=true;ui.last=0;ui.movie?.pause();mute()
}
function resume(){
 if(!ui||!ui.suspended||G.document.hidden)return;
 ui.suspended=false;ui.last=0;
 if(ui.movie)playFilm(ui);else unmute()
}
function visibility(){if(G.document.hidden)suspend();else resume()}
// Synthetic activity is local to the clip. Do not consume gameplay RNG.
const activity=new WeakMap();
const icons=[
 'M12 21C9 18 2 14 2 8a5.6 5.6 0 0 1 10-3 5.6 5.6 0 0 1 10 3c0 6-7 10-10 13Z',
 'M12 2C6 2 1 6 1 11s5 9 11 9h1v3q10-6 10-12c0-5-5-9-11-9Zm-5 8a1.4 1.4 0 1 0 .1 0Zm5 0a1.4 1.4 0 1 0 .1 0Zm5 0a1.4 1.4 0 1 0 .1 0Z',
 'M14 2 23 11 14 19v-5q-8 0-13 7 1-13 13-14Z'
];
function reactions(v,dt){
 const id=v.item.seq;
 let a=activity.get(v.item);
 if(!a){a={ms:0};activity.set(v.item,a)}
 a.ms+=dt;
 const step=Math.floor(a.ms/550);
 if(dt&&step===v.step)return;
 v.step=step;
 const count=[1220+id%3821+step+Math.floor(step/4),45+id%242+Math.floor(step/3),18+id%89+Math.floor(step/7)];
 for(let k=0;k<3;k++){
  const el=v.numbers[k],value=String(count[k]);
  if(el.textContent===value)continue;
  el.textContent=value;
  if(dt&&!G.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
   el.animate?.([{transform:'scale(1.17)',color:k?'#81fff8':'#ff829b'},{transform:'scale(1)',color:'#fff'}],{duration:280})
 }
}
// Reuse a single downsampled fill in the HTML player and both VR eyes.
// Use the same centre as the 9:11 portrait crop. A wide replay can contain
// information far out on each side that is not part of its visible image.
function ambient(v,src,stamp){
 const w=src.videoWidth||src.width,h=src.videoHeight||src.height;
 if(!w||!h||v.stamp===stamp)return;
 const dst=v.fill,small=v.thumb,g=dst.getContext('2d'),thumb=small.getContext('2d');
 if(!g||!thumb)return;
 const sw=Math.min(w,h*9/11),sh=sw*9/16;
 thumb.drawImage(src,(w-sw)/2,(h-sh)/2,sw,sh,0,0,small.width,small.height);
 g.save();
 // Overscan keeps blur from sampling transparent pixels along the edges.
 if('filter' in g)g.filter='blur(5px)';
 g.drawImage(small,-24,-13.5,176,99);
 g.restore();
 g.fillStyle='rgba(6,8,18,.37)';g.fillRect(0,0,128,72);
 v.stamp=stamp
}
function paint(v,ms){
 if(ui!==v)return;
 v.raf=requestAnimationFrame(t=>paint(v,t));
 if(G.document.hidden){v.last=0;return}
 const {item,canvas}=v;
 if(!item||v.suspended)return;
 if(v.trackAudio&&v.trackAudio.muted===soundOn()){
  v.trackAudio.muted=!soundOn();if(!v.trackAudio.muted)unmute()
 }
 if(item.type==='spot'){
  const film=v.movie;
  if(film?.readyState>=2){
   const muted=!!v.trackAudio||!soundOn();
   if(film.currentTime+.2<v.elapsed&&v.trackAudio?.readyState)v.trackAudio.currentTime=0
   if(film.muted!==muted)film.muted=muted;
   ambient(v,film,Math.floor(film.currentTime*25));
   if(v.last&&!v.paused&&!film.paused)reactions(v,ms-v.last);
   if(Number.isFinite(film.duration)&&film.duration>0){
    v.elapsed=film.currentTime;v.ratio=v.elapsed/film.duration;
    v.progress.style.transform='scaleX('+v.ratio+')'
   }
  }
  v.last=ms;return
 }
 if(!v.paused&&v.last&&v.lastImg){
  reactions(v,ms-v.last);
  v.elapsed+=Math.min(.14,(ms-v.last)/1000)
 }
 v.last=ms;
 if(v.elapsed>=item.duration){v.elapsed=0;v.index=-1;if(v.trackAudio?.readyState)v.trackAudio.currentTime=0}
 const frames=item.frames,n=frames.length;
 let i=Math.max(v.index,0);
 while(i+1<n&&frames[i+1].t<=v.elapsed)i++;
 if(v.index!==i){
  if(!v.trackAudio&&audible())for(let j=v.index+1;j<=i;j++)for(const tag of frames[j].tags)audio?.play(tag);
  v.index=i;v.ratio=Math.min(1,(v.elapsed+.08)/item.duration);v.progress.style.transform='scaleX('+v.ratio+')';
  // Decode a sliding window only, to bound GPU / image memory.
  const next=new Set();
  for(let j=0;j<Math.min(n,6);j++)next.add((i+j)%n);
  for(const [k,f] of v.images)if(!next.has(k)){URL.revokeObjectURL(f.url);v.images.delete(k)}
  for(const k of next)if(!v.images.has(k)){
   const img=new Image(),url=URL.createObjectURL(frames[k].blob);
   img.src=url;v.images.set(k,{img,url})
  }
 }
 const im=v.images.get(i)?.img;
 if(!im?.naturalWidth||!im.complete||im===v.lastImg)return;
 if(canvas.width!==im.naturalWidth||canvas.height!==im.naturalHeight){
  canvas.width=im.naturalWidth;canvas.height=im.naturalHeight
 }
 canvas.getContext('2d').drawImage(im,0,0);v.lastImg=im;ambient(v,canvas,im)
}
function refresh(){
 if(!ui||ui.loading)return;
 const list=latest(),same=list.indexOf(ui.item);
 display(ui,same>=0?same:0,list)
}
function syncToggle(v){
 v.root.classList?.toggle('ddPaused',v.paused);
 v.toggle.textContent=v.paused?'Смотреть':'Пауза';
 v.toggle.setAttribute?.('aria-label',v.toggle.textContent)
}
function display(v,index,list=latest()){
 const n=list.length,next=n?((index+n)%n):0,clip=list[next],changed=v.item!==clip;
 if(changed){
  mute();dispose(v);v.lastImg=v.stamp=null;
  v.fill.getContext('2d').clearRect(0,0,128,72);
  v.item=clip;v.elapsed=v.last=v.ratio=0;v.index=-1;
  v.progress.style.transform='scaleX(0)';
  v.canvas.getContext('2d').clearRect(0,0,v.canvas.width,v.canvas.height)
 }
 v.pos=next;v.length=n;
 v.empty.hidden=!!clip;
 v.empty.textContent=waiting||v.loading?'Подготовка повторов…':'Повторов пока нет';
 v.badge.hidden=clip?.type!=='spot';
 if(v.author)v.author.hidden=!clip||clip.type==='spot';
 v.social.hidden=v.controls.hidden=v.track.hidden=!clip;
 if(!clip){mute();return}
 const ad=clip.type==='spot';
 v.canvas.hidden=ad;
 reactions(v,0);
 v.root.setAttribute?.('aria-label',clip.title);
 v.root.setAttribute?.('aria-description',ad?'Реклама':clip.day+' · '+clip.clock+(temporary?'  /  До закрытия игры':''));
 for(const b of [v.prev,v.next])b.disabled=n<2;
 syncToggle(v);
 if(changed){
  assignTrack(v,clip);
  if(ad)attachFilm(v,clip);else unmute()
 }
}
function move(delta){
 if(!ui||ui.length<2||!delta)return;
 ui.paused=false;display(ui,ui.pos+Math.sign(delta));unmute()
}
function toggle(){
 if(!ui?.item)return;
 ui.paused=!ui.paused;syncToggle(ui);
 if(ui.paused){ui.movie?.pause();mute()}
 else if(ui.movie)playFilm(ui);else unmute()
}
function key(e){
 if(!ui)return;
 if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key)){
  e.preventDefault();move(e.key==='ArrowDown'||e.key==='ArrowRight'?1:-1)
 }else if(e.code==='Space'&&e.target?.tagName!=='BUTTON'){e.preventDefault();toggle()}
}
const hooks={keydown:key,dronskpause:suspend,dronskresume:resume,pagehide:suspend,pageshow:resume};
function close(){
 if(!ui)return;
 G.clearTimeout?.(ui.delay);cancelAnimationFrame(ui.raf);mute();dispose(ui,true);
 for(const [k,fn] of Object.entries(hooks))G.removeEventListener(k,fn);
 G.document.removeEventListener?.('visibilitychange',visibility);
 ui=null
}
function open(pane){
 close();
 if(G.FieldDesk?.canWatch?.()===false)return;
 shuffle();
 pane.innerHTML='<div class="ddFeed" aria-label="Drin Dron"><canvas width="9" height="11"></canvas>'+
  '<div class="ddFrame"><span class="ddBadge" hidden><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 4Q10 13 18 14Q10 15 9 24Q8 15 0 14Q8 13 9 4ZM18 0Q19 5 24 6Q19 7 18 12Q17 7 12 6Q17 5 18 0Z"/></svg>AI generated</span></div>'+
  '<div class="ddDial">'+
  '<div class="ddEmpty">Загрузка…</div>'+
  (G.avatar44?'<div class="ddAuthor" hidden><img alt="" src="'+G.avatar44('banana')+'">Банан</div>':'')+
  '<div class="ddMast">'+(G.appImage?.('video')||'')+'<strong>Drin Dron</strong></div>'+
  '<div class="ddControls" hidden><button aria-label="Предыдущий ролик"></button><button>Пауза</button><button aria-label="Следующий ролик"></button></div><span class="ddWatch" aria-hidden="true">Смотреть</span>'+
  '<div class="ddSocial" hidden>'+icons.map((d,k)=>'<div aria-label="'+['Лайки','Комментарии','Поделились'][k]+'"><svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="'+d+'"/></svg><output class="ddN'+k+'"></output></div>').join('')+'</div>'+
  '<div class="ddTrack" hidden><i></i></div></div></div>';
 const root=pane.querySelector('.ddFeed'),el=s=>root.querySelector(s),[prev,pause,next]=pane.querySelectorAll('button');
 const fill=document.createElement('canvas'),thumb=document.createElement('canvas');
 fill.className='ddAmbient';fill.width=128;fill.height=72;
 // WebKit without canvas filters gets a very small bilinear proxy instead.
 const scale='filter' in fill.getContext('2d')?2:1;
 thumb.width=16*scale;thumb.height=9*scale;
 const v=ui={root,fill,thumb,tracks:new Map(),bag:[],badge:el('.ddBadge'),author:el('.ddAuthor'),canvas:el('canvas')||document.createElement('canvas'),images:new Map(),empty:el('.ddEmpty'),
  social:el('.ddSocial'),numbers:icons.map((_,k)=>el('.ddN'+k)),track:el('.ddTrack'),progress:el('.ddTrack i'),controls:el('.ddControls'),prev,next,toggle:pause,paused:false,loading:true};
 root.append(fill);
 prev.onclick=()=>move(-1);pause.onclick=toggle;next.onclick=()=>move(1);
 let down=null,until=0;
 root.onpointerdown=e=>{
  if(e.target.closest('button'))return;
  down=e.clientY;root.setPointerCapture?.(e.pointerId)
 };
 root.onpointercancel=()=>{down=null};
 root.onpointerup=e=>{
  if(down===null)return;
  const dy=down-e.clientY;down=null;
  if(Math.abs(dy)>28)move(Math.sign(dy));else toggle()
 };
 root.onwheel=e=>{
  e.preventDefault();
  if(Math.abs(e.deltaY)>5&&performance.now()>until){move(Math.sign(e.deltaY));until=performance.now()+360}
 };
 for(const [k,fn] of Object.entries(hooks))G.addEventListener(k,fn);
 G.document.addEventListener?.('visibilitychange',visibility);
 function show(){if(ui===v){v.loading=false;refresh();unmute()}}
 // In private viewers a stalled storage request must not lock the entire feed.
 if(spots.length&&G.setTimeout)v.delay=G.setTimeout(show,600);
 storage().then(()=>{G.clearTimeout?.(v.delay);show()});
 v.raf=requestAnimationFrame(t=>paint(v,t))
}
let paths;
function draw(g,button,logo,region){
 if(!ui)return;
 const v=ui;
 g.save();
 g.fillStyle='#070810';g.fillRect(-476,-476,952,952);
 g.textAlign='center';g.textBaseline='middle';
 function label(txt,x,y,n,color='#fff',max=440){
  g.fillStyle=color;g.font='600 '+n+'px sans-serif';g.fillText(txt,x,y,max)
 }
 // Keep the entire hit area within the calibrated lens.
 function control(id,x,y,fn,off=false){
  const w=x?77:100,h=x?96:72;
  if(!off){
   if(region)region(id,x,y,w,h,fn);
   else{button(id,x,y,w,h,id==='ddExit'?'Закрыть':x?(x<0?'Назад':'Далее'):v.toggle.textContent,fn);return}
  }
  g.save();g.translate(x,y);
  g.globalAlpha=off ? .32 : 1;
  g.beginPath();g.arc(0,0,29,0,Math.PI*2);
  g.fillStyle='#0a0c172e';g.fill();g.strokeStyle='#ffffff99';g.lineWidth=1.6;g.stroke();
  g.lineWidth=4;g.lineJoin=g.lineCap='round';g.strokeStyle=g.fillStyle='#fff';g.beginPath();
  if(id==='ddExit'){
   g.moveTo(-9,-9);g.lineTo(9,9);g.moveTo(-9,9);g.lineTo(9,-9);g.stroke()
  }else if(x){
   if(x<0)g.scale(-1,1);
   g.moveTo(-5,-11);g.lineTo(6,0);g.lineTo(-5,11);g.stroke()
  }else if(v.paused){
   g.moveTo(-7,-12);g.lineTo(12,0);g.lineTo(-7,12);g.closePath();g.fill()
  }else{
   g.fillRect(-9,-11,6,22);g.fillRect(3,-11,6,22)
  }
  g.restore()
 }
 // The same HTML video feeds both lenses. No second decoder or frame copies.
 const src=v.movie||v.canvas;
 if((v.movie?v.movie.readyState>=2:v.lastImg)&&v.item){
  const w=src.videoWidth||src.width,h=src.videoHeight||src.height;
  if(w&&h){
   // Match the flat player's object-fit:cover. 468 × 572 gives both
   // portrait corners room under the radius-387 lens, clear of the buttons.
   const k=Math.min(w/9,h/11),cw=9*k,ch=11*k;
   if(v.stamp!=null)g.drawImage(v.fill,-476*16/9,-476,952*16/9,952);
   g.drawImage(src,(w-cw)/2,(h-ch)/2,cw,ch,-234,-286,468,572)
  }
 }
 g.shadowBlur=6;g.shadowColor='#030410';g.shadowOffsetY=1;
 if(logo)g.drawImage(logo,-215,148,46,46);
 label('Drin Dron',-83,171,26,'#fff',139);
 control('ddExit',255,146,()=>document.getElementById('closeWindow')?.click());
 if(v.item){
  if(v.item.type!=='spot'&&v.author){
   const face=v.author.querySelector?.('img');
   if(face?.complete&&face.naturalWidth){
    g.save();g.beginPath();g.arc(-165,-198,23,0,Math.PI*2);g.clip();
    g.drawImage(face,-188,-221,46,46);g.restore();
   }
   label('Банан',-88,-198,24,'#fff',92)
  }
  if(!v.badge.hidden){
   // Anchor the entire opaque mark to the video, not to the lens or HUD.
   g.save();g.shadowBlur=g.shadowOffsetY=0;
   g.beginPath();g.moveTo(68,286);g.lineTo(68,252);
   g.quadraticCurveTo(68,239,81,239);g.lineTo(234,239);g.lineTo(234,286);g.closePath();
   g.fillStyle='#111421';g.fill();
   g.shadowBlur=6;g.shadowColor='#36ded7';
   label('✦',85,263,23,'#bcfffa',23);
   g.shadowBlur=0;label('AI generated',162,263,19,'#fff',128);
   g.restore()
  }
  for(let i=0;i<3;i++){
   const y=-152+i*82;
   if(G.Path2D){
    paths??=icons.map(d=>new G.Path2D(d));
    g.save();g.translate(238,y-17);g.scale(1.42,1.42);g.fillStyle=i?'#fff':'#ff4767';g.fill(paths[i],'evenodd');g.restore()
   }else label(['♥','•••','↗'][i],255,y,28);
   label(v.numbers[i].textContent,255,y+32,20)
  }
  g.fillStyle='#ffffff66';g.fillRect(-222,221,444,4);
  g.fillStyle='#50fff0';g.fillRect(-222,221,444*(v.ratio||0),4);
  control('ddPrev',-326,0,()=>move(-1),v.length<2);
  control('ddToggle',0,326,toggle);
  if(v.paused)label('Смотреть',0,368,18,'#fff',106);
  control('ddNext',326,0,()=>move(1),v.length<2)
 }
 if(!v.empty.hidden)label(v.loading?'Подготовка видео…':v.empty.textContent,0,0,28,'#fff');
 g.restore()
}
G.DrinDron={renderScale,frame,finishHit,hit,intercept,flush,sound,open,close,draw,move}
})(globalThis);
