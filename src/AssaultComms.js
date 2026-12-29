/* Transient radio captions. One simulation clock, irrespective of how
   often each lens, a replay frame or the video recorder is painted. */
(function(G){
'use strict';
const recordings={
 enter:'Колонны вошли в город.',
 losses:'Несём потери. Нужна помощь.',
 reserve:'Вторая волна идёт к переправам.',
 lastReserve:'Вводим последний резерв.',
 retreat:'Противник отходит из города.',
 guard:'Противник отводит бронетехнику.'
};
function create(bank,onFinish){
 const messages={...recordings,bank:(bank==='north'?'Северный':'Южный')+' берег наш.'};
 const queue=[],sent=new Set();
 let current=null,age=0;
 function post(code){
  if(!messages[code]||sent.has(code))return;
  sent.add(code);queue.push(messages[code])
 }
 function wound(kits){
  queue.unshift(kits?'Ранение. Осталось аптечек — '+kits+'.':'Ранение. Аптечек больше нет.');
  if(current)queue.splice(1,0,current);
  current=null
 }
 function step(dt){
  if(!current&&queue.length){current=queue.shift();age=0}
  if(!current)return;
  age+=dt;
  if(age>=current.length/20+2.85){
   if(current===messages.bank)onFinish?.('bank');
   current=null
  }
 }
 function frame(){
  if(!current)return null;
  const n=Math.min(current.length,1+Math.floor(age*20));
  return {text:current.slice(0,n),full:current,alpha:Math.min(1,(current.length/20+2.85-age)/.46)}
 }
 function draw(g,r,W,H){
  const q=frame(),ride=r.mode==='ride',vr=r.cam.vr,eyes=vr?2:1,w=W/eyes;
  const until=ride?r.readyAt-r.t:Infinity;
  if(!q&&until>3&&!(ride&&r.injuryFlash>0))return;
  g.save();g.setTransform(1,0,0,1,0,0);
  const size=Math.min(w,H),fs=Math.max(11,Math.round(size*(vr?.041:.033)));
  g.font='700 '+fs+'px ui-monospace,Menlo,Consolas,monospace';
  g.lineJoin='round';g.lineWidth=Math.max(2,fs*.165);
  g.strokeStyle='#100e0b';g.textAlign='left';g.textBaseline='middle';
  const drawText=(text,x,y,color)=>{
   g.fillStyle=color;g.strokeText(text,x,y);g.fillText(text,x,y)
  };
  for(let eye=0;eye<eyes;eye++){
   const x=w*(eye+.5);
   if(ride&&r.injuryFlash>0){
    g.fillStyle='rgba(182,33,16,'+Math.min(.46,r.injuryFlash*.87)+')';
    g.fillRect(w*eye,0,w,H)
   }
   if(q){
    g.save();
    // Fit the completed line once. Its leading edge must not slide as
    // characters appear. No captions in the reticle or on the compass.
    const width=g.measureText(q.full).width;
    const k=Math.min(1,size*.744/width);
    g.translate(x,H*.5+size*(ride?.19:.165));g.scale(k,k);
    g.globalAlpha=q.alpha;drawText(q.text,-width/2,0,'#fffaf0');
    if(q.text.length<q.full.length){
     g.fillStyle='#ffda8b';g.fillRect(g.measureText(q.text).width-width/2+2,-.44*fs,fs*.11,.89*fs)
    }
    g.restore()
   }
   if(until<=3){
    const text=r.incoming?'СБЕЙТЕ ДРОН':until>0?'ВЗЛЁТ · '+Math.ceil(until):'ЖДЁМ ВЫЕЗДА ИЗ УКРЫТИЯ';
    drawText(text,x-g.measureText(text).width/2,H*.5-size*.18,'#fff')
   }
  }
  g.restore()
 }
 return {post,wound,step,frame,draw}
}
G.AssaultComms={create}
})(globalThis);
