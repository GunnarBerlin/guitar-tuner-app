// Guitar tuner.
// Microphone -> AnalyserNode -> Pitchy -> tracker (acceptance, median, hold) -> display.
// Audio is analysed locally; it is never played back, recorded or transmitted.
//
// Sections: 1 configuration, 2 DOM references, 3 tuning display (needle, LEDs, status;
// receives finished readings only and never influences detection), 4 detection and
// filtering, 5 microphone control, 6 theme, 7a reference tone mode, 8 tuning presets, 7 wiring.
import { frequencyToNote, centsBetween, rms, midiToFrequency } from "./pitch-math.js";
import { createTracker, tuneState, farState } from "./tracker.js";
import { createToneGenerator } from "./tone.js";
import {
  BUILT_IN_PRESETS, MIDI_MIN, MIDI_MAX, MAX_CUSTOM, pickTargetIndex, noteLabel, spellNoteName, validatePreset, newPresetId, loadSettings,
  saveCustomPresets, savePresetId, saveA4, saveVolume,
} from "./presets.js";
import { PitchDetector } from "./vendor/pitchy.js";

// ---- 1. configuration (validated with a real guitar; do not change casually) ----
// Acceptance, median, confirmation and hold settings live in tracker.js (TRACKER_DEFAULTS).
const CONFIG = {
  windowSize: 4096,        // samples analysed per measurement (step 3 recommendation)
  clarityThreshold: 0.90,  // Pitchy's internal MPM threshold K
  frameMs: 30,             // minimum time between measurements
};

// Display-only settings.
const DIAL = { cx: 200, rangeCents: 50 };   // the pivot height depends on the geometry (GEOMETRY below)
// Piecewise-linear scale, [cents, degrees from centre]. The region around +/-20 cents gets
// most of the dial: +/-10 uses 46% of the sweep, +/-20 uses 72%, the outer 28% is shared by
// 20..50 cents. Ticks, zones, labels and needle all go through centsToDeg().
const SCALE = [[0, 0], [10, 27.6], [20, 43.2], [50, 60]];
const IN_TUNE_CENTS = 5;       // |cents| <= 5 is "in tune" (the green band) ...
const IN_TUNE_EXIT_CENTS = 6;  // ... and once in tune, it stays in tune up to 6 cents (hysteresis)
const LED_LIMIT_CENTS = 15;    // dial markings only (red band edge); LEDs have no outer limit
// Needle motion: critically damped (no overshoot). The smoothing time shrinks as the needle
// is further from its target, so big moves are quick and small moves stay calm.
const NEEDLE = { fastS: 0.07, slowS: 0.22, farDeg: 12, nearDeg: 1.5, deadbandDeg: 0.5 };
// LED hold: a lit LED stays lit at least minOnMs, and lingers afterglowMs when the signal is
// lost or the reading leaves the +/-15 cent range. Only one LED is ever lit.
const LED = { minOnMs: 400, afterglowMs: 600 };
const LEVEL_MIN_DB = -80;
const THEME_KEY = "guitarTuner.theme";
const THEMES = { stage: "#0e0f11", studio: "#f1e9d8", unicorn: "#0f0c1d" };   // theme -> browser UI colour (unicorn: Easter egg, never stored)

// ---- 2. DOM references ----------------------------------------------------
const $ = (id) => document.getElementById(id);
const el = {
  tuner: $("tuner"), gauge: $("gauge"), chip: $("chip"),
  note: $("note"), octave: $("octave"), cents: $("cents"), freq: $("freq"), target: $("target"),
  ledLow: $("led-low"), ledOk: $("led-ok"), ledHigh: $("led-high"),
  micToggle: $("mic-toggle"), micLabel: $("mic-label"), status: $("status"),
  levelBar: $("level-bar"), levelFill: $("level-fill"), levelGate: $("level-gate"),
  clarity: $("clarity"), level: $("level"), raw: $("raw"), audio: $("audio"), mic: $("mic"),
};
const DASH = "–";

