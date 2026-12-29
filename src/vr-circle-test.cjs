'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createCanvas } = require('@napi-rs/canvas');
const { min, max, hypot, abs, sin, cos, PI, floor, round } = Math;
const sep = 2400*25.4/405;
const menu = fs.readFileSync('DronMenu.js', 'utf8');
const eyeFrame = eval('('+menu.slice(menu.indexOf('function eyeFrame('), menu.indexOf('let rimKey='))+')');
const mapTarget = eval('('+menu.slice(menu.indexOf('function mapTarget('),menu.indexOf('// Canvas fallback uses'))+')');
const sheet={x:0,y:0,w:952,h:952};
require('./DronMap.js');
const dial=opts=>DronMap.dialLayout({vr:true,scale:.56,...opts});
const blocked=[{x:0,y:160,w:182,h:52}];
const city=mapTarget({layout:dial,pick:(u,v)=>[u,v]},sheet,blocked);
assert(city.accepts(156,160)&&!city.accepts(0,160));
assert.deepEqual(city.act(0,0),[.5,.5]);
// The full zoom range must leave every command reachable in the clear
// circle and keep the range rings in the same position in both eyes.
let layouts=0;
for(const mode of ['intel','support','plan','pause'])for(const selected of [false,true])for(const bare of [false,true]){
 for(let i=0;i<16;i++){
  const scale=.56*(1+i*6/15);
  const d=dial({mode,selected,bare,scale});
  assert.equal(d.x,0);assert.equal(d.y,0);
  assert.equal(d.r,140);assert(abs(d.step*scale-d.r)<1e-5);
  assert.deepEqual(d.buttons,dial({mode,selected,bare}).buttons);
  assert.equal(d.stats,undefined);
  const rects=[...new Set(Object.values(d.buttons)),d.title,d.stats,d.note].filter(Boolean);
  if(bare)assert.deepEqual(Object.keys(d.buttons),['focusMap']);
  for(const u of rects){
   assert(hypot(abs(u.x)+u.w/2,abs(u.y)+u.h/2)*952/900<401,'menu outside gaze radius');
   for(const v of rects)if(v!==u)assert(abs(u.x-v.x)>=(u.w+v.w)/2||abs(u.y-v.y)>=(u.h+v.h)/2,'overlap in '+mode)
  }
  layouts++
 }
}
let views = 0;
for(const [w,h] of [[820,380],[844,390],[1920,1080],[2400,1080],[2160,1080]]) {
  for(const height of [-12,0,12]) for(const ipd of [54,64,74]) for(const scale of [70,92,110]) {
    const f = eyeFrame(w,h,{height,ipd,scale});
    const rad = f.size/2;
    assert(abs(f.sc*952-f.size)<1e-5,'tablet should span the lens diameter');
    // Header, footer, app grid and city corners, including the gaze ring.
    for(const [x,y] of [[264,286.5],[249,286.5],[309,220],[city.w/2,city.h/2]]){
      assert((hypot(x,y)+16)*f.sc<.88*rad);
    }
    assert(rad > 0 && abs(f.y-h/2)+rad <= h/2+1e-5);
    for(const dir of [-1,1]){
      const x = w/2+f.offset*dir;
      assert(x-rad>=-1e-5 && x+rad<=w+1e-5 && f.offset>=rad-1e-5);
      assert((hypot(280,270)+16)*f.sc<.88*rad);
      views++;
    }
  }
}
require('./RideCompass.js');
const game = fs.readFileSync('DronGame.js','utf8');
const tiltGesture = Function('input','flying','run','dt',
 game.slice(game.indexOf('run.lookUp=(input.head()'),game.indexOf('if(run.lookUp>=1)'))+'return run.lookUp');
for(const flying of [true,false]){
 const run={lookUp:0};
 for(const [tilt,expected] of [[1,flying],[-1,!flying],[0,false]]){
  assert.equal(tiltGesture({head:()=>({tilt})},flying,run,1),Number(expected));
 }
}
const inv={credit:99999}, money=String, clock=()=>'23:48';
const ride = eval('('+game.slice(game.indexOf('function rideInstruments('),game.indexOf('function drawHUD('))+')');
require('./DronCinema.js'); const cinema=global.DronCinema;
let rects=0;
function check(name,w,draw,stereo=false) {
  const cw=stereo ? 2*w : w;
  const g=createCanvas(cw,640).getContext('2d');
  draw(g);
  const a=g.getImageData(0,0,cw,640).data;
  for(let eye=0;eye<(stereo?2:1);eye++){
    let count=0,r2=0;
    for(let y=0;y<640;y++)for(let x=0;x<w;x++){
      const i=4*(cw*y+eye*w+x);
      if(a[i+3]<45 || max(a[i],a[i+1],a[i+2])<70)continue;
      count++;
      r2=max(r2,(x+.5-w/2)**2+(y+.5-320)**2);
    }
    assert(count>80,name+' missing from eye '+eye);
    assert(r2<(640*.44)**2,name+' outside lens at '+Math.sqrt(r2));
    rects++;
  }
}
for(const w of [640,720,960]){
  for (const t of [1,8]) {
    check('pickup',w,g=>ride(g,{cam:{x:0,y:2,z:0,yaw:0,pitch:0,optic:1},leg:0,speed:14,t,defended:3,incoming:{x:26,y:6,z:10},total:0},w,640));
    check('observation',w,g=>cinema.overlay(g,w*2,640,{vr:true,y:290,optic:2},{jet:true,t,panEnd:2,duration:11,result:{hit:true},resultAt:2,cut:2,impact:1},'23:48'),true);
  }
}
console.log('VR calibration',views,'lenses,',layouts,'map layouts,',rects,'panels in clear circle');
