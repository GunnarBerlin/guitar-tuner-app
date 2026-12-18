# NOTES.md – where the project stands

## State

- **Version 2.0.1 (local, merged into `main`, not yet pushed or published):** a mobile-only refinement of the dial on top of the published 2.0.0. Release notes below. Publication needs the Director's separate approval.
- **Published: version 2.0.0** is live at https://gunnarberlin.github.io/guitar-tuner-app/ (commit `dc51986` on `main`, pushed to `origin/main` as a fast-forward from `bffd68a`; GitHub Pages build `built`, HTTPS enforced, HTTP redirects to HTTPS). Verification: the ten application files served live were byte-identical to `dc51986`; a browser smoke test against the live HTTPS site (headless Edge with a fake microphone playing a synthetic A2 at +3 cents, not a guitar) passed 30 of 31 checks: themes and persistence, A4 432/440, presets, detection (A2, about +3 cents, in tune), tone mode stops the microphone, reference tone starts, phone layouts 390x664, 375x667 and 320x568; the one finding was a 404 for `/favicon.ico` at the domain root (the project has never had a favicon; harmless).
- Director acceptance (user-reported, not independently verified): the Director tested the Design v2, 2.0.0 and 2.0.1 previews on a real smartphone (visual and layout) and approved them, including the 2.0.1 mobile dial geometry. The phone previews ran over plain HTTP on the local network, where browsers block the microphone, so microphone detection with a real guitar is not yet confirmed.

## Release notes 2.0.1

Changed (phones only, up to 600 px wide)
- The dial is drawn as a more compact meter: the scale sweeps ±80 degrees instead of ±60 around a pivot placed higher, with radii at 86% (shorter needle and counterweight). The scale now sits near the middle of the frame (its vertical centre at about 42% of the frame height instead of 26%) at about 98% of its previous width; a large empty area below the arc is gone. Rotating the phone across 600 px redraws the dial.

Unchanged
- Desktop dial (±60 degrees), frame size, tuner height, detection, tracking, tolerances, presets, storage and all other behaviour of 2.0.0.

Verification (automated and synthetic only)
- Needle vs scale in the real app for tones from −70 to +70 cents (16 values): the needle points at the scale position of the displayed cents within 0.58 degrees, which is the existing needle dead band (0.43 degrees in 2.0.0) on the wider sweep; ±50 cents and beyond rest at the scale ends as before.
- 84 layout cases (3 themes × 4 states × 7 sizes from 320x568 to 1280x800): frame, dial box, lamps, string chips and microphone button identical to 2.0.0, no horizontal overflow; header and 160 % text 48/48; geometry switch on rotation verified with real rendering in both directions (incl. Unicorn).
- `tests/accuracy.html` unchanged result (4096 buffers meet all criteria, digest `d6db259a`), `tests/selftest.html` 574/574, `tests/presets.html` 75/75, `tests/vendor-check.html` pass, `tests/tracking.html` 67/67, Unicorn handover 55 checks, older cached `index.html` 15 checks.
- Cross-vendor review (Codex): SHIP.

## Release notes 2.0.0 (published)

New
- Design v2: smoked-glass Flat / In tune / Sharp lamps (light ivory and brass enclosure in Studio), the dial face glows in the tuning state's colour, larger dial on short phones.
- Unicorn: a hidden third theme (horn button next to the title, or type "unicorn"); never saved, Stage and Studio return to normal.
- More stable reading (`tracker.js`): isolated wrong estimates are filtered out, so the needle jumps far less; octave and sub-harmonic jumps of decaying or mixed strings are only accepted after a fresh attack and two consistent frames; decaying strings stay readable longer.
- HOLD: when the signal ends, the last reading stays for up to 4 s, dimmed and marked "HOLD", with the lamps off; a new attack takes over at once.
- In tune with hysteresis: the green window stays ±5 cents; once in tune, the reading stays in tune up to ±6 cents, so it no longer flickers at the edge.
- Far off target (more than 100 cents, for example after changing the tuning): the Flat or Sharp lamp pulses at 3 Hz and the status reads "◀◀ FLAT" / "SHARP ▶▶" (no pulsing with reduced motion).
- Accessibility: the Target line wraps at large text sizes, the Studio IN TUNE status has at least 4.5:1 contrast, held values keep at least 4.5:1.

Unchanged
- Pitch detection library (Pitchy 4.1.0, fft.js 4.0.4), RMS gate, frequency range, reference tone, presets and their storage format, all `guitarTuner.*` keys, A4 440/432 Hz.

Verification (automated and synthetic only)
- `tests/accuracy.html` unchanged result (4096 buffers meet all criteria, digest `d6db259a`), `tests/selftest.html` 574/574, `tests/presets.html` 75/75, `tests/vendor-check.html` pass, `tests/tracking.html` 67/67.
- 62 synthetic end-to-end scenarios drive the real app (quiet and decaying notes, ringing neighbour strings, hard attacks, string and octave changes, alternate tunings, 432 Hz, custom tuning, noise, hum, signal loss). The 1.0.2 rules (`TRACKER_LEGACY`) reproduce the published behaviour frame by frame; compared with 1.0.2 there are no gross wrong readings (was 26 frames in the ringing-string scenarios), edge flicker 21 → 1 state changes, no blank gaps between attacks, the green lamp goes out 0.3 s after signal loss instead of about 1 s, unchanged accuracy for clean tones, unchanged first-attack latency, no false readings from noise, hum or clicks.
- Layout: 84 cases (3 themes × 4 states × 7 sizes from 320x568 to 1280x800) with every required element visible and no horizontal overflow; header and enlarged text up to 160 % (48 cases) without stacking or overflow; LED pulse at 3 Hz in all themes, none with reduced motion.
- Theme switching and Unicorn handover: 55 checks; an older cached `index.html` with the new script: 15 checks, no errors and no stray decorations.