// ---- 3. tuning display ------------------------------------------------------
// One mapping for the whole dial: ticks, coloured zones and the needle all use it.
function centsToDeg(cents) {
  const a = Math.min(Math.abs(cents), DIAL.rangeCents);
  let deg = SCALE[SCALE.length - 1][1];
  for (let i = 1; i < SCALE.length; i++) {
    const [c0, d0] = SCALE[i - 1], [c1, d1] = SCALE[i];
    if (a <= c1) { deg = d0 + (a - c0) * (d1 - d0) / (c1 - c0); break; }
  }
  return cents < 0 ? -deg : deg;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const R = { band: 186, tickOut: 178, label: 203, needle: 170 };   // labels sit outside the arc
// Drawing geometry. Wide screens: the classic +/-60 degree meter with the pivot at the bottom. Phones
// (up to 600 px wide): a more compact meter that sweeps +/-80 degrees around a pivot placed higher, with
// radii at 86%, so the scale reaches down towards the middle of the frame instead of leaving an empty area
// below the arc; its width stays about the same. Only the drawing changes: centsToDeg() and the needle
// animation keep working in the same base degrees, and every mark and the needle are converted with the
// same factor (sweep), so the needle points at the right mark at every deviation.
const GEOMETRY = {
  wide: { cy: 230, sweep: 1, k: 1, tail: 24 },
  phone: { cy: 220, sweep: 4 / 3, k: 0.86, tail: 15 },
};
const phoneDial = window.matchMedia("(max-width: 600px)");
let G = phoneDial.matches ? GEOMETRY.phone : GEOMETRY.wide;

function svgEl(name, attrs, parent) {
  const node = document.createElementNS(SVG_NS, name);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(node);
  return node;
}
// Point at radius r and angle deg (0 = straight up, positive = clockwise), both in base units: the
// current geometry scales the radius by G.k and the angle by G.sweep.
function pol(r, deg) {
  const a = (deg * G.sweep * Math.PI) / 180;
  return [DIAL.cx + r * G.k * Math.sin(a), G.cy - r * G.k * Math.cos(a)];
}
const fx = (n) => n.toFixed(2);

let needleGroup = null;
function buildDial() {
  const svg = el.gauge;
  const cx = DIAL.cx, cy = G.cy;

  const defs = svgEl("defs", {}, svg);
  const grad = svgEl("radialGradient", { id: "hubGrad", cx: "35%", cy: "30%", r: "80%" }, defs);
  svgEl("stop", { offset: "0", class: "hub-hi" }, grad);
  svgEl("stop", { offset: "1", class: "hub-lo" }, grad);

  const bands = svgEl("g", {}, svg);
  const arc = (c1, c2, cls) => {
    const [x1, y1] = pol(R.band, centsToDeg(c1));
    const [x2, y2] = pol(R.band, centsToDeg(c2));
    const rb = fx(R.band * G.k);
    svgEl("path", { class: "band " + cls, d: `M ${fx(x1)} ${fx(y1)} A ${rb} ${rb} 0 0 1 ${fx(x2)} ${fx(y2)}` }, bands);
  };
  arc(-DIAL.rangeCents, DIAL.rangeCents, "band-track");
  arc(-LED_LIMIT_CENTS, -IN_TUNE_CENTS, "band-red");
  arc(-IN_TUNE_CENTS, IN_TUNE_CENTS, "band-green");
  arc(IN_TUNE_CENTS, LED_LIMIT_CENTS, "band-red");

  // Marks: every cent inside +/-10, every 2 cents from 10 to 20, every 5 cents beyond.
  // The relevant region (up to +/-20) has full-size labels; the outer range is secondary
  // (smaller, muted labels and lighter ticks).
  const magnitudes = new Set();
  for (let c = 0; c <= 10; c++) magnitudes.add(c);
  for (let c = 12; c <= 18; c += 2) magnitudes.add(c);
  magnitudes.add(LED_LIMIT_CENTS);
  for (let c = 20; c <= DIAL.rangeCents; c += 5) magnitudes.add(c);
  const marks = [];
  for (const a of magnitudes) { marks.push(a); if (a !== 0) marks.push(-a); }
  const MAJOR = new Set([0, 5, 10, 20, 30, 40, 50]);
  const LABELED = new Set([0, 5, 10, 20, 40, 50]);   // no label at +/-30: it would touch +/-20 on the compressed outer scale
  const LENGTH = { center: 22, major: 16, mid: 12, minor: 8 };
  const ticks = svgEl("g", {}, svg);
  for (const c of marks) {
    const a = Math.abs(c);
    const outer = a > 20 ? " outer" : "";            // beyond +/-20 cents: secondary styling
    const kind = c === 0 ? "center" : MAJOR.has(a) ? "major" : a === LED_LIMIT_CENTS ? "mid" : "minor";
    const [x1, y1] = pol(R.tickOut, centsToDeg(c));
    const [x2, y2] = pol(R.tickOut - LENGTH[kind], centsToDeg(c));
    svgEl("line", { class: "tick " + kind + outer, "data-cents": c, x1: fx(x1), y1: fx(y1), x2: fx(x2), y2: fx(y2) }, ticks);
    if (LABELED.has(a)) {
      const [lx, ly] = pol(R.label, centsToDeg(c));
      const t = svgEl("text", { class: "tick-label" + outer, "data-cents": c, x: fx(lx), y: fx(ly) }, ticks);
      t.textContent = c > 0 ? "+" + c : String(c);
    }
  }

  // Needle: thin tapered blade with a short counter-tail, drawn pointing straight up.
  // A faint offset copy acts as its shadow (no SVG filter needed).
  needleGroup = svgEl("g", { class: "needle-shape" }, svg);
  const len = R.needle * G.k, tl = G.tail;
  const blade = (parent, cls) => svgEl("polygon", { class: cls, points: `${cx - 2.2},${cy} ${cx + 2.2},${cy} ${cx + 0.5},${cy - len} ${cx - 0.5},${cy - len}` }, parent);
  const tail = (parent, cls) => svgEl("polygon", { class: cls, points: `${cx - 1.9},${cy} ${cx + 1.9},${cy} ${cx + 2.8},${cy + tl} ${cx - 2.8},${cy + tl}` }, parent);
  const shadow = svgEl("g", { class: "needle-shadow", transform: "translate(2.5 3.5)" }, needleGroup);
  blade(shadow, ""); tail(shadow, "");
  blade(needleGroup, "needle-blade"); tail(needleGroup, "needle-tail");
  svgEl("circle", { class: "hub", cx, cy, r: 11 }, svg);
  svgEl("circle", { class: "hub-cap", cx, cy, r: 4 }, svg);
}

// Needle animation. Independent of detection: it only chases a target angle.
const needle = { angle: 0, velocity: 0, target: 0, running: false, last: 0 };
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function smoothTimeFor(errDeg) {   // far -> fast, near -> calm, blended smoothly
  const t = Math.min(1, Math.max(0, (errDeg - NEEDLE.nearDeg) / (NEEDLE.farDeg - NEEDLE.nearDeg)));
  const s = t * t * (3 - 2 * t);
  return NEEDLE.slowS + (NEEDLE.fastS - NEEDLE.slowS) * s;
}
function smoothDamp(current, target, dt) {
  const omega = 2 / smoothTimeFor(Math.abs(target - current));
  const x = omega * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (needle.velocity + omega * change) * dt;
  needle.velocity = (needle.velocity - omega * temp) * e;
  let out = target + (change + temp) * e;
  if ((target - current > 0) === (out > target)) { out = target; needle.velocity = 0; }   // never overshoot
  return out;
}
function drawNeedle() {   // needle.angle is in base degrees; the drawing geometry scales it like the marks
  needleGroup.setAttribute("transform", `rotate(${(needle.angle * G.sweep).toFixed(2)} ${DIAL.cx} ${G.cy})`);
}
function stepNeedle(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - needle.last) / 1000));
  needle.last = now;
  needle.angle = smoothDamp(needle.angle, needle.target, dt);
  if (Math.abs(needle.angle - needle.target) < 0.02 && Math.abs(needle.velocity) < 0.05) {
    needle.angle = needle.target;
    needle.velocity = 0;
    needle.running = false;
  } else {
    requestAnimationFrame(stepNeedle);
  }
  drawNeedle();
}
function setNeedleTarget(deg) {
  // Tiny changes are ignored (compared with the current target, so slow drift still
  // gets through): filtered noise must not make the needle shimmer.
  if (Math.abs(deg - needle.target) < NEEDLE.deadbandDeg && deg !== 0) return;
  needle.target = deg;
  if (reduceMotion.matches) {             // no animation for users who ask for less motion
    needle.angle = deg; needle.velocity = 0; drawNeedle();
  } else if (!needle.running) {
    needle.running = true;
    needle.last = performance.now();
    requestAnimationFrame(stepNeedle);
  }
}
reduceMotion.addEventListener("change", () => { if (reduceMotion.matches) setNeedleTarget(needle.target); });

