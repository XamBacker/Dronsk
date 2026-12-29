/* Финальные титры. Отдельные часы наблюдателя не меняют дату операции. */
(function(G){
'use strict';
const clamp=x=>Math.max(0,Math.min(1,x));
const pad=n=>String(Math.floor(n)).padStart(2,'0');
// Match the support camera's brackets, recording lamp and readouts.
// In stereo the four corners fit inside the 251-unit attention radius.
// Keep the centre clear for the title and the rolling figures.
function observer(g,cam,t,w,h,alpha){
 const x=cam.vr?155:w*.454,y=cam.vr?194:h*.425;
 const k=cam.vr?1.23:Math.min(w/590,h/342),corner=12*k;
 const right=x-corner,low=y-corner;
 g.save();
 g.globalAlpha=alpha;
 g.shadowColor='#080a10';g.shadowBlur=k*3;
 g.strokeStyle='#ffffffac';g.lineWidth=1.15*k;
 g.beginPath();
 for(const a of [-1,1])for(const b of [-1,1]){
  g.moveTo(a*right,b*y);g.lineTo(a*x,b*y);g.lineTo(a*x,b*low)
 }
 g.stroke();
 g.fillStyle=t%1<.76?'#ff5445':'#742723';
 g.beginPath();g.arc(-right+4*k,-low,3.8*k,0,Math.PI*2);g.fill();
 g.fillStyle='#fff';g.textBaseline='middle';g.font='bold '+13*k+'px Menlo, monospace';
 g.textAlign='left';
 g.fillText('БОРТ 07 / '+(cam.optic===2?'ТЕПЛО':'ДЕНЬ'),-right+15*k,-low,x*.81);
 g.fillText('НАБЛЮДЕНИЕ',-right,low,x*.89);
 const minutes=Math.floor(cam.hour*60+1e-7);
 g.textAlign='right';
 g.fillText(pad(minutes/60)+':'+pad(minutes%60)+'  '+Math.round(cam.y)+' М',right,-low,x*.74);
 g.fillText(pad(t/60)+':'+pad(t%60)+'.'+Math.floor(t*10)%10,right,low,x*.82);
 g.restore()
}
function credits(s,catalog){
 const st=s.stats,rows=[];
 let y=0;
 function add(name,n,style='line',step=34){rows.push({name,n,style,y});y+=step}
 function group(title,box,labels={}){
  y+=25;
  const list=Object.entries(box).filter(([,n])=>n>0);
  add(title,list.reduce((a,[,n])=>a+n,0),'heading',48);
  for(const [name,n] of list)add(labels[name]||name,n)
 }
 const goods=Object.fromEntries(catalog.map(v=>[Campaign.tag(v.key,v.v),v.name]));
 add('ЗА ВСЮ ОПЕРАЦИЮ',null,'heading',48);
 add('Выезды',s.trips);add('Вылеты',st.launches);add('Ранения',s.wounds||0);
 add('Переводы Drin Dron',(s.total||0).toLocaleString('ru-RU'));
 group('УНИЧТОЖЕНО ЛИЧНО',st.destroyed);
 if(Object.keys(st.allied).length)group('УНИЧТОЖЕНО СОЮЗНИКАМИ',st.allied);
 group(st.partial?'КУПЛЕНО ПОСЛЕ ОБНОВЛЕНИЯ':'КУПЛЕНО',st.purchased,goods);
 group('ПОТЕРЯНО',st.lost);
 if(st.partial){y+=30;add('Данные до обновления неполные',null,'note');add('Покупки учтены с версии 0.46',null,'note')}
 y+=53;add('Операция завершена',null,'end');
 return {rows,height:y}
}
function create(s,catalog,vr,hour){
 const {rows,height}=credits(s,catalog);
 // Even a short campaign gets the complete tour. Keep the text moving
 // throughout the flight and bound the reading speed for long careers.
 const first=vr?148:206,last=vr?-64:-137,span=first-last+9,lead=3;
 const speed=Math.min(46,(height+span)/60);
 const film={t:0,rows,duration:lead+(height+span)/speed+1.6,
  cam:{cinema:true,vr,hour,optic:hour<5||hour>=21?2:0,roll:0,grain:0,fov:vr?.94:.80}};
 function step(dt){
  // The aim point sweeps from the western plant around both banks
  // past the railway, works and freight yard, then settles on the dam.
  // Both rotations share one clock to avoid jumps through the turns.
  const t=film.t+=dt,f=clamp(t/film.duration),a=2*Math.PI*(f*.90-.145);
  const end=clamp((f-.765)/.235),mix=end*end*(3-2*end);
  const start=1-clamp(f*6),approach=start*start*(3-2*start);
  const x=427+264*(Math.sin(a)-.09*Math.sin(3*a))-45*approach;
  const z=452+236*(Math.cos(a)+.09*Math.cos(3*a))+65*approach;
  const cx=x+(482-x)*mix,cz=z+(479-z)*mix;
  const u=2*Math.PI*f+1.35,r=208+14*Math.cos(a*2)-20*approach,h=254+14*Math.sin(a*2);
  Object.assign(film.cam,{x:cx+r*Math.sin(u),z:cz+r*Math.cos(u),y:h,
   yaw:-u,pitch:-Math.atan2(h-11,r),time:t,cloudTime:t*.75,frameDT:dt});
  return t>=film.duration
 }
 function paint(g,W,H){
  const eyes=vr?2:1,w=W/eyes,k=Math.min(w,H)/640,t=film.t;
  const alpha=clamp(t/.75)*clamp((film.duration-t)/1.2);
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);
  for(let eye=0;eye<eyes;eye++){
   g.save();g.translate(w*(eye+.5),H/2);g.scale(k,k);
   const wash=g.createRadialGradient(0,0,80,0,0,510);
   wash.addColorStop(0,'rgba(6,12,22,.55)');wash.addColorStop(1,'rgba(6,12,22,.09)');
   g.fillStyle=wash;g.fillRect(-w/k/2,-H/k/2,w/k,H/k);
   observer(g,film.cam,t,w/k,H/k,alpha);
   g.fillStyle='#fff';g.textBaseline='middle';g.shadowColor='#080c11';g.shadowBlur=k*5;g.shadowOffsetY=1.5*k;
   const text=(v,x,y,sz,width,align='center',color='#fff',weight=600)=>{
    g.font=weight+' '+sz+'px system-ui, sans-serif';g.textAlign=align;g.fillStyle=color;
    g.fillText(String(v),x,y,width)
   };
   const u=clamp((t-1.6)/1.35),top=-12-(vr?96:184)*u*u*(3-2*u);
   g.globalAlpha=alpha;
   text('П О Б Е Д А',0,top-(vr?39:52),vr?17:20,236,'center','#ffdb95',800);
   text('Дронск взят',0,top,55-(vr?16:12)*u,vr?330:392,'center','#fff',800);
   g.fillStyle='#ffdb95';g.fillRect(-55,top+(vr?34:42),110,2);
   for(const line of rows){
    const y=first+line.y-(t-lead)*speed;
    if(y<last||y>first+9)continue;
    g.globalAlpha=alpha*clamp((first+9-y)/35)*clamp((y-last)/37);
    const head=line.style==='heading',gold='#ffe0a6';
    if(line.n==null)text(line.name,0,y,line.style==='note'?16:24,vr?356:416,'center',gold,700);
    else{
     const edge=vr?178:191;
     text(line.name,-edge,y,head?19:22,vr?272:302,'left',head?gold:'#fff',head?800:500);
     text(line.n,edge,y,22,82,'right',head?gold:'#fff',700)
    }
   }
   g.restore()
  }
 }
 film.step=step;film.paint=paint;step(0);return film
}
G.DronVictory={create}
})(globalThis);
