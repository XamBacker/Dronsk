(function(G){
'use strict';
const lime='#e2c283', snow='#f2f1e8', ink='#191b1d', mist='#d7d4ca', red='#e87d5b';
const TAU=2*Math.PI;
const batteryTime=s=>Math.ceil(Math.max(0,s.battery-1e-7));
const options=[
  ['ipd','Между центрами',54,76,1,' мм'],['height','Высота картинки',-10,10,1,'%'],
  ['scale','Размер картинки',70,106,2,'%'],['warp','Коррекция линз',0,.23,.01,'%'],
  ['lite','Графика'],['mute','Звук']
];
function layout(w,h,cfg){
  if(!cfg.vr)return [{left:0,width:w,cx:w/2,cy:h/2,side:0,diameter:Math.min(w,h)*1.12}];
  // Narzo 30 in landscape: 2400 pixels across at 405 ppi, including both eyes.
  const separation=w*cfg.ipd/(2400*25.4/405);
  const diameter=Math.min(w/2,h)*cfg.scale*.01;
  return [-1,1].map(side=>({side,left:side===1?w/2:0,width:w/2,cx:w/2+side*separation/2,cy:h*(.5+cfg.height*.01),diameter}));
}
function actions(s){
  const button=(id,x,y,w,h,label,style='',icon='')=>({id,x,y,w,h,label,style,icon});
  const main=(id,label)=>button(id,0,96,272,54,label,'primary','play');
  const menu=button('home',0,161,205,49,'В МЕНЮ');
  const modes=y=>button('controls',0,y,272,46,'НАСТРОЙКИ','',s.cfg.vr?'eye':'screen');
  switch(s.phase){
    case 'controls':return Controls.buttons(s,button);
    case 'flight':case 'countdown':{
      const st=s.stick;
      if(!st)return [];
      const list=[button('pause',st.pauseX,st.pauseY,77,70,'','pause')];
      if(st.mode==='gyro')list.push(button('center',-st.pauseX+23,st.pauseY,135,57,'ЦЕНТР'));
      return list;
    }
    case 'menu':return [modes(-39),main('start','НАЧАТЬ'),button('settings',-66,158,138,48,'ЭКРАН','','eye'),button('exit',76,158,118,48,'ВЫХОД','','exit')];
    case 'settings':return [button('minus',-124,0,66,60,'−','adjust'),button('plus',124,0,66,60,'+','adjust'),
      button('next',0,103,288,48,'СЛЕДУЮЩАЯ  ›'),button('reset',-75,162,122,46,'СБРОС'),button('done',65,162,136,46,'ГОТОВО','primary')];
    case 'replay':return [button('again',-78,189,144,42,'ЕЩЁ РАЗ'),button('skip',78,189,144,42,'ДАЛЬШЕ  ›')];
    case 'paused':return [modes(-183),main('resume','ПРОДОЛЖИТЬ'),menu];
    case 'over':return [main('start','ЕЩЁ РАЗ'),menu];
    case 'exit':return [main('start','ВЕРНУТЬСЯ')];
    default:return [];
  }
}
function createHUD(canvas){
  const c=canvas.getContext('2d',{alpha:true});
  const speedText=s=>s.phase==='countdown'?'0':s.lifting?String(Math.round(s.speed*3.6)):
    (s.speed*3.6).toFixed(1).replace(/\.0$/,'').replace('.',',');
  function line(points,color,width=2,fill=false){
    c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    if(fill){c.closePath();c.fillStyle=color;c.fill();}
    else{c.strokeStyle=color;c.lineWidth=width;c.stroke();}
  }
  const poly=(p,col)=>line(p,col,0,true);
  function circle(x,y,r,col,w=2,end=TAU,start=-Math.PI*.5){
    c.beginPath();c.arc(x,y,r,start,start+end);
    if(w){c.lineWidth=w;c.strokeStyle=col;c.stroke();}
    else{c.fillStyle=col;c.fill();}
  }
  function text(str,x,y,size,color=snow,weight=700,align='center',max=440){
    c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
    c.font=weight+' '+size+'px Arial, sans-serif';c.fillText(String(str),x,y,max);
  }
  function plate(x,y,w,h,fill,stroke,cut=8){
    const l=x-w/2,r=x+w/2,t=y-h/2,b=y+h/2;
    const p=[l,t+cut,l+cut,t,r,t,r,b-cut,r-cut,b,l,b];
    poly(p,fill);if(stroke)line([...p,l,t+cut],stroke,1.5);
  }
  function bars(x,y,n,color=snow){
    c.fillStyle=color;
    for(let i=0;i<n;i++)c.fillRect(x-3+(i-(n-1)*.5)*11,y-8,6,16);
  }
  function icon(x,y,id,color){
    if(id==='play'){
      poly([x-7,y-10,x+8,y,x-7,y+10],color);
      line([x+3,y-10,x+17,y,x+3,y+10],color,3);
    }else if(id==='eye'){
      line([x-13,y-7,x-9,y-9,x+9,y-9,x+13,y-7,x+13,y+6,x+8,y+8,x+4,y+8,x,y+3,x-4,y+8,x-9,y+8,x-13,y+5,x-13,y-7],color);
      circle(x-6,y-1,2.1,color,0);circle(x+6,y-1,2.1,color,0);
    }else if(id==='screen'){
      for(const i of [-1,1])for(const j of [-1,1])
        line([x+5*i,y+9*j,x+13*i,y+9*j,x+13*i,y+2*j],color,2.4);
    }else if(id==='exit'){
      line([x+2,y-9,x-8,y-9,x-8,y+9,x+2,y+9],color,2);
      line([x-3,y,x+11,y],color);line([x+6,y-5,x+11,y,x+6,y+5],color);
    }
  }
  function button(b,hot){
    if(b.style==='pause'){
      plate(b.x,b.y,60,55,'rgba(16,18,19,.62)','#ffffff69');
      bars(b.x,b.y,2,snow);return;
    }
    const primary=b.style==='primary'||b.style==='selected',fg=hot||primary?ink:snow;
    const mode=b.id==='vr'||b.id==='manual';
    const sub=['gyro','sliders','joystick'].includes(b.id);
    const size=b.style==='adjust'?35:sub?(b.w>160?20:16):mode?(b.w>240?23:18):primary?22:18;
    plate(b.x,b.y,b.w,b.h,hot?snow:primary?lime:'rgba(21,23,24,.91)',primary?null:hot?lime:'#96948a');
    if(mode)icon(b.x-(b.id==='vr'?1.0:4.63)*size,b.y,b.icon,fg);
    else if(b.icon)icon(b.x-b.w*.5+(primary?32:b.icon==='exit'?18:22),b.y,b.icon,fg);
    text(b.label,b.x+(mode?19:b.icon?11:0),b.y+1,size,fg,800,'center',b.w-(b.icon?45:14));
  }
  function brand(){
    // Five custom block glyphs, inclined together to keep the counters crisp at VR sizes.
    c.save();c.translate(-147,-164);c.transform(1,0,-.205,1,6,0);
    const glyphs=[
      [[0,0,34,0,41,7,41,21,36,26,42,31,42,46,35,53,0,53],
       [12,10,29,10,29,21,12,21],[12,31,30,31,30,43,12,43]],
      [[0,0,12,0,12,31,30,0,43,0,43,53,31,53,31,22,13,53,0,53]],
      [[0,0,44,0,44,12,28,12,28,53,15,53,15,12,0,12]],
      [[0,8,8,0,36,0,44,8,44,45,36,53,8,53,0,45],[13,12,31,12,31,41,13,41]],
      [[0,0,12,0,12,20,18,20,30,0,44,0,28,25,45,53,30,53,18,32,12,32,12,53,0,53]]
    ];
    for(const g of glyphs){
      poly(g[0],snow);for(const h of g.slice(1))poly(h,ink);c.translate(48,0);
    }
    poly([0,0,64,0,64,53,0,53],lime);
    text('FPV',32,28,25,ink,900,'center',55);
    c.restore();
  }
  function drone(x,y,color){
    for(let i=-1;i<=1;i+=2)for(let k=-1;k<=1;k+=2){
      line([x,y,x+i*7,y+k*5],color,2);circle(x+i*7,y+k*5,3.8,color,1.6);
    }
    c.fillStyle=color;c.fillRect(x-3,y-5,6,10);
  }
  function legend(y){
    plate(0,y,272,32,'rgba(16,18,19,.84)');
    bars(-110,y,2,lime);text('СОПЕРНИК',-49,y+1,15,snow,700);
    line([13,y-8,13,y+8],'#63838a',1.3);
    bars(41,y,1,red);text('СВОИ',87,y+1,15);
  }
  function menu(s){
    const grad=c.createLinearGradient(0,-242,0,-50);
    grad.addColorStop(0,'rgba(10,13,16,.0)');grad.addColorStop(.58,'rgba(10,13,16,.83)');grad.addColorStop(1,'rgba(10,13,16,.0)');
    c.fillStyle=grad;c.fillRect(-360,-242,720,192);
    brand();
    plate(0,-85,192,27,'rgba(7,28,33,.78)');
    if(s.cfg.best)text('РЕКОРД    '+s.cfg.best,0,-84,15,lime);
    else text('5 ДРОНОВ  ×  '+s.capacity+' С',0,-84,15,lime);
    legend(41);
    const tip=s.stick?(s.stick.mode==='gyro'?'Наклоняй телефон':s.stick.mode==='sliders'?'Два ползунка':'Управляй джойстиком'):s.sensor?(s.sensor[3]?'Выбор наклоном головы':'Наведи точку на кнопку'):(s.native?'Выбор касанием':'Enter  /  Стрелки  /  Esc');
    plate(0,207,237,26,'rgba(16,18,19,.78)');text(tip,0,208,16,snow,600,'center',219);
  }
  function controlPanel(s){
    const g=Controls.geometry(s.cfg.vr),d=s.draft,vr=s.cfg.vr;
    const w=g.w,small=vr?15:19;
    c.fillStyle='rgba(6,10,12,.48)';c.fillRect(-1200,-620,2400,1240);
    plate(0,-5,w+44,473,'rgba(20,23,24,.96)','#74756e',16);
    const gap=vr?106:143;
    for(const dir of [-1,1])line([dir*gap,-211,dir*w/2,-211],'#686b67',1.5);
    text('НАСТРОЙКИ',0,-210,vr?22:27,snow,800);
    if(d.vr){
      // Head tracking is fixed in stereo. There are no touch-axis controls
      // or gesture targets beneath the gaze cursor in the middle.
      for(const dir of [-1,1]){
        line([dir*51,-69,dir*95,-69],lime,3);
        line([dir*83,-79,dir*95,-69,dir*83,-59],lime,3);
        line([dir*56,15,dir*w/2,15],'#50534f',1.5);
      }
      c.save();c.translate(0,-69);c.transform(2.42,0,0,2.42,0,0);
      icon(0,0,'eye',snow);c.restore();
      text('Повороты головы',0,-22,vr?21:25,snow,700);
      text('ПРИ ВЗРЫВЕ',0,43,small,mist);
      return;
    }
    text('ОСЬ',g.axis,-53,small,mist);
    text('ЧУВСТВИТЕЛЬНОСТЬ',g.center,-53,small,mist,700,'center',g.step*2+g.pad);
    text('ИНВЕРСИЯ',g.invert,-53,small,mist);
    for(const [y,label,val] of [[-11,'Курс',d.gainX],[51,'Наклон',d.gainY]]){
      const letter=y<0?'X':'Y';
      text(vr?letter:label+'  ·  '+letter,g.axis,y+1,vr?25:23,snow,800);
      text(val+'%',g.center,y-4,vr?21:26,lime,800);
      const t=vr?33:61;
      line([g.center-t,y+17,g.center+t,y+17],'#555855',4);
      line([g.center-t,y+17,g.center-t+2*t*val/200,y+17],lime,4);
    }
    for(const dir of [-1,1])line([dir*(vr?107:148),111,dir*w/2,111],'#50534f',1.5);
  }
  function sliders(st){
    const y=st.trackY,dy=st.range;
    for(const dir of [-1,1]){
      const x=st.trackX*dir,left=dir<0;
      const active=left?st.left!==null:st.right!==null,travel=left?st.dy:-st.dx;
      const knob=y+travel*dy;
      const col=active?lime:snow;
      plate(x,y,108,dy*2+125,'rgba(11,15,17,.47)','rgba(242,241,232,.48)',13);
      // Top of the right-hand rail always requests right before inversion.
      for(const end of [-1,1]){
        const py=y+end*(dy+34);
        const dx=left?0:-end,up=left?end:0;
        const arrow=end*travel>.055?lime:snow;
        line([x-12*dx,py-12*up,x+12*dx,py+12*up],arrow,3.8);
        line([x+dx*2-10*up,py+up*2+10*dx,x+12*dx,py+12*up,
          x+dx*2+10*up,py+up*2-10*dx],arrow,3.8);
      }
      for(let j=-4;j<=4;j++){
        const py=y+j*dy/4;
        for(const sign of [-1,1])line([x+35*sign,py,x+(j===0?13:j%2?30:24)*sign,py],j===0?lime:'#b5b4aa',j===0?3:1.75);
      }
      line([x,y-dy,x,y+dy],'rgba(237,236,227,.52)',3);
      if(Math.abs(travel)>.01)line([x,y,x,knob],lime,6);
      plate(x,knob,88,45,active?lime:'rgba(30,34,36,.94)',col,9);
      for(const h of [-5,0,5])line([x-17,knob+h,x+17,knob+h],active?ink:col,2.1);
    }
    if(st.unavailable){
      plate(0,213,330,32,'rgba(12,15,16,.8)');
      text('Датчик недоступен · ползунки',0,214,17,lime);
    }
  }
  function gyroIndicator(st){
    plate(0,220,126,56,'rgba(12,15,16,.53)',null,9);
    line([-50,220,50,220],mist,1.5);line([0,202,0,238],mist,1.5);
    circle(st.dx*48,220+st.dy*17,8,ink,0);
    circle(st.dx*48,220+st.dy*17,5.5,lime,0);
  }
  function joystick(st){
    const {x,y,r,active}=st,col=active?lime:snow;
    const px=x+r*st.dx,py=y+r*st.dy;
    circle(x,y,r,'rgba(17,21,24,.32)',0);
    circle(x,y,r,'rgba(242,241,232,.62)',2.3);
    for(const a of [0,Math.PI*.5,Math.PI,Math.PI*1.5]){
      const dx=Math.cos(a),dy=Math.sin(a);
      line([x+dx*(r-10),y+dy*(r-10),x+dx*(r+4),y+dy*(r+4)],col,3);
      circle(x,y,r-22,'rgba(242,241,232,.42)',2,.22,a-.11);
    }
    if(active)line([x,y,px,py],'rgba(226,194,131,.76)',5);
    circle(px,py,31,'rgba(17,21,24,.75)',0);
    circle(px,py,29,col,2.4);circle(px,py,21,active?lime:'rgba(242,241,232,.75)',0);
  }
  function calibration(s,eye){
    const cfg=s.cfg,idx=s.option,[key,name]=options[idx];
    c.fillStyle='#061d23';c.fillRect(-750,-600,1500,1200);
    for(let i=-10;i<=10;i++){
      const n=i*36,col=i?'#173941':'#32666c',path=[],transpose=[];
      if(key==='warp'){
        for(let v=-360;v<=360;v+=15){
          const a=cfg.warp*(v*v+n*n)/(320*320);
          let k=1;for(let j=0;j<4;j++)k=1/(1+a*k*k);
          path.push(n*k,v*k);transpose.push(v*k,n*k);
        }
        line(path,col,1.5);line(transpose,col,1.5);
      }else{
        line([n,-360,n,360],col,1);line([-360,n,360,n],col,1);
      }
    }
    circle(0,0,251,'#28464b',1.5);circle(0,0,231,'#254147',1);
    text(key==='warp'?'ВЫРОВНЯЙ СЕТКУ':idx>3?'НАСТРОЙКИ':'СОВМЕСТИ МИШЕНИ',0,-173,22);
    const val=key==='mute'?(cfg.mute?'ВЫКЛ':'ВКЛ'):key==='lite'?(cfg.lite?'ЛЁГКАЯ':'ОБЫЧНАЯ'):
      (key==='warp'?Math.round(cfg.warp*100):cfg[key])+options[idx][5];
    text(name,0,-125,19,mist);text(val,0,-94,25,lime,800);
    for(let i=0;i<36;i++){
      const a=i/36*TAU,x=Math.cos(a),y=Math.sin(a);
      line([x*52,y*52,x*(i%3?55:60),y*(i%3?55:60)],'#7e9da0',i%3?1:2);
    }
    circle(0,0,42,snow,2.2);circle(0,0,23,lime,2);
    circle(0,0,4,lime,0);
    for(let v of [-1,1]){
      line([v*10,0,v*49,0],snow);line([0,v*10,0,v*49],snow);
    }
    // Complementary tabs meet at the same ring through both lenses.
    const a=eye.side===1?0:Math.PI;
    circle(0,0,47,'#62e3cf',3,Math.PI,a);
    for(let j=0;j<options.length;j++){
      c.fillStyle=j===idx?lime:'#426369';c.fillRect((j-2.5)*23-9,68,18,3);
    }
  }
  function charge(s,x,y){
    const seconds=batteryTime(s),color=seconds<=10?red:seconds<=20?lime:snow;
    line([x,y-7,x+23,y-7,x+23,y+7,x,y+7,x,y-7],color,2);
    c.fillStyle=color;c.fillRect(x+25,y-3,2.5,6);
    c.fillRect(x+3,y-4,17*s.battery/s.capacity,8);
    text(seconds+' с',x+53,y+1,19,color,800,'center',40);
  }
  function flightHUD(s){
    const p=s.pos,dist=Math.round(Math.hypot(p.x-s.origin.x,p.z-s.origin.z));
    plate(0,-155,344,37,'rgba(16,18,19,.72)');
    for(let i=0;i<5;i++)drone(-143+i*25,-155,i<s.lives?lime:'#527174');
    text(String(s.score).padStart(4,'0'),0,-153,22,snow,800);
    charge(s,39,-155);
    for(let i=0;i<5;i++){
      c.fillStyle=i<Math.ceil((1-s.grain)*5)?(s.grain>.52?red:lime):'#567174';
      c.fillRect(126+i*6,-146-(5+i*3),4,5+i*3);
    }
    for(let i of [-1,1]){
      line([i*181,-54,i*192,-54,i*192,-31],snow,2.3);
      line([i*181,54,i*192,54,i*192,31],snow,2.3);
      for(let k=-2;k<=2;k++)line([i*191,k*10,i*(k?184:178),k*10],snow,1.5);
    }
    if(s.phase==='flight'){
      circle(0,0,3.2,ink,3);circle(0,0,3,snow,0);
      if(Math.max(Math.abs(p.x),Math.abs(p.z))>310){
        plate(0,-97,216,34,ink);text('КРАЙ КАРТЫ',0,-96,19,red);
      }else if(s.lookUp>.07){
        plate(0,-97,150,34,ink);text('ПАУЗА',0,-96,19,lime);
        c.fillStyle=lime;c.fillRect(-70,-83,140*s.lookUp,3);
      }
    }
    plate(0,158,308,40,'rgba(16,18,19,.61)');
    text('↑ '+Terrain.altitude(p).toFixed(1).replace('.',',')+' м',-96,159,18,snow,700,'center',86);
    text(speedText(s)+' км/ч',0,159,19,lime);
    line([51,158,58,151,65,158,65,165,51,165,51,158],snow,1.8);
    text(dist+' м',103,159,18,snow,700,'center',69);
    if(s.phase==='countdown'){
      circle(0,0,56,'rgba(4,24,29,.82)',0);
      circle(0,0,54,lime,4,TAU*(s.count%1||1));
      text(Math.ceil(s.count),0,3,68,snow,800);
      plate(0,97,292,35,ink);
      text(s.stick?(s.stick.mode==='sliders'?'Слева высота · справа курс':s.stick.mode==='gyro'?'Держи телефон удобно':'Веди джойстик справа'):s.sensor?'Смотри прямо':'Веди пальцем или стрелками',0,98,19,snow,700,'center',268);
      legend(-99);
    }
  }
  function playback(s){
    const c0=s.clip,t=Math.min(1,s.elapsed/c0.total),u=c0.contact/c0.total;
    const rate=s.shot.rate.toFixed(2).replace('.',',');
    plate(0,-170,296,36,'rgba(14,18,21,.82)',null,6);
    // Rewind chevrons, playback rate and the already credited result.
    for(const x of [-129,-121])poly([x,-170,x+8,-176,x+8,-164],lime);
    text('ПОВТОР',-71,-169,17,snow,800);
    text('×'+rate,0,-169,16,lime,700);
    text(s.result.friendly?'СВОЯ':'+'+s.result.points,96,-169,19,s.result.friendly?red:lime,800);
    line([-146,-150,146,-150],'#232826',4);
    line([-146,-150,-146+292*t,-150],lime,3);
    const dot=-146+292*u;
    line([dot,-155,dot,-146],snow,2);
  }
  function status(s){
    const r=s.result||{};
    if(s.phase==='result'){
      plate(0,0,340,185,'rgba(3,25,31,.91)',null,18);
      text(r.points?'КАСАНИЕ':r.friendly?'СВОЯ МАШИНА':r.depleted?'ВЫЛЕТ ЗАВЕРШЁН':'ДРОН ПОТЕРЯН',0,-53,21,r.points?lime:red);
      text(r.points?'+'+r.points:r.friendly?'КОНЕЦ ИГРЫ':r.reason,0,0,36,snow,800,'center',303);
      text(r.points?r.reason:('Счёт   '+s.score),0,50,21,mist);
      return;
    }
    const paused=s.phase==='paused',lost=r.friendly&&s.phase==='over';
    text(paused?'ПАУЗА':lost?'СВОЯ МАШИНА':s.phase==='exit'?'ВЫХОД':'ИГРА ОКОНЧЕНА',0,-126,30,lost?red:snow,900,'center',328);
    text(s.score,0,-49,66,lime,900);
    text('ОЧКИ    /    РЕКОРД  '+s.cfg.best,0,9,17,snow,700);
    text(paused?'Осталось заряда на '+batteryTime(s)+' с':'Касаний за игру   '+s.tags,0,44,17,mist,600);
  }
  // The HUD is a transparent canvas separate from the WebGL scene. A
  // retained panel needs no redraw between identical telemetry readings.
  // Never reuse it for countdown, animated dwell, menus or a resized view.
  let previous=null,previousViews=null;
  function draw(s,views,list){
    if(s.phase==='flight'&&s.lookUp<=.07){
      const p=s.pos,range=Math.round(Math.hypot(p.x-s.origin.x,p.z-s.origin.z));
      const key=[s.stick?.mode,s.stick?.left,s.stick?.right,s.stick?.active,Math.round((s.stick?.dx||0)*250),Math.round((s.stick?.dy||0)*250),s.score,s.lives,range,Terrain.altitude(p).toFixed(1),speedText(s),
        batteryTime(s),Math.round(68*s.battery/s.capacity),Math.ceil((1-s.grain)*5),
        s.grain>.52,Math.max(Math.abs(p.x),Math.abs(p.z))>310].join('/');
      if(previousViews===views&&previous===key)return;
      previousViews=views;previous=key;
    }else previous=null;
    c.clearRect(0,0,canvas.width,canvas.height);
    for(const eye of views){
      c.save();c.beginPath();c.rect(eye.left,0,eye.width,canvas.height);c.clip();
      const f=eye.diameter/640;c.translate(eye.cx,eye.cy);c.scale(f,f);
      if(s.phase==='menu')menu(s);
      else if(s.phase==='controls')controlPanel(s);
      else if(s.phase==='settings')calibration(s,eye);
      else if(s.phase==='countdown'||s.phase==='flight')flightHUD(s);
      else if(s.phase==='replay')playback(s);
      else if(s.phase!=='result'||!s.clip)status(s);
      if(s.stick&&(s.phase==='flight'||s.phase==='countdown')){
        if(s.stick.mode==='sliders')sliders(s.stick);
        else if(s.stick.mode==='gyro')gyroIndicator(s.stick);
        else joystick(s.stick);
      }
      for(const b of list)button(b,b.id===s.hot);
      if(list.length&&s.sensor&&s.gaze&&(s.phase!=='replay'||Math.hypot(s.gaze.x,s.gaze.y)>29)){
        const {x,y}=s.gaze;
        circle(x,y,5,ink,3);circle(x,y,4,snow,0);
        if(s.hot){circle(x,y,13,ink,4);circle(x,y,13,lime,3,TAU*s.dwell);}
      }
      c.restore();
    }
  }
  return {draw};
}
G.UI={layout,actions,options,createHUD};
})(window);