const CHIP_TEXT = { flat: "◀ FLAT", intune: "✓ IN TUNE", sharp: "SHARP ▶", idle: "LISTENING…", off: "MIC OFF", held: "HOLD",
  "flat-far": "◀◀ FLAT", "sharp-far": "SHARP ▶▶" };
let chipKey = null;         // the chip text shown now (key of CHIP_TEXT)
// state: flat | intune | sharp | idle | off; far: "" | "low" | "high"; held: last reading kept, no live signal
function setTunerState(state, far = "", held = false) {
  el.tuner.dataset.state = state;
  el.tuner.dataset.far = far;
  el.tuner.dataset.held = held ? "true" : "false";
  const key = held ? "held" : far ? state + "-far" : state;
  if (chipKey !== key) {                      // only announce real changes (the chip is a live region)
    chipKey = key;
    el.chip.dataset.state = held ? "held" : state;
    el.chip.textContent = CHIP_TEXT[key];
  }
}
// LEDs with a hold effect. The status chip and the needle are not delayed, only the LEDs.
const ledEls = { low: el.ledLow, ok: el.ledOk, high: el.ledHigh };
let ledLit = null;          // "low" | "ok" | "high" | null: the LED that is lit right now
let ledLitAt = 0;           // when it was lit
let ledDesired = null;      // what the current reading asks for
let ledDesiredSince = 0;    // when the request last changed
let ledTimer = 0;
let ledOutside = false;     // the current reading is outside the in-tune range: green must not linger

const LED_FOR_STATE = { flat: "low", intune: "ok", sharp: "high" };   // the LEDs follow the tuning state
function paintLeds() {
  for (const k in ledEls) {
    const on = k === ledLit;
    ledEls[k].classList.toggle("on", on);
    ledEls[k].parentElement.classList.toggle("lit", on);
  }
}
function updateLeds() {
  clearTimeout(ledTimer);
  if (ledDesired === ledLit) return;
  const now = performance.now();
  let wait = 0;
  if (ledLit !== null && !(ledLit === "ok" && ledOutside)) {
    wait = ledLitAt + LED.minOnMs - now;                                          // minimum on-time
    if (ledDesired === null) wait = Math.max(wait, ledDesiredSince + LED.afterglowMs - now);   // afterglow
  }
  if (wait > 0) {
    ledTimer = setTimeout(updateLeds, wait);    // the then-current request wins when it fires
  } else {
    ledLit = ledDesired;
    ledLitAt = now;
    paintLeds();
  }
}
function setLeds(state) {   // "flat" | "intune" | "sharp" | null (no live signal)
  const wanted = state ? LED_FOR_STATE[state] : null;
  ledOutside = state !== null && state !== "intune";
  if (wanted !== ledDesired) { ledDesired = wanted; ledDesiredSince = performance.now(); }
  updateLeds();
}
function resetLeds() {      // Stop: no afterglow
  clearTimeout(ledTimer);
  ledLit = null; ledDesired = null;
  paintLeds();
}

let tuning = null;          // last tuning state ("flat" | "intune" | "sharp"), for the hysteresis
let far = "";               // "low" | "high" while far (> 100 cents) from the target, else ""
function showReading(n, f, clarity, held = false) {   // held: re-shown after a preset/A4/lock change
  const c = Math.round(n.cents * 10) / 10;                       // the value that is displayed
  el.note.textContent = spellNoteName(n.name).replace("#", "♯");
  el.octave.textContent = n.octave;
  el.cents.textContent = c === 0 ? "0.0" : (c > 0 ? "+" : "") + c.toFixed(1);   // never "-0.0"
  el.freq.textContent = f.toFixed(2);
  el.target.textContent = stringLabel(n.targetIdx) + " · " + n.targetFreq.toFixed(2) + " Hz";
  el.clarity.textContent = clarity === null ? DASH : clarity.toFixed(3);
  tuning = tuneState(c, tuning, IN_TUNE_CENTS, IN_TUNE_EXIT_CENTS);
  far = farState(c, far);
  setTunerState(tuning, held ? "" : far, held);
  if (held) resetLeds(); else setLeds(tuning);
  markTarget(n.targetIdx);
  setNeedleTarget(centsToDeg(n.cents));
}
function showHeld() {   // signal lost: the last reading stays, marked as held; the LEDs go out at once
  if (!tuning) return;
  setTunerState(tuning, "", true);
  resetLeds();
}
function showIdle() {   // neutral state: no valid signal
  el.note.textContent = DASH;
  el.octave.textContent = "";
  el.cents.textContent = DASH;
  el.freq.textContent = DASH;
  el.target.textContent = DASH;
  markTarget(null);
  el.clarity.textContent = DASH;
  tuning = null; far = "";
  setTunerState(audio ? "idle" : "off");
  setLeds(null);
  setNeedleTarget(0);
}
function showLevel(db) {
  const shown = Number.isFinite(db) ? Math.max(LEVEL_MIN_DB, db) : LEVEL_MIN_DB;
  el.level.textContent = Number.isFinite(db) ? db.toFixed(1) : "-∞";
  el.levelFill.style.width = ((shown - LEVEL_MIN_DB) / -LEVEL_MIN_DB * 100).toFixed(1) + "%";
  el.levelBar.setAttribute("aria-valuenow", Math.round(shown));
}
function setMicButton(mode) {   // "off" | "starting" | "on"
  el.micToggle.dataset.mode = mode;
  el.micToggle.disabled = mode === "starting";
  el.micLabel.textContent = mode === "on" ? "Stop microphone" : mode === "starting" ? "Starting…" : "Start microphone";
}
function setStatus(text, isError = false) {
  el.status.textContent = text;
  el.status.classList.toggle("error", isError);
}

