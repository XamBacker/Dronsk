'use strict';
// Run after node bundle.cjs. Check only the shipped game and make sure the bundle has one output.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8');
require('./Campaign');
const scripts=['Marks.js','Desk.js','StereoDesk.js','DronMenu.js','TabletArt.js','DrinDron.js'].map(read);
{
 const GAME=true,file='Dronsk.html',html=read(file);
 assert(!fs.readdirSync('.').some(name=>/workshop.*[.]html$/i.test(name)),'Unexpected extra HTML build');
 assert(!/data:image\/gif;base64,|still\/replica-/i.test(html),file+' still includes offline advertising media');
 for(const src of scripts)assert(html.includes(src),file+' contains a stale module');
 for(const view of [0,1]){
  const nodes=new Map();
  function node(){return {style:{},dataset:{},addEventListener(){},setAttribute(){},querySelectorAll:()=>[],
   querySelector:k=>get(k),showModal(){this.open=true},classList:{add(){},remove(){},toggle(){}}}}
  function get(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)}
  const env={window:node(),document:node(),$:get,GAME,Campaign,DronGame:{owned:()=>['video2']},Horizon:{scenery:()=>''},
   localStorage:{getItem:()=>JSON.stringify({view,video:2,demoOpen:['video2']})}};
  vm.runInNewContext(scripts[0]+'\n;'+scripts[1],env);
  const desk=env.FieldDesk,dialog=get('window'),dock=get('dock');
  desk.mount();
  const apps=[...dock.innerHTML.matchAll(/<button class="shortcut" data-app="([^"]*)"([^>]*)>(.*?)<\/button>/g)];
  assert.deepEqual(apps.map(a=>a[1]),['mars','video','market','maps','master','settings']);
  assert.deepEqual(apps.filter(a=>a[2].includes('disabled')).map(a=>a[1]),['video']);
  const [,key,attributes,art]=apps[1];
  assert.match(attributes,/^\s*disabled\b/);
  assert(art.includes('Drin Dron')&&art.includes(env.appImage('video'))&&art.includes('class="locked"'));
  for(const disabled of [true,false]){
   dock.onclick({target:{closest:()=>({dataset:{app:key},disabled})}});
   assert(!dialog.open);
  }
  desk.open('video');
  assert(!dialog.open);
  desk.open('settings');assert(dialog.open);
  desk.open('video');assert.equal(desk.panel().app,'settings');
  assert.equal(desk.inventory().video,2,'transmitter selection lost');
  let opened=0;
  env.DrinDron={open(p){assert.equal(p,get('pane'));opened++},close(){}};
  desk.mount();
  assert.match(dock.innerHTML,/data-app="video" disabled/);
  desk.open('video');assert.equal(opened,0);
  env.DronGame.owned=()=>['video2','sat'];
  desk.mount();
  const shortcut=dock.innerHTML.match(/<button class="shortcut" data-app="video"([^>]*)>(.*?)<\/button>/);
  assert(shortcut&&!shortcut[1].includes('disabled')&&desk.canWatch());
  dock.onclick({target:{closest:()=>({dataset:{app:key},disabled:false})}});
  assert.equal(opened,1);
  assert.equal(desk.panel().app,'video');
  assert.equal(desk.inventory().video,2);
 }
 console.log(file,'replays enabled, disabled when module unavailable, transmitter and asset isolation OK');
}
