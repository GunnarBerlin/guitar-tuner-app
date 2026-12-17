// Tuning presets, validation and localStorage persistence. No DOM, no audio.
// Notes are stored as integer MIDI numbers; names and frequencies come from pitch-math.js.
import { midiToNoteName, midiToFrequency, centsBetween } from "./pitch-math.js";

export const BUILT_IN_PRESETS = [
  { id: "standard", name: "Standard",      midi: [40, 45, 50, 55, 59, 64], builtIn: true },
  { id: "dropd",    name: "Drop D",        midi: [38, 45, 50, 55, 59, 64], builtIn: true },
  { id: "opene",    name: "Open E Major",  midi: [40, 47, 52, 56, 59, 64], builtIn: true },
  { id: "openg",    name: "Open G Minor",  midi: [38, 43, 50, 55, 58, 62], builtIn: true },
];
export const DEFAULT_PRESET_ID = "standard";
export const DEFAULT_VOLUME = 30;
export const NAME_MAX = 24;
export const MAX_CUSTOM = 20;

// Supported note range per string (low to high) for new and edited custom tunings: from four
// semitones below to two semitones above standard tuning (seven notes per string). These are
// supported product ranges, not a guarantee of safe string tension.
export const MIDI_MIN = [36, 41, 46, 51, 55, 60];
export const MIDI_MAX = [42, 47, 52, 57, 61, 66];
// Stored presets keep loading under the former, wider rule (C2 minimum on every string) so
// that nothing a user saved earlier is dropped or rewritten.
const STORED_MIDI_MIN = 36;

export const KEYS = {
  theme: "guitarTuner.theme",
  customPresets: "guitarTuner.customPresets",
  preset: "guitarTuner.preset",
  a4: "guitarTuner.a4",
  volume: "guitarTuner.volume",
};

// Single spelling rule: pitch class 10 is "Bb" (never "A#"); every other note keeps its
// sharp spelling. Takes a note name from pitch-math.js (e.g. "A#") and returns the shown name.
export const spellNoteName = (name) => (name === "A#" ? "Bb" : name);

export function noteLabel(midi) {
  const n = midiToNoteName(midi);
  if (!n) return "";
  return spellNoteName(n.name) + n.octave;
}

function isMidiListWith(m, minOf) {
  return Array.isArray(m) && m.length === 6 &&
    m.every((x, i) => Number.isInteger(x) && x >= minOf(i) && x <= MIDI_MAX[i]) &&
    m.every((x, i) => i === 0 || x >= m[i - 1]);
}
const isMidiList = (m) => isMidiListWith(m, (i) => MIDI_MIN[i]);               // new saves and edits
const isStoredMidiList = (m) => isMidiListWith(m, () => STORED_MIDI_MIN);      // loading stored presets

// allPresets: every preset currently known; editId: the custom preset being edited (or null).
export function validatePreset(name, midi, allPresets = [], editId = null) {
  const n = typeof name === "string" ? name.trim() : "";
  if (!n) return { ok: false, error: "Please enter a name." };
  if (n.length > NAME_MAX) return { ok: false, error: `The name may have at most ${NAME_MAX} characters.` };
  if (allPresets.some((p) => p.id !== editId && p.name.toLowerCase() === n.toLowerCase())) {
    return { ok: false, error: "A tuning with this name already exists." };
  }
  if (!Array.isArray(midi) || midi.length !== 6 || !midi.every(Number.isInteger)) {
    return { ok: false, error: "Please choose a note for every string." };
  }
  if (!isMidiList(midi)) {
    const ordered = midi.every((x, i) => i === 0 || x >= midi[i - 1]);
    return { ok: false, error: ordered
      ? "A note is outside the allowed range for its string."
      : "Notes must rise from the lowest to the highest string." };
  }
  return { ok: true, name: n };
}

// Keep only well-formed custom presets from untrusted stored data.
export function sanitizeCustomPresets(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const p of raw) {
    if (!p || typeof p !== "object" || typeof p.id !== "string" || typeof p.name !== "string") continue;
    const name = p.name.trim();
    if (!name || name.length > NAME_MAX || !isStoredMidiList(p.midi)) continue;
    if (!/^c_[A-Za-z0-9_-]{1,40}$/.test(p.id)) continue;
    if (out.some((q) => q.id === p.id || q.name.toLowerCase() === name.toLowerCase())) continue;
    if (BUILT_IN_PRESETS.some((b) => b.name.toLowerCase() === name.toLowerCase())) continue;
    out.push({ id: p.id, name, midi: p.midi.slice(), builtIn: false });
    if (out.length >= MAX_CUSTOM) break;
  }
  return out;
}

export function newPresetId() {
  return "c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ---- storage (every call tolerates missing or blocked localStorage) ----
function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function write(key, value) { try { localStorage.setItem(key, String(value)); } catch (e) { /* unavailable */ } }

export function loadSettings() {
  let custom = [];
  try { custom = sanitizeCustomPresets(JSON.parse(read(KEYS.customPresets))); } catch (e) { custom = []; }
  const all = BUILT_IN_PRESETS.concat(custom);
  const savedId = read(KEYS.preset);
  const presetId = all.some((p) => p.id === savedId) ? savedId : DEFAULT_PRESET_ID;
  const a4 = read(KEYS.a4) === "432" ? 432 : 440;
  const v = read(KEYS.volume);
  const vol = v === null || v.trim() === "" ? NaN : Number(v);    // 0 is a valid saved volume
  const volume = Number.isFinite(vol) ? Math.min(100, Math.max(0, Math.round(vol))) : DEFAULT_VOLUME;
  return { custom, presetId, a4, volume };
}
export const saveCustomPresets = (list) => write(KEYS.customPresets, JSON.stringify(list));
export const savePresetId = (id) => write(KEYS.preset, id);
export const saveA4 = (hz) => write(KEYS.a4, hz);
export const saveVolume = (v) => write(KEYS.volume, v);

// Index (0..5) of the string whose target pitch is nearest to freq (in cents). Ties, such as
// identical notes in a custom tuning, go to the lowest index. Returns -1 for invalid input.
export function pickTargetIndex(freq, midiList, a4 = 440) {
  let best = -1, bestAbs = Infinity;
  midiList.forEach((m, i) => {
    const c = centsBetween(freq, midiToFrequency(m, a4));
    if (c !== null && Math.abs(c) < bestAbs - 1e-9) { best = i; bestAbs = Math.abs(c); }
  });
  return best;
}
