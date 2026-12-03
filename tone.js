// Reference tone generator: one sine oscillator -> fade gain -> volume gain -> speakers.
// The oscillator is created once and never restarted; "stop" only fades the gain to zero.
// That makes overlapping tones impossible and keeps every start/stop/switch click-free.
// No DOM access. Create and call play() from a user gesture (required by iOS Safari).

const FADE_IN_S = 0.015;     // time constants for setTargetAtTime (~5x = settled)
const FADE_OUT_S = 0.02;
const FADE_OUT_FAST_S = 0.008;
const GLIDE_S = 0.008;       // frequency change when switching strings
const VOLUME_S = 0.02;       // smooths slider movement (no zipper noise)

export function createToneGenerator(initialVolume = 0.3) {
  let ctx = null, osc = null, fade = null, master = null;
  let volume = initialVolume;
  let playing = false;
  let freq = 0;

  // Slider value 0..1 -> gain. Squared: a gentler, more natural loudness curve.
  const gainFor = (v) => v * v;

  function ensure() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window["webkitAudioContext"];
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = gainFor(volume);
    fade = ctx.createGain();
    fade.gain.value = 0;
    osc = ctx.createOscillator();
    osc.type = "sine";
    osc.connect(fade).connect(master).connect(ctx.destination);
    osc.start();
  }

  return {
    get isPlaying() { return playing; },
    get frequency() { return freq; },

    // Start the tone, or switch to another frequency if one is already playing.
    play(f) {
      ensure();
      if (ctx.state !== "running") ctx.resume().catch(() => {});
      const t = ctx.currentTime;
      if (!playing) osc.frequency.setValueAtTime(f, t);
      else osc.frequency.setTargetAtTime(f, t, GLIDE_S);
      fade.gain.cancelScheduledValues(t);
      fade.gain.setTargetAtTime(1, t, FADE_IN_S);
      freq = f;
      playing = true;
    },

    // Retune a playing tone (A4 reference changed).
    setFrequency(f) {
      freq = f;
      if (playing) osc.frequency.setTargetAtTime(f, ctx.currentTime, GLIDE_S);
    },

    stop(fast = false) {
      if (!ctx) return;
      const t = ctx.currentTime;
      fade.gain.cancelScheduledValues(t);
      fade.gain.setTargetAtTime(0, t, fast ? FADE_OUT_FAST_S : FADE_OUT_S);
      playing = false;
    },

    setVolume(v) {
      volume = v;
      if (ctx) master.gain.setTargetAtTime(gainFor(v), ctx.currentTime, VOLUME_S);
    },

    // Fade out, then release the audio context.
    dispose() {
      if (!ctx) return;
      const c = ctx, o = osc;
      this.stop(true);
      ctx = osc = fade = master = null;
      playing = false;
      setTimeout(() => { try { o.stop(); } catch (e) { /* already stopped */ } c.close().catch(() => {}); }, 120);
    },
  };
}
