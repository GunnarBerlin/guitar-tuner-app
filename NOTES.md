# NOTES.md – where the project stands

## State

- Quality improvements (local, not merged, not published): branch `feature/mega-fix` (worktree `mega-fix`, based on the accepted Design v2 commit `9464391`). New reading tracker (`tracker.js`): confirmed note changes, octave and sub-harmonic protection, weaker estimates continue a tracked note, a dimmed "HOLD" state instead of a quick blank (held up to 4 s, a new attack takes over at once), in-tune hysteresis (±5 enter, ±6 leave), LED pulsing at 3 Hz when more than 100 cents from the target (3.5 Hz was requested, but WCAG 2.3.1 compliance could not be shown under browser zoom); larger mobile dial, Target row wraps at large text sizes, Studio IN TUNE contrast ≥ 4.5:1. Evidence: synthetic end-to-end scenarios driving the real app (62 scenarios, baseline `9464391` vs new; the legacy configuration reproduces the baseline frame by frame). Not yet verified with a real guitar or on real devices. Known limits: a previous string still ringing loudly can mask a new string (Pitchy returns a common sub-harmonic below 60 Hz; unchanged from 1.0.2); a change to a different string is shown one frame (33 ms) later than before (confirmation).

- Design v2 (local, not merged, not published): the branch `feature/design-v2` (worktree `design-v2`, based on `bffd68a`) integrates the Director-approved design combination: smoked-glass LED indicators with a light Studio lamp enclosure, a state-dependent dial glow in Stage and Studio, and the non-persistent Unicorn Easter-egg theme. Presentation and theme management only; no change to detection, audio, tuning, presets or storage. Published `main` and v1.0.2 are unchanged; no version bump. Open: real-device checks (iOS Safari), real microphone, keyboard and screen-reader checks by hand.

- Published: version **1.0.2** is live at https://gunnarberlin.github.io/guitar-tuner-app/ (commit `a1061a0` on `main`, pushed to `origin/main`; GitHub Pages build `built`, HTTPS enforced). The previous published version was 1.0.1 (commit `6e41910`).
- 1.0.2 contents: (1) the detected note and the string buttons both use `Bb` for pitch class 10; (2) custom tunings use a per-string range (four semitones below to two above standard tuning, seven notes per string; existing stored presets stay loadable and untouched); (3) on phones up to 600 px wide and 899 px tall the tuner reading (note, cents, target, string buttons) fits on screen in tuner mode, in both themes; (4) the range text under the custom tuning form describes the new limits.
- Verification of the publication: the live files match commit `a1061a0` byte for byte, and a headless Edge run against the live HTTPS site with a fake microphone (synthetic tone, not a guitar) showed `Bb3` in Standard and Open G Minor, seven notes per custom-tuning dropdown, the new range text and the reading inside a 390x664 viewport with no console errors.
- Director acceptance (user-reported): the Director tested the live site manually on a real phone in both the Stage and Studio themes and accepted v1.0.2 as published. This is the Director's own observation; it was not independently verified.
- Open: verify on a real iOS Safari device. It is not confirmed as tested and stays open until the Director explicitly confirms it.
- Housekeeping: the temporary worktrees and branches of the 1.0.2 work package were removed after the merge (all were clean and fully contained in `main`). Only `main` and `feature/reference-tone` remain.

## Existing behaviour, not a bug: preset-switch deflection

After switching tuning presets, a string tuned for the previous preset is compared with the new preset's nearest target, so large deflections are expected. Baseline `e575de9` and the integrated branch behave identically (identical synthetic tones in the real app, and an exhaustive target-selection comparison without differences). Examples (A4 = 440 Hz): B3 in Open G Minor reads +100 cents against Bb3; E4 in Open G Minor +200 cents against D4; E2 in Drop D or Open G Minor +200 cents against D2; A2 in Open E Major −200 cents against B2 (123.47 Hz). The A2 example is from the target-selection comparison, not from a run in the app. The target line always names the string the number refers to.

## Backlog (follow-ups, not in 1.0.2; each needs the Director's decision first)

1. In-tune tolerance evaluation: the green window is a fixed ±5 cents on every string. A real guitar may read about +5 to +10 cents although it sounds right, and the needle and the indicators fluctuate into the red region even when the played note is very close to the target (both user-reported on real devices; clean synthetic tones read exactly and steadily). Evaluate the tolerance, for example per string or configurable, against recordings of real instruments.
2. Needle smoothing, including attack and release behaviour: the reading uses a median of the last 5 measurements, so the pluck transient is included, and the needle and indicators visibly fluctuate into the red region near the target (user-reported). Evaluate smoothing, hysteresis and settling after a pluck.
3. Microphone sensitivity for softly played strings: evaluate the noise gate and clarity thresholds for quiet notes on high strings.
4. Hallmark design audit (https://github.com/nutlope/hallmark): focus on the inactive Flat, In Tune and Sharp status indicators in both the Stage and Studio themes. Explore refined glass or LED styling and a more harmonious treatment of the surrounding panel, especially in Studio. Preserve the active red and green states, readability, the existing skin identities and the responsive behaviour. Broader design recommendations are presented separately for Director approval. No design implementation and no skill installation in this release.
5. Mobile dial space: since the layout fix the mobile dial no longer fills its surrounding frame as well as before (user-reported). In a future release improve readability and the use of the available space while preserving the mobile clipping fix (the reading must stay fully on screen on the supported phone sizes in both themes).

Do not change tolerances, smoothing or detection parameters without an approved plan and real-instrument evidence.

## Next steps

1. Decide which backlog items to plan next. Each needs an approved plan; items 1 to 3 need real-instrument evidence first.
2. Real-device checks still open: iOS Safari.
3. Known, not part of 1.0.2: on a landscape phone of 600 px or more in width (for example 667x375) the microphone button sits below the fold, as before; one test in `tests/presets.html` compares `noteLabel` with its own implementation (reviewer nit).

## Future extensions (not in scope)

- Creative Tuning Generator
- Tuning preset import and export
- Favourite presets
