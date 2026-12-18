// Reading tracker for the guitar tuner: turns raw per-frame pitch estimates into the reading
// that is displayed. Pure logic: no DOM, no audio, no side effects at import, so tests can run
// it frame by frame (tests/tracking.html).
//
// Per frame the caller passes the time (ms), the RMS level (dBFS) and Pitchy's frequency and
// clarity (0, 0 when the frame was not analysed). The tracker keeps the history of the current
// note ("series") and returns one of:
//   { kind: "live", f, clarity, newSeries }   show this reading (median of the series)
//   { kind: "held" }                          no accepted estimate for a while: keep the last
//                                             reading, marked as held (never as live)
//   { kind: "idle" }                          no signal: clear the display, the series ended
//   { kind: "none" }                          nothing changes this frame
// Every result carries `reason`: null if the estimate was accepted, otherwise why not.
//
// Parameters were chosen with synthetic end-to-end scenarios (quiet and decaying notes, ringing
// neighbour strings, attacks, string and octave changes); see NOTES.md.
import { centsBetween, median } from "./pitch-math.js";

export const TRACKER_DEFAULTS = {
  gateDb: -70,          // RMS gate: quieter frames are not analysed (dBFS)
  minHz: 60,            // accepted frequency range
  maxHz: 500,
  acceptNew: 0.93,      // clarity needed to start a note or to move to a different note
  acceptKeep: 0.90,     // lower clarity accepted for the note being tracked (a decaying string) ...
  keepCents: 40,        // ... if the estimate lies within this distance of the current reading
  resetCents: 80,       // further away than this: a different note, which needs confirmation
  confirmFrames: 2,     // consecutive consistent estimates needed to switch to a different note
  confirmCents: 25,     // "consistent": within this distance of each other ...
  confirmGapMs: 80,     // ... and from consecutive measurements
  harmonicCents: 35,    // a jump this close to 2x, 3x, 4x, 1/2, 1/3, 1/4 of the note is "harmonic" ...
  onsetDb: 4,           // ... and only accepted after a fresh attack: the level rises (by more than
  onsetMs: 250,         //     1 dB per frame) to 4 dB above the quietest of the last 6 frames, within
                        //     the last 250 ms
  medianShort: 5,       // estimates in the median while they are clear ...
  medianLong: 9,        // ... and while the newest one is weak (clarity below acceptNew)
  heldAfterMs: 300,     // no accepted estimate for this long: the reading is shown as held ...
  idleAfterMs: 4000,    // ... and cleared after this long
  legacy: false,        // true: exactly the behaviour of version 1.0.2 (for comparison tests)
};
// Version 1.0.2: one clarity threshold, any jump over 80 cents restarts the series at once,
// median of 5, display cleared 400 ms after the last accepted estimate, no held state.
export const TRACKER_LEGACY = { ...TRACKER_DEFAULTS, acceptKeep: 0.93, medianLong: 5, heldAfterMs: Infinity, idleAfterMs: 400, legacy: true };

const HARMONICS = [2, 3, 4, 1 / 2, 1 / 3, 1 / 4];

