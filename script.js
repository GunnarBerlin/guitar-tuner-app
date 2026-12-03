// Guitar tuner: live pitch detection prototype.
// Microphone -> AnalyserNode -> Pitchy -> pitch-math. Audio is analysed locally;
// it is never played back, recorded or transmitted.
import { frequencyToNote, centsBetween, median, rms } from "./pitch-math.js";
import { PitchDetector } from "./vendor/pitchy.js";

const CONFIG = {
  windowSize: 4096,        // samples analysed per measurement (step 3 recommendation)
  clarityThreshold: 0.90,  // Pitchy's internal MPM threshold K
  acceptThreshold: 0.93,   // minimum returned clarity for a reading to be shown
  minHz: 60,               // accepted frequency range
  maxHz: 500,
  gateDb: -70,           // RMS gate: quieter signals are not analysed (dBFS)
  medianLength: 5,         // readings in the median filter
  resetCents: 80,          // a jump larger than this starts a new median history (string switch)
  holdMs: 400,             // clear the display after this long without an accepted reading
  frameMs: 30,             // minimum time between measurements
};

const $ = (id) => document.getElementById(id);
const el = {
  status: $("status"), start: $("start"), stop: $("stop"),
  note: $("note"), cents: $("cents"), freq: $("freq"), target: $("target"),
  clarity: $("clarity"), level: $("level"), meter: $("meter"),
  raw: $("raw"), audio: $("audio"), mic: $("mic"),
};

let audio = null;          // { ctx, stream, source, analyser, buffer, detector }
let starting = false;
let rafId = 0;
let lastFrame = -Infinity;
let lastValidAt = -Infinity;
let history = [];          // recent accepted frequencies
let lastClarity = null;

const DASH = "–";

function setStatus(text, isError = false) {
  el.status.textContent = text;
  el.status.classList.toggle("error", isError);
}

function a4() {
  return Number(document.querySelector('input[name="a4"]:checked').value);
}

// ---- display -------------------------------------------------------------
function showLevel(db) {
  el.level.textContent = Number.isFinite(db) ? db.toFixed(1) : "-∞";
  el.meter.value = Number.isFinite(db) ? Math.max(-80, db) : -80;
}

function clearReading() {
  history = [];
  lastClarity = null;
  el.note.textContent = DASH;
  el.cents.textContent = DASH;
  el.freq.textContent = DASH;
  el.target.textContent = DASH;
  el.clarity.textContent = DASH;
}

function renderReading() {
  const f = median(history);
  const n = frequencyToNote(f, a4());
  if (!n) { clearReading(); return; }
  el.note.textContent = n.label;
  const cents = Math.round(n.cents * 10) / 10;   // avoids showing "-0.0"
  el.cents.textContent = cents === 0 ? "0.0" : (cents > 0 ? "+" : "") + cents.toFixed(1);
  el.freq.textContent = f.toFixed(2);
  el.target.textContent = n.targetFreq.toFixed(2);
  el.clarity.textContent = lastClarity === null ? DASH : lastClarity.toFixed(3);
}

function addReading(f, clarity) {
  // A big jump means a new note or string: do not blend it with the old readings.
  if (history.length && Math.abs(centsBetween(f, median(history))) > CONFIG.resetCents) history = [];
  history.push(f);
  if (history.length > CONFIG.medianLength) history.shift();
  lastClarity = clarity;
  renderReading();
}

// ---- measurement loop ----------------------------------------------------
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

// ---- microphone ----------------------------------------------------------
function micErrorMessage(e) {
  switch (e && e.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Microphone access was denied. Allow it in the browser's site settings, then press Start again.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No microphone was found. Connect one and press Start again.";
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
  el.start.disabled = true;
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
      if (ctx.state !== "running") setStatus(`Audio is ${ctx.state}. Return to this tab or press Stop and Start.`);
      else setStatus("Listening… play a string.");
    });

    audio = { ctx, stream, source, analyser, detector, buffer: new Float32Array(CONFIG.windowSize) };
    el.audio.textContent = `${ctx.sampleRate} Hz sample rate, ${CONFIG.windowSize}-sample window (${(1000 * CONFIG.windowSize / ctx.sampleRate).toFixed(1)} ms)`;
    el.mic.textContent = describeMicSettings(track);
    lastValidAt = -Infinity;
    lastFrame = -Infinity;
    clearReading();
    el.stop.disabled = false;
    setStatus("Listening… play a string.");
    rafId = requestAnimationFrame(frame);
  } catch (e) {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (ctx) ctx.close().catch(() => {});
    audio = null;
    el.start.disabled = false;
    setStatus(e.name === "Unsupported"
      ? "Microphone access is not available here. Open this page over HTTPS or on localhost in a current browser."
      : micErrorMessage(e), true);
  } finally {
    starting = false;
  }
}

function stop(message = "Stopped.") {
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
  showLevel(-Infinity);
  el.raw.textContent = DASH;
  el.audio.textContent = DASH;
  el.mic.textContent = DASH;
  el.start.disabled = false;
  el.stop.disabled = true;
  setStatus(message);
}

// ---- wiring --------------------------------------------------------------
el.start.addEventListener("click", start);
el.stop.addEventListener("click", () => stop());
document.querySelectorAll('input[name="a4"]').forEach((r) => r.addEventListener("change", () => { if (history.length) renderReading(); }));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && audio && audio.ctx.state !== "running") audio.ctx.resume().catch(() => {});
});
window.addEventListener("pagehide", () => stop());