// ---- 4. detection and filtering -----------------------------------------------------
let mode = "tuner";        // "tuner" | "tone": the microphone only runs in "tuner"
let audio = null;          // { ctx, stream, source, analyser, buffer, detector }
let starting = false;
let startToken = 0;        // identifies the live start() request; stop() invalidates pending ones
let rafId = 0;
let lastFrame = -Infinity;
const tracker = createTracker();   // acceptance, median, note changes and hold (tracker.js)
let reading = null;        // last live reading { f, clarity }, re-rendered when the preset, A4 or lock changes

function a4() {
  return Number(document.querySelector('input[name="a4"]:checked').value);
}

function clearReading() {
  reading = null;
  autoIdx = null;
  showIdle();
}

// Target string: a manual lock wins; otherwise the nearest string is chosen once per series
// of readings and held, so passing through intermediate notes never switches the target.
let autoIdx = null;        // held automatic target (reset when the series ends or a new string is plucked)
let lockedIdx = null;      // manual target lock; survives silence, new plucks and microphone restarts

function rerender() {   // preset, A4 or lock changed: show the reading again, keeping a held state
  renderReading(tracker.held);
}
function renderReading(held = false) {
  const { f } = reading;
  const n = frequencyToNote(f, a4());           // detected chromatic note (display only)
  if (!n) { clearReading(); return; }
  if (lockedIdx === null && autoIdx === null) {
    const i = pickTargetIndex(f, currentPreset().midi, a4());
    autoIdx = i < 0 ? null : i;
  }
  const idx = lockedIdx !== null ? lockedIdx : autoIdx;
  if (idx === null) { clearReading(); return; }
  const targetFreq = stringFreq(idx);
  // Deviation from the intended string's target, never clamped (only the needle is).
  showReading({ ...n, cents: centsBetween(f, targetFreq), targetFreq, targetIdx: idx }, f, reading.clarity, held);
}

function frame(now) {
  rafId = requestAnimationFrame(frame);
  if (!audio || now - lastFrame < CONFIG.frameMs) return;
  lastFrame = now;

  const { analyser, buffer, detector, ctx } = audio;
  analyser.getFloatTimeDomainData(buffer);
  const level = rms(buffer);
  const db = level > 0 ? 20 * Math.log10(level) : -Infinity;
  showLevel(db);

  let f = 0, c = 0;
  if (db >= tracker.config.gateDb) [f, c] = detector.findPitch(buffer, ctx.sampleRate);
  const r = tracker.push(now, db, f, c);

  el.raw.textContent = f > 0
    ? `${f.toFixed(2)} Hz, clarity ${c.toFixed(3)} (${r.reason ? "rejected: " + r.reason : "accepted"})`
    : `${DASH} (${r.reason})`;

  if (r.kind === "live") {
    if (r.newSeries) { autoIdx = null; tuning = null; far = ""; }   // a new note or string: choose its target afresh
    reading = { f: r.f, clarity: r.clarity };
    renderReading();
  } else if (r.kind === "held") {
    showHeld();
  } else if (r.kind === "idle") {
    clearReading();   // signal lost for good
  }
}

// ---- 5. microphone control -----------------------------------------------------
function micErrorMessage(e) {
  switch (e && e.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Microphone access was denied. Allow it in the browser's site settings, then try again.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No microphone was found. Connect one and try again.";
    case "NotReadableError":
    case "AbortError":
      return "The microphone is unavailable or in use by another application.";
    case "OverconstrainedError":
      return "The microphone does not support the requested settings.";
    default:
      return `Could not start the microphone${e && e.name ? " (" + e.name + ")" : ""}.`;
  }
}

function describeMicSettings(track) {
  const s = track.getSettings ? track.getSettings() : {};
  const part = (label, v) => `${label} ${v === undefined ? "unknown" : v ? "ON" : "off"}`;
  const text = [part("echo cancellation", s.echoCancellation), part("noise suppression", s.noiseSuppression), part("auto gain", s.autoGainControl)].join(", ");
  const unwanted = s.echoCancellation === true || s.noiseSuppression === true || s.autoGainControl === true;
  return unwanted ? text + " – the browser did not disable all processing, accuracy may suffer" : text;
}

async function start() {
  if (audio || starting) return;
  starting = true;
  const token = ++startToken;
  setMicButton("starting");
  setStatus("Requesting microphone access…");

  let ctx = null, stream = null;
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw Object.assign(new Error("unsupported"), { name: "Unsupported" });
    }
    // Created and resumed inside the click handler (required by iOS Safari).
    const AudioCtx = window.AudioContext || window["webkitAudioContext"];
    ctx = new AudioCtx();
    const resumed = ctx.resume();

    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
    await resumed;
    if (token !== startToken) throw Object.assign(new Error("cancelled"), { name: "Cancelled" });   // stop() ran while the permission prompt was open

    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = CONFIG.windowSize;
    source.connect(analyser);               // never connected to ctx.destination: no playback

    const detector = PitchDetector.forFloat32Array(CONFIG.windowSize);
    detector.clarityThreshold = CONFIG.clarityThreshold;

    const track = stream.getAudioTracks()[0];
    track.addEventListener("ended", () => { if (audio) stop("The microphone was disconnected."); });
    ctx.addEventListener("statechange", () => {
      if (!audio) return;
      if (ctx.state !== "running") setStatus(`Audio is ${ctx.state}. Return to this tab, or stop and start the microphone.`);
      else setStatus("Listening… play a string.");
    });

    audio = { ctx, stream, source, analyser, detector, buffer: new Float32Array(CONFIG.windowSize) };
    el.audio.textContent = `${ctx.sampleRate} Hz sample rate, ${CONFIG.windowSize}-sample window (${(1000 * CONFIG.windowSize / ctx.sampleRate).toFixed(1)} ms)`;
    el.mic.textContent = describeMicSettings(track);
    tracker.reset();
    lastFrame = -Infinity;
    clearReading();
    setMicButton("on");
    setStatus("Listening… play a string.");
    rafId = requestAnimationFrame(frame);
  } catch (e) {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (ctx) ctx.close().catch(() => {});
    if (token !== startToken) return;   // cancelled: resources released above; UI already reflects stop()
    audio = null;
    setMicButton("off");
    setStatus(e.name === "Unsupported"
      ? "Microphone access is not available here. Open this page over HTTPS or on localhost in a current browser."
      : micErrorMessage(e), true);
  } finally {
    if (token === startToken) starting = false;
  }
}

