// Procedural sound for Emberfall Vale: every effect is synthesised with
// WebAudio oscillators and filtered noise — no audio files, no network.
// The game starts muted until the first user gesture (browser policy).

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let windNodes = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, delay = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  return {
    /** Call from any user gesture so the browser unlocks audio. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    chop() { noise(0.09, 0.5, 900); tone(180, 0.08, 'triangle', 0.25, 90); },
    thud() { tone(90, 0.15, 'sine', 0.4, 50); },
    pickup() { tone(660, 0.09, 'sine', 0.25, 990); },
    eat() { tone(300, 0.12, 'sine', 0.3, 420); tone(420, 0.1, 'sine', 0.2, 560, 0.1); },
    hurt() { tone(220, 0.2, 'sawtooth', 0.25, 110); noise(0.15, 0.3, 500); },
    craft() { tone(523, 0.12, 'triangle', 0.25); tone(659, 0.12, 'triangle', 0.25, undefined, 0.09); tone(784, 0.18, 'triangle', 0.25, undefined, 0.18); },
    place() { noise(0.12, 0.4, 700); tone(140, 0.12, 'triangle', 0.3, 90); },
    fire() { noise(0.5, 0.2, 1200); tone(180, 0.3, 'sine', 0.15, 320); },
    howl() { tone(520, 0.9, 'sawtooth', 0.08, 780); tone(780, 0.7, 'sawtooth', 0.05, 1040, 0.15); },
    dusk() { tone(196, 0.5, 'triangle', 0.2, 147); tone(147, 0.7, 'triangle', 0.2, 98, 0.3); },
    dawn() { tone(262, 0.3, 'triangle', 0.2); tone(330, 0.3, 'triangle', 0.2, undefined, 0.2); tone(392, 0.5, 'triangle', 0.22, undefined, 0.4); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.25, undefined, i * 0.16)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.22, undefined, i * 0.2)); },
    click() { tone(800, 0.05, 'square', 0.12); },
    denied() { tone(160, 0.15, 'square', 0.15, 120); },
    /** Looping wind ambience; rain adds a patter layer. */
    startWind() {
      if (!ensure() || windNodes) return;
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + (Math.random() * 2 - 1) * 0.02) * 0.98;
        data[i] = last * 3;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 400;
      const g = ctx.createGain();
      g.gain.value = muted ? 0 : 0.06;
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start();
      windNodes = { src, g };
    },
    setRain(raining) {
      if (windNodes) windNodes.g.gain.value = muted ? 0 : (raining ? 0.12 : 0.06);
    },
  };
}
