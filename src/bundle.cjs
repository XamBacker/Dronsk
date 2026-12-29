const fs=require('fs'),text=f=>fs.readFileSync(f,'utf8'),b64=f=>fs.readFileSync(f).toString('base64');
// Keep ads out of the replay store. Inline the original video streams with the existing audio so
// the same bundle plays offline in the Android WebView and a phone browser.
const faces=Object.fromEntries(['banana','maverick','nakedgun','commander','hq','summary'].map(id=>[id,'data:image/webp;base64,'+b64('Source/'+id+'.webp')]));
const avatars='globalThis.avatar44=(faces=>id=>faces[id]||"")('+JSON.stringify(faces)+');\n';
const samples=(name,n)=>Array.from({length:n},(_,i)=>'data:audio/mpeg;base64,'+b64('Media/'+name+(i+1)+'.mp3'));
const spots=['На закате','Ночная оптика','Dronster White','У причала','Аптечка','ДронМаркет','На броне','FPVeakers','Dronster у моста','У градирен'].map((title,i)=>({
 id:'spot'+(i+2),title,src:'data:video/mp4;base64,'+b64('Media/spot'+(i+2)+'.mp4')
}));
const motion=require('./VitokMotion.cjs')();
const data=JSON.parse(text('geo.json'));delete data.desk;
data.saiga=require('./Saiga.cjs')();data.ak=require('./AK.cjs')();data.pkp=require('./AK.cjs')('pkp');data.shotgun=require('./MP153.cjs')();
const core=['Campaign.js','VitokBuildings.js','VitokNature.js','VitokIndustry.js','VitokGrid.js','VitokHeat.js','VitokGas.js','DronVolley.js','DronPursuit.js','DronChassis.js','DronWind.js','DronShock.js','DronFires.js','Ford.js','DronWorld.js','DronRender.js','RideAvoidance.js','DronSteering.js','DronTraffic.js','AssaultAtlas.js','AssaultLogistics.js','AssaultFlow.js','AssaultRoads.js','AssaultComms.js','Victory.js','DronFleet.js','DronInput.js','DronAudio.js','DronAir.js','DronResponse.js','MapMargins.js','DronMap.js','VitokOSD.js','DronBattery.js','DronCinema.js','BridgeEffects.js','BridgeFight.js','AssaultCinema.js','RideCompass.js','PickupExterior.js','GateFilm.js','DronGame.js']
const desk=text('desk.txt').replace('</section>',()=>text('game.txt')+'</section>');
const extra=core.map(text).join('\n;').replace('/*FLEETSRC*/',()=>text('FleetSource.js')).replace('/*VITOKMOTION*/',()=>motion).replace('/*VITOKBRIDGE*/',()=>text('FlightBridge.txt'));
const html=text('Source/Viewer.html').replace('/*TOUCHICON*/',()=>b64('Source/TouchIcon.png')).replace('<title>',()=>'<link rel="icon" type="image/png" href="data:image/png;base64,'+b64('Source/TouchIcon.png')+'"><title>').replace('<title>','<meta name="application-version" content="0.60.10"><title>').replace('let nowMin=1155;','let nowMin=780;').replace('/*GAME*/','true').replace('</main>',()=>text('cockpit.txt')+'</main>').replace('Дронск · Планшет','Дронск')
.replace('</style>',()=>text('style.txt')+text('desk.css')+text('game.css')+'</style><style id="phoneLayout">'+text('phone.css')+text('compact.css')+text('tablet15.css')+'</style><style>'+text('stereo.css')+text('mars.css')+text('glass.css')+text('push.css')+text('drin.css')+text('market40.css')+'</style>')
.replace('<div id="scene">',()=>desk+text('panel.txt')+'<div id="scene">')
.replace('/*SCRIPTS*/',()=>['Source/Sky.js','Source/Stage.js','Source/Rules.js','Geo.js','Courts.js','Industry.js','Layouts.js','Trips.js','Bridges.js','Sites.js','Residential.js','StationSquare.js','Atlas.js','VitokStarts.js','Overlay.js','Horizon.js','Marks.js'].map(text).join('\n;'))
.replace('/*DATA*/',()=>JSON.stringify(data)).replace('/*PAPER*/',()=>b64('Maps/1991-UV.jpg')).replace('/*SAT*/',()=>b64('Maps/Ortho-UV.jpg'))
.replace('</script>',()=>';\n'+text('DeviceBattery.js')+';\n'+text('TabletArt.js')+';\n'+avatars+text('Mars.js')+';\n'+'globalThis.DrinBeats='+JSON.stringify(samples('beat',12))+';\nglobalThis.DronReload='+JSON.stringify(samples('reload',4))+';\nglobalThis.DrinSpots='+JSON.stringify(spots)+';\n'+text('DrinDron.js')+';\n'+text('Desk.js')+';\n'+text('TabletPush.js')+';\n'+text('Panel.js')+';\n'+extra+';\n'+text('StereoDesk.js')+';\n'+text('DronMenu.js')+'</script>')
new Function(html.split('<script>')[1].split('</script>')[0]);fs.writeFileSync('Dronsk.html',html);