function stop(message = "Stopped.") {
  startToken++;           // invalidates any start() still waiting for the permission prompt
  starting = false;
  cancelAnimationFrame(rafId);
  if (audio) {
    const { ctx, stream, source, analyser } = audio;
    audio = null;
    stream.getTracks().forEach((t) => t.stop());   // releases the microphone
    source.disconnect();
    analyser.disconnect();
    ctx.close().catch(() => {});
  }
  tracker.reset();
  clearReading();
  resetLeds();            // stopping the microphone switches the LEDs off at once
  showLevel(-Infinity);
  el.raw.textContent = DASH;
  el.audio.textContent = DASH;
  el.mic.textContent = DASH;
  setMicButton("off");
  setStatus(message);
}

// ---- 6. theme -------------------------------------------------------------------
// Stage and Studio are the real, persisted themes. "unicorn" is a non-persistent Easter egg
// (section 6b): it is never written to storage and both theme radios stay unchecked while it is active.
let lastBaseTheme = document.documentElement.dataset.theme === "studio" ? "studio" : "stage";   // where the horn returns to
function applyTheme(name, persist) {
  if (!(name in THEMES)) name = "stage";
  const unicorn = name === "unicorn";
  if (!unicorn) lastBaseTheme = name;
  document.documentElement.dataset.theme = name;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEMES[name]);
  // both radios unchecked in Unicorn: choosing Stage or Studio then always fires a change event
  document.querySelectorAll('input[name="theme"]').forEach((r) => { r.checked = !unicorn && r.value === name; });
  const horn = $("unicorn-horn");
  if (horn) horn.setAttribute("aria-pressed", unicorn ? "true" : "false");
  if (persist && !unicorn) { try { localStorage.setItem(THEME_KEY, name); } catch (e) { /* storage unavailable */ } }
}

// ---- 6b. Unicorn Easter egg -------------------------------------------------------
// Entry: the horn button next to the brand (tap, Enter, Space) or, as an extra, typing "unicorn"
// outside text fields. The horn again returns to the previous Stage/Studio theme; picking Stage or
// Studio in the switch works too. Purely visual: nothing here touches audio, detection or storage.
function toggleUnicorn() {
  const on = document.documentElement.dataset.theme === "unicorn";
  applyTheme(on ? lastBaseTheme : "unicorn", false);
}
function decorateDial() {    // rainbow halo and flat/sharp signs on the dial; hidden by CSS outside Unicorn
  const svg = el.gauge;
  if (!svg) return;
  const stops = ["red", "orange", "yellow", "green", "cyan", "blue", "violet", "pink"];
  const grad = svgEl("linearGradient", { id: "uniRainbow", gradientUnits: "userSpaceOnUse", x1: "90", y1: "0", x2: "310", y2: "0" }, svgEl("defs", {}, svg));
  stops.forEach((c, i) => svgEl("stop", { offset: String(i / (stops.length - 1)), class: "uni-stop-" + c }, grad));
  const [x1, y1] = pol(142, -58), [x2, y2] = pol(142, 58), rh = fx(142 * G.k);
  const halo = svgEl("path", { class: "uni-halo", d: `M ${fx(x1)} ${fx(y1)} A ${rh} ${rh} 0 0 1 ${fx(x2)} ${fx(y2)}` });
  svg.insertBefore(halo, svg.childNodes[1] || null);       // behind the dial, after the hub gradient defs
  const [lx, ly] = pol(112, -34), [sx, sy] = pol(112, 34);
  svgEl("text", { class: "uni-sign uni-sign-flat", x: fx(lx), y: fx(ly) }, svg).textContent = "♭";
  svgEl("text", { class: "uni-sign uni-sign-sharp", x: fx(sx), y: fx(sy) }, svg).textContent = "♯";
}
// Every part is guarded on its own and wrapped, so nothing here can stop the core wiring below
// (for example when a cached older index.html without the horn button loads this script).
function initUnicorn() {
  const horn = $("unicorn-horn");
  if (horn) {
    // Only with the current markup: an older cached index.html has no horn and no unicorn.css,
    // which hides these decorations outside the Unicorn theme.
    try { decorateDial(); } catch (e) { /* decoration is optional */ }
    horn.addEventListener("click", toggleUnicorn);
    horn.disabled = false;                                   // enabled only now, so an early tap cannot be lost
    horn.setAttribute("aria-pressed", document.documentElement.dataset.theme === "unicorn" ? "true" : "false");
  }
  let typed = "";
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !e.key || e.key.length !== 1) return;
    const t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    typed = (typed + e.key.toLowerCase()).slice(-7);
    if (typed === "unicorn") { typed = ""; if (document.documentElement.dataset.theme !== "unicorn") toggleUnicorn(); }
  });
}

