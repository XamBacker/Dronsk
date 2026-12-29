(function(G){
const {mix,dist,add}=Geo,{PI,cos,sin}=Math
function plot(c,p,o){
const color='#21322b',white='#fffcf0',blue='#1168ac',pink='#ae326a',gold='#e37029',red='#b6352e',pi=2*PI;
const occupied=o.zones?(o.pair||[]).flatMap(i=>[p.groups[i].v,...p.groups[i].targets].map(([x,z])=>({x,z,active:true}))):[];
const preview=i=>CityTrips.trips(p,o.inlet,i,o.outlet,o.variant,occupied,o.bridge);
let trip=p.starts&&occupied.length&&!CityTrips.clearStart(p,o.yard,occupied)?null:preview(o.yard);
if(!trip){
 const origin=p.yards[o.yard];
 for(const i of p.yards.map((_,i)=>i).sort((a,b)=>dist(p.yards[a],origin)-dist(p.yards[b],origin))){
  if(p.starts&&!CityTrips.clearStart(p,i,occupied))continue;
  if((trip=preview(i))){o.yard=i;break}
 }
}
const [a,b]=trip,q=p.yards[o.yard],gp=p.gates,labels=[],text=(v,t,size,fill,halo=null)=>{
 c.font='bold '+size+'px Arial, sans-serif';c.fillStyle=fill;c.textAlign='center';c.textBaseline='middle';
 if(halo){c.lineWidth=3.6;c.strokeStyle=halo;c.strokeText(t,...v)}
 c.fillText(t,...v)};
function dot(v,r,f,co,w=1.6){c.beginPath();c.arc(...v,r,0,pi);if(f){c.fillStyle=f;c.fill()}if(co){c.lineWidth=w;c.strokeStyle=co;c.stroke()}}
function marker(v,name,act,gate){
 const r=act?14:11;let [x,y]=v;labels.push([x-r,y-r,x+r,y+r]);
 if(gate==='free'){let w=act?16:13;
 c.fillStyle=act?'#125850':'#fff7dd';c.strokeStyle='#195d53';c.lineWidth=2;c.fillRect(x-w,y-10,w*2,20);c.strokeRect(x-w,y-10,w*2,20);text([x,y+.6],name,12,act?white:'#195d53')}
 else if(gate){c.fillStyle=act?'#212e27':'#fff7dd';c.strokeStyle='#282f28';c.lineWidth=1.9;c.fillRect(x-r,y-r,2*r,2*r);c.strokeRect(x-r,y-r,2*r,2*r);
 for(let i=0;i<5;i++){c.fillStyle=i%2?'#fff9e6':'#b6402c';c.fillRect(x-r+2*r*i/5,y-r,2*r/5,3)}
 text([x,y+1.6],name,r*1.07,act?white:color)}
 else{dot(v,r+1.6,'#fffae8',color,1);dot(v,r,act?blue:color);text([x,y+.6],name,r*1.11,white)}
}
function drawPath(l,col,rev){
 for(let f of [true,false]){
 c.beginPath();for(let x of l.points)c.lineTo(...x);c.lineWidth=f?6.7:4.15;c.strokeStyle=f?white:col;c.setLineDash(rev?[9,5]:[]);c.stroke();c.setLineDash([])}
 let len=0;for(let [x,y]of Geo.runs(l.points)){let d=dist(x,y);if(d>12&&len+d>66){let u=mix(x,y,.5),r=Math.atan2(y[1]-x[1],y[0]-x[0]);c.save();c.translate(...u);c.rotate(r);c.beginPath();c.moveTo(6,0);c.lineTo(-5,-5);c.lineTo(-3,0);c.lineTo(-5,5);c.closePath();c.fillStyle=col;c.lineWidth=.85;c.strokeStyle=white;c.stroke();c.fill();c.restore();len=0}len+=d}
}
function name(v,t,n=12,clr=color,offset=[0,0]){
 c.font='bold '+n+'px Arial, sans-serif';let w=c.measureText(t).width+7;
 for(let [dx,dy]of [offset,[0,20],[0,-21],[w*.5+9,0],[-w*.5-9,0],[0,32],[0,-32],[22,14],[-22,-14],[0,0]]){
 let x=Math.max(w*.5+5,Math.min(895-w*.5,v[0]+dx)),y=Math.max(9,Math.min(890,v[1]+dy));
 if(labels.some(([l,t,r,b])=>x+w/2>l&&x-w/2<r&&y+9>t&&y-9<b))continue;
 labels.push([x-w/2,y-8,x+w/2,y+8]);text([x,y],t,n,clr,'#fbf5e1');break}
}
c.save();c.lineJoin=c.lineCap='round';
if(o.zones){
 for(let id of o.pair){let {v}=p.groups[id];
 for(let outer of [true,false]){
 let r=o.unit*(outer?1:.75);
 dot(v,r,outer?'#ea80251a':'#ae34212a',null);
 c.beginPath();c.arc(...v,r,0,pi);
 c.strokeStyle=outer?'#b45f26':red;c.lineWidth=outer?1.85:2.1;c.setLineDash(outer?[6,4]:[]);c.stroke();c.setLineDash([])}
 }}
if(o.paths){drawPath(a,blue,false);drawPath(b,pink,true);if(G.CityBridges)CityBridges.cover(c,p,[a,b])}
if(o.heights||o.zones)for(let h of p.high){
 const active=o.zones&&o.pair.some(i=>p.groups[i]===h);if(!active&&!o.heights)continue;
 let [x,y]=h.v;
 dot(h.v,active?5.4:3.3,white,active?red:'#68433d',1.6);dot(h.v,active?2.45:1.55,active?red:'#68433d');labels.push([x-5,y-5,x+5,y+5])
}
if(o.points){
 gp.forEach((v,i)=>marker(v,p.gateNames[i],i===o.inlet||i===o.outlet,i<6?true:'free'));
 // The numbered dot is the actual takeoff point. The ride ends separately at the kerb.
 const scale=Math.pow(o.viewZoom||1,-.77);
 p.yards.forEach((v,j)=>{
  const s=p.starts?.[j],act=j===o.yard;
  if(!s){marker(v,j+1,act,false);return}
  const u=[s.x,s.z],r=act?11.8:10.8;
  if(act){
   for(const halo of [true,false]){
    c.strokeStyle=halo?white:'#106381';c.lineWidth=(halo?4.8:2.4)*scale;
    c.beginPath();c.moveTo(...v);c.lineTo(...u);c.setLineDash(halo?[]:[2.1*scale,3.8*scale]);c.stroke()
   }
   c.setLineDash([]);
  }
  c.save();c.translate(...u);c.scale(scale,scale);
  if(act){
   c.save();c.rotate(s.yaw);
   c.beginPath();c.moveTo(0,-25);c.lineTo(-8,-11);c.lineTo(0,-13);c.lineTo(8,-11);c.closePath();
   c.strokeStyle=white;c.lineWidth=3.5;c.stroke();c.fillStyle=blue;c.fill();c.restore();
   labels.push([u[0]-22*scale,u[1]-22*scale,u[0]+22*scale,u[1]+22*scale])
  }
  dot([0,0],r+1.4,white,color,1);dot([0,0],r,act?blue:color);
  text([0,.6],j+1,r*1.14,white);c.restore();
  labels.push([s.x-r*scale,s.z-r*scale,s.x+r*scale,s.z+r*scale]);
  if(!act)return;
  const last=a.points.at(-2);
  c.save();c.translate(...v);c.rotate(Math.atan2(v[1]-last[1],v[0]-last[0]));
  const k=Math.max(.56,scale);c.scale(k,k);
  c.fillStyle='#ffcb59';c.strokeStyle='#1b2b31';c.lineWidth=1.5;
  c.fillRect(-4.3,-2.8,8.6,5.6);c.strokeRect(-4.3,-2.8,8.6,5.6);
  c.fillStyle='#5e4414';c.fillRect(.6,-2.2,1.4,4.4);c.restore()
 })
}
if(o.director&&o.zones)for(let i of o.pair)for(let [j,v]of p.groups[i].targets.entries()){
 let [x,y]=v;dot(v,7,'#802321',white,1.3);text(v,j?'Р':'П',9.4,white);labels.push([x-7,y-7,x+7,y+7])}
if(o.names){
 const blueInk='#164e63',brown='#665139';
 for(let [v,k,off]of [[p.span,'Ж/д мост',[-56,6]],[p.dam,'Плотина',[16,15]],[p.ford,'Брод',[-20,-12]],...p.trusses.map((b,i)=>[b.v,b.name,[[9,-22],[54,6],(o.desk?[-46,-24]:[-8,-24])][i]])])name(v,k,12,blueInk,off);
 const dy={plant:32,works:-46,hangars:-31,station:45,cargo:-62,construction:-40,school:24,nursery:-21,radio:-31,barge:14,tower:17,elevator:-33,court:34,mine:33,spoil:-46};
 for(let s of p.sites){if(s.type==='slab')continue;let u=[s.x,s.y],col=s.type==='barge'?blueInk:color;
 name(u,s.type==='tower'?'Водонапорка':s.name,s.type==='tower'?10.5:12.3,col,o.desk&&s.type==='tower'&&s.x>750?[-46,-25]:[s.type==='station'?13:s.type==='cargo'?17:0,dy[s.type]||0])}
 name([257,824],'Шахтная ветка',11,brown);
 for(let [x,y,l]of p.labels)name([x,y],l,12,'#706044');
}
c.restore();return [a,b]
}
function scaleBar(c,size){
 c.save();c.translate(11,size-35);c.fillStyle='#1f2b25e8';c.fillRect(0,0,119,26);c.fillStyle='#fff6d8';c.fillRect(9,16,100,2);for(let i=0;i<3;i++)c.fillRect(9+i*50,13,1.3,6);c.font='bold 10px Arial';c.fillText('0',8,11);c.fillText('50',52,11);c.fillText('100 м',83,11);c.restore();
}
G.Overlay={plot,scaleBar}
})(globalThis);
