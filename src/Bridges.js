(function(G){
'use strict';
// Each 30 m span carries a pair of steel trusses with six diagonal bays.
// A short shadow at the abutments separates the overpass from its lower road.
const steel='#344644', patina='#647f7a', rust='#965135';
function deck(c,b,shadow){
 c.save();c.translate(...b.v);c.rotate(b.angle);
 const half=15*b.spans;
 const rect=(x,y,w,h,t)=>{c.fillStyle=t;c.fillRect(x,y,w,h)};
 const pen=(x,y,X,Y,w,t)=>{
   c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.lineWidth=w;c.strokeStyle=t;c.stroke();
 };
 c.lineJoin='round';c.lineCap='round';c.setLineDash([]);
 if(shadow)rect(-half+.8,-5.7,2*half+1.4,16.3,'#302b266a');
 rect(-half,-5.6,2*half,11.2,'#ac743f');
 rect(-half,-4.5,2*half,9,'#f5ba67');
 c.setLineDash([3.2,3.8]);pen(-half,0,half,0,.68,'#fff5ce');c.setLineDash([]);
 for(let t of [-1,1]){
   for(let s of [-1,1]){
     pen(t*half,s*5.5,t*(half+3),s*7,1.2,steel);
     pen(t*half,s*5.5,t*half,s*8,1.5,steel);
     pen(t*half,s*5,t*half,s*7.3,.52,'#dcd3b3');
   }
 }
 for(let j=0;j<b.spans;j++){
   const x0=-half+15+30*j;
   for(let side of [-1,1]){
     const y=l=>side*l;
     c.beginPath();c.moveTo(x0-14,y(4.9));c.lineTo(x0-9.3,y(8.15));
     c.lineTo(x0+9.3,y(8.15));c.lineTo(x0+14,y(4.9));c.closePath();
     c.fillStyle='#dedbc5';c.fill();c.strokeStyle=steel;c.lineWidth=1.1;c.stroke();
     for(let i=-2;i<=2;i++){
       let x=x0+i*4.65;
       pen(x,y(5),x,y(8),.64,patina);
       if(i!==0)pen(x,y(i%2?5:8),x-Math.sign(i)*4.65,y(i%2?8:5),1,(i===1&&side===1)?rust:steel);
     }
     for(let end of [-1,1]){
       let x=x0+end*13.4;
       rect(x-.82,y(5.1)-1.21,1.64,2.42,steel);
       rect(x-.48,y(5.1)-.69,.96,1.38,'#f4cd74');
     }
   }
 }
 c.restore();
}
function draw(c,p){for(const b of p.trusses)deck(c,b,true)}
// A route may cross this span twice at different heights. Restore the
// upper line after masking the lower one, keeping its dash phase.
function upperPath(c,b,r,j){
 const i=r.ids.findIndex(x=>b.upper.includes(x));
 if(i<0)return;
 const path=r.points;
 let length=0;
 for(let k=0;k<i;k++)length+=Geo.dist(path[k],path[k+1]);
 c.save();c.lineCap='round';c.lineJoin='round';
 if(j){c.setLineDash([9,5]);c.lineDashOffset=length}
 c.beginPath();c.moveTo(...path[i]);c.lineTo(...path[i+1]);
 c.lineWidth=6.7;c.strokeStyle='#fffcf0';c.stroke();
 c.lineWidth=4.15;c.strokeStyle=j?'#ae326a':'#1168ac';c.stroke();c.restore();
}

function cover(c,p,routes){
 const ids=new Set(routes.flatMap(r=>r.ids));
 for(const b of p.trusses){
   if(!b.lower.some(id=>ids.has(id)))continue;
   c.save();c.beginPath();c.arc(...b.underpass,14,0,Math.PI*2);c.clip();deck(c,b,false);
   routes.forEach((r,j)=>upperPath(c,b,r,j));
   c.restore();
 }
}
function over(c,p,v,id){
 for(const b of p.trusses){
   if(!b.lower.includes(id)||Geo.dist(v,b.underpass)>23)continue;
   c.save();c.beginPath();c.arc(...v,13,0,Math.PI*2);c.clip();deck(c,b,false);c.restore();
 }
}
// Look for a real return trip under the span, starting near the bridge.
// Do not store gate/yard numbers, which become invalid when streets change.
function example(p,index){
 const bridge=p.trusses[index];
 if(!bridge)return null;
 const nearest=points=>points.map((q,id)=>({d:Geo.dist(q,bridge.underpass),id}))
   .sort((a,b)=>a.d-b.d).map(v=>v.id);
 const gates=nearest(p.gates);
 for(const yard of nearest(p.yards))for(const outlet of gates)for(const inlet of gates){
   if(inlet===outlet)continue;
   if(CityTrips.trips(p,inlet,yard,outlet,0,[],bridge))return {bridge,inlet,yard,outlet,variant:0}
 }
 return null
}
G.CityBridges={draw,cover,over,example};
})(globalThis);
