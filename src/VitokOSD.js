/* The flight and playback overlay is drawn by the original Vitok HUD.
   The ride remains a separate free-look camera. */
(function(G){
'use strict';
function create(canvas,getRun,control){
 const ui=G.DronFleet.ui,layer=ui.createHUD(canvas);
 const buttons=ui.actions({phase:'replay'}),wrap=n=>Math.atan2(Math.sin(n),Math.cos(n));
 let layout='',views,head,gaze,cursor,hot='',dwell=0,latched=false;
 function reset(){
  head=gaze=cursor=null;hot='';dwell=0;latched=false
 }
 function rects(vr){
  const w=canvas.width,h=canvas.height,key=w+'/'+h+'/'+vr;
  if(layout!==key){
   layout=key;views=ui.layout(w,h,{vr,scale:100,height:0,ipd:1200*25.4/405})
  }
  return views
 }
 function point(e,r){
  const box=canvas.getBoundingClientRect?.()||{left:0,top:0,width:canvas.clientWidth,height:canvas.clientHeight};
  const x=(e.clientX-box.left)*canvas.width/box.width,y=(e.clientY-box.top)*canvas.height/box.height;
  const eye=rects(r.cam.vr)[r.cam.vr&&x>=canvas.width*.5?1:0];
  return {x:(x-eye.cx)*640/eye.diameter,y:(y-eye.cy)*640/eye.diameter}
 }
 function hit(p){return p&&buttons.find(b=>Math.abs(p.x-b.x)<=b.w/2&&Math.abs(p.y-b.y)<=b.h/2)?.id||''}
 function tap(e){
  const r=getRun();if(!r?.clip||r.frozen)return;
  const id=e&&Number.isFinite(e.clientX)?hit(point(e,r)):hot||'skip';
  if(id)control(id)
 }
 canvas.addEventListener('pointermove',e=>{
  const r=getRun();if(!r?.clip||r.frozen)return;
  cursor=point(e,r);canvas.style.cursor=hit(cursor)?'pointer':'default'
 });
 canvas.addEventListener('pointerleave',()=>cursor=null);
 G.addEventListener('keydown',e=>{
  if(!getRun()?.clip||getRun().frozen||e.repeat||e.code!=='KeyR')return;
  e.preventDefault();control('again')
 });
 function look(r,dt,sensor){
  if(sensor){
   if(!head)head={...sensor};
   const x=wrap(sensor.yaw-head.yaw),y=head.pitch-sensor.pitch;
   if(Math.abs(x)>.69||Math.abs(y)>.72){head=gaze=null}
   else{
    const k=1-Math.exp(-dt*20);
    if(!gaze)gaze={x:0,y:0};
    // Only the two replay buttons need gaze interaction. Keep the
    // pointer in the same visible disk as their visual hit regions.
    const gain=Math.min(595,255/Math.max(1e-6,Math.hypot(x,y)));
    gaze.x+=(gain*x-gaze.x)*k;gaze.y+=(gain*y-gaze.y)*k
   }
  }else head=gaze=null;
  const id=hit(gaze||cursor);
  if(id!==hot){hot=id;dwell=0;if(!id)latched=false}
  if(gaze&&hot&&!latched){
   dwell+=dt/1.04;
   if(dwell>=1){const chosen=hot;control(chosen);latched=true;dwell=0}
  }
 }
 function paint(r,sensor,underlay){
  const replay=!!r.playback,vr=r.cam.vr,remaining=r.hunt?r.left:r.pack.drone;
  const s={phase:replay?'replay':r.result?'result':r.t<0?'countdown':'flight',count:-r.t,
   pos:r.pilot.pos,origin:r.pilot.origin,lives:remaining+(r.result?0:1),slots:!r.hunt&&r.pack.bag?7:5,
   lifting:r.t<1.65,battery:Math.max(0,r.duration-Math.max(0,r.t-1.65)),capacity:r.duration,
   speed:r.speed/3.6,grain:Math.max(r.jam,r.cam.grain||0),balance:r.hunt?null:r.pack.credit,score:r.score,lookUp:r.lookUp||0,jam:r.jam,
   assault:!!r.assault,clock:r.hudTime,delivery:r.assault?
    ['Бой за переправы','За рекой','Последний рубеж','Дронск взят'][r.assault.phase]+'  ·  '+r.traffic.cars.filter(v=>!v.friendly).length:r.delivery,blink:r.total,sensor,stick:r.stick,underlay,clip:r.clip,elapsed:r.elapsed,shot:r.playback,gaze,hot,dwell,result:r.result};
  if(r.droneLink&&s.phase==='flight')s.compass=G.RideCompass.flight(r,canvas.width/(vr?2:1)/canvas.height);
  layer.draw(s,rects(vr),replay?buttons:[])
 }
 return {reset,paint,tap,look,hot:()=>hot}
}
G.VitokOSD={create}
})(globalThis);
