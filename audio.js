// ---------------------------------------------------------------------------
// Sound: message effects and generative ambient music (Web Audio, no files)
// ---------------------------------------------------------------------------
//
// Everything is synthesized on the fly. The effects are short, soft and low
// in the mix; the music is a slow drone with pads and sparse distant notes
// that never repeats exactly.
//
// The music follows the story through the classes of <body> (see `moodFor`):
//   calm   — the regular chats
//   tense  — the last chat (body.finale): darker, a minor second beating
//   climax — the agent steps in (body.intervening): adds a faint heartbeat
//   cli    — i's bare terminal session (#terminal.cli): sub-bass, low clusters
//   end    — the screen goes black (body.screen-dark, body.blackout) or the
//            closing screen: everything fades to a low drone
//
// The music also reacts to the connection light (#team-window[data-light]):
//   green  — untouched signal
//   yellow — subtle warm saturation and faint shimmer
//   red    — pronounced gritty distortion and unstable-line flutter
//
// Browsers only allow audio after a user gesture, so nothing sounds until the
// first click or key press (the login counts). Music and effects can be
// switched off separately; the choice is remembered in this browser.
//
// script.js calls: Sound.message(sender), Sound.sent(), Sound.team(sender),
// Sound.cli(sender),
// Sound.evidence(), Sound.unlock(), Sound.denied(), Sound.tvOff(), Sound.tvOn(),
// Sound.collapse(seconds).