export function createTracker(options = {}) {
  const cfg = { ...TRACKER_DEFAULTS, ...options };
  let hist = [];               // accepted estimates of the current series, newest last: { f, weak }
  let lastValidAt = -Infinity;
  let held = false;
  let pend = null;             // candidate for a different note: { list, t }
  const levels = [];           // recent frame levels (dB), for attack detection
  let lastOnsetAt = -Infinity;

  function reset() { hist = []; pend = null; held = false; lastValidAt = -Infinity; levels.length = 0; lastOnsetAt = -Infinity; }
  function current() {
    const n = hist.length && hist[hist.length - 1].weak ? cfg.medianLong : cfg.medianShort;
    return median(hist.slice(-n).map((h) => h.f));
  }
  function accept(now, f, c) {
    lastValidAt = now;
    held = false;
    hist.push({ f, weak: c < cfg.acceptNew });
    if (hist.length > Math.max(cfg.medianShort, cfg.medianLong)) hist.shift();
  }
  const live = (c, newSeries) => ({ kind: "live", f: current(), clarity: c, newSeries, reason: null });
  function startSeries(now, list, c) { hist = []; pend = null; list.forEach((x) => accept(now, x, c)); return live(c, true); }
  // collects consistent candidates from consecutive frames; true once there are enough
  function confirm(now, f) {
    if (pend && now - pend.t <= cfg.confirmGapMs && Math.abs(centsBetween(f, median(pend.list))) <= cfg.confirmCents) { pend.list.push(f); pend.t = now; }
    else pend = { list: [f], t: now };
    return pend.list.length >= cfg.confirmFrames;
  }
  const isHarmonic = (ratio) => HARMONICS.some((h) => Math.abs(1200 * Math.log2(ratio / h)) <= cfg.harmonicCents);
  function noReading(now, reason, keepPending = false) {
    if (!keepPending) pend = null;              // a rejected frame breaks a run of candidates
    if (!hist.length) return { kind: cfg.legacy ? "none" : "idle", reason };
    const gap = now - lastValidAt;
    if (gap > cfg.idleAfterMs) { hist = []; pend = null; held = false; return { kind: "idle", reason }; }
    if (!held && gap > cfg.heldAfterMs) { held = true; return { kind: "held", reason }; }
    return { kind: "none", reason };
  }

  function push(now, db, f, c) {
    // attack detection runs on every frame, analysed or not
    if (levels.length && Number.isFinite(db) && db - levels[levels.length - 1] > 1 && db - Math.min(...levels) >= cfg.onsetDb) lastOnsetAt = now;
    levels.push(Number.isFinite(db) ? db : -200);
    if (levels.length > 6) levels.shift();

    if (!(db >= cfg.gateDb)) return noReading(now, "signal too quiet");
    if (!(f > 0)) return noReading(now, "no pitch found");
    if (f < cfg.minHz || f > cfg.maxHz) return noReading(now, `outside ${cfg.minHz}–${cfg.maxHz} Hz`);

    if (cfg.legacy) {
      if (c < cfg.acceptNew) return noReading(now, "clarity below threshold");
      const jump = hist.length > 0 && Math.abs(centsBetween(f, current())) > cfg.resetCents;
      if (jump) hist = [];
      accept(now, f, c);
      return live(c, jump);
    }

    if (!hist.length) {                                   // nothing tracked yet
      if (c < cfg.acceptNew) return noReading(now, "clarity below threshold");
      if (now - lastOnsetAt <= cfg.onsetMs) return startSeries(now, [f], c);   // fresh attack: at once
      return confirm(now, f) ? startSeries(now, pend.list, c) : noReading(now, "awaiting confirmation", true);
    }
    const d = centsBetween(f, current());
    const harmonic = isHarmonic(f / current());
    // held (the old note has faded): a fresh attack with a clear estimate of a different, non-harmonic
    // note takes over at once; octave and other harmonic jumps still need confirmation (see below)
    if (held && !harmonic && Math.abs(d) > cfg.keepCents && c >= cfg.acceptNew && now - lastOnsetAt <= cfg.onsetMs) return startSeries(now, [f], c);
    if (Math.abs(d) <= cfg.keepCents && c >= cfg.acceptKeep) { pend = null; accept(now, f, c); return live(c, false); }
    if (c < cfg.acceptNew) return noReading(now, "clarity below threshold");
    if (Math.abs(d) <= cfg.resetCents) { pend = null; accept(now, f, c); return live(c, false); }
    // A different note. Octave and other harmonic jumps without a new attack are detection
    // errors of a decaying or mixed signal; real changes come with an attack and are confirmed.
    if (harmonic && now - lastOnsetAt > cfg.onsetMs) { pend = null; return noReading(now, "harmonic of the current note"); }
    return confirm(now, f) ? startSeries(now, pend.list, c) : noReading(now, "awaiting confirmation", true);
  }

  return { push, reset, get held() { return held; }, config: cfg };
}

// In-tune decision with hysteresis: entering needs |c| <= inTune, staying allows up to exitCents.
export function tuneState(c, prev, inTune = 5, exitCents = 6) {
  if (Math.abs(c) <= inTune) return "intune";
  if (prev === "intune" && Math.abs(c) <= exitCents) return "intune";
  return c < 0 ? "flat" : "sharp";
}
// Far from the target (more than 100 cents, e.g. after changing the tuning): "low" | "high" | "",
// with hysteresis: it ends at 90 cents or less.
export function farState(c, prev, enter = 100, exit = 90) {
  if (c > enter || (prev === "high" && c > exit)) return "high";
  if (c < -enter || (prev === "low" && c < -exit)) return "low";
  return "";
}
