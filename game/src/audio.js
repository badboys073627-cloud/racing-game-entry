// Synthesised sound: every sound is built with WebAudio oscillators and
// filtered noise. No audio files, no network.
export function createAudio() {
  const state = {
    ctx: null, master: null, engineOsc: null, engineGain: null,
    noiseBuf: null, skidSrc: null, skidGain: null, muted: false,
  };

  function ensure() {
    if (state.ctx) return state.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    state.ctx = ctx;
    state.master = ctx.createGain();
    state.master.gain.value = 0.5;
    state.master.connect(ctx.destination);
    // Engine: two detuned saws through a low-pass, pitch follows speed.
    state.engineOsc = ctx.createOscillator();
    state.engineOsc.type = 'sawtooth';
    state.engineOsc.frequency.value = 55;
    const engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 28;
    state.engineGain = ctx.createGain();
    state.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    state.engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(state.engineGain);
    state.engineGain.connect(state.master);
    state.engineOsc.start();
    engineOsc2.start();
    state.engineOsc2 = engineOsc2;
    // Skid: looped white noise through a band-pass.
    const len = ctx.sampleRate;
    state.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = state.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    state.skidSrc = ctx.createBufferSource();
    state.skidSrc.buffer = state.noiseBuf;
    state.skidSrc.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 1.2;
    state.skidGain = ctx.createGain();
    state.skidGain.gain.value = 0;
    state.skidSrc.connect(bp); bp.connect(state.skidGain); state.skidGain.connect(state.master);
    state.skidSrc.start();
    return ctx;
  }

  function beep(freq, dur, when = 0, type = 'sine', vol = 0.35) {
    const ctx = ensure();
    if (!ctx || state.muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(state.master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  return {
    // Call from any user gesture; browsers block audio before one.
    unlock() { const ctx = ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    get muted() { return state.muted; },
    toggleMute() {
      state.muted = !state.muted;
      if (state.master) state.master.gain.value = state.muted ? 0 : 0.5;
      return state.muted;
    },
    engine(speedNorm, racing) {
      const ctx = state.ctx;
      if (!ctx || state.muted) return;
      const target = racing ? 0.05 + speedNorm * 0.075 : 0;
      state.engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      const f = 52 + speedNorm * 165;
      state.engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.06);
      state.engineOsc2.frequency.setTargetAtTime(f * 0.5, ctx.currentTime, 0.06);
    },
    skid(amount) {
      const ctx = state.ctx;
      if (!ctx) return;
      state.skidGain.gain.setTargetAtTime(state.muted ? 0 : Math.min(0.14, amount * 0.14), ctx.currentTime, 0.05);
    },
    countdown(final) { beep(final ? 1320 : 880, final ? 0.5 : 0.16, 0, 'sine', 0.4); },
    lap() { beep(1046, 0.12); beep(1318, 0.2, 0.11); },
    finish() { [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.28, i * 0.13, 'triangle', 0.4)); },
    bump() { beep(140, 0.12, 0, 'square', 0.25); },
    click() { beep(660, 0.06, 0, 'sine', 0.2); },
  };
}
