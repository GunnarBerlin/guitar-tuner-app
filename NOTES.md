# NOTES.md – where the project stands

## State

- Published: version 1.0.1 is live at https://gunnarberlin.github.io/guitar-tuner-app/ (commit `6e41910`; `main` also carries the docs commit `e575de9`).
- Prepared, not published: patch release **1.0.2** on branch `GunnarBerlin/mentor-fixes` (from `e575de9`). It is not merged into `main` and not pushed; merging and pushing each need the Director's approval, followed by a live HTTPS check.
- 1.0.2 contents: (1) the detected note and the string buttons both use `Bb` for pitch class 10; (2) custom tunings use a per-string range (four semitones below to two above standard tuning, seven notes per string; existing stored presets stay loadable and untouched); (3) on phones up to 600 px wide and 899 px tall the tuner reading (note, cents, target, string buttons) fits on screen in tuner mode, in both themes; (4) the range text under the custom tuning form describes the new limits.
- Verification so far: each fix was independently cross-vendor reviewed and checked in headless Edge with a fake microphone (synthetic tones, not a guitar). The Director reported that the three fixes and the other manual checks passed in their local preview (user-reported). Nothing was independently verified on real hardware.
- Open: verify on a real iOS Safari device (not yet documented as tested).

## Existing behaviour, not a bug: preset-switch deflection

After switching tuning presets, a string tuned for the previous preset is compared with the new preset's nearest target, so large deflections are expected. Baseline `e575de9` and the integrated branch behave identically (identical synthetic tones in the real app, and an exhaustive target-selection comparison without differences). Examples (A4 = 440 Hz): B3 in Open G Minor reads +100 cents against Bb3; E4 in Open G Minor +200 cents against D4; E2 in Drop D or Open G Minor +200 cents against D2; A2 in Open E Major −200 cents against B2 (123.47 Hz). The A2 example is from the target-selection comparison, not from a run in the app. The target line always names the string the number refers to.

## Backlog (follow-ups, not in 1.0.2; each needs the Director's decision first)

1. In-tune tolerance evaluation: the green window is a fixed ±5 cents on every string. A real guitar may read about +5 to +10 cents although it sounds right (user-reported); clean synthetic tones read exactly. Evaluate the tolerance, for example per string or configurable, against recordings of real instruments.
2. Needle smoothing, including attack and release behaviour: the reading uses a median of the last 5 measurements, so the pluck transient is included; evaluate smoothing and settling after a pluck.
3. Microphone sensitivity for softly played strings: evaluate the noise gate and clarity thresholds for quiet notes on high strings.

4. Hallmark design audit (https://github.com/nutlope/hallmark): focus on the inactive Flat, In Tune and Sharp status indicators in both the Stage and Studio themes. Explore refined glass or LED styling and a more harmonious treatment of the surrounding panel, especially in Studio. Preserve the active red and green states, readability, the existing skin identities and the responsive behaviour. Broader design recommendations are presented separately for Director approval. No design implementation and no skill installation in this release.

Do not change tolerances, smoothing or detection parameters without an approved plan and real-instrument evidence.

## Next steps

1. Director decision: commit the release preparation, merge `GunnarBerlin/mentor-fixes` into `main` locally, then separately approve the push and the live HTTPS check.
2. Real-device checklist for the Director: Bb on the big note in Standard and Open G Minor; custom tuning dropdowns (seven notes each) and editing an old preset; phone reading in both themes and scrolling to the microphone button; iOS Safari.
3. Known, not part of 1.0.2: on a landscape phone of 600 px or more in width (for example 667x375) the microphone button sits below the fold, as before; one test in `tests/presets.html` compares `noteLabel` with its own implementation (reviewer nit).
4. Cleanup of the temporary worktrees and branches (`fix-presets`, `fix-phone-layout`, `review-presets`, `review-phone-layout`) only after the Director's decision.

## Future extensions (not in scope)

- Creative Tuning Generator
- Tuning preset import and export
- Favourite presets
