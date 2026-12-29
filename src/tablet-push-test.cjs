const fs=require('node:fs');
const setup=fs.readFileSync('vrmenu-test.cjs','utf8').split('const neutral=')[0]
 .replace(' inv,actions,simulate,drawScene',' inv,actions,score,simulate,drawScene')
 .replace("vm.runInThisContext(source.replace(",`const times=new Map();let handle=0;
global.setTimeout=(f,delay)=>{times.set(++handle,[ms+delay,f]);return handle};
global.clearTimeout=id=>times.delete(id);
const pulses=[];
Android.notifyPulse=()=>pulses.push(ms);
function wait(msTo){
 const end=ms+msTo;
 for(;;){
 const row=[...times.entries()].sort((a,b)=>a[1][0]-b[1][0])[0];
 if(!row||row[1][0]>end)break;ms=row[1][0];times.delete(row[0]);row[1][1]()
 }
 ms=end;
}
source=source.replace('G.TabletPush={','G.inspectPush={pending,stack,paint,advance,get canvas(){return canvas},get paused(){return paused}};G.TabletPush={');
vm.runInThisContext(source.replace(`)
 .replace('G.vrProbe={paint,','G.vrProbe={paint,pushRegions,home,');
const test=()=>{
 const P=TabletPush,Q=inspectPush;
 const capture=(name)=>{
  Q.paint();
  if(shots&&Q.canvas)fs.writeFileSync(path.join(shots,name+'.png'),Q.canvas.toBuffer('image/png'));
 };
 function drive(){
  dom.goOps.onclick();t.actions.depart();
  for(let i=0;i<2;i++){
   const cb=[...raf.entries()].find(([id,f])=>f.name===''&&String(f).startsWith('()=>'));
   assert(cb,'missing load callback');
   raf.delete(cb[0]);cb[1](performance.now())
  }
  for(let k=0;t.r?.passage&&k<360;k++)t.simulate(1/60);
  assert(t.r&&!t.r.passage&&!t.r.frozen)
 }
 drive();t.score(760);assert.equal(t.inv.credit,2400);t.r.hits=2;t.r.launches=3;t.r.defended=1;
 const object=t.s.objects.find(o=>o.type==='EW');
 Campaign.damage(t.s,object);
 t.end('Возвращение на базу');
 assert.deepEqual(Q.pending.slice(0,3).map(c=>c.app),['bank','maps','mars']);
 assert.deepEqual(Q.pending.slice(3).map(c=>c.message.kind).filter(k=>k!=='order'),['pilot','gunner']);
 assert(Q.pending.slice(3).filter(c=>c.message.kind==='order').length<=1);
 assert.equal(Q.pending[0].amount,760);
 assert.equal(t.inv.credit,3160);
 assert.equal(Q.pending[2].message.kind,'reply');
 const reply=Q.pending[2].message, unread=game.marsCount();
 assert.equal(pulses.length,0);
 wait(800);capture('one');
 doc.hidden=true;P.sync();wait(10000);assert.equal(pulses.length,1);assert(!P.visible());
 doc.hidden=false;P.sync();wait(1640);capture('two');
 wait(1640);capture('three');
 assert.equal(Q.stack.length,3);assert.equal(pulses.length,3);
 assert.equal(game.marsCount(),unread);
 assert.deepEqual(Q.canvas.targets.map(a=>a.id),Q.stack.map(c=>'push'+c.id));
 assert(!reply.read);
 t.inv.view=1;vr.sync();cycle();labels.length=0;cycle();
 assert.equal(vrProbe.pushRegions.length,3);
 for(const text of ['Перевод от Drin Dron','+760','Новая метка',reply.from])assert.equal(labels.filter(x=>x===text).length,2,text);
 assert.equal(pulses.length,3);
 if(shots)fs.writeFileSync(path.join(shots,'stereo.png'),vrProbe.layer.toBuffer('image/png'));
 t.inv.view=0;vr.sync();P.sync();
 Q.canvas.targets[0].act();assert.equal(Mars.current().id,reply.id);
 assert(reply.read);assert.equal(game.marsCount(),unread-1);
 assert(!P.visible());P.clear();get('closeWindow').click();
 const saved=P.remember(t.s);
 object.x+=15;object.z+=9;P.dispatch(t.s,saved);
 assert.equal(Q.pending.length,0,'hidden delivery location');
 const seen=t.s.objects.find(o=>o.active&&!o.seen);
 seen.seen=true;P.dispatch(t.s,saved);
 assert.equal(Q.pending.length,1);assert.equal(Q.pending[0].title,'Новая метка');P.clear();
 const known=P.remember(t.s);Campaign.damage(t.s,seen);P.dispatch(t.s,known);
 assert.equal(Q.pending[0].body,'Изменено 1');P.clear();
 const destroyed=P.remember(t.s);seen.active=true;seen.seen=false;P.dispatch(t.s,destroyed);
 assert.equal(Q.pending[0].body,'Снято 1');P.clear();
 const before=P.remember(t.s);
 for(const i of [1,2])Mars.service(t.s,'Проверка '+i,'12:00');
 P.dispatch(t.s,before);
 wait(800);capture('first');const first=Q.stack[0].message.id;
 assert.equal(Q.pending.length,1);
 Q.canvas.targets[0].act();
 assert.equal(Mars.current().id,first);assert.equal(Q.pending.length,1);
 wait(5000);assert.equal(pulses.length,4);assert(!P.visible());
 get('closeWindow').click();wait(1700);
 assert.equal(Q.stack[0].message.id,first+1);assert.equal(pulses.length,5);
 wait(5000);assert(!P.visible());assert(Q.canvas.hidden);assert(!Q.stack.length);
 assert.equal(Campaign.loseGear(t.s,t.inv),'Радиостанция Р-5');
 desk.open('market');
 assert(game.buy([['radio',1,1],['kit',1,1]]));assert(!game.buy('radio',1));
 assert.equal(Q.pending.length,1);assert.equal(t.inv.credit,2740);
 wait(620);capture('shop');
 assert.equal(Q.stack[0].amount,-420);assert.equal(Q.canvas.parentNode,dom.window);
 assert.equal(pulses.length,6);
 assert(game.buy('ration',1));wait(1350);Q.paint();
 assert.equal(Q.stack[0].amount,-80);assert.equal(pulses.length,7);
 get('closeWindow').click();assert.equal(Q.canvas.parentNode,dom.fieldDesk);
 Q.canvas.onpointerdown({stopPropagation(){},clientX:240,clientY:100,pointerId:10});
 Q.canvas.onpointerup({clientX:160,clientY:100});assert(!P.visible());
 assert.equal(t.inv.credit,2660);
 delete Android.notifyPulse;
 const vibrate=[];Object.defineProperty(global,'navigator',{configurable:true,value:{vibrate(v){vibrate.push(v)}}});
 const clean=P.remember(t.s);P.dispatch(t.s,clean);wait(800);
 assert(!P.visible());assert(!Q.pending.length);
 Mars.service(t.s,'Контроль','14:00');P.dispatch(t.s,clean);wait(700);
 assert.deepEqual(vibrate,[24]);P.clear();
 const balance=t.inv.credit;
 dom.goHunt.onclick();t.actions.flyFree();
 for(let i=0;i<2;i++){
  const cb=[...raf.entries()].find(([id,f])=>String(f).startsWith('()=>'));
  assert(cb);raf.delete(cb[0]);cb[1](performance.now())
 }
 assert(t.r?.hunt);t.score(300);t.end('Возвращение');
 assert.equal(Q.pending.length,0);assert.equal(t.inv.credit,balance);
 console.log('Tablet notifications OK: trip, inbox, map deltas, VR, haptics, store, hide/resume, hunt');
 process.exit(0)
};
eval(setup+';('+test.toString()+')()')
