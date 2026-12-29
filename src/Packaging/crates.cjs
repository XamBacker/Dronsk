/* Embed the finished transparent crate sprites. The same three images are
   used in the market, editor, VR and workshop. No runtime image compositing. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const gallery=path.join(__dirname,'..','TabletArt.js');
require(gallery);
const art=globalThis.TabletArt;
for(let id=0;id<3;id++){
 const name='case'+id+'.webp',key='load/'+id;
 const bytes=fs.readFileSync(path.join(__dirname,name));
 if(!bytes.toString('ascii',0,4).startsWith('RIFF')||bytes.toString('ascii',8,12)!=='WEBP'||!Object.hasOwn(art.pack,key))throw Error('Invalid crate '+name);
 art.pack[key]='data:image/webp;base64,'+bytes.toString('base64');
}
fs.writeFileSync(gallery,'// Offline gallery, WebP with alpha. Artwork is decoded on demand.\nglobalThis.TabletArt='+JSON.stringify(art)+';\n');