Deferred items from the Director's backlog, reconciled for 2.0.0 (none blocks the release)
- SHA-256 integrity of the vendored libraries: resolved. The committed files at the release candidate (`git show HEAD:vendor/<file> | sha256sum`) match the SHA-256 list in `vendor/README.md` exactly (pitchy.js, fft.js and both licences), and `vendor/` is unchanged since 1.0.2. Note: on Windows with `core.autocrlf=true` the checked-out working copy has CRLF line endings, so `sha256sum vendor/*` there gives different values; verify the committed blobs (or a Linux checkout, as GitHub Pages serves) instead. Review trigger: any change in `vendor/` (follow `vendor/README.md`).
- Idle "Hz" display: deferred (pre-existing since 1.0.x, cosmetic, not changed by 2.0.0). Without a signal the frequency shows "–" followed by the unit "Hz". Residual risk: a slightly odd look; a screen reader may read "dash Hz". Review trigger: the next UI polish release or any screen-reader test.
- Content Security Policy: deferred. GitHub Pages cannot send headers, so a CSP would be a `<meta>` policy that needs a hash for the inline early-theme script and testing in every supported browser (iOS Safari is still untested). Residual risk: no defence in depth against a future injection; today there is no third-party script, no network request and no user-supplied HTML (preset names and readings are written with `textContent`). Review trigger: adding any third-party script, CDN, analytics or user-generated content, moving to a host with header control, or the next security-focused release.
- Constant `innerHTML` in `script.js` (string-button markup): deferred. The string is a fixed literal with no user data, unchanged since 1.0.x, so there is no injection path. Residual risk: none today; it would become a sink if dynamic data were ever added. Review trigger: any change to that line, or introducing a CSP with Trusted Types.
- `.gitignore` coverage: deferred. `.env`, `.env.*`, `dist` and `out` are covered by the repository's `.gitignore`. `.claude/settings.local.json` is ignored only by the Director's global git ignore on this machine, and credential files such as `*.pem`, `*.key` or `credentials.json` are not listed. No such file exists or is tracked; the release content is unaffected. Residual risk: an accidental commit from a different machine or clone. Review trigger: before working from another machine or adding a contributor, any new tooling that writes local settings or credentials, or the next maintenance release (recommended first follow-up after 2.0.0).

Known limitations and untested
- Not verified with a real guitar and microphone; not tested on iOS Safari, Firefox or with a screen reader; landscape phones not checked.
- A previous string still ringing loudly can mask a new string (Pitchy reports a common sub-harmonic below 60 Hz; as in 1.0.2).
- A change to a different string while the previous one still sounds is shown one frame (33 ms) later (confirmation); very soft notes can scatter up to about 7.5 cents (P95) in their last, quietest part.
- The reported real-guitar offset of about +5 to +10 cents needs recordings of real instruments; the ±5 cent window is unchanged.

- Previously published: version 1.0.2 (commit `a1061a0`, later `bffd68a` with documentation only) and before that 1.0.1 (commit `6e41910`).
- 1.0.2 contents: (1) the detected note and the string buttons both use `Bb` for pitch class 10; (2) custom tunings use a per-string range (four semitones below to two above standard tuning, seven notes per string; existing stored presets stay loadable and untouched); (3) on phones up to 600 px wide and 899 px tall the tuner reading (note, cents, target, string buttons) fits on screen in tuner mode, in both themes; (4) the range text under the custom tuning form describes the new limits.
- Verification of the publication: the live files match commit `a1061a0` byte for byte, and a headless Edge run against the live HTTPS site with a fake microphone (synthetic tone, not a guitar) showed `Bb3` in Standard and Open G Minor, seven notes per custom-tuning dropdown, the new range text and the reading inside a 390x664 viewport with no console errors.
- Director acceptance (user-reported): the Director tested the live site manually on a real phone in both the Stage and Studio themes and accepted v1.0.2 as published. This is the Director's own observation; it was not independently verified.
- Open: verify on a real iOS Safari device. It is not confirmed as tested and stays open until the Director explicitly confirms it.
- Housekeeping: the temporary worktrees and branches of the 1.0.2 work package were removed after the merge. Since then the local branches `feature/design-v2`, `feature/mega-fix`, `feature/mega-fix-css`, `fix/mobile-dial-alignment` and four `experiment/*` preview branches exist (local only, kept until the Director decides).

## Existing behaviour, not a bug: preset-switch deflection

After switching tuning presets, a string tuned for the previous preset is compared with the new preset's nearest target, so large deflections are expected. Baseline `e575de9` and the integrated branch behave identically (identical synthetic tones in the real app, and an exhaustive target-selection comparison without differences). Examples (A4 = 440 Hz): B3 in Open G Minor reads +100 cents against Bb3; E4 in Open G Minor +200 cents against D4; E2 in Drop D or Open G Minor +200 cents against D2; A2 in Open E Major −200 cents against B2 (123.47 Hz). The A2 example is from the target-selection comparison, not from a run in the app. The target line always names the string the number refers to.

## Backlog (follow-ups; each needs the Director's decision first)

Items 1 to 5 were addressed in 2.0.0 (tracker, hysteresis, HOLD, Design v2, larger mobile dial); 1 to 3 still need confirmation with a real guitar.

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
