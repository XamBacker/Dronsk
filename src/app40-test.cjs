/* Run against the shipped game, not a prepared test feed. No media codecs needed. */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('Dronsk.html','utf8');
for(const f of ['DrinDron.js','Mars.js','DronMap.js','StereoDesk.js','Desk.js','DronGame.js','DronMenu.js','drin.css','mars.css','market40.css']){
 const src=fs.readFileSync(f,'utf8');
 assert(src.trim()&&html.includes(src),'Stale or missing '+f)
}
const tag='globalThis.DrinSpots=',index=html.indexOf(tag);
assert(index>0);
const e=html.indexOf(';\n',index);
const spots=JSON.parse(html.slice(index+tag.length,e));
assert.deepEqual(spots.map(x=>x.id),Array.from({length:10},(_,i)=>'spot'+(i+2)));
assert.equal(new Set(spots.map(x=>x.title)).size,10);
assert.equal(new Set(spots.map(x=>x.src)).size,10);
assert(html.includes('AI generated')&&html.includes('ddAmbient'));
assert.equal((html.match(/data:video\/mp4;base64,[A-Za-z0-9+\/]{64}/g)||[]).length,10);
for(const {id,title,src} of spots){
 assert(title.trim());assert(src.startsWith('data:video/mp4;base64,'));
 const bytes=Buffer.from(src.slice(src.indexOf(',')+1),'base64');
 assert(bytes.equals(fs.readFileSync('Media/'+id+'.mp4')),'Incomplete '+id);
 assert(bytes.includes('avc1')&&bytes.includes('moov')&&bytes.includes('mdat'));
 const avc=bytes.indexOf('avc1',bytes.indexOf('stsd')),aac=bytes.indexOf('mp4a',avc+4);
 assert(avc>0);
 if(id==='spot11')assert.equal(aac,-1,'Original video with session music only');
 else assert(aac>avc,'Missing AAC track');
 const w=bytes.readUInt16BE(avc+28),h=bytes.readUInt16BE(avc+30);
 // The taller adverts are cropped in the player, never stretched or re-rendered.
 const native={spot6:[512,768],spot7:[544,736],spot9:[544,736],spot10:[544,736],spot11:[544,736]}[id]||[576,704];
 assert.deepEqual([w,h],native,'Unexpected source dimensions '+id);
 assert(w*11<=h*9&&html.includes('object-fit:cover'),'9:11 player crop');
 if(aac>0){
  assert.equal(bytes.readUInt16BE(aac+20),2);
  assert.equal(bytes.readUInt16BE(aac+28),48000);
 }
 const mvhd=bytes.indexOf('mvhd'),stsz=bytes.indexOf('stsz');
 const samples=bytes.readUInt32BE(stsz+12);
 assert(samples>=126&&samples<=129&&bytes.indexOf('moov')<bytes.indexOf('mdat'));
 assert.equal(bytes.readUInt32BE(mvhd+20)/bytes.readUInt32BE(mvhd+16),samples/25);
 console.log(id,title,samples,'frames',bytes.length,'bytes')
}
// This exact collision caused the chat list to float over the first message.
const style=html.split('<style>')[1].split('</style>')[0];
assert(!/(?:^|[},])\s*aside(?:\s|\{)/m.test(style),'Unscoped viewer aside');
assert(!/<aside\b[^>]*class="(?:mars|ms)/i.test(fs.readFileSync('Mars.js','utf8')));
const game=fs.readFileSync('DronGame.js','utf8'),brief=game.slice(game.indexOf('function brief('),game.indexOf('function frozen('));
assert(brief.includes('DronMap.show(')&&brief.includes('satUnlocked:unlocked'));
assert(!/\b(stats|summary)\(/.test(brief),'Map statistics returned');
console.log('Offline video payload, tablet styles and map screens verified');
