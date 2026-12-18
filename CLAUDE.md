# Guitar Tuner

Precise, responsive, browser-based acoustic guitar tuner for real-world use by guitarists. Plain HTML, CSS and JavaScript with the Web Audio API and localStorage. No framework, backend, database or build step. Live on GitHub Pages: https://gunnarberlin.github.io/guitar-tuner-app/

## What it does

- **Tuner:** microphone pitch detection, large needle display, note, frequency, target note, cents, flat / in tune / sharp.
- **Reference tone:** harmonic tone per string for tuning by ear, volume slider (default 30%), fade in/out, mutually exclusive with the microphone.
- **A4:** 440 Hz (default) or 432 Hz in both modes.
- **Presets:** built-in Standard, Drop D, Open E Major, Open G Minor; custom presets can be created, edited and deleted.
- **Theme:** dark "Stage" (default) and light "Studio". A third experimental theme "Unicorn" (Holo terminal, `unicorn.css`) is an Easter egg (horn button next to the title, or typing "unicorn"); it is never stored. Responsive at 1280px and 375px.
- **Storage:** localStorage keys `guitarTuner.customPresets`, `.preset`, `.a4`, `.volume`, `.theme`. No audio or sensitive data is stored.

## Folder map

- `index.html` – markup and early theme application
- `style.css` – Stage and Studio themes, responsive
- `unicorn.css` – the Unicorn Easter-egg theme (scoped to `[data-theme="unicorn"]`)
- `script.js` – UI wiring, microphone, needle, LEDs, theme, tone mode, preset UI and dropdown, page visibility
- `pitch-math.js` – note, frequency and cents maths
- `tracker.js` – reading tracker: acceptance, note changes, median, hold (pure, no DOM)
- `presets.js` – built-in and custom presets, validation, persistence
- `tone.js` – reference tone generator
- `vendor/` – Pitchy and fft.js (pinned, do not edit)
- `tests/` – browser test pages (accuracy, presets, selftest, tracking, vendor check)

## How the Director likes to work

- Talks only to the Chief. Plans are explained before implementation; reports are short.
- One feature at a time, testing proportional to risk, practical user testing for visual and UX changes.
- Pitch detection accuracy comes first. No unrelated features or optimizations.

## Status (version 2.0.1; 2.0.0 is published)

Version 2.0.0 (published) added Design v2, the Unicorn Easter-egg theme and the reading tracker (stable needle, HOLD, in-tune hysteresis, far-off-target pulse). Version 2.0.1 refines the dial geometry on phones (compact ±80 degree meter, scale near the frame centre); release notes in `NOTES.md`. Version 1.0.2 fixed the mentor's three bug reports; 1.0.1 added the reference-tone and dropdown work. Which version is published is recorded in `NOTES.md`. Open: real-guitar verification and iOS Safari.

## Known issues

The mentor's three bug reports (note spelling, custom tuning range, phone layout) are fixed; see `NOTES.md` for state and open items.

@RULES.md
@AGENTS.md
@TEAM.md
