'use strict';
// The same offline artwork feeds the regular and stereo storefronts.
const fs=require('node:fs'),path=require('node:path');
const files={
 'night/1':'night-1-helmet',                                  // V9
 'video/1':'video-1','video/2':'video-2','cam/1':'cam-1',      // V13
 'kit/1':'kit-1','sat/1':'sat-1',
 'drone/1':'drone-1','bag/1':'bag-1',                         // V15
 'car/1':'car','radio/1':'radio',
 'load/0':'case0','load/1':'case1','load/2':'case2'
};
function packagedArt(){
 const pack={};
 for(const [sku,name] of Object.entries(files)){
  const bytes=fs.readFileSync(path.join(__dirname,name+'.webp'));
  if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||bytes.readUInt32LE(4)!==bytes.length-8)
   throw Error('Invalid offline image for '+sku);
  pack[sku]='data:image/webp;base64,'+bytes.toString('base64');
 }
 return pack;
}
module.exports=packagedArt;
if(require.main===module){
 const target=path.resolve(__dirname,'..','TabletArt.js');
 require(target);
 const art=globalThis.TabletArt, updates=packagedArt();
 for(const sku of Object.keys(updates)){
  if(!Object.hasOwn(art.pack,sku)) throw Error('Unknown product '+sku);
 }
 const changed=Object.keys(updates).filter(id=>updates[id]!==art.pack[id]);
 Object.assign(art.pack,updates);
 if(changed.length) fs.writeFileSync(target,'// Offline gallery, WebP with alpha. Artwork is decoded on demand.\nglobalThis.TabletArt='+JSON.stringify(art)+';\n');
 console.log('Updated products:',changed.join(', ')||'none');
}
