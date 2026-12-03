// Pure pitch mathematics for the guitar tuner.
// No DOM, no audio, no side effects at import. Every function returns null
// (or 0 for rms) on invalid input instead of throwing.

export const REFERENCE_PITCHES = [440, 432];
export const DEFAULT_A4 = 440;

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function isFiniteNumber(x) {
  return typeof x === "number" && Number.isFinite(x);
}

// True only for finite numbers greater than zero.
export function isValidFrequency(f) {
  return isFiniteNumber(f) && f > 0;
}

// Frequency of a (possibly fractional) MIDI note number. A4 = MIDI 69.
export function midiToFrequency(midi, a4 = DEFAULT_A4) {
  if (!isFiniteNumber(midi) || !isValidFrequency(a4)) return null;
  return a4 * Math.pow(2, (midi - 69) / 12);
}

// Fractional MIDI note number for a frequency.
export function frequencyToMidi(freq, a4 = DEFAULT_A4) {
  if (!isValidFrequency(freq) || !isValidFrequency(a4)) return null;
  return 69 + 12 * Math.log2(freq / a4);
}

// Note name and octave for a MIDI number (rounded to the nearest integer).
// C4 = MIDI 60, A4 = MIDI 69, C-1 = MIDI 0.
export function midiToNoteName(midi) {
  if (!isFiniteNumber(midi)) return null;
  const m = Math.round(midi);
  const name = NOTE_NAMES[((m % 12) + 12) % 12];
  const octave = Math.floor(m / 12) - 1;
  return { name, octave, label: name + octave };
}

// Signed deviation in cents. Positive = sharp, negative = flat.
export function centsBetween(freq, targetFreq) {
  if (!isValidFrequency(freq) || !isValidFrequency(targetFreq)) return null;
  return 1200 * Math.log2(freq / targetFreq);
}

// Nearest chromatic note for a detected frequency, with its target frequency
// and the signed deviation in cents. Returns null for invalid input,
// including the "no signal" result of 0 Hz.
export function frequencyToNote(freq, a4 = DEFAULT_A4) {
  const midiFloat = frequencyToMidi(freq, a4);
  if (midiFloat === null) return null;
  const midi = Math.round(midiFloat);
  const targetFreq = midiToFrequency(midi, a4);
  const { name, octave, label } = midiToNoteName(midi);
  return { midi, name, octave, label, targetFreq, cents: centsBetween(freq, targetFreq) };
}

// Root mean square of an array-like of samples. Non-numeric and non-finite
// samples are ignored. Returns 0 for missing or empty input.
export function rms(samples) {
  if (samples === null || typeof samples !== "object" || typeof samples.length !== "number") return 0;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (isFiniteNumber(s)) {
      sum += s * s;
      count++;
    }
  }
  return count === 0 ? 0 : Math.sqrt(sum / count);
}

// Median of an array-like of numbers. Non-finite entries are ignored.
// Returns null if no valid values remain. The input is not modified.
export function median(values) {
  if (values === null || typeof values !== "object" || typeof values.length !== "number") return null;
  const valid = [];
  for (let i = 0; i < values.length; i++) {
    if (isFiniteNumber(values[i])) valid.push(values[i]);
  }
  if (valid.length === 0) return null;
  valid.sort((a, b) => a - b);
  const mid = valid.length >> 1;
  return valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}
