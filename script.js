// Guitar tuner.
// Microphone -> AnalyserNode -> Pitchy -> pitch-math -> median filter -> display.
// Audio is analysed locally; it is never played back, recorded or transmitted.
//
// Sections: 1 configuration, 2 DOM references, 3 tuning display (needle, LEDs, status;
// receives finished readings only and never influences detection), 4 detection and
// filtering, 5 microphone control, 6 theme, 7a reference tone mode, 7 wiring.
import { frequencyToNote, centsBetween, median, rms, midiToFrequency } from "./pitch-math.js";
import { createToneGenerator } from "./tone.js";
import { PitchDetector } from "./vendor/pitchy.js";

// ---- 1. configuration (validated with a real guitar; do not change casually) ----
const CONFIG = {
  windowSize: 4096,        // samples analysed per measurement (step 3 recommendation)
  clarityThreshold: 0.90,  // Pitchy's internal MPM threshold K
  acceptThreshold: 0.93,   // minimum returned clarity for a reading to be shown
  minHz: 60,               // accepted frequency range
  maxHz: 500,
  gateDb: -70,             // RMS gate: quieter signals are not analysed (dBFS)
  medianLength: 5,         // readings in the median filter
  resetCents: 80,          // a jump larger than this starts a new median history (string switch)
  holdMs: 400,             // clear the display after this long without an accepted reading
  frameMs: 30,             // minimum time between measurements
};

// Display-only settings.
const DIAL = { cx: 200, cy: 230, rangeCents: 50 };
// Piecewise-linear scale, [cents, degrees from centre]. The region around +/-20 cents gets
// most of the dial: +/-10 uses 46% of the sweep, +/-20 uses 72%, the outer 28% is shared by
// 20..50 cents. Ticks, zones, labels and needle all go through centsToDeg().
const SCALE = [[0, 0], [10, 27.6], [20, 43.2], [50, 60]];
const IN_TUNE_CENTS = 5;       // |cents| <= 5 is "in tune"
const LED_LIMIT_CENTS = 15;    // red LEDs cover 5 < |cents| <= 15, green covers |cents| <= 5
// Needle motion: critically damped (no overshoot). The smoothing time shrinks as the needle
// is further from its target, so big moves are quick and small moves stay calm.
const NEEDLE = { fastS: 0.07, slowS: 0.22, farDeg: 12, nearDeg: 1.5, deadbandDeg: 0.5 };
// LED hold: a lit LED stays lit at least minOnMs, and lingers afterglowMs when the signal is
// lost or the reading leaves the +/-15 cent range. Only one LED is ever lit.
const LED = { minOnMs: 400, afterglowMs: 600 };
const LEVEL_MIN_DB = -80;
const THEME_KEY = "guitarTuner.theme";
const THEMES = { stage: "#0e0f11", studio: "#f1e9d8" };   // theme -> browser UI colour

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

function svgEl(name, attrs, parent) {
  const node = document.createElementNS(SVG_NS, name);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(node);
  return node;
}
// Point at radius r and angle deg (0 = straight up, positive = clockwise).
function pol(r, deg) {
  const a = (deg * Math.PI) / 180;
  return [DIAL.cx + r * Math.sin(a), DIAL.cy - r * Math.cos(a)];
}
const fx = (n) => n.toFixed(2);

