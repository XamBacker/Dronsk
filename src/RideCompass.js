/* Shared pickup and DroneLink compass. North is -Z in the city. */
(function(G){
'use strict';
const {PI,abs,min,max,cos,sin,atan2,hypot}=Math,deg=PI/180;
const wrap=t=>atan2(sin(t),cos(t));
const labels=['С','30','60','В','120','150','Ю','210','240','З','300','330'];
function bearing(camera,incoming){
 if(!incoming||incoming.scraped)return null;
 const dx=incoming.x-camera.x,dz=camera.z-incoming.z;
 const heading=dx||dz?atan2(dx,dz):incoming.a;
 return Number.isFinite(heading)?wrap(heading-camera.yaw):null
}
// Horizontal field of the current eye. Scale ticks in degrees regardless
// of pitch and body roll, for the pickup in CSS pixels and the FPV dial.
function lens(a,aspect,span){
 const half=Math.atan(Math.tan((a.fov||1.13)/2)*aspect)/deg;
 const pixels=span/half;
 return {center:wrap(a.yaw)/deg,half,pixels,step:pixels<1.6?10:5,span,labels}
}
const directions=['на севере','на востоке','на юге','на западе'];
function track(r,objects){
 const link=r.droneLink,a=r.cam;
 // Use a live cargo vehicle, never the fixed coordinates of the repair site.
 // Keep the first contact locked if two trucks pass one another.
 let truck=null,best=Infinity;
 for(const v of r.traffic.cars){
  if(!v.cargo||v.friendly||!objects.some(o=>o.id===v.objectId&&o.delivery))continue;
  if(v===link.truck){truck=v;break}
  const d=(v.x-a.x)**2+(v.z-a.z)**2;
  if(d<best){truck=v;best=d}
 }
 if(link.truck!==truck){
  link.truck=truck;link.caption='';link.spoken=link.pending=null;link.at=-Infinity
 }
 if(!truck)return;
 const dx=truck.x-a.x,dz=a.z-truck.z,now=r.total;
 if(!dx&&!dz){link.caption='';return}
 // The voice gives an absolute direction. Turning the camera moves only
 // the pointer. Debounce crossings of the diagonals on the simulation clock.
 const sector=(4+Math.round(atan2(dx,dz)*2/PI))%4;
 if(sector!==link.pending){link.pending=sector;link.since=now}
 if(now-link.at>=4.5||sector!==link.spoken)link.caption='';
 if(sector===link.spoken||now-link.at<3||(link.spoken!=null&&now-link.since<.6))return;
 link.spoken=sector;link.at=now;
 link.caption='Командир: грузовик '+directions[sector]+'.'
}
function flight(r,aspect){
 const {truck,caption}=r.droneLink,d=bearing(r.cam,truck);
 return {...lens(r.cam,aspect,136),angle:d===null?null:d/deg,caption}
}
function draw(g,r,w,h,ty,k,aspect=w/h){
 const a=r.cam,mid=w*.5,compact=w<460;
 const u=max(.89,min(1.48,k*1.14)),span=min(w*(compact?.29:.247),355*u);
 const y=compact?ty+33*u:max(ty,24*u);
 const {center,half,pixels,step}=lens(a,aspect,span);
 const left=mid-span,right=mid+span;
 g.save();
 if(r.hudTime){
  const uClock=min(w,h),row=a.vr?109:Math.max(y+39*u,h/2-uClock*.373);
  g.font='700 '+Math.round(14*u)+'px ui-monospace,Menlo,Consolas,monospace';
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=2.4;
  g.strokeStyle='#100f12';g.fillStyle='#fff';
  // Below the contact glyph except in stereo where the clock sits above north.
  const cy=a.vr?y-36*u:row+6*u;
  g.strokeText(r.hudTime,mid,cy);g.fillText(r.hudTime,mid,cy)
 }
 g.translate(0,y);
 g.fillStyle='rgba(9,17,26,.48)';
 g.fillRect(left,-21*u,span*2,22*u);
 g.fillStyle='#cedbe3ae';g.fillRect(left,0,span*2,1);
 g.font='600 '+Math.round(11.5*u)+'px ui-monospace,Menlo,Consolas,monospace';
 g.textAlign='center';g.textBaseline='middle';
 for(let i=Math.ceil((center-half)/step)*step;i<=center+half;i+=step){
  const n=(i+360)%360,x=mid+(i-center)*pixels;
  const major=n%30===0,cardinal=n%90===0;
  const height=(major?7:n%15===0?5:3)*u;
  g.fillStyle=cardinal?'#9cffee':major?'#fffdf7':'#d9e3ebbf';
  g.fillRect(x-(major?.8:.5),-height,major?1.6:1,height);
  if(major&&abs(x-mid)<span-11*u)
   g.fillText(labels[n/30],x,-13.5*u,24*u)
 }
 // Fixed heading index. Only the compass carries a threat symbol.
 g.fillStyle='#ffce8b';g.beginPath();g.moveTo(mid,0);g.lineTo(mid-4*u,5*u);g.lineTo(mid+4*u,5*u);g.fill();
 const b=r.result?null:r.incoming,d=bearing(a,b);
 if(d!==null){
  const angle=d/deg,off=abs(angle)>half,behind=abs(angle)>90;
  const dist=hypot(b.x-a.x,b.z-a.z,(b.y??a.y)-a.y);
  const close=max(0,min(1,(45-dist)/34)),pulse=.5+.5*sin((r.total||0)*8);
  const radius=u*(8+2*close+.65*pulse*close);
  const color=dist<22?'#ff5362':'#ffb14f';
  // A rear contact at exactly six o'clock must not chatter between edges.
  const rear=abs(angle)>175;
  const x=mid+max(-span,min(span,angle*pixels));
  g.lineJoin='round';g.lineCap='round';
  const dir=off?Math.sign(angle):0;
  g.save();g.translate(rear?mid:x,0);
  g.lineWidth=2*u;g.strokeStyle='#191920';g.fillStyle=color;
  if(!rear){
   g.beginPath();g.moveTo(-4*u,7*u);g.lineTo(0,0);g.lineTo(4*u,7*u);g.stroke();g.fill()
  }
  g.translate(0,6*u+radius);
  if(close>0){
   g.beginPath();g.arc(0,0,radius+(2+pulse*3)*u,0,PI*2);
   g.strokeStyle=color;g.globalAlpha=.72*close*(1-.5*pulse);g.lineWidth=1.6*u;g.stroke();g.globalAlpha=1
  }
  g.beginPath();g.arc(0,0,radius,0,PI*2);
  g.fillStyle=color;g.fill();g.strokeStyle='#1a1820';g.lineWidth=1.65*u;g.stroke();
  // Compact four-rotor glyph. No text or distances over the scene.
  const arm=radius*.398,hub=radius*.202;
  g.beginPath();g.moveTo(-arm,-arm);g.lineTo(arm,arm);g.moveTo(-arm,arm);g.lineTo(arm,-arm);
  g.lineWidth=max(1.75,radius*.26);g.stroke();
  g.fillStyle='#1a1820';g.beginPath();
  for(let j=0;j<4;j++){
   const dx=j&1?arm:-arm,dy=j&2?arm:-arm;
   g.moveTo(dx+hub,dy);g.arc(dx,dy,hub,0,PI*2)
  }
  g.fill();
  if(rear){
   // A centred rear contact gets an explicit label instead of a heading pointer.
   const bottom=radius+5*u;
   g.fillStyle='rgba(12,17,25,.89)';g.fillRect(-24*u,bottom,48*u,15*u);
   g.fillStyle=color;g.font='bold '+Math.round(11*u)+'px Arial,sans-serif';
   g.fillText('СЗАДИ',0,bottom+8*u,44*u)
  }else if(dir){
   g.scale(dir,1);
   for(let i=0;i<(behind?2:1);i++){
    const x=radius+(4+i*6)*u;
    g.beginPath();g.moveTo(x,-4*u);g.lineTo(x+4*u,0);g.lineTo(x,4*u);
    g.lineWidth=4*u;g.strokeStyle='#191920';g.stroke();g.lineWidth=2.2*u;g.strokeStyle=color;g.stroke()
   }
  }
  g.restore()
 }
 g.restore()
}
G.RideCompass={draw,bearing,track,flight}
})(globalThis);