// ---- 7a. reference tone mode -------------------------------------------------------
// Strings come from the selected tuning preset (presets.js). Frequencies come from pitch-math.
const settings = loadSettings();
let presets = BUILT_IN_PRESETS.concat(settings.custom);   // built-in first, then custom
let presetId = settings.presetId;
const currentPreset = () => presets.find((p) => p.id === presetId) || presets[0];
const TONE_HINT = "Tap a string to play its reference tone.";
const tone = createToneGenerator(settings.volume / 100);
let activeString = -1;
const stringBtns = [];
const toneEl = { strings: $("strings"), volume: $("volume"), volumeOut: $("volume-out"), stop: $("tone-stop") };

const stringMidi = (i) => currentPreset().midi[i];
const stringLabel = (i) => noteLabel(stringMidi(i));
const stringFreq = (i) => midiToFrequency(stringMidi(i), a4());
// Reference-tone level compensation per string position (low to high), in dB.
// Applies to whatever note the preset puts on that string; capped at gain 1 in tone.js.
const STRING_COMP_DB = [4, 3, 2, 0, 0, -1.84];

function buildStrings() {
  for (let i = 0; i < 6; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "string-btn";
    b.setAttribute("aria-pressed", "false");
    b.innerHTML = '<span class="string-note"></span><span class="string-freq"></span><span class="string-state">Playing</span>';
    b.addEventListener("click", () => toggleString(i));
    toneEl.strings.appendChild(b);
    stringBtns.push(b);
  }
  updateStringLabels();
}
function updateStringLabels() {
  stringBtns.forEach((b, i) => {
    b.querySelector(".string-note").textContent = stringLabel(i);
    b.querySelector(".string-freq").textContent = stringFreq(i).toFixed(2) + " Hz";
  });
}
function paintStrings() {
  stringBtns.forEach((b, i) => b.setAttribute("aria-pressed", i === activeString ? "true" : "false"));
  toneEl.stop.disabled = activeString < 0;
  setStatus(activeString < 0 ? TONE_HINT : `Playing ${stringLabel(activeString)} – ${stringFreq(activeString).toFixed(2)} Hz.`);
}
function toggleString(i) {
  if (mode !== "tone") return;
  if (i === activeString) { stopTone(); return; }
  activeString = i;
  tone.play(stringFreq(i), STRING_COMP_DB[i]);      // starts the tone, or glides to the new string: never two tones
  paintStrings();
}
function stopTone(fast = false) {
  tone.stop(fast);
  activeString = -1;
  paintStrings();
}

function setMode(next) {
  if (next === mode) return;
  mode = next;                                  // set first: a pending microphone start aborts itself
  document.querySelector(".app").dataset.mode = next;
  const radio = document.querySelector(`input[name="mode"][value="${next}"]`);
  if (radio) radio.checked = true;
  if (next === "tone") {
    stop();                                     // releases the microphone before any sound is possible
    setStatus(TONE_HINT);
  } else {
    activeString = -1;
    tone.dispose();                             // fades out and closes the tone's AudioContext
    toneEl.stop.disabled = true;
    stringBtns.forEach((b) => b.setAttribute("aria-pressed", "false"));
    setStatus("Stopped.");                      // the microphone is never started automatically
  }
}

// ---- 8. tuning presets UI ---------------------------------------------------------
// Selector, target-note chips and the custom tuning manager. User-defined text is only ever
// written with textContent, never as HTML. Detection itself stays chromatic.
const pEl = {
  targets: $("targets"), list: $("custom-list"), empty: $("custom-empty"),
  form: $("preset-form"), title: $("form-title"), name: $("preset-name"), grid: $("note-grid"),
  error: $("form-error"), save: $("form-save"), cancel: $("form-cancel"), manage: $("manage"),
};
const noteSelects = [];
let editingId = null;
let hitIdx = null;          // string currently used as target by a reading (display only)

const customPresets = () => presets.filter((p) => !p.builtIn);
const notesText = (p) => p.midi.map(noteLabel).join(" ");

// Chips: "hit" = the target in use right now, "chosen" = manually selected (also while silent).
function markTarget(idx) {
  hitIdx = idx;
  [...pEl.targets.children].forEach((li, i) => {
    li.firstChild.classList.toggle("hit", idx !== null && i === idx);
    li.firstChild.classList.toggle("chosen", i === lockedIdx);
    li.firstChild.setAttribute("aria-pressed", i === lockedIdx ? "true" : "false");
  });
}
function toggleLock(i) {
  lockedIdx = lockedIdx === i ? null : i;
  autoIdx = null;
  if (reading) rerender(); else markTarget(hitIdx);
}
function renderTargets() {
  pEl.targets.textContent = "";
  currentPreset().midi.forEach((m, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = noteLabel(m);
    b.addEventListener("click", () => toggleLock(i));
    li.appendChild(b);
    pEl.targets.appendChild(li);
  });
  markTarget(hitIdx);
}
// Tuning dropdown: a custom listbox. The listbox itself holds focus and exposes the keyboard-active
// option through aria-activedescendant; aria-selected marks the real selection (the checkmark).
const dd = { root: $("preset-dd"), trigger: $("preset"), value: $("preset-value"), list: $("preset-list") };
let ddOptions = [];         // option elements in display order
let ddActive = -1;          // keyboard/hover-active option, separate from the selected preset
const ddIsOpen = () => !dd.list.hidden;
const ddAt = (e) => ddOptions.indexOf(e.target.closest(".dd-option"));

