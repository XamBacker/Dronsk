/* Extra cartography only. The 900-square city and all gameplay coordinates
   remain unchanged. The road and rail ends come from the current plan. */
(function(G){
'use strict';
G.MapMargins=function(p,sat){
 // The outer sheet spans 3.33 times the city. It is decorative, with no
 // labels or pins. Keep the centre at full resolution on small devices.
 const phone=!!G.Android||/Android|iPhone|iPad|iPod|Mobile/i.test(G.navigator?.userAgent||'')||G.navigator?.userAgentData?.mobile===true;
 const t=document.createElement('canvas'),s=phone?1200:1800;
 t.width=t.height=s;
 const c=t.getContext('2d',{willReadFrequently:sat});
 let seed=4270184;
 const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const lines=(q,ink,w,dash=[])=>{
  c.beginPath();for(const a of q)c.lineTo(...a);c.lineWidth=w;c.strokeStyle=ink;c.setLineDash(dash);c.stroke();c.setLineDash([])
 };
 const field=sat?['#767748','#726843','#69623d','#716247','#515f35','#76724e']:['#e1d8b7','#ddd8ab','#d6cf9e','#e7d8ae','#c8cf9d','#e1d7b2'];
 c.setTransform(s/3000,0,0,s/3000,s*.35,s*.35);c.fillStyle=sat?'#625f40':'#e7dec3';c.fillRect(-1050,-1050,3000,3000);
 const plant=(x,y,r)=>{
  c.fillStyle=sat?'#142d1b99':'#8daa77a8';c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
  c.fillStyle=sat?'#405633':'#a0b988';c.beginPath();c.arc(x-r*.21,y-r*.29,r*.81,0,Math.PI*2);c.fill()
 };
 c.save();c.rotate(-.172);
 for(let y=-1550;y<2400;){
  const h=65+rng()*114;
  for(let x=-1550-rng()*120;x<2400;){
   const w=120+rng()*242;
   c.fillStyle=field[Math.floor(rng()*field.length)];c.fillRect(x+1,y+1,w-2,h-2);
   const vert=rng()<.36;
   for(let j=6;j<(vert?w:h);j+=7){
    lines(vert?[[x+j,y+1],[x+j,y+h-1]]:[[x+1,y+j],[x+w-1,y+j]],sat?'#242c1a34':'#796e4529',.9)
   }
   if(rng()<.51)for(let u=0;u<w;u+=6)plant(x+u,y+rng()*5,2+rng()*3.5);
   x+=w
  }
  y+=h
 }
 c.restore();
 for(let i=0;i<55;i++){
  const x=rng()*3000-1050,y=rng()*3000-1050,r=50+rng()*140;
  if(x>0&&x<900&&y>0&&y<900)continue;
  for(let j=0;j<175;j++){
   const a=rng()*6.283,d=rng()*r;
   plant(x+Math.cos(a)*d,y+Math.sin(a)*d*.55,3+rng()*8)
  }
 }
 for(const i of [0,1]){
  const [x,y]=p.river[i?p.river.length-1:0],d=i?1:-1,q=[];
  for(let j=0;j<=1100;j+=4)q.push([x+d*j,y+d*(27*Math.sin(j/75)-32*Math.sin(j/159)-12*Math.sin(j/39))]);
  lines(q,sat?'#385238':'#a8c395',39);lines(q,sat?'#1e4040':'#598f9f',27);lines(q,sat?'#274d5a':'#78b3c2',24)
 }
 const leave=([x,y])=>x===0||x===900||y===0||y===900;
 for(const {a,b,i} of p.raw){
  if(!leave(a)&&!leave(b))continue;
  const [start,near]=leave(a)?[a,b]:[b,a],dx=start[0]-near[0],dy=start[1]-near[1],n=Math.hypot(dx,dy);
  const pts=[],v=44*rng()+32;
  for(let l=0;l<=1800;l+=16){
   const bend=v*Math.sin(l/156)*Math.min(l/123,1);
   pts.push([start[0]+(l*dx-bend*dy)/n,start[1]+(l*dy+bend*dx)/n])
  }
  const w=[9,6.6,4.6,3.6][i];
  lines(pts,sat?'#373733':['#a77244','#938671','#a89d83','#afa388'][i],w+1.6);
  lines(pts,sat?i?'#868576':'#997949':i?'#fff9ec':'#f5ba67',w)
 }
 for(let i=0;i<2;i++){
  const [x,y]=p.rail[i],[u,v]=p.rail[1-i];
  const rail=[[x,y],[x+(x-u)*1.5,y+(y-v)*1.5]];
  lines(rail,sat?'#332f24':'#796f60',8);lines(rail,sat?'#a7a48a':'#fff9e8',3,[4,4])
 }
 if(sat){
  const im=c.getImageData(0,0,s,s),data=im.data;
  for(let i=0;i<data.length;i+=4){const d=rng()*28-14;data[i]+=d;data[i+1]+=d;data[i+2]+=d}
  c.putImageData(im,0,0)
 }else{
  for(let j=-900;j<=1800;j+=100){
   lines([[j,-1050],[j,1950]],'#3946262a',.6);lines([[-1050,j],[1950,j]],'#3946262a',.6)
  }
 }
 return t
}
})(globalThis);
