'use strict';
// Exercise the menu backdrop independently of gameplay and the full VR suite.
const assert=require('node:assert/strict');
require('./Horizon.js');
const H=globalThis.Horizon,art=H.scenery();
assert.equal(art,H.scenery(),'The city must not change when the menu reopens');
assert.equal((art.match(/xlink:href="#fpvShape"/g)||[]).length,10);
const scales=[...art.matchAll(/scale\(([.\d]+)\)"><use xlink:href="#fpvShape"/g)].map(m=>Number(m[1]));
assert.equal(scales.length,10);
assert.equal(Math.max(...scales),.465);
assert.equal(Math.min(...scales),.09);
assert(art.slice(art.indexOf('id="dronskSign"')).includes('url(#signShadow)'));
assert(!/NaN|undefined|<image\b|<foreignObject/.test(art));
const defs=art.slice(0,art.indexOf('</defs>'));
const town=art.slice(art.indexOf('</g>',art.indexOf('id="moonStar"'))+4);
assert(defs.includes('id="fpvShape"'));
assert(defs.includes('id="bend"><path d="M880 463C'),'The river recedes all the way to the valley');
assert(!town.includes('M785 548H971'));
const land=town.split('id="farmland">')[1].split('<!--drift-->')[0];
assert(land.startsWith('<path')&&land.includes('fill="url(#slopes)" opacity="1"'),'Solid slopes');
const profile=land.split('"')[1].split('V')[0].slice(1).split('L').map(p=>p.split(',').map(Number));
const ridge=Math.min(...profile.map(p=>p[1])),floor=Math.max(...profile.map(p=>p[1]));
assert(floor-ridge<=37&&ridge>=426&&profile.filter(p=>Math.abs(p[0]-880)<20).every(p=>p[1]>462));
assert(!defs.split('id="slopes">')[1].split('</linearGradient>')[0].match(/stop-opacity="(?!1")/));
assert.equal((town.match(/id="airMotion\d"/g)||[]).length,10);
assert.equal((town.match(/id="smokeMotion\d"/g)||[]).length,7);
assert(town.indexOf('<!--drift-->')>0&&town.indexOf('<!--town-->')>town.indexOf('id="fpvFlight"'));
assert.equal((town.match(/class="fieldSmoke"/g)||[]).length,7);
for(const id of ['plume','wisp']){
 const first=defs.split('id="'+id+'">')[1].split('/>')[0];
 assert(first.includes('stop-opacity="0"'),'Smoke must fade into the sky')
}
const flight=[...town.matchAll(/translate\(([-.\d]+) ([-.\d]+)\) rotate\(([-.\d]+)\) scale\(([.\d]+)\)"><use xlink:href="#fpvShape"/g)].map(m=>m.slice(1).map(Number));
assert.equal(flight.length,10);
assert(new Set(flight.map(v=>v[1])).size>=8,'Vary flight elevations');
for(const id of ['fpvFlight','farmland','dronskSign'])assert(town.includes('id="'+id+'"'));
assert(town.includes('<title>ДРОНСК</title>'));
assert(town.indexOf('id="dronskSign"')>town.indexOf('url(#bottom)'));
assert(!/\b(?:button|tabindex|onclick|pointerdown)\b/.test(art));
const ctx={querySelector:()=>({style:{},setAttribute(){}}),style:{setProperty(){}}};
H.colorize(ctx,0); // No ownerDocument in the canvas VR renderer.
function rect(left,top,width,height){
 return {left,top,width,height,right:left+width,bottom:top+height}
}
const sizes=[
 [1440,900,261,648,85,518,917,315],
 [852,393,96,259,53,236,464,218],
 [393,852,44,598,63,300,16,338],
 [320,568,33,358,43,261,12,296],
 [952,952,250,446,78,432,476,415]
];
let layout,resize,reads=0;
const nodes={},palette={};
function bounds(key){
 return {getBoundingClientRect(){reads++;return layout[key]}}
}
const doc={body:{classList:{contains:()=>layout.vr}},defaultView:{
 ResizeObserver:class{constructor(cb){resize=cb}observe(){}}
},getElementById:()=>null,querySelector(q){return bounds(q.includes('mars')?'icon':q)}};
const desktop={ownerDocument:doc,...bounds('view'),style:{setProperty(k,v){palette[k]=v}},
 querySelector(q){return nodes[q]??={...bounds(q),style:{},setAttribute(k,v){this[k]=v}}}};
function transform(id){
 const raw=nodes[id].transform;
 assert(!/NaN|Infinity|undefined/.test(raw));
 const [x,y,a,b]=raw.match(/-?[\d.]+/g).map(Number),box=layout['#panorama'];
 const height=+nodes['#panorama'].viewBox.split(' ')[3];
 const sx=a*box.width/1600,sy=b*box.height/height;
 assert(sx>0&&Math.abs(sx-sy)<.0001,'Preserve aspect ratio');
 return [box.left+x*box.width/1600,y*box.height/height,sx]
}
for(const [w,h,mx,my,t,clockRight,bankLeft,bottom] of sizes){
 const sw=Math.max(w,h*(w<=h?1.09:1.4));
 layout={vr:w===952,view:rect(0,0,w,h),icon:rect(mx,my,t,t),
  '#panorama':rect((w-sw)/2-(w<=h?h*.033:0),0,sw,h),
  '#faceTime':rect(0,h*.12,clockRight,h*.185),'#widgetPair':rect(bankLeft,0,w-bankLeft,bottom)};
 if(resize)resize();
 else H.colorize(desktop,13);
 const [x,y,k]=transform('#dronskSign');
 assert(x-149*k>=0&&x+149*k<=w&&y-65*k>0&&y+65*k<h,'Sign in frame');
 assert(x<mx+t&&x+149*k>=mx,'Sign located by MARS');
 assert(x+120*k<mx||y+24*k<my,'Keep the lettering legible');
 for(const hour of [0,5.75,13,19.3,23.99]){
  H.colorize(desktop,hour);
  assert.equal(Object.keys(palette).length,13);
  const [fx,fy,scale]=transform('#fpvFlight');
  const height=+nodes['#panorama'].viewBox.split(' ')[3],horizon=h*462/height;
  assert(fy/horizon>.87&&fy<horizon,'Fly low over the plain');
  assert(fx>w*.42,'Keep formation toward the sun');
  // Test actual quad footprints instead of the former high, wide V envelope.
  for(const [i,[ox,oy,a,s]] of flight.entries())for(let sec=0;sec<120;sec+=.5){
   const [dx0,dy0]=H.drift(i,sec,false),x=ox+dx0,y=oy+dy0;
   const tilt=Math.abs(a)*Math.PI/180;
   const dx=scale*s*(106*Math.cos(tilt)+34*Math.sin(tilt));
   const dy=scale*s*(106*Math.sin(tilt)+34*Math.cos(tilt));
   const cx=fx+x*scale,cy=fy+y*scale;
   assert(cx-dx>0&&cx+dx<w&&cy-dy>0&&cy+dy<horizon,'Quad must clear horizon');
   assert(cx+dx<bankLeft||cy-dy>bottom,'Quad covered by supply widget')
  }
  if(hour===19.3){
   const [sunX,sunY]=nodes['#dayStar'].transform.match(/-?[\d.]+/g).map(Number);
   assert(Math.hypot((fx-layout['#panorama'].left)*1600/sw-sunX,fy*height/h-sunY)<81,'Formation should cross the setting sun');
   const [red,green,blue]=palette['--p2'].match(/\d+/g).map(Number);
   assert(red>200&&red>green*4&&green>blue,'Crimson evening sky')
  }
  const start=reads;
  for(let i=0;i<60;i++)H.move(desktop,hour+i/36000);
  assert.equal(reads,start,'Frame loop must not query layout')
 }
}
const pose=(t,h=13)=>{
 H.move(desktop,h,t);
 return ['#airMotion0','#airMotion1','#smokeMotion2'].map(k=>nodes[k].transform)
};
const first=pose(1500);
assert.deepEqual(first,pose(1500,19.5),'Time-of-day changes should not make motion jump');
const next=pose(5100);
assert(first.every((v,i)=>v!==next[i]),'Drones and smoke should move even when the clock is stopped');
assert.match(next[2],/^matrix\(1 0 [-.\d]+ [\d.]+ 0 0\)$/,'Smoke starts at a fixed location');
const separation=t=>H.drift(0,t,false)[0]-H.drift(1,t,false)[0];
assert(Math.abs(separation(0)-separation(5))>1,'Drones change relative position');
console.log('Menu panorama, desktop, both phone layouts and stereo fallback OK');
