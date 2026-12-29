/*
 * Test the bundled app, including its delegation of button taps and map input.
 * Run after node bundle.cjs. Supply @napi-rs/canvas locally or set D to the
 * directory containing that package. No browser, Android device or output files.
 */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {createCanvas,Image}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
const dom={},storage=new Map(),W=448,H=252;
let seed=633,raf;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
function mock(){
 const classes=new Set();
 return {dataset:{},children:[],value:'',firstChild:{style:{}},style:{setProperty(){}},
  append(a){this.children.push(a);if(!this.value)this.value=a.value;if(a.id)dom[a.id]=a},
  add(a){this.append(a)},replaceChildren(){this.innerHTML=''},querySelectorAll(){return []},
  addEventListener(){},removeEventListener(){},setAttribute(n,v){this[n]=v},
  showModal(){this.open=true},close(){this.open=false;this.onclose?.()},
  classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),
   toggle(k,b=!classes.has(k)){if(b)classes.add(k);else classes.delete(k);return b}},
  get innerHTML(){return this.inner||''},
  set innerHTML(v){this.inner=v;this.value='';this.children=[]}
 }
}
Object.assign(global,{window:global,Image,innerWidth:W,innerHeight:H,devicePixelRatio:1,
 addEventListener(){},removeEventListener(){},scrollTo(){},
 requestAnimationFrame(fn){raf=fn;return 1},cancelAnimationFrame(){},
 localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
 Option:function(n,k){this.name=n;this.value=k},
 document:{body:mock(),removeEventListener(){},addEventListener(){},createTextNode:v=>({}),
  createElement:n=>n==='canvas'?createCanvas(20,20):mock(),getElementById:n=>dom[n]??=mock()}});
dom.schemes=mock();dom.schemes.children=[mock(),mock()];
for(const k of ['cv','atlas','osd','flight','planMap']){
 const q=dom[k]=k==='planMap'?createCanvas(1800,1800):createCanvas(W,H);
 Object.assign(q,{style:{},clientWidth:W,clientHeight:H,addEventListener(){},removeEventListener(){}});
 const get=q.getContext.bind(q);
 q.getContext=(kind,...a)=>kind==='2d'?get(kind,...a):null
}
const source=fs.readFileSync('Dronsk.html','utf8').split('<script>')[1].split('</script>')[0];
vm.runInThisContext(source.replace('G.DronGame={',`
G.sceneProbe={get r(){return run},get s(){return s},get p(){return p},get map(){return map},get fleet(){return fleet},
 inv,actions,simulate,drawScene,finish,fire,pause,end,hide,onReturn,time(t){nowMin=t}};G.DronGame={`));