(function () {
  'use strict';

  const PREFS_KEY = 'the-difference-sound';
  const LEVELS = { master: 2, music: 0.7, effects: 0.6 };

  // MIDI notes. Calm: D minor / Dorian colours. Tense: diminished, clusters.
  const MOODS = {
    calm: {
      level: 1, cutoff: 650, hum: 0.008, drone: [38, 45],
      chords: [[50, 53, 57, 64], [46, 53, 57, 62], [43, 50, 53, 57], [45, 52, 55, 60]],
      chordLen: 15, melody: [62, 65, 69, 72, 74, 76, 77], every: [5, 11], pulse: false,
    },
    tense: {
      level: 0.95, cutoff: 420, hum: 0.014, drone: [38, 39],
      chords: [[50, 53, 56, 61], [49, 52, 55, 58], [50, 51, 55, 62]],
      chordLen: 18, melody: [74, 75, 77, 80], every: [7, 15], pulse: false,
    },
    climax: {
      level: 1, cutoff: 520, hum: 0.016, drone: [38, 39],
      chords: [[50, 53, 56, 61], [50, 51, 55, 62]],
      chordLen: 16, melody: [75, 80], every: [10, 18], pulse: true,
    },
    // i's bare CLI session: sub-bass minor second grinding below, low
    // clusters, rare deep notes and a slow heartbeat. Graver than the finale.
    cli: {
      level: 0.85, cutoff: 240, hum: 0.02, drone: [26, 27],
      chords: [[38, 39, 44, 50], [37, 38, 43, 49], [38, 41, 44, 50]],
      chordLen: 20, melody: [50, 51, 56], every: [10, 19], pulse: true,
    },
    end: {
      level: 0.3, cutoff: 300, hum: 0.005, drone: [38, 45],
      chords: [], chordLen: 15, melody: [], every: [8, 8], pulse: false,
    },
  };

  // Connection-light music distortion (#team-window[data-light])
  const LIGHT_FX = {
    green:  { dry: 1,    drive: 1,  wet: 0,     tone: 1600, q: 0.9,  flutter: 0 },
    yellow: { dry: 0.88, drive: 14, wet: 0.011, tone: 1650, q: 1.1,  flutter: 0.08 },
    red:    { dry: 0.80, drive: 26, wet: 0.017, tone: 2150, q: 1.35, flutter: 0.16 },
  };
  const LIGHT_ORDER = { green: 0, yellow: 1, red: 2 };

  const prefs = { music: true, effects: true, volume: 1 };
  let ctx = null;
  let master = null;
  let musicBus = null;
  let musicFx = null;     // { dry, drive, tone, wet, flutterDepth }
  let fx = null;          // { dry, wet } inputs of the effects bus
  let impulse = null;
  let noise = null;
  let mood = 'calm';
  let light = 'green';
  let music = null;       // the running music instance (see startMusic)
  let collapseCleanup = null;
  let lastFx = {};        // effect name -> ctx time it last played

  // ---- preferences --------------------------------------------------------

  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY));
    if (saved && typeof saved === 'object') {
      if (typeof saved.music === 'boolean') prefs.music = saved.music;
      if (typeof saved.effects === 'boolean') prefs.effects = saved.effects;
      if (typeof saved.volume === 'number' && Number.isFinite(saved.volume)) {
        prefs.volume = Math.min(1, Math.max(0, saved.volume));
      }
    }
  } catch (e) { /* storage unavailable or corrupt */ }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (e) { /* storage unavailable */ }
  }

  // ---- audio graph --------------------------------------------------------

  function mtof(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function masterGain(volume) {
    // Quadratic taper feels natural to human hearing (50% ≈ -12 dB, 100% = full)
    return LEVELS.master * volume * volume;
  }

  function gainNode(value, ...targets) {
    const node = ctx.createGain();
    node.gain.value = value;
    targets.forEach(target => node.connect(target));
    return node;
  }

  // Move a parameter smoothly from wherever it is now
  function glide(param, value, timeConstant) {
    const t = ctx.currentTime;
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(t);
    } else {
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
    }
    param.setTargetAtTime(value, t, timeConstant);
  }

  // Decaying stereo noise: a small, dark room
  function makeImpulse(seconds, decay) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  function makeNoise(seconds) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      // brownish noise: softer than white
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    return buffer;
  }

  // Asymmetric soft-clipping curve (DC-centered) for warm even + odd harmonics
  function makeDistortionCurve(k = 3.5, bias = 0.1, samples = 1024) {
    const curve = new Float32Array(samples);
    const offset = Math.tanh(k * bias);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(k * (x + bias)) - offset;
    }
    return curve;
  }

  // A reverb input whose return goes to target at wetLevel
  function reverb(wetLevel, target) {
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    convolver.connect(gainNode(wetLevel, target));
    return convolver;
  }

  // Create the context (once). Only works for real after a user gesture.
  function ensureContext() {
    if (ctx) return true;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;
    try {
      ctx = new AudioContextClass();
    } catch (e) {
      return false;
    }
    impulse = makeImpulse(3.5, 2.6);
    noise = makeNoise(4);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.3;
    compressor.connect(ctx.destination);
    master = gainNode(masterGain(prefs.volume), compressor);

    const l = LIGHT_FX[light];
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;

    // Parallel dry/wet saturation stage driven by the connection light
    const musicDry = gainNode(l.dry, master);
    musicBus.connect(musicDry);

    const musicDrive = ctx.createGain();
    musicDrive.gain.value = l.drive;
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDistortionCurve();
    shaper.oversample = '2x';
    const dcCut = ctx.createBiquadFilter();
    dcCut.type = 'highpass';
    dcCut.frequency.value = 120;
    dcCut.Q.value = 0.7;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = l.tone;
    tone.Q.value = l.q;
    const flutter = ctx.createGain();
    flutter.gain.value = 1;
    const flutterLfo = ctx.createOscillator();
    flutterLfo.frequency.value = 5.2;
    const flutterDepth = gainNode(l.flutter, flutter.gain);
    flutterLfo.connect(flutterDepth);
    flutterLfo.start();
    const musicWet = gainNode(l.wet, master);

    musicBus.connect(musicDrive);
    musicDrive.connect(shaper);
    shaper.connect(dcCut);
    dcCut.connect(tone);
    tone.connect(flutter);
    flutter.connect(musicWet);

    musicFx = { dry: musicDry, drive: musicDrive, tone, wet: musicWet, flutterDepth };

    // effects: a gentle lowpass takes the edge off every sound
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 5200;
    soften.connect(master);
    const fxBus = gainNode(prefs.effects ? LEVELS.effects : 0, soften);
    fx = { bus: fxBus, dry: fxBus, wet: reverb(0.55, fxBus) };
    return true;
  }

  function running() {
    return ctx !== null && ctx.state === 'running';
  }

  const WAKE_EVENTS = ['pointerdown', 'keydown', 'touchstart'];
  let wakeBound = false;

  function bindWake() {
    if (wakeBound) return;
    wakeBound = true;
    WAKE_EVENTS.forEach(type => {
      document.addEventListener(type, wake, { capture: true, passive: true });
    });
  }

  function unbindWake() {
    if (!wakeBound) return;
    wakeBound = false;
    WAKE_EVENTS.forEach(type => {
      document.removeEventListener(type, wake, { capture: true });
    });
  }

  // First gesture (or after iOS interruption): wake the context and start the music
  function wake() {
    if (ctx && ctx.state === 'running') {
      unbindWake();
      if (prefs.music && !music && !document.hidden) startMusic();
      return;
    }
    if (!ensureContext()) return;
    if (!ctx._stateBound) {
      ctx._stateBound = true;
      ctx.addEventListener('statechange', () => {
        if (ctx && ctx.state !== 'running' && !document.hidden) bindWake();
      });
    }
    const go = () => {
      unbindWake();
      if (prefs.music && !music && !document.hidden) startMusic();
    };
    if (ctx.state === 'running') go();
    else ctx.resume().then(go, () => { /* still blocked: next gesture */ });
  }

  bindWake();

  // A hidden tab goes silent (and the music generators skip their turns)
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      ctx.suspend().catch(() => {});
    } else {
      ctx.resume().then(() => {
        if (prefs.music && !music) startMusic();
      }, () => { bindWake(); });
    }
  });

  // ---- music --------------------------------------------------------------

  function startMusic() {
    if (music || !ctx) return;
    const m = MOODS[mood];
    const t = ctx.currentTime;
    glide(musicBus.gain, LEVELS.music, 0.4);

    const inst = { nodes: [], timers: {}, chord: 0, lastNote: null };
    music = inst;
    const keep = node => { inst.nodes.push(node); return node; };

    // the instance's own level, which the mood moves; fades in slowly
    inst.level = keep(gainNode(0, musicBus));
    inst.level.gain.setValueAtTime(0, t);
    inst.level.gain.setTargetAtTime(m.level, t, 2.5);
    inst.wet = keep(reverb(0.9, inst.level));

    // drone: detuned saws through a slowly breathing lowpass
    inst.filter = keep(ctx.createBiquadFilter());
    inst.filter.type = 'lowpass';
    inst.filter.frequency.value = m.cutoff;
    inst.filter.Q.value = 0.8;
    const droneGain = keep(gainNode(0.022, inst.level, keep(gainNode(0.5, inst.wet))));
    inst.filter.connect(droneGain);

    const lfo = keep(ctx.createOscillator());
    lfo.frequency.value = 0.04;
    lfo.connect(keep(gainNode(170, inst.filter.frequency)));
    lfo.start(t);

    const breath = keep(ctx.createOscillator());
    breath.frequency.value = 0.07;
    breath.connect(keep(gainNode(0.007, droneGain.gain)));
    breath.start(t);

    inst.drone = [];
    m.drone.forEach((note, voice) => {
      [-7, 7].forEach(detune => {
        const osc = keep(ctx.createOscillator());
        osc.type = 'sawtooth';
        osc.frequency.value = mtof(note);
        osc.detune.value = detune;
        osc.connect(inst.filter);
        osc.start(t);
        inst.drone.push({ osc, voice });
      });
    });

    // hum: very low filtered noise, like a server room far away
    const hum = keep(ctx.createBufferSource());
    hum.buffer = noise;
    hum.loop = true;
    const humFilter = keep(ctx.createBiquadFilter());
    humFilter.type = 'bandpass';
    humFilter.frequency.value = 420;
    humFilter.Q.value = 0.7;
    inst.hum = keep(gainNode(m.hum, inst.level));
    hum.connect(humFilter);
    humFilter.connect(inst.hum);
    hum.start(t);

    // pads and melody share filters, created once per instance
    inst.pad = keep(ctx.createBiquadFilter());
    inst.pad.type = 'lowpass';
    inst.pad.frequency.value = 1100;
    inst.pad.connect(inst.level);
    inst.pad.connect(keep(gainNode(0.7, inst.wet)));

    // melody: distant notes with a dark echo
    inst.melody = keep(gainNode(1, inst.level, keep(gainNode(1.1, inst.wet))));
    const delay = keep(ctx.createDelay(2));
    delay.delayTime.value = 0.55;
    const feedbackFilter = keep(ctx.createBiquadFilter());
    feedbackFilter.type = 'lowpass';
    feedbackFilter.frequency.value = 1800;
    const feedback = keep(gainNode(0.32, delay));
    inst.melody.connect(delay);
    delay.connect(feedbackFilter);
    feedbackFilter.connect(feedback);
    feedbackFilter.connect(keep(gainNode(0.5, inst.level)));

    later(inst, playChord, 1.5);
    later(inst, playMelody, 7);
    later(inst, playPulse, 2);
  }

  function stopMusic() {
    const inst = music;
    if (!inst) return;
    music = null;
    Object.values(inst.timers).forEach(clearTimeout);
    glide(inst.level.gain, 0, 0.5);
    setTimeout(() => {
      inst.nodes.forEach(node => {
        try {
          if (node.stop) node.stop();
          node.disconnect();
        } catch (e) { /* already stopped */ }
      });
    }, 3000);
  }

  // Generators skip their turn (but keep ticking) while the context is
  // suspended, so nothing piles up while the tab is hidden
  function later(inst, fn, seconds) {
    if (music !== inst) return;
    inst.timers[fn.name] = setTimeout(() => fn(inst), seconds * 1000);
  }

  function playChord(inst) {
    if (music !== inst) return;
    const m = MOODS[mood];
    if (running() && m.chords.length) {
      const chord = m.chords[inst.chord++ % m.chords.length];
      const t = ctx.currentTime + 0.05;
      const hold = m.chordLen;
      chord.forEach(note => {
        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.016, t + 4.5);
        env.gain.setValueAtTime(0.016, t + hold);
        env.gain.setTargetAtTime(0, t + hold, 2.2);
        env.connect(inst.pad);
        [['triangle', 0, 1], ['sine', 12, 0.35]].forEach(([type, octave, level]) => {
          const osc = ctx.createOscillator();
          osc.type = type;
          osc.frequency.value = mtof(note + octave);
          osc.detune.value = rand(-5, 5);
          const voice = gainNode(level, env);
          osc.connect(voice);
          osc.start(t);
          osc.stop(t + hold + 12);
          osc.onended = () => voice.disconnect();
        });
        setTimeout(() => env.disconnect(), (hold + 13) * 1000);
      });
    }
    later(inst, playChord, m.chords.length ? m.chordLen : 4);
  }

  function playMelody(inst) {
    if (music !== inst) return;
    const m = MOODS[mood];
    if (running() && m.melody.length) {
      const choices = m.melody.filter(n => n !== inst.lastNote);
      const note = choices[Math.floor(Math.random() * choices.length)];
      inst.lastNote = note;
      const t = ctx.currentTime + 0.05;
      pling(inst, t, note, 0.02);
      // sometimes a second, softer note answers
      if (Math.random() < 0.3) {
        const step = m.melody[Math.floor(Math.random() * m.melody.length)];
        pling(inst, t + rand(0.5, 0.9), step, 0.012);
      }
    }
    later(inst, playMelody, rand(m.every[0], m.every[1]));
  }

  function pling(inst, t, note, peak) {
    const osc = ctx.createOscillator();
    osc.frequency.value = mtof(note);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peak, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
    osc.connect(env);
    env.connect(inst.melody);
    osc.start(t);
    osc.stop(t + 3.7);
    osc.onended = () => env.disconnect();
  }

  // climax only: a faint, slow heartbeat
  function playPulse(inst) {
    if (music !== inst) return;
    if (running() && MOODS[mood].pulse) {
      const t = ctx.currentTime + 0.05;
      thump(inst, t, 0.09);
      thump(inst, t + 0.3, 0.055);
    }
    later(inst, playPulse, 1.45);
  }

  function thump(inst, t, peak) {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(78, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.25);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    osc.connect(env);
    env.connect(inst.level);
    osc.start(t);
    osc.stop(t + 0.45);
    osc.onended = () => env.disconnect();
  }

  function setMood(name) {
    if (name === mood || !MOODS[name]) return;
    mood = name;
    setLight(lightFor());
    const inst = music;
    if (!inst || !ctx) return;
    const m = MOODS[name];
    glide(inst.level.gain, m.level, name === 'end' ? 2.5 : 1.5);
    glide(inst.filter.frequency, m.cutoff, 2);
    glide(inst.hum.gain, m.hum, 2);
    inst.drone.forEach(({ osc, voice }) => glide(osc.frequency, mtof(m.drone[voice]), 1.8));
  }

  function setLight(color) {
    const next = LIGHT_FX[color] ? color : 'green';
    if (next === light) return;
    const rising = LIGHT_ORDER[next] > LIGHT_ORDER[light];
    light = next;
    if (!musicFx || !ctx) return;
    const l = LIGHT_FX[next];
    const tc = rising ? 0.045 : 0.14;
    glide(musicFx.dry.gain, l.dry, tc);
    glide(musicFx.drive.gain, l.drive, tc);
    glide(musicFx.tone.frequency, l.tone, tc);
    glide(musicFx.tone.Q, l.q, tc);
    glide(musicFx.wet.gain, l.wet, tc);
    glide(musicFx.flutterDepth.gain, l.flutter, tc);
  }

  function lightFor() {
    const body = document.body;
    if (mood === 'end' || mood === 'cli' ||
        body.classList.contains('cli-session') || body.classList.contains('isolated')) {
      return 'green';
    }
    const el = document.getElementById('team-window');
    if (!el || el.hidden) return 'green';
    const color = el.dataset.light;
    return LIGHT_FX[color] ? color : 'green';
  }

  // The mood follows the page: body classes and the closing screen
  function moodFor() {
    const body = document.body;
    if (body.querySelector(':scope > .closing-screen')) return 'end';
    const term = document.getElementById('terminal');
    if (term && term.classList.contains('cli') && !term.hidden) return 'cli';
    if (body.classList.contains('term-open') || body.classList.contains('relay')) return 'climax';
    if (body.classList.contains('screen-dark') || body.classList.contains('blackout')) return 'end';
    if (body.classList.contains('intervening')) return 'climax';
    if (body.classList.contains('finale')) return 'tense';
    return 'calm';
  }

  new MutationObserver(() => setMood(moodFor()))
    .observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true });
  const termEl = document.getElementById('terminal');
  if (termEl) {
    new MutationObserver(() => setMood(moodFor()))
      .observe(termEl, { attributes: true, attributeFilter: ['class', 'hidden'] });
  }
  const teamEl = document.getElementById('team-window');
  if (teamEl) {
    light = lightFor();
    new MutationObserver(() => setLight(lightFor()))
      .observe(teamEl, { attributes: true, attributeFilter: ['data-light', 'hidden'] });
  }

  // ---- effects ------------------------------------------------------------

  // Effects play only once audio is allowed, and the same one at most every
  // 70 ms, so a burst of messages never turns into noise
  function fxReady(name) {
    if (!prefs.effects || !running()) return false;
    const t = ctx.currentTime;
    if (lastFx[name] !== undefined && t - lastFx[name] < 0.07) return false;
    lastFx[name] = t;
    return true;
  }

  // One soft voice: partials as [ratio, level]
  function tone(t, freq, { type = 'sine', gain = 0.05, attack = 0.006, decay = 0.2,
                           partials = [[1, 1]], glideTo = null, glideTime = null, verb = 0.15 } = {}) {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    env.connect(fx.dry);
    const send = verb ? gainNode(verb, fx.wet) : null;
    if (send) env.connect(send);
    const end = t + attack + decay + 0.05;
    const glideEnd = t + (glideTime !== null ? glideTime : attack + 0.08);
    partials.forEach(([ratio, level]) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq * ratio, t);
      if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo * ratio, glideEnd);
      const voice = gainNode(level, env);
      osc.connect(voice);
      osc.start(t);
      osc.stop(end);
      osc.onended = () => voice.disconnect();
    });
    setTimeout(() => {
      env.disconnect();
      if (send) send.disconnect();
    }, (end - ctx.currentTime + 0.2) * 1000);
  }

  function noiseBurst(t, { freq = 2500, q = 2, gain = 0.04, decay = 0.03 } = {}) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    source.connect(filter);
    filter.connect(env);
    env.connect(fx.dry);
    source.start(t, rand(0, 3));
    source.stop(t + decay + 0.05);
    source.onended = () => env.disconnect();
  }

  // Each user keeps the same pitch, from D minor pentatonic
  function pitchOf(sender) {
    const notes = [74, 77, 79, 81, 84];
    let hash = 0;
    for (const ch of String(sender)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return mtof(notes[hash % notes.length]);
  }

  const Sound = {
    // A chat message appears (live, not when shown all at once)
    message(sender) {
      if (sender === 'agent') {
        Sound.sent();
        return;
      }
      if (!fxReady('message')) return;
      const t = ctx.currentTime + 0.01;
      if (sender === 'z') {
        // warm and round: the one asking for help
        tone(t, mtof(69), { type: 'triangle', gain: 0.05, decay: 0.32, partials: [[1, 1], [1.5, 0.25]], verb: 0.3 });
      } else if (sender === 'i') {
        // glassy and cold
        tone(t, mtof(88), { gain: 0.03, decay: 0.55, partials: [[1, 1], [2.76, 0.18]], verb: 0.5 });
      } else if (sender === 'admin') {
        // someone leaves: two low steps down
        tone(t, mtof(67), { gain: 0.035, decay: 0.16, verb: 0.2 });
        tone(t + 0.13, mtof(62), { gain: 0.03, decay: 0.24, verb: 0.2 });
      } else {
        // a light pop, one pitch per user
        tone(t, pitchOf(sender), { gain: 0.045, decay: 0.14, partials: [[1, 1], [2, 0.12]], verb: 0.12 });
      }
    },

    // The player sends a line in the finale
    sent() {
      if (!fxReady('sent')) return;
      const t = ctx.currentTime + 0.01;
      noiseBurst(t, { freq: 1800, q: 0.8, gain: 0.025, decay: 0.09 });
      tone(t, 520, { gain: 0.04, decay: 0.14, glideTo: 780, verb: 0.15 });
    },

    // A line in i's bare CLI session (i and the agent): low and muted,
    // like a key pressed far down in the dark. A fifth apart, in the drone
    cli(sender) {
      if (!fxReady('cli')) return;
      const t = ctx.currentTime + 0.01;
      const note = sender === 'agent' ? 45 : 50;
      const freq = mtof(note);
      noiseBurst(t, { freq: 240, q: 1.2, gain: 0.018, decay: 0.035 });
      tone(t, freq, { gain: 0.07, attack: 0.012, decay: 0.75, glideTo: freq * 0.985, glideTime: 0.5,
                      partials: [[1, 1], [2, 0.16], [3, 0.04]], verb: 0.35 });
    },

    // A line in the secure team channel: a dry terminal tick
    team(sender) {
      if (!fxReady('team')) return;
      const t = ctx.currentTime + 0.01;
      const own = sender === 'agent';
      noiseBurst(t, { freq: own ? 1800 : 3200, gain: own ? 0.06 : 0.08, decay: 0.025 });
      tone(t + 0.012, own ? 1046 : 1568, { type: 'square', gain: 0.02, decay: 0.05, verb: 0 });
    },

    // A piece of evidence goes to the dossier
    evidence() {
      if (!fxReady('evidence')) return;
      const t = ctx.currentTime + 0.18; // after the message's own sound
      const bell = [[1, 1], [2, 0.2], [3.01, 0.06]];
      tone(t, mtof(81), { gain: 0.028, decay: 0.7, partials: bell, verb: 0.45 });
      tone(t + 0.09, mtof(86), { gain: 0.024, decay: 0.9, partials: bell, verb: 0.45 });
    },

    // A new chat appears in the sidebar
    unlock() {
      if (!fxReady('unlock')) return;
      const t = ctx.currentTime + 0.01;
      tone(t, mtof(74), { gain: 0.035, attack: 0.01, decay: 1.3,
                          partials: [[1, 1], [2, 0.25], [3, 0.08]], verb: 0.4 });
    },

    // An old TV switching off: a high whine that collapses, and a thump
    tvOff() {
      if (!fxReady('tv')) return;
      const t = ctx.currentTime + 0.01;
      tone(t, 7800, { gain: 0.012, attack: 0.02, decay: 0.7, glideTo: 2400, glideTime: 0.65, verb: 0.1 });
      noiseBurst(t + 0.35, { freq: 900, q: 0.6, gain: 0.05, decay: 0.22 });
      tone(t + 0.38, 62, { gain: 0.09, attack: 0.008, decay: 0.45, verb: 0.2 });
    },

    // The singularity: an accretion disk, a machine that pulls. For
    // `seconds` it feeds: rings of noise orbit the listener faster and
    // faster, a low engine grinds up underneath and the words fall in, each
    // a small voice dragged down in pitch as it goes. Then it folds (the
    // whole disk dives into it and is cut off) and implodes: a deep blow and
    // a shock front. Timed with mapa.js (singularity): the fold takes
    // IMPLODE * 0.3 = 0.36 s after the feeding, then the flash.
    collapse(seconds = 3) {
      if (!fxReady('collapse')) return;
      const F = Math.max(0.5, seconds);
      const t = ctx.currentTime + 0.02;
      const end = t + F;
      const fold = end + 0.36;
      const stop = fold + 0.1;
      const nodes = [];
      const keep = node => { nodes.push(node); return node; };

      // everything but the blast goes through here, and is sucked shut
      const body = keep(gainNode(1, fx.dry, keep(gainNode(0.4, fx.wet))));
      body.gain.setValueAtTime(1, end);
      body.gain.exponentialRampToValueAtTime(0.0001, fold);

      // an orbit: an LFO that goes round faster and faster
      const orbit = (from, to) => {
        const lfo = keep(ctx.createOscillator());
        lfo.frequency.setValueAtTime(from, t);
        lfo.frequency.exponentialRampToValueAtTime(to, end);
        lfo.frequency.exponentialRampToValueAtTime(to * 4, fold);
        lfo.start(t);
        lfo.stop(stop);
        return lfo;
      };
      const panner = target => {
        if (!ctx.createStereoPanner) return target;
        const node = ctx.createStereoPanner();
        node.connect(target);
        return node;
      };

      // the disk: two rings of noise through a resonant band, swinging
      // round the head, louder and brighter on the near side
      [
        { spin: [0.3, 3.2], band: [480, 150], q: 3, gain: 0.07, width: 0.9 },
        { spin: [0.6, 7.5], band: [1400, 380], q: 5, gain: 0.05, width: 0.65 },
      ].forEach(ring => {
        const lfo = orbit(ring.spin[0], ring.spin[1]);
        const src = keep(ctx.createBufferSource());
        src.buffer = noise;
        src.loop = true;
        const band = keep(ctx.createBiquadFilter());
        band.type = 'bandpass';
        band.Q.value = ring.q;
        band.frequency.setValueAtTime(ring.band[0], t);
        band.frequency.exponentialRampToValueAtTime(ring.band[1], end);
        band.frequency.exponentialRampToValueAtTime(ring.band[1] * 0.5, fold);
        lfo.connect(keep(gainNode(ring.band[1] * 0.3, band.frequency)));
        const env = keep(ctx.createGain());
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(ring.gain, end);
        const near = keep(gainNode(1));
        lfo.connect(keep(gainNode(0.45, near.gain)));
        const pan = keep(panner(body));
        if (pan.pan) lfo.connect(keep(gainNode(ring.width, pan.pan)));
        src.connect(band);
        band.connect(env);
        env.connect(near);
        near.connect(pan);
        src.start(t, rand(0, 3));
        src.stop(stop);
      });

      // the engine: a low saw cluster, grinding with the inner orbit, its
      // filter opening as it spins up and its pitch dragged down
      const grindRate = orbit(0.9, 12);
      const engineFilter = keep(ctx.createBiquadFilter());
      engineFilter.type = 'lowpass';
      engineFilter.Q.value = 7;
      engineFilter.frequency.setValueAtTime(90, t);
      engineFilter.frequency.exponentialRampToValueAtTime(620, end);
      engineFilter.frequency.exponentialRampToValueAtTime(70, fold);
      const grind = keep(gainNode(1));
      grindRate.connect(keep(gainNode(0.5, grind.gain)));
      const engine = keep(ctx.createGain());
      engine.gain.setValueAtTime(0, t);
      engine.gain.linearRampToValueAtTime(0.035, end);
      engineFilter.connect(grind);
      grind.connect(engine);
      engine.connect(body);
      [[26, -9], [26, 9], [27, 0], [33, -4], [38, 5]].forEach(([note, detune]) => {
        const osc = keep(ctx.createOscillator());
        osc.type = 'sawtooth';
        osc.detune.value = detune;
        osc.frequency.setValueAtTime(mtof(note), t);
        osc.frequency.exponentialRampToValueAtTime(mtof(note - 4), end);
        osc.frequency.exponentialRampToValueAtTime(mtof(note - 28), fold);
        osc.connect(engineFilter);
        osc.start(t);
        osc.stop(stop);
      });

      // gravity: a sub that swells and sinks
      const sub = keep(ctx.createOscillator());
      sub.frequency.setValueAtTime(36, t);
      sub.frequency.exponentialRampToValueAtTime(27, end);
      const subGain = keep(ctx.createGain());
      subGain.gain.setValueAtTime(0, t);
      subGain.gain.linearRampToValueAtTime(0.09, end);
      sub.connect(subGain);
      subGain.connect(body);
      sub.start(t);
      sub.stop(stop);

      // the words falling in: syllables (a buzz through two vowel formants)
      // and whispers (noise through them), thrown in from the sides and
      // dragged down. More, shorter and steeper as the pull grows
      const VOWELS = [[800, 1200], [400, 2000], [450, 800], [300, 2300], [350, 750]];
      const count = Math.round(12 + F * 10);
      for (let k = 0; k < count; k++) {
        const p = Math.pow(Math.random(), 0.65);
        const at = t + 0.1 + p * (F - 0.25);
        const len = rand(0.16, 0.34) * (1 - p * 0.45);
        const drop = rand(0.25, 0.5) * (1 - p * 0.5);
        const whisper = Math.random() < 0.4;
        const peak = (whisper ? 0.05 : 0.012) * (0.55 + p * 0.6);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, at);
        env.gain.exponentialRampToValueAtTime(peak, at + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, at + len);
        const pan = panner(body);
        if (pan.pan) {
          pan.pan.setValueAtTime(rand(0.5, 1) * (Math.random() < 0.5 ? -1 : 1), at);
          pan.pan.linearRampToValueAtTime(0, at + len);
        }
        env.connect(pan);
        const parts = pan === body ? [env] : [env, pan];
        const bands = [];
        VOWELS[Math.floor(Math.random() * VOWELS.length)].forEach((formant, i) => {
          const band = ctx.createBiquadFilter();
          band.type = 'bandpass';
          band.Q.value = whisper ? 6 : 9;
          band.frequency.setValueAtTime(formant, at);
          band.frequency.exponentialRampToValueAtTime(formant * drop, at + len);
          const out = i ? gainNode(0.6, env) : env;
          if (i) parts.push(out);
          band.connect(out);
          bands.push(band);
        });
        let src;
        if (whisper) {
          src = ctx.createBufferSource();
          src.buffer = noise;
          src.start(at, rand(0, 3));
        } else {
          src = ctx.createOscillator();
          src.type = 'sawtooth';
          const pitch = rand(110, 240);
          src.frequency.setValueAtTime(pitch, at);
          src.frequency.exponentialRampToValueAtTime(pitch * drop, at + len);
          src.start(at);
        }
        src.stop(at + len + 0.05);
        bands.forEach(band => src.connect(band));
        src.onended = () => parts.concat(bands).forEach(node => node.disconnect());
        nodes.push(src);
      }

      // the implosion: a breath of nothing, then a deep blow and the shock
      const blast = fold + 0.07;
      tone(blast, 72, { gain: 0.17, attack: 0.005, decay: 2.8, glideTo: 24, glideTime: 1.4,
                        partials: [[1, 1], [1.5, 0.3], [2, 0.18]], verb: 0.7 });
      noiseBurst(blast, { freq: 1100, q: 0.4, gain: 0.07, decay: 0.7 });
      noiseBurst(blast + 0.04, { freq: 180, q: 0.5, gain: 0.08, decay: 1.8 });

      const cleanupTimer = setTimeout(() => {
        nodes.forEach(node => {
          try { node.disconnect(); } catch (e) { /* already gone */ }
        });
        if (collapseCleanup === stopNow) collapseCleanup = null;
      }, (stop - ctx.currentTime + 0.5) * 1000);
      const stopNow = () => {
        clearTimeout(cleanupTimer);
        nodes.forEach(node => {
          try { if (node.stop) node.stop(); } catch (e) { /* already stopped */ }
          try { node.disconnect(); } catch (e) { /* already gone */ }
        });
      };
      collapseCleanup = stopNow;
    },

    stopCollapse() {
      if (collapseCleanup) {
        const fn = collapseCleanup;
        collapseCleanup = null;
        fn();
      }
    },

    // ...and switching back on: static, then the whine
    tvOn() {
      if (!fxReady('tv')) return;
      const t = ctx.currentTime + 0.01;
      noiseBurst(t, { freq: 2400, q: 0.5, gain: 0.05, decay: 0.3 });
      tone(t + 0.05, 2400, { gain: 0.01, attack: 0.05, decay: 0.6, glideTo: 7800, glideTime: 0.55, verb: 0.1 });
    },

    // Wrong password, encrypted archive
    denied() {
      if (!fxReady('denied')) return;
      const t = ctx.currentTime + 0.01;
      tone(t, 147, { type: 'triangle', gain: 0.06, decay: 0.09, verb: 0.05 });
      tone(t + 0.12, 139, { type: 'triangle', gain: 0.05, decay: 0.12, verb: 0.05 });
    },
  };

  window.Sound = Sound;

  // ---- controls -----------------------------------------------------------

  const controls = document.getElementById('sound-controls');
  const buttons = controls ? {
    music: controls.querySelector('[data-sound="music"]'),
    effects: controls.querySelector('[data-sound="effects"]'),
  } : {};
  const volumeWrap = document.getElementById('sound-volume-wrap');
  const volumeSlider = document.getElementById('sound-volume');
  const volumeValue = document.getElementById('sound-volume-value');

  function renderVolume() {
    if (!volumeSlider) return;
    const pct = Math.round(prefs.volume * 100);
    volumeSlider.value = String(pct);
    volumeSlider.style.setProperty('--vol', `${pct}%`);
    volumeSlider.setAttribute('aria-valuetext', `${pct}%`);
    if (volumeValue) volumeValue.textContent = `${pct}%`;
    if (volumeWrap) volumeWrap.classList.toggle('is-muted', pct === 0);
  }

  function renderControls() {
    for (const [key, button] of Object.entries(buttons)) {
      if (button) button.setAttribute('aria-pressed', String(prefs[key]));
    }
    renderVolume();
  }

  function setVolume(percent) {
    const clamped = Math.min(100, Math.max(0, Number(percent) || 0));
    prefs.volume = clamped / 100;
    savePrefs();
    renderVolume();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (master && ctx) glide(master.gain, masterGain(prefs.volume), 0.03);
  }

  function toggle(key) {
    prefs[key] = !prefs[key];
    savePrefs();
    renderControls();
    if (!ensureContext()) return;
    if (key === 'effects') {
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      glide(fx.bus.gain, prefs.effects ? LEVELS.effects : 0, 0.05);
      return;
    }
    if (prefs.music) {
      const start = () => startMusic();
      if (ctx.state === 'running') start();
      else ctx.resume().then(start, () => {});
    } else {
      stopMusic();
    }
  }

  Object.keys(buttons).forEach(key => {
    if (buttons[key]) buttons[key].addEventListener('click', () => toggle(key));
  });
  if (volumeSlider) {
    volumeSlider.addEventListener('input', () => setVolume(volumeSlider.value));
  }

  renderControls();
})();
