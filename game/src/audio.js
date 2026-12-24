// Lantern Vale — procedural WebAudio: footsteps, hooves, oar splashes,
// dialogue blips, beacon chimes and a soft dusk ambience. No audio files.

export function createAudio() {
  let ctx = null, master = null, muted = false, ambientTimer = 0;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }
  function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  function noise(dur, vol, filterFreq, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = filterFreq;
    const gain = ctx.createGain(); gain.gain.value = vol;
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t0);
  }
  return {
    unlock: ensure,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    step() { noise(0.07, 0.05, 700); },
    hoof() { noise(0.06, 0.11, 480); tone(96, 0.09, 'sine', 0.1, 64); },
    splash() { noise(0.28, 0.1, 1400); },
    blip() { tone(660, 0.09, 'triangle', 0.12, 880); },
    shard() { tone(1180, 0.16, 'sine', 0.16); tone(1760, 0.22, 'sine', 0.12, null, 0.07); },
    mount() { tone(392, 0.14, 'triangle', 0.14); tone(587, 0.18, 'triangle', 0.14, null, 0.1); },
    beacon() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.16, null, i * 0.13));
      noise(0.7, 0.08, 900);
    },
    quest() { [440, 587, 880].forEach((f, i) => tone(f, 0.34, 'triangle', 0.15, null, i * 0.11)); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.6, 'triangle', 0.17, null, i * 0.16)); },
    // Birds settling and far water, on a slow timer from the main loop.
    ambient(dt) {
      ambientTimer -= dt;
      if (ambientTimer > 0 || !ctx) return;
      ambientTimer = 3.5 + Math.random() * 4;
      if (Math.random() < 0.65) {
        const base = 1900 + Math.random() * 900;
        tone(base, 0.13, 'sine', 0.035, base * 1.25);
        tone(base * 1.1, 0.11, 'sine', 0.03, base * 0.9, 0.16);
      } else {
        noise(1.4, 0.022, 900);
      }
    },
  };
}
