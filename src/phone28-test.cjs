/* Bundle-level phone packaging, fullscreen and Safari fallback. */
'use strict';
const fs=require('node:fs');
const pre=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0]
 .replace('const source=fs.readFileSync',`
 Object.defineProperty(global,'navigator',{configurable:true,value:{userAgent:'iPhone Mobile Safari'}});
 document.documentElement={};
 const source=fs.readFileSync`);
async function exercise(){
 const html=fs.readFileSync('Dronsk.html','utf8');
 assert.match(html,/apple-mobile-web-app-capable" content="yes"/);
 assert.match(html,/viewport-fit=cover/);
 assert(!/<script[^>]+src=|<(?:link|img)[^>]+(?:src|href)="https?:/i.test(html));
 const icon=html.match(/apple-touch-icon".*?base64,([^"]+)"/)[1];
 assert.deepEqual(Buffer.from(icon,'base64'),fs.readFileSync('Source/TouchIcon.png'));
 const root=document.documentElement;
 const top=dom.fullTablet;
 await top.onclick();assert.match(dom.toast.textContent,/iPhone/);
 let entries=0,exits=0;
 root.webkitRequestFullscreen=function(){assert.equal(this,root);entries++;document.webkitFullscreenElement=root};
 document.webkitExitFullscreen=function(){assert.equal(this,document);exits++;document.webkitFullscreenElement=null};
 await top.onclick();await top.onclick();assert.equal(entries,1);assert.equal(exits,1);
 root.requestFullscreen=function(){entries++;document.fullscreenElement=root};
 document.exitFullscreen=function(){exits++;document.fullscreenElement=null};
 await top.onclick();await top.onclick();assert.equal(entries,2);assert.equal(exits,2);
 console.log('Offline HTML, phone metadata and fullscreen paths OK')
}
eval(pre+';('+exercise.toString()+')().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})');
