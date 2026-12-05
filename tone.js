// Reference tone generator: one harmonic-rich oscillator -> fade gain -> volume gain -> speakers.
// The waveform is the exact fundamental plus harmonics 2-6 (integer multiples), so small phone
// speakers can reproduce the upper partials of low strings. The fundamental stays at the target Hz.
// The oscillator is created once and never restarted; "stop" only fades the gain to zero.
// That makes overlapping tones impossible and keeps every start/stop/switch click-free.
// No DOM access. Create and call play() from a user gesture (required by iOS Safari).

const FADE_IN_S = 0.015;     // time constants for setTargetAtTime (~5x = settled)
const FADE_OUT_S = 0.02;
const FADE_OUT_FAST_S = 0.008;
const GLIDE_S = 0.008;       // frequency change when switching strings
const VOLUME_S = 0.02;       // smooths slider movement (no zipper noise)
const DISPOSE_FADE_S = 0.006; // linear ramp that reaches exactly 0 before the context is closed

// Sine-phase partial amplitudes: index 0 = DC (0), 1 = fundamental, 2..6 = harmonics.
const WAVE_REAL = new Float32Array([0, 0, 0, 0, 0, 0, 0]);
const WAVE_IMAG = new Float32Array([0, 1.0, 0.5, 0.35, 0.25, 0.15, 0.10]);

const GAIN_EXPONENT = 0.9595; // ln(0.315) / ln(0.3): 30% slider -> gain 0.315

export function createToneGenerator(initialVolume = 0.3) {
  let ctx = null, osc = null, fade = null, master = null;
  let volume = initialVolume;
  let playing = false;
  let freq = 0;
  let comp = 1;                // per-string compensation, linear factor (1 = none)

  // Slider value 0..1 -> gain. Power curve, clamped: 0 -> 0, 1 -> 1, monotonic; 0.3 -> ~0.315.
  const gainFor = (v) => Math.pow(Math.min(1, Math.max(0, v)), GAIN_EXPONENT);
  // Volume gain with string compensation, capped at 1 so the output can never clip.
  const masterGain = () => Math.min(1, gainFor(volume) * comp);

  function ensure() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window["webkitAudioContext"];
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = masterGain();
    fade = ctx.createGain();
    fade.gain.value = 0;
    osc = ctx.createOscillator();
    osc.setPeriodicWave(ctx.createPeriodicWave(WAVE_REAL, WAVE_IMAG)); // normalized by default
    osc.connect(fade).connect(master).connect(ctx.destination);
    osc.start();
  }

  return {
    get isPlaying() { return playing; },
    get frequency() { return freq; },

    // Start the tone, or switch to another frequency if one is already playing.
    // compDb: optional level compensation for this string in dB (smoothed like the volume).
    play(f, compDb = 0) {
      comp = Math.pow(10, compDb / 20);
      ensure();
      if (ctx.state !== "running") ctx.resume().catch(() => {});
      const t = ctx.currentTime;
      master.gain.setTargetAtTime(masterGain(), t, VOLUME_S);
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
      if (ctx) master.gain.setTargetAtTime(masterGain(), ctx.currentTime, VOLUME_S);
    },

    // Fade out, then release the audio context.
    dispose() {
      if (!ctx) return;
      const c = ctx, o = osc;
      const t = ctx.currentTime, g = fade.gain.value;   // read the current gain before cancelling
      fade.gain.cancelScheduledValues(t);
      fade.gain.setValueAtTime(g, t);                    // anchor: no jump when interrupting a fade
      fade.gain.linearRampToValueAtTime(0, t + DISPOSE_FADE_S);
      ctx = osc = fade = master = null;
      playing = false;
      comp = 1;
      setTimeout(() => { try { o.stop(); } catch (e) { /* already stopped */ } c.close().catch(() => {}); }, 40);
    },
  };
}
