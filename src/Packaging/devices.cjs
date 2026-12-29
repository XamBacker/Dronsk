// Update both offline catalog images without altering any other artwork.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const gallery=path.join(__dirname,'..','TabletArt.js');
require(gallery);
const art=globalThis.TabletArt;
for(const name of ['car','radio']){
 const bytes=fs.readFileSync(path.join(__dirname,name+'.webp'));
 if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')throw Error('Invalid image '+name);
 art.pack[name+'/1']='data:image/webp;base64,'+bytes.toString('base64');
}
fs.writeFileSync(gallery,'// Offline gallery, WebP with alpha. Artwork is decoded on demand.\nglobalThis.TabletArt='+JSON.stringify(art)+';\n');