const t=global.sceneProbe,game=global.DronGame;
function enterBed(){
 for(let k=0;t.r?.passage&&k<360;k++)t.simulate(1/60);
 assert(t.r&&!t.r.passage&&!t.r.frozen,'entry did not return control')
}
// Submit every frame, but rasterise only representative ones in this CPU test.
// Inspect the actual scene passed to the renderer rather than a scripted time.
const create=DronRender.create;
let scene;
DronRender.create=(...args)=>{
 const renderer=create(...args),draw=renderer.draw;
 renderer.draw=(a,items,lights)=>{
  assert(!a.assaultFires,'assault fires in operation');
  if(!a.cinema)return draw(a,items,lights);
  const inside=v=>{
   const p=DronRender.project(a,W/H/(a.vr?2:1),v.x,v.y,v.z);
   return p&&p.u>=0&&p.u<=1&&p.v>=0&&p.v<=1
  };
  if(items.some(v=>v.mesh===t.fleet.aircraft&&inside(v)))scene.jet++;
  if(items.some(v=>v.main&&inside(v)))scene.falling++;
  if(t.r.cinema.stage==='source')assert(items.every(v=>!v.main||inside(v)),'primary fragment left the field of view before the pan');
  if(items.some(v=>v.main&&v.ground!=null&&inside(v)))scene.impact++;
  if(a.shock)scene.shock++;
  if(scene.frames++%120===0)draw(a,items,lights)
 };
 return renderer
};
const menu=()=>dom.mBody.innerHTML;
const button=k=>menu().match(new RegExp('<button[^>]*data-cmd="'+k+'"[^>]*>'))?.[0];
function press(cmd){
 const tag=button(cmd);
 assert.ok(dom.mission.open&&tag&&!tag.includes('disabled'),cmd+' unavailable: '+menu().slice(0,320));
 dom.mBody.onclick({target:{closest:()=>({dataset:{cmd}})}})
}
function tick(seconds){
 for(let f=0;f<Math.round(seconds*60)&&t.r&&!t.r.frozen;f++)t.simulate(1/60)
}
function debrief(){
 assert(t.r?.frozen&&dom.mission.open);
 if(dom.mission.classList.contains('stereo'))dom.mBody.onclick({});
 assert(button('support')&&button('launch'),'no support at courtyard: '+menu().slice(-440));
 assert(!button('art')&&!button('avia'))
}
function pauseCheck(){
 t.pause();
 assert(t.r.frozen&&dom.mission.open&&button('resume'));
 for(const k of ['support','art','avia','strike','confirmStrike','confirmSkip'])assert(!button(k),'found in pause: '+k);
 press('resume');
 assert(!t.r.frozen)
}
function start(vr,night){
 assert(Campaign.hasRadio(t.s)&&t.inv.radio===1);assert(!game.buy('radio',1));
 Object.assign(t.inv,{view:+vr,sound:0,credit:8200});
 t.time(night?1310:760);
 press('depart');raf(16);raf(32);enterBed();
 assert.equal(t.r.mode,'ride');assert.equal(t.r.cam.vr,vr);
 pauseCheck();t.finish('Прибыли','arrive',false);tick(1.3);debrief()
}
function runCase(kind,failed,vr,night,afterFlight){
 const r=t.r;
 if(afterFlight){
  // Choose an unblocked launch yard to reach the second menu in this fixture.
  r.yard=t.p.starts.findIndex(v=>t.s.objects.every(o=>o.type!=='EW'||Campaign.dist(v,o)>130));
  assert(r.yard>=0);
  press('launch');assert.equal(r.mode,'flight');pauseCheck();
  t.finish('Конец вылета','lost',false);tick(1.3);debrief()
 }
 const q=t.s.objects.find(o=>o.type==='EW'&&o.active);q.seen=true;
 const {drone,credit}=t.inv;
 press('support');
 assert(t.map&&button('art')&&button('avia'));
 assert(!button('strike'),'cannot order before choosing an option');
 game.back();debrief();assert.equal(t.inv.credit,credit);
 press('support');
 press(kind);
 const warning=kind==='avia'?'Самолёт может быть потерян из-за активной ПВО противника.':
  'Артиллерия может быть потеряна из-за ответного огня противника.';
 assert(!menu().includes(warning)&&!menu().includes('%'));
 assert(button('strike')?.includes('disabled'),'cannot order before selecting the map point');
 t.actions.strike();t.actions.confirmStrike();assert.equal(t.inv.credit,credit);assert(!r.cinema);
 const map=dom.planMap;
 map.getBoundingClientRect=()=>({left:0,top:0,width:900,height:900});
 // Project a world position to the actual dial before simulating a tap.
 const {scale}=t.map.layout();
 const e={pointerId:1,clientX:450+(q.x-450)*scale,clientY:450+(q.z-450)*scale,type:'pointerup'};
 map.onpointerdown(e);map.onpointerup(e);
 // Force only the outcome roll. All game state transitions use the real bundle.
 const support=Campaign.support;
 let calls=0;
 Campaign.support=(s,inv,key,x,z,_,time)=>{calls++;return support(s,inv,key,x,z,()=>failed?0:.99,time)};
 try{
  t.map.zoom(1.6);const view=t.map.view();
  for(const back of [false,true]){
   assert(!menu().includes(warning)&&!menu().includes('%'));
   t.actions.confirmStrike();assert.equal(calls,0,'approval bypassed');
   press('strike');
   assert.equal(game.tab(),'confirmStrike');
   assert(menu().includes(warning)&&!menu().includes('%'));
   assert(button('confirmStrike')&&button('cancelStrike'));
   assert(!t.map&&r.frozen&&!r.cinema);
   if(back)game.back();else press('cancelStrike');
   assert.equal(game.tab(),'support');
   assert.deepEqual(t.map.view(),view);
   assert.equal(calls,0);assert.equal(t.inv.credit,credit);assert(!t.s.pending);
  }
  press('strike');assert.equal(calls,0);
  press('confirmStrike');assert.equal(r.mode,'cinema');
  assert(!r.frozen&&!dom.mission.open&&r.cam.cinema);
  t.actions.strike();t.actions.confirmStrike();t.pause();game.back();t.fire();
  assert.equal(calls,1);assert(!r.frozen&&!dom.mission.open);
 }finally{Campaign.support=support}
 const expected=credit;
 const captions=[],hud=dom.osd.getContext('2d'),real=hud.fillText;
 hud.fillText=function(text,...args){captions.push(String(text));return real.call(this,text,...args)};
 let frames=0,rendered=0;scene={jet:0,falling:0,impact:0,shock:0,frames:0};
 try{
  for(;frames<60*15&&!r.frozen;frames++){
   t.simulate(1/60);
   if(r.frozen)break;
   assert.equal(r.mode,'cinema');assert(r.cam.cinema);
   t.drawScene(1/60);rendered++;
   if(frames%24===0){
    assert.equal(r.cam.vr,vr);assert.equal(r.cam.optic,night?2:0);
    assert([r.cam.x,r.cam.y,r.cam.z,r.cam.yaw,r.cam.pitch].every(Number.isFinite));
    assert(r.cam.y>120,'observer too low');
    if(frames===96){
     t.pause();game.back();assert(!r.frozen&&!dom.mission.open);
     assert.equal(t.inv.drone,drone);
     const shot=r.cinema,elapsed=shot.t;
     document.hidden=true;t.hide();t.onReturn();
     assert(r.frozen&&r.cinema===shot&&!dom.mission.open);
     document.hidden=false;t.onReturn();
     assert(!r.frozen&&r.cinema===shot&&shot.t===elapsed,'resume changed support scene');
     assert.equal(t.inv.credit,expected)
    }
   }
  }
 }finally{hud.fillText=real}
 assert(frames>60*3&&frames<60*15&&rendered>7,'incomplete scene '+frames);
 debrief();
 assert.equal(t.inv.credit,expected,'wrong payment');assert.equal(t.inv.drone,drone);
 assert.equal(q.active,failed);assert(t.s.pending);
 if(kind==='avia'){
  assert(scene.jet>5,'carrier absent in observer view: '+JSON.stringify(scene));
  if(failed)assert(scene.falling>5&&scene.impact>0,'could not see the crash: '+JSON.stringify(scene));
  else assert(scene.shock>0&&!scene.falling,'missing impact effect')
 }else{
  assert(!scene.jet,'aircraft in artillery scene');
  if(!failed)assert(scene.shock>0,'missing artillery flashes')
 }
 if(kind==='art'&&failed){
  const words=captions.join(' ').toLowerCase().replace(/ё/g,'е');
  assert.match(words,/расчет 300[.] нужна эвакуация[.]/);assert(!words.includes('расчет 200'));
  assert.match(words,/эвакуац/)
 }
 console.log(kind,failed?'loss':'success',night?'IR':'day',vr?'VR':'mono',afterFlight?'after flight':'on arrival',(frames/60).toFixed(2)+'s',expected,scene)
}
dom.goOps.onclick();
for(const [kind,failed,vr,night,flown] of [
 ['art',false,false,false,false],['art',true,true,true,true],
 ['avia',false,true,false,true],['avia',true,false,true,false]
]){
 start(vr,night);runCase(kind,failed,vr,night,flown);
 // The normal flight camera and input must be restored by the next launch.
 t.r.yard=t.p.starts.findIndex(v=>t.s.objects.every(o=>o.type!=='EW'||Campaign.dist(v,o)>130));
 press('launch');assert.equal(t.r.t,-3);assert.equal(t.r.mode,'flight');assert(!t.r.cam.cinema);
 assert.equal(t.r.cam.vr,vr);pauseCheck();
 t.end('Тест');t.actions.close();t.actions.reset()
}
t.actions.close();dom.goHunt.onclick();press('flyFree');raf(16);raf(32);
assert.equal(t.r.t,-3);pauseCheck();t.finish('Тест','lost',false);tick(1.3);
if(dom.mission.classList.contains('stereo'))dom.mBody.onclick({});
assert(!button('support')&&button('launch'),'hunt must not contain support');
console.log('Support menu, scenarios, sight, non-skippable playback, accounting and hunt OK');
process.exit(0);
