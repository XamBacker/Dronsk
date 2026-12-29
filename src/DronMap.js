(function(G){
'use strict';
const W=900,TAU=Math.PI*2,clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const names={EW:'РЭБ',AA:'ПВО','Radar-A':'Артрадар','Radar-B':'Радар ПВО'};
// Graded aerial rendering of the same geometry. Precomputed once per sheet.
function aerial(c,p){
 let seed=1273;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const {width:w,height:h}=c.canvas,im=c.getImageData(0,0,w,h),px=im.data;
 const tint=new Uint8Array(256*256);
 for(let i=0;i<tint.length;i++)tint[i]=rand()*19;
 for(let y=0,d=0;y<h;y++)for(let x=0;x<w;x++,d+=4){
  const r=px[d],g=px[d+1],b=px[d+2];
  const n=rand()*21+tint[(x>>3&255)+((y>>3&255)<<8)]*.52+tint[(x>>5&255)+((y>>5&255)<<8)]*.45-19;
  let R,G,B;
  if(b>r+15&&g>r+12){R=.32*r;G=.51*g;B=.51*b}
  else if(g>r+2){R=.43*r;G=.52*g;B=.41*b}
  else if(r>=247&&g>=241&&b>215){R=.79*r;G=.78*g;B=.77*b}
  else if(r>231&&r-g>30){R=.78*r;G=.96*g;B=1.6*b}
  else if(g>180&&b<210&&r-g<27){R=.54*r;G=.57*g;B=.44*b}
  else{R=.85*r;G=.88*g;B=.9*b}
  px[d]=R+n;px[d+1]=G+n;px[d+2]=B+n
 }
 c.save();c.setTransform(1,0,0,1,0,0);c.putImageData(im,0,0);c.restore();
 c.save();
 const dot=(x,y,r,f)=>{c.fillStyle=f;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()};
 for(const row of [p.wildTrees,p.beltTrees])for(const [x,z,r]of row){
  dot(x+r*.86,z+r*.74,r*1.03,'#07171083');dot(x,z,r,'#305230ab');dot(x-r*.28,z-r*.3,r*.63,'#7c934a75')
 }
 for(const h of p.homes){
  c.save();c.translate(...h.q);
  c.beginPath();c.rotate(h.ang);c.rect(-h.w/2,-h.h/2,h.w,h.h);
  c.rect(-h.w/2-7,-h.h/2-7,h.w+14,h.h+14);c.clip('evenodd');
  c.rotate(-h.ang);c.translate(3.2,3.9);c.rotate(h.ang);c.fillStyle='#0a171687';c.fillRect(-h.w/2,-h.h/2,h.w,h.h);c.restore();
  if(rand()>.16)continue;
  const [x,z]=h.q;
  dot(x,z,6.6,'#241e1a47');dot(x+1.6,z,3.2,'#241e1ac4');
  for(let j=0;j<20;j++)dot(x+(rand()-.5)*12,z+(rand()-.5)*10,.31+rand()*.83,rand()<.52?'#c5b39a9c':'#2b241fbc')
 }
 c.restore()
}
// Keep only the current base layer. Updating the menu or moving a pin never
// requires building the entire atlas or applying the aerial filter again.
let cached;
const isCrossed=v=>!v.active&&v.destroyedAt?.length===2&&v.destroyedAt.every(Number.isFinite)&&Object.hasOwn(names,v.type);
const isKnown=v=>v.active&&v.seen&&Object.hasOwn(names,v.type);
function markers(objects){
 const map=new Map();
 for(const v of objects){
  if(isCrossed(v))map.set(v.id,'x/'+v.type+'/'+v.destroyedAt.join('/'));
  else if(isKnown(v))map.set(v.id,'o/'+v.type+'/'+v.x+'/'+v.z)
 }
 return map
}
// Map overlays use the same coordinates as pointer picking. The short side of
// the viewport is 900 units, with the origin at its centre in both eyes.
const eyeFit=504/W;
function dialLayout({mode='intel',vr=false,bare=false,short=W,scale=1,selected=false,width=W,height=W}={}){
 const edge=W*(vr?eyeFit:1),area={x:0,y:0,w:edge,h:edge};
 // Pan and zoom move only the atlas. All three radii and command positions
 // stay fixed in screen coordinates; the metre graduations change instead.
 const r=140,step=r/scale;
 const size=vr?22:clamp(12400/short,19,32),h=vr?68:clamp(39000/short,64,90);
 const slot=(x,y,w,height=h,font=size)=>({x,y,w,h:height,size:font});
 // Clearing the map must expose the area under every command, including
 // the hide button itself. The return shortcut sits outside the VR city.
 const buttons={focusMap:bare?slot(0,vr?310:365,146,h,size*.92):slot(207,0,126,h,size*.92)};
 const layout={x:0,y:0,r,step,scale,area,buttons,bare};
 if(bare)return layout;
 buttons.back=slot(-207,0,126);
 // This switch is separate from the annular commands. In VR keep the
 // diagonal corner shortcut inside the clear part of the lens.
 const side=vr?74:clamp(42000/short,64,116),pad=side*.82;
 buttons.sat=vr?slot(228,-228,side,side):slot(width*.5-pad,pad-height*.5,side,side);
 if(mode==='support'){
  buttons.art=slot(-80,-188,144,h,size*.91);
  buttons.avia=slot(80,-188,144,h,size*.91);
  if(selected)buttons.strike=slot(0,200,248,h,size*.91);
  else layout.note=slot(0,200,248,h,size*.81)
 }else if(mode==='pause'){
  buttons.resume=slot(0,200,248);
  buttons.leave=slot(-80,-188,144,h,size*.85);
  buttons.screenMode=slot(80,-188,144,h,size*.83)
 }else{
  layout.title=slot(0,40,152,42,Math.min(28,size*1.1));
  if(mode==='plan')buttons.depart=buttons.market=slot(0,200,248)
 }
 return layout
}
// One satellite glyph for HTML and both eyes, with a large transparent hit
// area. Shape as well as colour distinguishes a locked and a selected layer.
function drawSatellite(c,b,active,unlocked){
 c.save();c.translate(450+b.x,450+b.y);c.scale(b.w/72,b.h/72);
 c.lineJoin=c.lineCap='round';
 const ink=active?'#79ffc0':unlocked?'#fffefa':'#d0d5da';
 function trace(){
  c.strokeStyle='#13202bea';c.lineWidth=6;c.stroke();
  c.strokeStyle=ink;c.lineWidth=2.65;c.stroke()
 }
 c.save();c.rotate(-Math.PI/4);c.translate(0,-3);
 c.beginPath();c.rect(-6,-8,12,16);
 for(const d of [-1,1]){
  c.moveTo(d*6,0);c.lineTo(d*11,0);
  c.rect(d*11,-6,d*14,12);c.moveTo(d*18,-6);c.lineTo(d*18,6)
 }
 c.moveTo(0,-8);c.lineTo(0,-13);c.moveTo(-4,-13);c.lineTo(4,-13);
 c.moveTo(0,8);c.lineTo(0,12);
 c.moveTo(-8,15);c.quadraticCurveTo(0,8,8,15);
 c.moveTo(0,17);c.lineTo(0,19);
 trace();c.restore();
 c.beginPath();
 for(const r of [22,28]){
  c.moveTo(-2+r*Math.sin(.53),-2+r*Math.cos(.53));
  c.arc(-2,-2,r,Math.PI/2-.53,Math.PI/2-1.04,true)
 }
 trace();
 if(!unlocked||active){
  c.beginPath();c.arc(-17,15,12,0,TAU);c.fillStyle='#18242de8';c.fill();
  c.beginPath();
  if(active){c.moveTo(-23,15);c.lineTo(-19,19);c.lineTo(-11,11)}
  else{c.rect(-22,14,10,7);c.moveTo(-20.5,14);c.arc(-17,12,3.5,Math.PI,0);c.lineTo(-13.5,14)}
  c.lineWidth=2.4;c.strokeStyle=ink;c.stroke()
 }
 c.restore()
}
function drawDial(c,d){
 if(d.bare)return;
 const {r,step}=d,tone='#fffefa',shade='rgba(12,24,28,.76)',size=d.buttons.back.size;
 const line=clamp(size*.061,1,1.94);
 c.save();c.translate(450+d.x,450+d.y);
 c.lineJoin='round';c.lineCap='round';
 function point(a,b){return [Math.sin(a)*b,-Math.cos(a)*b]}
 // One path for all radii and graduations, two strokes for contrast.
 c.beginPath();
 for(let j=1;j<=3;j++){
  const radius=j*r;
  c.moveTo(radius,0);c.arc(0,0,radius,0,TAU);
  for(let i=0;i<36;i++){
   if(j>1&&i%9)continue;
   const a=i*TAU/36;
   c.moveTo(...point(a,radius-(i%9?i%3?5:9:12)));
   c.lineTo(...point(a,radius+(i%9?0:6)))
  }
 }
 c.strokeStyle=shade;c.lineWidth=line*2.35;c.stroke();
 c.strokeStyle=tone;c.lineWidth=line;c.stroke();
 c.textAlign='center';c.textBaseline='middle';
 const label=(txt,px,x,y)=>{
  c.font='700 '+px+'px Arial,sans-serif';c.lineWidth=px*.17;
  c.strokeStyle='#15212bf0';c.strokeText(txt,x,y);c.fillStyle=tone;c.fillText(txt,x,y)
 };
 const fs=clamp(size*.74,15,20);
 for(const [i,t] of ['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ'].entries()){
  const a=i*TAU/8;
  label(t,i%2?fs*.82:fs,...point(a,r-22))
 }
 c.strokeStyle='#16362f';c.lineWidth=2;c.fillStyle='#57ef81';
 c.beginPath();c.moveTo(0,-r-17);c.lineTo(9,-r+6);c.lineTo(0,-r+1);c.lineTo(-9,-r+6);c.closePath();c.fill();c.stroke();
 c.fillStyle=tone;c.strokeStyle=shade;c.beginPath();c.arc(0,0,4.7,0,TAU);c.stroke();c.fill();
 for(let j=1;j<=3;j++){
  c.save();
  const a=TAU*.342;
  c.translate(...point(a,j*r+fs*.71));c.rotate(a-Math.PI);
  label(Math.round(step*j)+' м',fs,0,0);c.restore()
 }
 c.restore()
}
function show(canvas,p,o={},objects=[],_cam=null,click=null){
 const c=canvas.getContext('2d'),sat=!!o.sat;
 let base=cached?.p===p&&cached.sat===sat?cached.base:null;
 if(!base){
 base=document.createElement('canvas');base.width=base.height=1800;
 const bc=base.getContext('2d',{willReadFrequently:sat});
 bc.setTransform(2,0,0,2,0,0);
 if(sat){
  Atlas.render(bc,p,{build:true,relief:false,heat:false,gas:false,power:false});
  aerial(bc,p)
 }else Atlas.paper(bc,p);
 cached={p,base,sat};
 }

 // A cargo run can change x/z before the replacement is installed.
 // A strike pin always uses the LAST destroyed location.
 const crossed=(objects||[]).filter(isCrossed);
 const visible=(objects||[]).filter(isKnown);
 let x=o.view?.x??450,z=o.view?.z??450,k=clamp(o.view?.k??1,1,7),mark=o.mark;
 const fit=o.vr ? eyeFit : 1;
 let width=W,height=W,left=0,top=0,short=900,dial;
 function positionDial(){
  dial=dialLayout({mode:o.mode,bare:o.bare?.(),selected:o.selected,vr:o.vr,short,scale:k*fit,width,height});
  o.place?.(dial,o.vr?null:short)
 }
 function resize(){
  const rect=o.full?canvas.getBoundingClientRect?.():null;
  if(rect?.width&&rect.height){
   const small=Math.min(rect.width,rect.height),factor=W/small;short=small;
   width=rect.width*factor;height=rect.height*factor;
   left=(width-W)/2;top=(height-W)/2;
   if(o.side&&!canvas.closest?.('.bareMap')){
    if(width>height)left=clamp(Math.max(left,Math.min(380,Math.max(255,Math.min(rect.width*.36,rect.height*.51)))*factor+42),0,width-W);
    if(height>width)top=Math.max(0,Math.min(top,Math.max(145,top*.47)))
   }
   const d=Math.min(2.5,Math.max(1,G.devicePixelRatio||1),2680/Math.max(rect.width,rect.height));
   const pw=Math.round(rect.width*d),ph=Math.round(rect.height*d);
   if(canvas.width!==pw)canvas.width=pw;
   if(canvas.height!==ph)canvas.height=ph;
   if(width!==W||height!==W)cached.margin??=G.MapMargins(p,sat);
  }
  if(o.vr)cached.margin??=G.MapMargins(p,sat);
  paint()
 }
 const page=([a,b])=>[(a-x)*k*fit+450,(b-z)*k*fit+450],world=([a,b])=>[x+(a-450)/(k*fit),z+(b-450)/(k*fit)];
 function line(pts,stroke,w,fill){
  c.beginPath();for(let pt of pts)c.lineTo(...pt);
  if(fill){c.closePath();c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}
 }
 const ink=sat?'#ff7850':'#ad271e',paperColor=sat?'#181c22':'#fff6dc';
 function drawReports(){
  const taken=[],labels=[];
  // Place report captions around the fixed dial commands, never the reverse.
  if(dial)for(const b of [...Object.values(dial.buttons),dial.title,dial.note]){
   if(b)taken.push([450+b.x,450+b.y,b.w/2,b.h/2])
  }
  for(const a of visible){
   const pin=G.Campaign.ring(a),s=pin.phase;
   const [X,Y]=page([pin.x,pin.z]);
   const r=pin.r*k*fit,l=r*.89;
   if(X<-r||Y<-r||X>900+r||Y>900+r)continue;
   const pts=[];
   for(let j=-3;j<=82;j++){
    const t=j/76*TAU+s,b=1+.045*Math.sin(t*5+s)+.015*Math.sin(t*14)+.0009*j;
    pts.push([X+r*(Math.cos(t)*b+.14*Math.sin(t)),Y+l*Math.sin(t)*b+.025*l*Math.cos(t*7+s)])
   }
   c.globalAlpha=.72;line(pts,paperColor,5);c.globalAlpha=.96;line(pts,ink,2.7);c.globalAlpha=1;
   const t=o.caption?.(a.type)||names[a.type],sz=clamp(17+k*1.6,18,24);
   c.font='italic 800 '+sz+'px Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';
   const hw=c.measureText(t).width*.5+7,hh=sz*.7;
   let A,B;
   for(const [dx,dy]of [[0,-l-hh],[0,l+hh],[r+hw,0],[-r-hw,0],[r+hw,-l],[-r-hw,l]]){
    A=clamp(X+dx,hw+5,895-hw);B=clamp(Y+dy,hh+5,895-hh);
    if(!taken.some(([xx,yy,w,h])=>Math.abs(yy-B)<hh+h&&Math.abs(xx-A)<hw+w))break
   }
   taken.push([A,B,hw,hh]);labels.push({A,B,t,s,sz});
  }
  for(const {A,B,t,s,sz} of labels){
   c.font='italic 800 '+sz+'px Arial,sans-serif';c.save();c.translate(A,B);c.rotate(-.07+.037*Math.sin(s));
   c.lineWidth=5.5;c.strokeStyle=paperColor;c.strokeText(t,0,0);c.fillStyle=ink;c.fillText(t,0,0);c.restore()
  }
 }
 function paint(){
  const d=450/k;x=clamp(x,d,900-d);z=clamp(z,d,900-d);
  const sx=canvas.width/width,sy=canvas.height/height;
  c.setTransform(sx,0,0,sy,left*sx,top*sy);
  c.save();c.translate(450,450);c.scale(k*fit,k*fit);c.translate(-x,-z);
  if((o.full||o.vr)&&cached.margin){
   c.fillStyle=sat?'#565b37':'#e7dcbe';c.fillRect(-5400,-5400,10800,10800);
   c.drawImage(cached.margin,-1050,-1050,3000,3000);
   c.fillStyle=sat?'#1016223a':'#60492c1f';c.fillRect(-5400,-5400,10800,10800)
  }
  c.drawImage(base,0,0,W,W);c.restore();
  c.save();c.lineCap=c.lineJoin='round';
  c.beginPath();c.rect(-left,-top,width,height);c.clip();
  if(o.mode)positionDial();
  if(dial&&!dial.bare){
    c.fillStyle=sat?'#07151f1c':'#15212d28';c.fillRect(-left,-top,width,height);
    drawDial(c,dial)
  }
  drawReports();
  for(const a of crossed){
   const [u,v]=page(a.destroyedAt);
   if(u<-left||u>width-left||v<-top||v>height-top)continue;
   c.save();c.translate(u,v);c.rotate(-.08);
   const r=clamp(15+2*k,17,25);
   c.beginPath();c.arc(0,0,r,0,TAU);c.fillStyle=sat?'#0c1826df':'#fff8e6ed';c.fill();
   c.strokeStyle=sat?'#f7f3e8':'#253344';c.lineWidth=2.7;c.stroke();
   for(const j of [-1,1])line([[-r*.49,-j*r*.53],[r*.49,j*r*.53]],sat?'#ffa77c':'#992f21',5);
   c.restore()
  }
  if(mark){
   c.save();c.translate(...page(mark));
   for(let j=0;j<4;j++){
    const pts=[[-8,-17],[-17,-17],[-17,-8]];
    line(pts,'#1e2b31',7);line(pts,'#ffcd36',3.4);c.rotate(Math.PI/2)
   }
   c.fillStyle='#17282e';c.beginPath();c.arc(0,0,5,0,TAU);c.fill();c.fillStyle='#ffcd36';c.beginPath();c.arc(0,0,3,0,TAU);c.fill();c.restore()
  }
  if(o.clock){
   const size=o.vr?23:clamp(11000/short,18,30);
   c.font='700 '+size+'px Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';
   c.strokeStyle='#11151c';c.fillStyle='#fff';c.lineWidth=size*.155;
   const stamp=o.clock();
   c.strokeText(stamp,450,408);c.fillText(stamp,450,408)
  }
  if(dial?.buttons.sat)drawSatellite(c,dial.buttons.sat,sat,sat||o.satUnlocked);
  if(o.vr){c.restore();return}
  const len=k<=1.65?100:k<=3.5?50:20,bar=len*k;
  c.fillStyle='#172522e8';c.fillRect(10,856,bar+108,34);
  c.fillStyle='#fff6dd';c.font='bold 14px Arial,sans-serif';c.textBaseline='middle';c.textAlign='left';
  c.fillText(sat?'СПУТНИК':'1991 г.',20,874);
  c.fillRect(106,878,bar,2);
  for(let j=0;j<3;j++)c.fillRect(106+j*bar/2,874,1.7,6);
  c.textAlign='center';c.fillText(len+' м',106+bar/2,868);
  c.restore()
 }
 // Gesture transforms keep the point beneath the mouse or pinch centre fixed.
 const pointers=new Map();
 function gesture(){
  const [a,b]=pointers.values();
  return b?{center:[(a[0]+b[0])/2,(a[1]+b[1])/2],gap:Math.max(1,dist(a,b))}:{center:a,gap:1}
 }
 function transform(factor,before=[450,450],after=before){
  let [u,v]=world(before);
  k=clamp(k*factor,1,7);x=u-(after[0]-450)/(k*fit);z=v-(after[1]-450)/(k*fit);paint()
 }
 const satCoord=u=>clamp(u,0,1)*W;
 function loc(e){
  const rect=canvas.getBoundingClientRect();
  return [(e.clientX-rect.left)*width/rect.width-left,(e.clientY-rect.top)*height/rect.height-top]
 }
 let tap=null;
 canvas.style.touchAction='none';canvas.style.cursor=click?'crosshair':'grab';
 canvas.onwheel=e=>{e.preventDefault();transform(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?720:1),-300,300)*.0019),loc(e))};
 canvas.onpointerdown=e=>{
  if(e.button>0)return;
  pointers.set(e.pointerId,loc(e));canvas.setPointerCapture?.(e.pointerId);
  tap=pointers.size===1?[e.clientX,e.clientY]:null
 };
 canvas.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return;
  if(tap&&dist(tap,[e.clientX,e.clientY])<5)return;
  tap=null;canvas.style.cursor='grabbing';
  const a=gesture();pointers.set(e.pointerId,loc(e));const b=gesture();
  transform(b.gap/a.gap,a.center,b.center)
 };
 canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{
  if(!pointers.delete(e.pointerId))return;
  const select=click&&e.type==='pointerup'&&tap&&dist(tap,[e.clientX,e.clientY])<5;
  tap=null;if(!pointers.size)canvas.style.cursor=click?'crosshair':'grab';
  if(select){const q=world(loc(e));if(q.every(v=>v>=0&&v<=900)){mark=q;paint();click(...q)}}
 };
 resize();
 return {resize,refreshTime(){paint();if(o.vr)G.DronMenu?.invalidate?.()},layout:()=>dial,pick(u,v){if(!click)return;const q=world([satCoord(u),satCoord(v)]);if(q.some(t=>t<0||t>W))return;mark=q;paint();click(...q)},zoom(factor){transform(factor)},center(){x=z=450;k=1;paint()},view(){return{x,z,k}}}
}
G.DronMap={show,markers,dialLayout}
})(globalThis);
