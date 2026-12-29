// All sounds are generated locally. The air, receiver and cinematic cues
// share a single source of noise. No worklets or external audio assets.
(() => {
  'use strict';
  let ctx, output, noise, motor, overtone, fan, air, staticFX;
  let blast, prop, flyby, hit, thunder, rumble, rush, incoming;
  const preRoll = 2.2;
  const beds = {}, voices = new Map();
  let muted = false, failed = false, running = false;
  let lastMix = -1, lastHover = -1, lastBurst = -1;
  const clamp = x => Math.max(0, Math.min(1, +x || 0));

  function volume(level, destination = output) {
    const node = ctx.createGain();
    node.gain.value = level;
    node.connect(destination);
    return node;
  }

  function filter(type, hz, destination) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = 0.65;
    node.connect(destination);
    return node;
  }

  function oscillator(type, hz, destination) {
    const node = ctx.createOscillator();
    node.type = type;
    node.frequency.value = hz;
    node.connect(destination);
    return node;
  }

  // Bake both cues once at unlock, outside the render loop. The short and
  // slow views of a hit use the same waveform, including each trailing tick.
  function cinema(white) {
    const rate = 24000, tau = 2 * Math.PI;
    blast = ctx.createBuffer(1, Math.round(2.12 * rate), rate);
    prop = ctx.createBuffer(1, rate, rate);
    const out = blast.getChannelData(0), loop = prop.getChannelData(0);
    let air = 0, mid = 0, bass = 0, low = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate, n = white[i % white.length];
      air += .59 * (n - air);
      mid += .21 * (n - mid);
      bass += .059 * (mid - bass);
      low += .015 * (bass - low);
      // Short bright crack, rolling mid bass for small speakers and a
      // soft sub harmonic. The body drifts into a filtered wash of air.
      const phase = tau * (56 * t + 2.8 * (1 - Math.exp(-34 * t)));
      const crack = (air - mid) * 2.45 * Math.exp(-51 * t);
      const body = (.41 * Math.sin(phase) + .21 * Math.sin(2.03 * phase)) * Math.exp(-7 * t);
      const roll = (bass - low) * 5.2 * Math.exp(-2.87 * t);
      const wash = (mid - bass) * (1.29 * Math.exp(-7 * t) + .41 * Math.exp(-2.17 * t));
      out[i] = Math.min(1, i / 24) * (crack + body + roll + wash);
      if (i < rate) {
        // Integer harmonics meet at the seam. Detuning and filtered air
        // give a different timbre from the onboard motor.
        const a = tau * t, p = 181 * a + .66 * Math.sin(7 * a);
        const hum = .37 * Math.sin(p) + .24 * Math.sin(185 * a) +
          .23 * Math.sin(2 * p) + .09 * Math.sin(547 * a);
        loop[i] = hum + (air - mid) * .55 * Math.min(1, i / 96, (rate - i) / 96);
      }
    }
    // Staggered hard reflections, then lighter, irregular debris.
    for (const [delay, level] of [[.078,.28], [.153,.22], [.277,.17], [.435,.085]]) {
      const start = Math.round(delay * rate);
      for (let i = out.length - 1; i >= start; i--) out[i] += level * out[i - start];
    }
    for (const [k, t] of [.196,.323,.351,.54,.588,.72,.92,1.14,1.49].entries()) {
      const start = Math.round(t * rate), hz = 850 + (k * 977) % 2120;
      for (let j = 0; j < rate * .11; j++) {
        const a = j / rate;
        const tick = white[j + k * 1200] * Math.exp(-210 * a) +
          .37 * Math.sin(tau * a * hz) * Math.exp(-42 * a);
        out[start + j] += .21 * tick * Math.min(1, j / 12) * Math.exp(-t);
      }
    }
    for (let i = 0; i < out.length; i++)
      out[i] = .94 * Math.tanh(out[i] * 1.22) * Math.min(1, (out.length - 1 - i) / 2400);
  }

  // A separate cinematic layer for the rare skyline event. Bake it once at
  // unlock, so the first frame of the shake only has to start one voice.
  function soundscape(white) {
    const rate = 22050, tau = 2 * Math.PI;
    const cue = ctx.createBuffer(2, 5.2 * rate, rate);
    const l = cue.getChannelData(0), r = cue.getChannelData(1);
    let fizz = 0, mid = 0, chest = 0, bass = 0, dc = 0;
    for (let i = 0; i < l.length; i++) {
      const t = i / rate, n = white[i % white.length];
      fizz += .72 * (n - fizz);
      mid += .31 * (n - mid);
      chest += .091 * (mid - chest);
      bass += .032 * (chest - bass);
      dc += .009 * (bass - dc);
      let punch = 0;
      if (t < 1.3) {
        const phase = tau * (47 * t + 3.12 * (1 - Math.exp(-32 * t)));
        punch = (.7 * Math.sin(phase) + .25 * Math.sin(2.07 * phase)) * Math.exp(-6 * t) +
          (fizz - mid) * 1.94 * Math.exp(-30 * t);
      }
      // The bright edge falls away first. Two uneven swells keep the low
      // layers moving beneath the smaller sounds, even on phone speakers.
      const grit = (mid - chest) * (1.7 * Math.exp(-5 * t) + .41 * Math.exp(-1.16 * t));
      const swell = 1 + .26 * Math.sin(15 * t) + .24 * Math.sin(8.7 * t);
      const body = (chest - bass) * 3.85 * Math.exp(-1.29 * t);
      const bed = (bass - dc) * 6.8 * Math.exp(-.89 * t);
      l[i] = Math.min(1, i / 27) * (punch + grit + swell * (body + bed));
    }
    // Offset reflections widen the tail while keeping the initial hit in
    // phase. Read backwards so each tap sees only the dry waveform.
    for (let i = l.length - 1; i >= 0; i--) {
      const a = i > 1360 ? .29 * l[i - 1360] : 0;
      const b = i > 3490 ? .26 * l[i - 3490] : 0;
      const c = i > 7960 ? .16 * l[i - 7960] : 0;
      const d = i > 14900 ? .09 * l[i - 14900] : 0;
      r[i] = l[i] + .34 * a + b + .27 * c + d;
      l[i] += a + .34 * b + c + .27 * d;
    }
    // Short, scattered stones and bright ticks settle at different times.
    for (let j = 0; j < 72; j++) {
      const t = .16 + 3.89 * (.5 + .5 * white[j]) ** 1.54;
      const start = Math.floor(t * rate), pan = .71 * white[j + 83];
      const size = .5 + .5 * white[j + 163], hz = 275 + 2920 * size * size;
      const amp = (.46 + .32 * white[j + 243]) * Math.exp(-.69 * t);
      let lp = 0;
      const tone = tau * hz / rate, decay = Math.exp(-(46 + size * 58) / rate);
      const sharp = Math.exp(-188 / rate);
      for (let k = 0, edge = 1, ring = 1; k < 2150; k++, edge *= sharp, ring *= decay) {
        const n = white[(j * 6551 + k) % white.length];
        lp += .37 * (n - lp);
        const tap = (n - .6 * lp) * edge + (.84 * lp + .21 * Math.sin(tone * k)) * ring;
        const v = amp * Math.min(1, k / 12) * tap;
        l[start + k] += v * (1 - pan);
        r[start + k] += v * (1 + pan);
      }
    }
    for (const data of [l, r]) for (let i = 0; i < data.length; i++)
      data[i] = .94 * Math.tanh(data[i] * 1.28) * Math.min(1, (data.length - i - 1) / 9910);
    return cue;
  }

  // Bake the rush once. Two drifting resonances sit on top of filtered,
  // gusting noise. A short pitch drop at the pass leads into the dry gap
  // between the flash and the low, delayed pressure wave.
  function airRush(white) {
    const rate = 22050, tau = 2 * Math.PI;
    const cue = ctx.createBuffer(2, Math.ceil(rate * preRoll), rate);
    const l = cue.getChannelData(0), r = cue.getChannelData(1);
    let a = 0, b = 0, wind = 0, body = 0, low = 0, drift = 0, side = 0;
    for (let i = 0; i < l.length; i++) {
      const t = i / rate, u = t / preRoll;
      const n = white[i % white.length];
      drift += .0017 * (n - drift);
      wind += (.38 + .47 * u) * (n - wind);
      body += .133 * (wind - body);
      low += .027 * (body - low);
      const bend = .5 + .5 * Math.tanh((u - .923) * 24);
      const pitch = (655 + 632 * u * u - 720 * bend) * (1 + drift * .52);
      a += tau * pitch / rate;
      b += tau * (1.51 * pitch + 19 * Math.sin(t * 19)) / rate;
      const reedy = .16 * Math.sin(a + 1.5 * body) + .077 * Math.sin(b + wind);
      const roar = .64 * (wind - body) + 1.44 * (body - low);
      const swell = u * u * (.76 + .58 * u) * (1 + 1.8 * drift + .07 * Math.sin(t * 43));
      const level = Math.min(1, (l.length - 1 - i) / (rate * .064)) * swell;
      side += .54 * (white[(i + 12479) % white.length] - side);
      const center = roar + (1 - .5 * bend) * reedy;
      l[i] = level * Math.tanh(center + .22 * side);
      r[i] = level * Math.tanh(center - .22 * side);
    }
    return cue;
  }

  // Use flight time for both the cue and the falling sprite. If the game
  // was paused, seek to the current offset instead of replaying the lead-in.
  function approach(age, scene, state) {
    if (!ctx || muted || ctx.state !== 'running' || age == null || age < -preRoll || age >= 0) {
      if (incoming) { release(incoming); incoming = null; }
      return;
    }
    const t = ctx.currentTime, offset = age + preRoll;
    if (!incoming || Math.abs(t - incoming.start - offset) > .14) {
      release(incoming);
      const source = ctx.createBufferSource(), env = volume(0), stereo = ctx.createStereoPanner?.();
      source.buffer = rush;
      if (stereo) { source.connect(stereo); stereo.connect(env); }
      else source.connect(env);
      env.gain.setTargetAtTime(1.05, t, .015);
      incoming = {source, env, stereo, start: t - offset};
      source.start(t, offset);
    }
    if (scene && incoming.stereo && state) {
      const dx = scene.x + scene.incoming.x * age - state.pos.x;
      const dz = scene.z + scene.incoming.z * age - state.pos.z;
      const pan = (dx * Math.cos(state.yaw) - dz * Math.sin(state.yaw)) / Math.max(1, Math.hypot(dx, dz));
      incoming.stereo.pan.setTargetAtTime(.57 * pan, t, .045);
    }
  }

  // Loopable one-second tracks. Integer harmonics join at the wrap point,
  // noisy components meet at a short crossfade. No synthesis in the draw loop.
  function atmosphere(white) {
    const rate = 22050, overlap = 1102;
    for (const name of ['rotor', 'wing', 'rush'])
      beds[name] = ctx.createBuffer(1, rate, rate);
    const chop = beds.rotor.getChannelData(0), rasp = beds.wing.getChannelData(0);
    const rush = beds.rush.getChannelData(0);
    let mid = 0, bass = 0, rumble = 0;
    for (let i = 0; i < rate + overlap; i++) {
      const j = i % rate, a = 2 * Math.PI * j / rate;
      const n = white[i % white.length];
      mid += .44 * (n - mid);
      bass += .112 * (mid - bass);
      rumble += .035 * (bass - rumble);
      const wind = 1.21 * (mid - bass) + 2.8 * (bass - rumble);
      const flutter = 17 * a + .09 * Math.sin(3 * a);
      const beat = (.5 + .5 * Math.cos(flutter)) ** 4;
      const blade = (.17 + beat) * (.39 * Math.sin(5 * flutter) +
        .56 * Math.sin(9 * flutter) + .36 * wind) + .106 * Math.sin(229 * a) +
        .048 * Math.sin(691 * a + .9 * Math.sin(4 * a));
      const pulse = 117 * a + .84 * Math.sin(5 * a) + .51 * Math.sin(11 * a);
      const buzz = (.82 + .18 * Math.sin(19 * a)) * (.34 * Math.sin(pulse) +
        .25 * Math.sin(2 * pulse) + .2 * Math.sin(3 * pulse) +
        .14 * Math.sin(5 * pulse) + .11 * Math.sin(7 * pulse) + .13 * wind);
      const hiss = .58 * wind + .98 * rumble + .065 * Math.sin(861 * a + 1.3 * Math.sin(7 * a));
      const blend = i < rate ? 1 : 1 - j / overlap;
      chop[j] += (Math.tanh(blade) - chop[j]) * blend;
      rasp[j] += (buzz - rasp[j]) * blend;
      rush[j] += (Math.tanh(hiss) - rush[j]) * blend;
    }
  }

  function ambience(state, t) {
    const here = state?.pos;
    if (here && window.SkyShow) {
      const s = Math.sin(state.yaw), c = Math.cos(state.yaw);
      function place(name, buffer, point, gain, rate, ease = .064, height = 0) {
        if (gain < .001) return;
        const x = point.x - here.x, z = point.z - here.z;
        const pan = .84 * (x * c - z * s) / Math.max(12, Math.hypot(x, z, height));
        let sound = voices.get(name);
        if (!sound) {
          const source = ctx.createBufferSource(), env = volume(0);
          const stereo = ctx.createStereoPanner?.();
          source.loop = true; source.buffer = beds[buffer];
          if (stereo) { source.connect(stereo); stereo.connect(env); }
          else source.connect(env);
          source.start(t);
          voices.set(name, sound = {source, env, stereo});
        }
        sound.at = t;
        sound.stereo?.pan.setTargetAtTime(pan, t, .04);
        sound.source.playbackRate.setTargetAtTime(rate, t, .085);
        sound.env.gain.setTargetAtTime(gain, t, ease);
      }
      for (const f of SkyShow.sky(state)) {
        const x = f.x - here.x, z = f.z - here.z;
        // Smooth the stereo transition at the zenith, where horizontal
        // distance alone would snap the panner between the listener's ears.
        const height = f.y - here.y - Terrain.level(here.x, here.z);
        const d = Math.hypot(x, z, height);
        const sweep = (x * f.dx + z * f.dz) / d;
        const level = Math.min(1, 770 / d) * f.alpha * (.97 - .8 * sweep * sweep);
        if (f.wing) place('wing'+(f.id%6), 'wing', f, .149 * level, 1 - .16 * sweep, .055, height);
        else place('rush'+(f.id%6), 'rush', f, .229 * level, 1 - .49 * sweep, .042, height);
      }
      const h = SkyShow.rotor(state);
      if (h) {
        const d = Math.hypot(h.x - here.x, h.z - here.z, h.y - here.y);
        const level = clamp(1 - d / 435) ** 2;
        const age = SkyShow.showAge(h);
        place('rotor', 'rotor', h, .34 * level, .89 + .167 * clamp(h.speed / 18));
        if (age >= 0 && age < .57 && h.y > 14) {
          const pulse = Math.exp(-13 * (age % .155)) * clamp((.57 - age) * 7);
          place('whoosh', 'rush', h, .40 * pulse * level, 1.81, .018);
        }
      }
    }
    for (const [name, sound] of voices) {
      if (here && sound.at === t) continue;
      release(sound); voices.delete(name);
    }
  }

  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    ctx = new Audio({latencyHint: 'interactive'});
    // Transparent at ordinary levels. Leave headroom even if several
    // ambience voices coincide with a large transient in one headphone.
    const ceiling = ctx.createWaveShaper?.();
    if (ceiling) {
      ceiling.curve = Float32Array.from({length: 257}, (_, i) => {
        const x = i / 128 - 1;
        return Math.abs(x) <= .8 ? x : Math.sign(x) * (.8 + .15 * Math.tanh((Math.abs(x) - .8) / .15));
      });
      ceiling.connect(ctx.destination);
    }
    output = volume(.42, ceiling || ctx.destination);
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 2.3), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    cinema(data);
    thunder = soundscape(data);
    rush = airRush(data);
    atmosphere(data);

    // Two slightly detuned harmonics and filtered air, with a slow spool-up.
    fan = volume(0);
    motor = oscillator('triangle', 94, fan);
    overtone = oscillator('sine', 191, volume(0.29, fan));
    motor.start();
    overtone.start();
    const wind = ctx.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    air = volume(0);
    staticFX = volume(0);
    wind.connect(filter('lowpass', 750, air));
    wind.connect(filter('bandpass', 3100, staticFX));
    wind.start();
  }

  function unlock() {
    if (failed || muted) return;
    try {
      if (!ctx) init();
      // A resume request outside a user gesture can remain pending indefinitely.
      // Retry from each real gesture so a gaze attempt never blocks a tap.
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch (_) {
      failed = true;
      if (ctx) ctx.close().catch(() => {});
      ctx = null;
    }
  }

  function mix(active, turn, interference, state) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    active = !!active && !muted;
    if (!active && incoming) approach(null);
    if (!active && rumble) { release(rumble); rumble = null; }
    if (running === active && (!active || t - lastMix < 0.03)) return;
    running = active;
    lastMix = t;
    ambience(active ? state : null, t);
    const bank = clamp(turn), hiss = clamp(interference);
    const hz = 94 + 19 * bank;
    motor.frequency.setTargetAtTime(hz, t, 0.09);
    overtone.frequency.setTargetAtTime(2 * hz + 3.2, t, 0.08);
    fan.gain.setTargetAtTime(active ? 0.088 : 0, t, active ? 0.16 : 0.045);
    air.gain.setTargetAtTime(active ? 0.17 + bank * 0.07 : 0, t, 0.08);
    staticFX.gain.setTargetAtTime(active ? 0.105 * hiss * hiss : 0, t, 0.045);
  }

  function release(voice) {
    if (!voice) return;
    const t = ctx.currentTime;
    voice.env.gain.cancelScheduledValues(t);
    voice.env.gain.setTargetAtTime(0, t, .012);
    voice.source.stop(t + .07);
  }

  function replay(active, speed) {
    if (!active || !ctx || muted || ctx.state !== 'running') {
      release(flyby); flyby = null;
      return;
    }
    if (!flyby) {
      release(hit); hit = null;
      const source = ctx.createBufferSource(), env = volume(0);
      source.buffer = prop; source.loop = true; source.connect(env);
      source.start(); flyby = {source, env};
    }
    const rate = clamp(speed), t = ctx.currentTime;
    flyby.source.playbackRate.setTargetAtTime(.57 + .62 * rate, t, .084);
    flyby.env.gain.setTargetAtTime(.102 + .066 * rate, t, .052);
  }

  function impact(slow) {
    replay(false, 0); release(hit);
    const source = ctx.createBufferSource(), env = volume(slow ? 1 : .86);
    const t = ctx.currentTime;
    source.buffer = blast;
    source.playbackRate.value = slow ? 1 : 1.25;
    source.connect(env); hit = {source, env};
    source.onended = () => { if (hit && hit.source === source) hit = null; };
    source.start(t);
    if (!slow) {
      env.gain.setTargetAtTime(0, t + .18, .029);
      source.stop(t + .36);
    }
  }

  // One-shot nodes expire in the audio graph, independent of frame rate.
  function play(start, length, level, from, to, type = 'sine') {
    const env = volume(0);
    const end = start + length;
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(level, start + Math.min(0.025, length * 0.085));
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    let node, pitch;
    if (type === 'noise') {
      node = ctx.createBufferSource();
      node.buffer = noise;
      const tone = filter('lowpass', from, env);
      node.connect(tone);
      pitch = tone.frequency;
    } else {
      node = oscillator(type, from, env);
      pitch = node.frequency;
    }
    pitch.setValueAtTime(from, start);
    pitch.exponentialRampToValueAtTime(to, end);
    node.start(start);
    node.stop(end + 0.01);
  }

  function event(name, pan = 0) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    switch (name) {
      case 'bigBlast': {
        release(rumble);
        const source = ctx.createBufferSource(), env = volume(1.24);
        source.buffer = thunder;
        const stereo = ctx.createStereoPanner?.();
        if (stereo) {
          // A shallow pan keeps the stereo tail wide on headphones.
          stereo.pan.value = .4 * Math.max(-1, Math.min(1, pan || 0));
          source.connect(stereo); stereo.connect(env);
        } else source.connect(env);
        rumble = {source, env};
        source.onended = () => { if (rumble?.source === source) rumble = null; };
        source.start(t);
        break;
      }
      case 'impact':
      case 'replayImpact':
        impact(name === 'replayImpact');
        break;
      case 'hover':
        if (t - lastHover < 0.115) return;
        lastHover = t;
        play(t, 0.075, 0.103, 735, 825);
        break;
      case 'select':
        play(t, 0.11, 0.155, 495, 540, 'triangle');
        play(t + 0.055, 0.14, 0.112, 822, 830);
        break;
      case 'tick':
        play(t, 0.21, 0.215, 554, 549);
        break;
      case 'go':
        play(t, 0.38, 0.172, 1108, 1108);
        play(t, 0.45, 0.17, 554, 554, 'triangle');
        break;
      case 'lowCharge':
        play(t, 0.13, 0.14, 880, 875);
        play(t + 0.15, 0.18, 0.14, 660, 655);
        break;
      case 'depleted':
        play(t, 0.35, 0.17, 440, 330);
        play(t + 0.22, 0.63, 0.19, 330, 110, 'triangle');
        break;
      case 'tag':
        [554, 830, 1108, 1397].forEach((hz, i) =>
          play(t + i * 0.075, 0.33, 0.21 - 0.026 * i, hz, hz));
        break;
      case 'crash':
        play(t, 0.58, 0.35, 2850, 170, 'noise');
        play(t, 0.49, 0.24, 178, 52, 'triangle');
        break;
      case 'friendly':
        play(t, 0.27, 0.21, 392, 311, 'triangle');
        play(t + 0.2, 0.62, 0.22, 262, 155, 'triangle');
        break;
      case 'end':
        play(t, 0.38, 0.15, 415, 415);
        play(t + 0.14, 0.62, 0.19, 277, 277);
        break;
      case 'heavyBeat':
        // Distinct percussive cue, with a bass tail and a delayed reflection.
        play(t, .21, .46, 2900, 340, 'noise');
        play(t, .78, .35, 136, 43, 'triangle');
        play(t + .042, 1.15, .41, 640, 92, 'noise');
        play(t + .163, .63, .18, 372, 71, 'noise');
        break;
      case 'burst':
        if (t - lastBurst < 0.38) return;
        lastBurst = t;
        play(t, 0.86, 0.29, 670, 105, 'noise');
        play(t, 0.54, 0.114, 94, 44);
        break;
    }
  }

  function mute(value) {
    if (muted === !!value) return;
    muted = !!value;
    if (!muted) unlock();
    if (ctx) output.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.012);
    if (muted) { mix(false, 0, 0); replay(false, 0); release(hit); hit = null; }
  }

  function suspend() {
    if (!ctx) return;
    mix(false, 0, 0); replay(false, 0); release(hit); hit = null;
    ctx.suspend().catch(() => {});
  }

  window.Sound = {unlock, event, mix, replay, mute, suspend, approach};
})();