function renderSelect() {
  dd.list.textContent = "";
  ddOptions = [];
  const current = currentPreset();
  const groups = [["Built-in", presets.filter((p) => p.builtIn)], ["Custom", customPresets()]];
  groups.forEach(([label, list], gi) => {
    if (!list.length) return;
    const g = document.createElement("div");
    g.setAttribute("role", "group");
    const h = document.createElement("div");
    h.className = "dd-group-label";
    h.id = "preset-group-" + gi;
    h.textContent = label;
    g.setAttribute("aria-labelledby", h.id);
    g.appendChild(h);
    list.forEach((p) => {
      const o = document.createElement("div");
      o.className = "dd-option";
      o.id = "preset-opt-" + ddOptions.length;          // index-based, never user text
      o.setAttribute("role", "option");
      o.setAttribute("aria-selected", p.id === current.id ? "true" : "false");
      o.dataset.id = p.id;
      const text = document.createElement("span");
      text.className = "dd-text";
      const name = document.createElement("span");
      name.className = "dd-name";
      name.textContent = p.name;
      const notes = document.createElement("span");
      notes.className = "dd-notes";
      notes.textContent = notesText(p);
      text.append(name, notes);
      const check = document.createElement("span");
      check.className = "dd-check";
      check.setAttribute("aria-hidden", "true");
      o.append(text, check);
      g.appendChild(o);
      ddOptions.push(o);
    });
    dd.list.appendChild(g);
  });
  dd.value.textContent = current.name;
  if (ddIsOpen()) setActive(Math.max(0, ddOptions.findIndex((o) => o.dataset.id === current.id)));
}
function setActive(i, scroll = true) {
  ddActive = i;
  ddOptions.forEach((o, k) => o.classList.toggle("is-active", k === i));
  if (i < 0) { dd.list.removeAttribute("aria-activedescendant"); return; }
  const o = ddOptions[i];
  dd.list.setAttribute("aria-activedescendant", o.id);
  if (!scroll) return;
  // scroll the list only (not the page); show the group heading when reaching a group's first entry
  const first = o.previousElementSibling && o.previousElementSibling.classList.contains("dd-group-label");
  const top = first ? o.parentElement.offsetTop : o.offsetTop;
  if (top < dd.list.scrollTop) dd.list.scrollTop = top;
  else if (o.offsetTop + o.offsetHeight > dd.list.scrollTop + dd.list.clientHeight) {
    dd.list.scrollTop = o.offsetTop + o.offsetHeight - dd.list.clientHeight;
  }
}
function openMenu() {
  if (ddIsOpen() || !ddOptions.length) return;
  dd.list.hidden = false;
  dd.trigger.setAttribute("aria-expanded", "true");
  setActive(Math.max(0, ddOptions.findIndex((o) => o.getAttribute("aria-selected") === "true")));
  dd.list.focus({ preventScroll: true });
}
function closeMenu(restoreFocus) {
  if (!ddIsOpen()) return;
  dd.list.hidden = true;
  dd.trigger.setAttribute("aria-expanded", "false");
  setActive(-1);
  if (restoreFocus) dd.trigger.focus();
}
function chooseOption(i) {
  const o = ddOptions[i];
  if (!o) return;
  closeMenu(true);
  if (o.dataset.id !== currentPreset().id) selectPreset(o.dataset.id);   // existing selection logic
}
function renderCustomList() {
  const list = customPresets();
  pEl.empty.hidden = list.length > 0;
  pEl.list.hidden = list.length === 0;
  pEl.list.textContent = "";
  list.forEach((p) => {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.className = "custom-name";
    name.textContent = p.name;
    const notes = document.createElement("span");
    notes.className = "custom-notes";
    notes.textContent = notesText(p);
    const edit = document.createElement("button");
    edit.type = "button"; edit.className = "mgr-btn"; edit.textContent = "Edit";
    edit.setAttribute("aria-label", "Edit " + p.name);
    edit.addEventListener("click", () => startEdit(p.id));
    const del = document.createElement("button");
    del.type = "button"; del.className = "mgr-btn"; del.textContent = "Delete";
    del.setAttribute("aria-label", "Delete " + p.name);
    del.addEventListener("click", () => deleteCustom(p.id));
    li.append(name, edit, del, notes);
    pEl.list.appendChild(li);
  });
}

// Apply the selected preset everywhere: buttons, Hz, chips and (if playing) the tone.
function applyPreset() {
  updateStringLabels();
  if (activeString >= 0) { tone.setFrequency(stringFreq(activeString)); paintStrings(); }
  renderTargets();
  renderSelect();
  if (reading) rerender();
}
function selectPreset(id) {
  lockedIdx = null;                       // a lock belongs to one tuning
  autoIdx = null;
  presetId = presets.some((p) => p.id === id) ? id : "standard";
  savePresetId(presetId);
  applyPreset();
}

function buildNoteSelects() {
  for (let i = 0; i < 6; i++) {
    const s = document.createElement("select");
    s.setAttribute("aria-label", `String ${6 - i} note`);
    for (let m = MIDI_MIN[i]; m <= MIDI_MAX[i]; m++) {
      const o = document.createElement("option");
      o.value = String(m);
      o.textContent = noteLabel(m);
      s.appendChild(o);
    }
    pEl.grid.appendChild(s);
    noteSelects.push(s);
  }
}
// Returns true if a note had to be moved into the string's allowed range (legacy presets).
function fillForm(name, midi) {
  pEl.name.value = name;
  let adjusted = false;
  noteSelects.forEach((s, i) => {
    const m = Math.min(MIDI_MAX[i], Math.max(MIDI_MIN[i], midi[i]));
    if (m !== midi[i]) adjusted = true;
    s.value = String(m);
  });
  return adjusted;
}
function resetForm() {
  editingId = null;
  pEl.title.textContent = "New custom tuning";
  pEl.save.textContent = "Save tuning";
  pEl.cancel.hidden = true;
  pEl.error.textContent = "";
  fillForm("", BUILT_IN_PRESETS[0].midi);
}
function startEdit(id) {
  const p = customPresets().find((x) => x.id === id);   // built-in presets can never be edited
  if (!p) return;
  editingId = id;
  const adjusted = fillForm(p.name, p.midi);
  pEl.title.textContent = "Edit custom tuning";
  pEl.save.textContent = "Update tuning";
  pEl.cancel.hidden = false;
  pEl.error.textContent = adjusted
    ? "Some notes were outside the allowed range for their string and were moved to the nearest allowed note. Nothing changes until you save."
    : "";
  pEl.manage.open = true;
  pEl.name.focus();
}
function deleteCustom(id) {
  const p = customPresets().find((x) => x.id === id);   // built-in presets can never be deleted
  if (!p || !window.confirm(`Delete the tuning "${p.name}"?`)) return;
  presets = presets.filter((x) => x.id !== id);
  saveCustomPresets(customPresets());
  if (editingId === id) resetForm();
  renderCustomList();
  if (presetId === id) selectPreset("standard"); else renderSelect();
}
function submitForm(e) {
  e.preventDefault();
  const midi = noteSelects.map((s) => Number(s.value));
  const res = validatePreset(pEl.name.value, midi, presets, editingId);
  if (!res.ok) { pEl.error.textContent = res.error; return; }
  if (!editingId && customPresets().length >= MAX_CUSTOM) {
    pEl.error.textContent = `You can store up to ${MAX_CUSTOM} custom tunings. Delete one first.`;
    return;
  }
  let id = editingId;
  if (id) {
    presets = presets.map((p) => (p.id === id ? { id, name: res.name, midi, builtIn: false } : p));
  } else {
    id = newPresetId();
    presets.push({ id, name: res.name, midi, builtIn: false });
  }
  saveCustomPresets(customPresets());
  resetForm();
  renderCustomList();
  selectPreset(id);
  setStatus(`Saved tuning "${res.name}".`);
}