let needleGroup = null;
function buildDial() {
  const svg = el.gauge;
  const { cx, cy } = DIAL;

  const defs = svgEl("defs", {}, svg);
  const grad = svgEl("radialGradient", { id: "hubGrad", cx: "35%", cy: "30%", r: "80%" }, defs);
  svgEl("stop", { offset: "0", class: "hub-hi" }, grad);
  svgEl("stop", { offset: "1", class: "hub-lo" }, grad);

  const bands = svgEl("g", {}, svg);
  const arc = (c1, c2, cls) => {
    const [x1, y1] = pol(R.band, centsToDeg(c1));
    const [x2, y2] = pol(R.band, centsToDeg(c2));
    svgEl("path", { class: "band " + cls, d: `M ${fx(x1)} ${fx(y1)} A ${R.band} ${R.band} 0 0 1 ${fx(x2)} ${fx(y2)}` }, bands);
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
  const blade = (parent, cls) => svgEl("polygon", { class: cls, points: `${cx - 2.2},${cy} ${cx + 2.2},${cy} ${cx + 0.5},${cy - R.needle} ${cx - 0.5},${cy - R.needle}` }, parent);
  const tail = (parent, cls) => svgEl("polygon", { class: cls, points: `${cx - 1.9},${cy} ${cx + 1.9},${cy} ${cx + 2.8},${cy + 24} ${cx - 2.8},${cy + 24}` }, parent);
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
function drawNeedle() {
  needleGroup.setAttribute("transform", `rotate(${needle.angle.toFixed(2)} ${DIAL.cx} ${DIAL.cy})`);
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

const CHIP_TEXT = { flat: "◀ FLAT", intune: "✓ IN TUNE", sharp: "SHARP ▶", idle: "LISTENING…", off: "MIC OFF" };
function setTunerState(state) {
  el.tuner.dataset.state = state;
  if (el.chip.dataset.state !== state) {      // only announce real changes
    el.chip.dataset.state = state;
    el.chip.textContent = CHIP_TEXT[state];
  }
}
// LEDs with a hold effect. The status chip and the needle are not delayed, only the LEDs.
const ledEls = { low: el.ledLow, ok: el.ledOk, high: el.ledHigh };
let ledLit = null;          // "low" | "ok" | "high" | null: the LED that is lit right now
let ledLitAt = 0;           // when it was lit
let ledDesired = null;      // what the current reading asks for
let ledDesiredSince = 0;    // when the request last changed
let ledTimer = 0;

function ledStateFor(c) {   // c = displayed cents, or null for no signal
  if (c === null) return null;
  if (c >= -LED_LIMIT_CENTS && c < -IN_TUNE_CENTS) return "low";
  if (c >= -IN_TUNE_CENTS && c <= IN_TUNE_CENTS) return "ok";
  if (c > IN_TUNE_CENTS && c <= LED_LIMIT_CENTS) return "high";
  return null;
}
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
  if (ledLit !== null) {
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
function setLeds(c) {
  const wanted = ledStateFor(c);
  if (wanted !== ledDesired) { ledDesired = wanted; ledDesiredSince = performance.now(); }
  updateLeds();
}
function resetLeds() {      // Stop: no afterglow
  clearTimeout(ledTimer);
  ledLit = null; ledDesired = null;
  paintLeds();
}

function showReading(n, f, clarity) {
  const c = Math.round(n.cents * 10) / 10;                       // the value that is displayed
  el.note.textContent = n.name.replace("#", "♯");
  el.octave.textContent = n.octave;
  el.cents.textContent = c === 0 ? "0.0" : (c > 0 ? "+" : "") + c.toFixed(1);   // never "-0.0"
  el.freq.textContent = f.toFixed(2);
  el.target.textContent = n.targetFreq.toFixed(2);
  el.clarity.textContent = clarity === null ? DASH : clarity.toFixed(3);
  setTunerState(c < -IN_TUNE_CENTS ? "flat" : c > IN_TUNE_CENTS ? "sharp" : "intune");
  setLeds(c);
  setNeedleTarget(centsToDeg(n.cents));
}
function showIdle() {   // neutral state: no valid signal
  el.note.textContent = DASH;
  el.octave.textContent = "";
  el.cents.textContent = DASH;
  el.freq.textContent = DASH;
  el.target.textContent = DASH;
  el.clarity.textContent = DASH;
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

// ---- 4. detection and filtering (behaviour unchanged) ---------------------------
let mode = "tuner";        // "tuner" | "tone": the microphone only runs in "tuner"
let audio = null;          // { ctx, stream, source, analyser, buffer, detector }
let starting = false;
let startToken = 0;        // identifies the live start() request; stop() invalidates pending ones
let rafId = 0;
let lastFrame = -Infinity;
let lastValidAt = -Infinity;
let history = [];          // recent accepted frequencies
let lastClarity = null;

function a4() {
  return Number(document.querySelector('input[name="a4"]:checked').value);
}

function clearReading() {
  history = [];
  lastClarity = null;
  showIdle();
}

function renderReading() {
  const f = median(history);
  const n = frequencyToNote(f, a4());
  if (!n) { clearReading(); return; }
  showReading(n, f, lastClarity);
}

function addReading(f, clarity) {
  // A big jump means a new note or string: do not blend it with the old readings.
  if (history.length && Math.abs(centsBetween(f, median(history))) > CONFIG.resetCents) history = [];
  history.push(f);
  if (history.length > CONFIG.medianLength) history.shift();
  lastClarity = clarity;
  renderReading();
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

  let reason = null;
  let f = 0, c = 0;
  if (db < CONFIG.gateDb) {
    reason = "signal too quiet";
  } else {
    [f, c] = detector.findPitch(buffer, ctx.sampleRate);
    if (!(f > 0)) reason = "no pitch found";
    else if (f < CONFIG.minHz || f > CONFIG.maxHz) reason = `outside ${CONFIG.minHz}–${CONFIG.maxHz} Hz`;
    else if (c < CONFIG.acceptThreshold) reason = "clarity below threshold";
  }

  el.raw.textContent = f > 0
    ? `${f.toFixed(2)} Hz, clarity ${c.toFixed(3)} (${reason ? "rejected: " + reason : "accepted"})`
    : `${DASH} (${reason})`;

  if (reason === null) {
    lastValidAt = now;
    addReading(f, c);
  } else if (now - lastValidAt > CONFIG.holdMs) {
    clearReading();   // stale reading: signal lost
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
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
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
    lastValidAt = -Infinity;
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
function applyTheme(name, persist) {
  if (!(name in THEMES)) name = "stage";
  document.documentElement.dataset.theme = name;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEMES[name]);
  const radio = document.querySelector(`input[name="theme"][value="${name}"]`);
  if (radio) radio.checked = true;
  if (persist) { try { localStorage.setItem(THEME_KEY, name); } catch (e) { /* storage unavailable */ } }
}

// ---- 7a. reference tone mode -------------------------------------------------------
// Standard tuning only for now (presets come later). Frequencies come from pitch-math.
const STRINGS = [
  { label: "E2", midi: 40 }, { label: "A2", midi: 45 }, { label: "D3", midi: 50 },
  { label: "G3", midi: 55 }, { label: "B3", midi: 59 }, { label: "E4", midi: 64 },
];
const TONE_HINT = "Tap a string to play its reference tone.";
const DEFAULT_VOLUME = 0.3;
const tone = createToneGenerator(DEFAULT_VOLUME);
let activeString = -1;
const stringBtns = [];
const toneEl = { strings: $("strings"), volume: $("volume"), volumeOut: $("volume-out"), stop: $("tone-stop") };

const stringFreq = (i) => midiToFrequency(STRINGS[i].midi, a4());

function buildStrings() {
  STRINGS.forEach((s, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "string-btn";
    b.setAttribute("aria-pressed", "false");
    b.innerHTML = '<span class="string-note"></span><span class="string-freq"></span><span class="string-state">Playing</span>';
    b.querySelector(".string-note").textContent = s.label;
    b.addEventListener("click", () => toggleString(i));
    toneEl.strings.appendChild(b);
    stringBtns.push(b);
  });
  updateStringLabels();
}
function updateStringLabels() {
  stringBtns.forEach((b, i) => { b.querySelector(".string-freq").textContent = stringFreq(i).toFixed(2) + " Hz"; });
}
function paintStrings() {
  stringBtns.forEach((b, i) => b.setAttribute("aria-pressed", i === activeString ? "true" : "false"));
  toneEl.stop.disabled = activeString < 0;
  setStatus(activeString < 0 ? TONE_HINT : `Playing ${STRINGS[activeString].label} – ${stringFreq(activeString).toFixed(2)} Hz.`);
}
function toggleString(i) {
  if (mode !== "tone") return;
  if (i === activeString) { stopTone(); return; }
  activeString = i;
  tone.play(stringFreq(i));      // starts the tone, or glides to the new string: never two tones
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

// ---- 7. wiring ------------------------------------------------------------------
buildDial();
drawNeedle();
el.levelGate.style.left = ((CONFIG.gateDb - LEVEL_MIN_DB) / -LEVEL_MIN_DB * 100).toFixed(1) + "%";
showIdle();
showLevel(-Infinity);
applyTheme(document.documentElement.dataset.theme, false);

el.micToggle.addEventListener("click", () => { if (audio) stop(); else start(); });
document.querySelectorAll('input[name="a4"]').forEach((r) => r.addEventListener("change", () => {
  if (history.length) renderReading();
  updateStringLabels();
  if (activeString >= 0) { tone.setFrequency(stringFreq(activeString)); paintStrings(); }
}));
buildStrings();
document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener("change", () => setMode(r.value)));
toneEl.volume.addEventListener("input", () => {
  const v = Number(toneEl.volume.value);
  toneEl.volumeOut.textContent = v + "%";
  tone.setVolume(v / 100);
});
toneEl.stop.addEventListener("click", () => stopTone(true));
document.querySelectorAll('input[name="theme"]').forEach((r) => r.addEventListener("change", () => applyTheme(r.value, true)));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && audio && audio.ctx.state !== "running") audio.ctx.resume().catch(() => {});
});
window.addEventListener("pagehide", () => { stop(); tone.dispose(); });
