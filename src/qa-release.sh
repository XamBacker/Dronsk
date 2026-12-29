#!/bin/bash
set -e
export D="${D:-$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules}"
export NODE_PATH="$D${NODE_PATH:+:$NODE_PATH}"
cd "$(dirname "$0")"
mkdir -p ../logs
failed=0
for tests in 'link610-test day-weapon610-test panorama607-test' 'mobile48-test assault49-test assault50-test' 'assault-atlas-test assault51-test assault52-test' 'assault-motion53-test assault-logistics53-test assault53-test' 'assault54-test rack-visual-test assault55-test assault56-test signals57-test' 'assault58-test umpk58-test drone58-test windows58-test' 'visual59-test pursuit59-test traffic59-test cinema59-test' 'chassis60-test turns60-test salvo60-test steering60-test' 'exit601-test film-roads601-test' 'armor601-test pickup601-test pickup-route601-test' 'pkp601-test pursuit601-test lift601-test' 'green601-test flares601-test' 'heat-portal-test heli-inertia-test vrmenu-test' 'escort-film-test escort-flow-test support-accuracy-test' 'mars-intel-test support-map-test radar-roof-test' 'post-cover-test vr-circle-test zenith-test' 'nv-flash-test getaway-test heading-test' 'gate-film-test pickup-exterior-test loadout27-test' 'market31-test permission-test phone28-test' 'relief-test industrial-detail-test rail-profile-test' 'gate-transition-test traffic80-test suspension-test' 'dam-test reload-pose-test audio-test' 'market-test atmosphere-test air-fx-test' 'finish-test traffic-effects-test window-test' 'assignment-test reload-test weapon-art-test' 'volley-fx-test volley-test pursuit-test' 'chassis-test pipe-test grid-test' 'industry10-test fires-test yards-test' 'guards-test court-geometry world-launch' 'world-lanes rail-check industry9-test' 'traffic-drivers traffic-campaign traffic-test' 'motion-test road-test world-check' 'android/input-native input-test fleet-test' 'controls-test salvo-test air-cinema-test' 'optics-test cinema-test traffic-starts' 'compass-test sight11/optic-test safety-test' 'battery15-test optics15-test traffic15-test' 'map15-test touch16-test mobile16-test' 'album-test disabled-icon-test pickup-hud-test' 'archive91-test industrial-traffic-test compound-routes-test' 'pickup-clearance-test foundry-test ride-avoidance-test' 'traffic-wreck-test bolt19-test pickup-roads-test' 'launch-reply-test battery-cinema-test support-story-test' 'radio-test mars-flow-test mars-test' 'pickup-impact-test tablet-push-test signal-loss-test' 'dirt-approach-test ford-test station-square-test' 'pickup-cover-test payload-test reload-ride-test' 'traffic-spacing-test boost-corner-test render27-test' 'drin-test operation38-test app40-test' 'dispatch38-test traffic-bays-test reserve38-test' 'counter39-test mars-chats-test radial-map-test' 'record41-test effects42-test hud43-test' 'support43-test graphics43-test media43-test' 'ui431-test mars44-test economy44-test' 'traffic44-test models44-test traffic45-test' 'sites45-test cinema45-test' 'response45-test messages45-test portraits451-test' 'assault-roads-test assault-air-test mars46-test assault46-test' 'assault47-test victory47-test assault-map-test';do
 jobs_to_wait=()
 for t in $tests;do
   param="";if [ "$t" = "traffic-starts" ];then param=12;fi
   if [ "$t" = "pursuit-test" ];then param=600;fi
   if [ "$t" = "media43-test" ];then param=--bundle;fi
   (node "$t.cjs" $param >"../logs/${t##*/}.log" 2>&1 && echo "$t OK" || { echo "$t FAILED"; exit 1; })&
   jobs_to_wait+=("$!")
 done
 for child in "${jobs_to_wait[@]}"; do wait "$child" || failed=1; done
done
exit "$failed"
