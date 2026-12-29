// Run from the source directory after node bundle.cjs, as for vrmenu-test.cjs.
'use strict';
const fs=require('node:fs');
const harness=fs.readFileSync('vrmenu-test.cjs','utf8').split('function app(id){')[0];
const album=async function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 vr.sync();await wait(250);image('home');await wait(100);image('home');
 assert.equal(Object.keys(global.TabletArt.pack).length,23);
 assert(!('photos' in global.TabletArt));
 assert(appImage('market').includes('drones</text>'));
 assert(appImage('maps').includes('stroke-width="2.15"'));
 desk.open('market');await wait(400);
 const pics=dom.pane.querySelectorAll('canvas[data-photo]');
 assert.equal(pics.length,18);
 const packaged=require('./Packaging/catalog.cjs')();
 for(const [id,url] of Object.entries(packaged)){
  assert.equal(global.TabletArt.pack[id]===url,true,'Outdated product '+id);
 }
 const equipment=Object.keys(packaged).filter(id=>id!=='load/0');
 assert.equal(new Set(equipment.map(id=>global.TabletArt.pack[id])).size,equipment.length);
 for(const id of equipment){
   assert.match(global.TabletArt.pack[id],/^data:image\/webp;base64,/);
   assert.equal([...pics].filter(p=>p.dataset.photo===id).length,1,id+' missing or duplicated');
 }
 for(const canvas of pics){
   const data=canvas.getContext('2d').getImageData(0,0,496,320).data;
   let n=0;for(let i=3;i<data.length;i+=4)n+=data[i]>100;
   assert(n>1800,'empty '+canvas.dataset.photo+': '+n);
   if(equipment.includes(canvas.dataset.photo)){
    for(const [x,y] of [[0,0],[495,0],[0,319],[495,319]])assert(data[(y*496+x)*4+3]<8,'opaque background '+canvas.dataset.photo);
    if(shots)fs.writeFileSync(path.join(shots,canvas.dataset.photo.replace('/','-')+'.png'),canvas.toBuffer('image/png'));
   }
   if(canvas.dataset.photo?.startsWith('load/')){
    // Reject a shifted or clipped render, even if part of the box is visible.
    const corners=[[0,0],[495,0],[0,319],[495,319]];
    for(const [x,y] of corners)assert(data[(y*496+x)*4+3]<8);
    for(const y of [65,175,252])for(const x of [115,365])assert(data[(y*496+x)*4+3]>230,'crate coverage');
   }
   if(shots&&canvas.dataset.photo==='ration/1')fs.writeFileSync(path.join(shots,'ration.png'),canvas.toBuffer('image/png'))
 }
 for(let i=0;i<3;i++){dom.window.onclick({target:{closest:()=>({dataset:{go:'group-'+i}})}});image('market-'+i)}
 desk.open('master');
 const cases=[0,1,2].map(n=>global.TabletArt.pack['load/'+n]);
 assert.equal(new Set(cases).size,3);
 for(const photo of cases)assert(photo.startsWith('data:image/webp;base64,')&&dom.pane.innerHTML.includes(photo));
 image('master-loads');
 dom.window.onclick({target:{closest:()=>({dataset:{go:'tab-1'}})}});
 assert.equal((dom.pane.innerHTML.match(/gearPhoto/g)||[]).length,3);
 done();console.log('PASS 18 previews, master portraits, icons and VR navigation');
};
new Function('require','__dirname',harness+';('+album.toString()+')().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})')(require,__dirname);