// ---- 7. wiring ------------------------------------------------------------------
buildDial();
// Crossing the phone width (rotation, window resize) redraws the dial in the other geometry.
phoneDial.addEventListener("change", () => {
  G = phoneDial.matches ? GEOMETRY.phone : GEOMETRY.wide;
  el.gauge.replaceChildren();
  buildDial();
  if ($("unicorn-horn")) { try { decorateDial(); } catch (e) { /* decoration is optional */ } }
  drawNeedle();
});
// Restore saved A4 and volume (the microphone and tone are never restarted automatically).
document.querySelector(`input[name="a4"][value="${settings.a4}"]`).checked = true;
toneEl.volume.value = String(settings.volume);
toneEl.volumeOut.textContent = settings.volume + "%";
buildNoteSelects();
resetForm();
renderSelect();
renderTargets();
renderCustomList();
drawNeedle();
el.levelGate.style.left = ((tracker.config.gateDb - LEVEL_MIN_DB) / -LEVEL_MIN_DB * 100).toFixed(1) + "%";
showIdle();
showLevel(-Infinity);
applyTheme(document.documentElement.dataset.theme, false);
initUnicorn();

el.micToggle.addEventListener("click", () => { if (audio) stop(); else start(); });
document.querySelectorAll('input[name="a4"]').forEach((r) => r.addEventListener("change", () => {
  saveA4(a4());
  if (reading) rerender();
  updateStringLabels();
  if (activeString >= 0) { tone.setFrequency(stringFreq(activeString)); paintStrings(); }
}));
buildStrings();
document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener("change", () => setMode(r.value)));
// Clicking "Reference tone" again while it is already active stops a playing tone (no mode change).
document.querySelector('input[name="mode"][value="tone"]').addEventListener("click", () => {
  if (mode === "tone" && activeString >= 0) stopTone(true);
});
toneEl.volume.addEventListener("input", () => {
  const v = Number(toneEl.volume.value);
  toneEl.volumeOut.textContent = v + "%";
  tone.setVolume(v / 100);
});
toneEl.volume.addEventListener("change", () => saveVolume(Number(toneEl.volume.value)));
toneEl.stop.addEventListener("click", () => stopTone(true));
dd.trigger.addEventListener("click", () => { if (ddIsOpen()) closeMenu(true); else openMenu(); });
dd.trigger.addEventListener("mousedown", (e) => { if (ddIsOpen()) e.preventDefault(); });   // keep focus (Safari)
dd.trigger.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); openMenu(); }
});
dd.list.addEventListener("keydown", (e) => {
  const last = ddOptions.length - 1;
  switch (e.key) {
    case "ArrowDown": setActive(Math.min(last, ddActive + 1)); break;
    case "ArrowUp": setActive(Math.max(0, ddActive - 1)); break;
    case "Home": setActive(0); break;
    case "End": setActive(last); break;
    case "Enter": case " ": chooseOption(ddActive); break;
    case "Escape": closeMenu(true); break;
    case "Tab": closeMenu(true); return;               // focus returns to the trigger, Tab then moves on
    default: return;
  }
  e.preventDefault();
});
dd.list.addEventListener("mousedown", (e) => e.preventDefault());   // clicking an option must not blur the list
dd.list.addEventListener("mouseover", (e) => { const i = ddAt(e); if (i >= 0 && i !== ddActive) setActive(i, false); });
dd.list.addEventListener("click", (e) => { const i = ddAt(e); if (i >= 0) chooseOption(i); });
dd.list.addEventListener("focusout", (e) => { if (!dd.root.contains(e.relatedTarget)) closeMenu(false); });
document.addEventListener("pointerdown", (e) => { if (ddIsOpen() && !dd.root.contains(e.target)) closeMenu(false); });
pEl.form.addEventListener("submit", submitForm);          // Enter in the name field submits
pEl.cancel.addEventListener("click", resetForm);
document.querySelectorAll('input[name="theme"]').forEach((r) => r.addEventListener("change", () => applyTheme(r.value, true)));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (activeString >= 0) stopTone(true);   // reset buttons and status, fast fade
    tone.dispose();                          // release the tone's AudioContext; never auto-resumes
    return;
  }
  if (audio && audio.ctx.state !== "running") audio.ctx.resume().catch(() => {});
});
window.addEventListener("pagehide", () => { stop(); tone.dispose(); });

// Mobile: the same microphone button (and its handlers) lives in the sticky bar; on wider
// screens it returns to the controls. Only the DOM position changes, never state.
{
  const slot = $("mic-slot");
  const controls = document.querySelector(".controls");
  const small = window.matchMedia("(max-width: 600px)");
  const place = () => { if (small.matches) slot.appendChild(el.micToggle); else controls.prepend(el.micToggle); };
  small.addEventListener("change", place);
  place();
}
