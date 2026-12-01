/* GaryHub focus timer (v2.4.5.0): background sounds made in the browser with the Web Audio API — no recordings to
   download. White, pink and brown noise; rain (soft noise with scattered drops); ocean waves (deep noise that swells
   and ebbs); a campfire (low rumble with crackles). Every change fades, so nothing ever starts or stops abruptly. */
(() => {
  'use strict';
  const KINDS = ['rain', 'waves', 'fire', 'white', 'pink', 'brown'];
  let ctx = null, master = null, current = null, volume = 0.5, buffers = {}, scheduler = 0;

  function context() {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return null;
      ctx = new Audio();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  // Six seconds of stereo noise of one colour, looped (the two channels differ, which makes it feel wide and calm).
  function noise(kind) {
    if (buffers[kind]) return buffers[kind];
    const length = ctx.sampleRate * 6, buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        if (kind === 'white') data[i] = white * 0.35;
        else if (kind === 'pink') {
          // Paul Kellet's refined pink filter.
          b0 = 0.99886 * b0 + white * 0.0555179; b1 = 0.99332 * b1 + white * 0.0750759; b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856; b4 = 0.55000 * b4 + white * 0.5329522; b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
          b6 = white * 0.115926;
        } else {
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 3.2;
        }
      }
      // Fade the loop's edges into each other so the seam is inaudible.
      const fade = Math.floor(ctx.sampleRate * 0.05);
      for (let i = 0; i < fade; i++) { const k = i / fade; data[length - fade + i] = data[length - fade + i] * (1 - k) + data[i] * k; }
    }
    buffers[kind] = buffer;
    return buffer;
  }
  function source(kind) {
    const node = ctx.createBufferSource();
    node.buffer = noise(kind); node.loop = true;
    node.loopStart = 0.05; node.loopEnd = node.buffer.duration - 0.001;
    return node;
  }
  const filter = (type, frequency, q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; return f; };
  const gain = value => { const g = ctx.createGain(); g.gain.value = value; return g; };

  // Each sound is a little graph ending in one gain node; stop() fades it out and tears it down.
  const BUILD = {
    white: out => { const s = source('white'), lp = filter('lowpass', 9000); s.connect(lp).connect(out); s.start(); return {nodes: [s]}; },
    pink: out => { const s = source('pink'); s.connect(out); s.start(); return {nodes: [s]}; },
    brown: out => { const s = source('brown'), lp = filter('lowpass', 900); s.connect(lp).connect(out); s.start(); return {nodes: [s]}; },
    rain: out => {
      const bed = source('pink'), hp = filter('highpass', 350), lp = filter('lowpass', 7000), bedGain = gain(0.85);
      bed.connect(hp).connect(lp).connect(bedGain).connect(out);
      // Drops: bright noise through a band filter, opened for a few milliseconds at random moments.
      const hiss = source('white'), band = filter('bandpass', 3200, 0.9), drops = gain(0);
      hiss.connect(band).connect(drops).connect(out);
      bed.start(); hiss.start();
      let next = ctx.currentTime + 0.1;
      const plan = () => {
        while (next < ctx.currentTime + 0.4) {
          const level = 0.05 + Math.random() * 0.22, length = 0.008 + Math.random() * 0.03;
          band.frequency.setValueAtTime(1800 + Math.random() * 4200, next);
          drops.gain.setValueAtTime(0.0001, next);
          drops.gain.exponentialRampToValueAtTime(level, next + 0.003);
          drops.gain.exponentialRampToValueAtTime(0.0001, next + length);
          next += 0.015 + Math.random() * 0.09;
        }
      };
      plan();
      return {nodes: [bed, hiss], tick: plan};
    },
    waves: out => {
      const water = source('brown'), lp = filter('lowpass', 700, 0.5), swell = gain(0.55);
      water.connect(lp).connect(swell).connect(out);
      const foam = source('pink'), foamLp = filter('lowpass', 2600, 0.4), foamGain = gain(0.0);
      foam.connect(foamLp).connect(foamGain).connect(out);
      water.start(); foam.start();
      // A wave every 8–12 s: the water swells and the filter opens, then both ebb away.
      let next = ctx.currentTime + 0.2;
      const plan = () => {
        while (next < ctx.currentTime + 14) {
          const length = 8 + Math.random() * 4, peak = 0.75 + Math.random() * 0.35, rise = length * 0.38;
          swell.gain.setTargetAtTime(peak, next, rise / 3);
          swell.gain.setTargetAtTime(0.35, next + rise, (length - rise) / 3);
          lp.frequency.setTargetAtTime(1400 + Math.random() * 500, next, rise / 3);
          lp.frequency.setTargetAtTime(520, next + rise, (length - rise) / 3);
          foamGain.gain.setTargetAtTime(0.16 + Math.random() * 0.1, next + rise * 0.8, 0.8);
          foamGain.gain.setTargetAtTime(0.0, next + rise * 1.25, 1.6);
          next += length;
        }
      };
      plan();
      return {nodes: [water, foam], tick: plan};
    },
    fire: out => {
      const rumble = source('brown'), lp = filter('lowpass', 420, 0.6), rumbleGain = gain(0.7);
      rumble.connect(lp).connect(rumbleGain).connect(out);
      const crackle = source('white'), hp = filter('highpass', 1400, 0.7), pops = gain(0);
      crackle.connect(hp).connect(pops).connect(out);
      rumble.start(); crackle.start();
      let next = ctx.currentTime + 0.1;
      const plan = () => {
        while (next < ctx.currentTime + 0.6) {
          // Mostly tiny ticks, now and then a louder pop, sometimes a short burst of them.
          const big = Math.random() < 0.08, level = big ? 0.35 + Math.random() * 0.3 : 0.03 + Math.random() * 0.12, length = big ? 0.02 : 0.004 + Math.random() * 0.01;
          hp.frequency.setValueAtTime(big ? 900 : 1600 + Math.random() * 2400, next);
          pops.gain.setValueAtTime(0.0001, next);
          pops.gain.exponentialRampToValueAtTime(level, next + 0.0015);
          pops.gain.exponentialRampToValueAtTime(0.0001, next + length);
          next += Math.random() < 0.15 ? 0.02 + Math.random() * 0.04 : 0.08 + Math.random() * 0.35;
        }
        rumbleGain.gain.setTargetAtTime(0.55 + Math.random() * 0.3, ctx.currentTime, 0.6);
      };
      plan();
      return {nodes: [rumble, crackle], tick: plan};
    }
  };
  const level = () => Math.pow(volume, 2) * 0.9;
  function start(kind) {
    if (!KINDS.includes(kind) || !context()) return false;
    if (current?.kind === kind) { master.gain.setTargetAtTime(level(), ctx.currentTime, 0.4); return true; }
    stopCurrent();
    const out = gain(0);
    out.connect(master);
    const graph = BUILD[kind](out);
    out.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(level(), ctx.currentTime, 0.5);
    current = {kind, out, ...graph};
    clearInterval(scheduler);
    if (graph.tick) scheduler = setInterval(() => current?.tick?.(), 200);
    return true;
  }
  function stopCurrent() {
    if (!current) return;
    const old = current;
    current = null;
    clearInterval(scheduler);
    old.out.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
    setTimeout(() => { for (const node of old.nodes) { try { node.stop(); } catch {} } try { old.out.disconnect(); } catch {} }, 3000);
  }
  function stop() { if (ctx) stopCurrent(); }
  function setVolume(value) {
    volume = Math.max(0, Math.min(1, Number(value) || 0));
    if (ctx && current) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.15);
  }
  // A soft two-note bell for the end of a period; quiet even at full volume.
  function chime(kind = 'focus') {
    if (!context()) return;
    const now = ctx.currentTime, notes = kind === 'focus' ? [659.25, 987.77] : [523.25, 783.99];
    notes.forEach((frequency, i) => {
      for (const [ratio, amount] of [[1, 1], [2.01, 0.25], [3.02, 0.08]]) {
        const osc = ctx.createOscillator(), g = ctx.createGain(), at = now + i * 0.42;
        osc.type = 'sine'; osc.frequency.value = frequency * ratio;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.12 * amount, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 2.8);
        osc.connect(g).connect(ctx.destination);
        osc.start(at); osc.stop(at + 3);
      }
    });
  }
  window.FocusSound = {KINDS, start, stop, setVolume, chime, get playing() { return current?.kind || null; }, get supported() { return !!(window.AudioContext || window.webkitAudioContext); }};
})();
