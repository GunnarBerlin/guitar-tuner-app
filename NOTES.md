# NOTES.md – where the project stands

## State

- Last live baseline: commit `e575de9` on `main` (docs commit on top of `6e41910`). Version 1.0.1 is live: https://gunnarberlin.github.io/guitar-tuner-app/
- Branch `GunnarBerlin/mentor-fixes` (from `e575de9`) holds the three mentor bug fixes, each independently cross-vendor reviewed. It is not merged into `main` and not pushed; both need the Director's approval.
- Fixed there: (1) the detected note and the string buttons now both use `Bb` for pitch class 10; (2) custom tunings use a per-string range (standard −4 to +2 semitones, seven notes per string), existing stored presets stay loadable and untouched; (3) on phones up to 600 px wide and 899 px tall the tuner reading (note, cents, target, string buttons) fits on screen in tuner mode, in both themes.
- Open: verify on a real iOS Safari device and real phones (nothing was verified on a real device).

## Next steps

1. Director decision: accept the work package, then approve the local merge of `GunnarBerlin/mentor-fixes` into `main`. Push is a separate approval, followed by a live HTTPS check.
2. Real-device checklist for the Director: Bb on the big note in Standard and Open G Minor; custom tuning dropdowns (seven notes each) and editing an old preset; phone reading in both themes and scrolling to the microphone button.
3. Known follow-ups, not part of this work package: the note under the custom tuning form in `index.html` still says only "two semitones above standard tuning" and should also mention the four-semitone lower limit; on a landscape phone of 600 px or more in width (for example 667x375) the microphone button sits below the fold at baseline as well; one test in `tests/presets.html` compares `noteLabel` with its own implementation (reviewer nit).
4. Cleanup of the temporary worktrees and branches (`fix-presets`, `fix-phone-layout`, `review-presets`, `review-phone-layout`) only after the Director's decision.

## Future extensions (not in scope)

- Creative Tuning Generator
- Tuning preset import and export
- Favourite presets
