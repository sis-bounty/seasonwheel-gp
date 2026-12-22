// Synthesized sound: engine hum, countdown beeps, pickups, boosts, splashes,
// fanfare. No audio files, no network. Starts on the first user gesture.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 700;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch { return false; }
  }
  function tone(freq, dur, type = 'sine', vol = 0.16, slide = 0, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.12, freq = 900) {
    if (!ctx || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(ctx.destination); src.start();
  }
  return {
    ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    engine(speedFrac, racing) {
      if (!ctx || muted || !engineGain) return;
      engineOsc.frequency.value = 70 + speedFrac * 190;
      engineGain.gain.value = racing ? 0.028 + speedFrac * 0.03 : 0;
    },
    beep(final) { tone(final ? 880 : 440, final ? 0.42 : 0.16, 'square', 0.12); },
    coin() { tone(1320, 0.09, 'sine', 0.12); tone(1760, 0.14, 'sine', 0.1, 0, 0.06); },
    item() { tone(660, 0.1, 'triangle', 0.14); tone(990, 0.12, 'triangle', 0.14, 0, 0.09); },
    boost() { noise(0.45, 0.16, 1400); tone(300, 0.4, 'sawtooth', 0.06, 500); },
    splash() { noise(0.3, 0.14, 600); },
    thud() { tone(90, 0.22, 'sine', 0.22, -40); noise(0.15, 0.1, 300); },
    hop() { tone(400, 0.25, 'sine', 0.12, 500); },
    season() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'triangle', 0.13, 0, i * 0.1)); },
    fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, 0, i * 0.14)); },
  };
}
