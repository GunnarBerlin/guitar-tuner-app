# Guitar Tuner

A precise, browser-based acoustic guitar tuner. Plain HTML, CSS and JavaScript,
no build step, no backend. All audio is processed locally in your browser.

**Live:** https://gunnarberlin.github.io/guitar-tuner-app/

## Features

- Real-time microphone pitch detection with needle display, note, frequency and cents deviation;
  a steadier reading that filters out isolated wrong estimates, holds the last value for a few seconds
  (marked "HOLD") and pulses the Flat or Sharp lamp when the string is more than 100 cents off
- Reference tone mode: reference tones for all six strings (exact fundamental plus upper harmonics, audible on small phone speakers) with volume control.
  The reference tone stops automatically when the page becomes hidden (e.g. when switching apps or tabs) and never resumes automatically.
  Tapping the active "Reference tone" button again stops a playing tone
- Tuning presets: Standard, Drop D, Open E Major, Open G Minor, plus custom presets, chosen from a themed dropdown (built-in and custom groups, notes shown, selected preset marked with a checkmark, keyboard accessible).
  Custom tunings allow, per string, four semitones below to two semitones above standard tuning (a supported app range, not a guarantee for your strings). B-flat is always shown as "Bb"
- Reference pitch A4 = 440 Hz or 432 Hz
- Stage (dark) and Studio (light) themes, plus a hidden Unicorn Easter-egg theme (not saved)
- Settings are saved in your browser (localStorage)

## Run locally

The app uses ES modules and the microphone, so serve it over localhost
instead of opening `index.html` directly:

With Node.js installed:

```
npx serve .
```

Then open the printed localhost address (usually http://localhost:3000).
Any other static file server works too, e.g. `python -m http.server 8000`
if Python is installed.

Microphone access requires a secure context: HTTPS (such as the GitHub Pages
link above) or `localhost`. A plain HTTP address on a local network is not a
secure context, so the browser does not offer the microphone there; reference
tones still work.

## Third-party libraries

Pitch detection uses [Pitchy](https://github.com/ianprime0509/pitchy) 4.1.0 and
[fft.js](https://github.com/indutny/fft.js) 4.0.4, both MIT licensed. Pinned
local copies, licences and sources are documented in [vendor/README.md](vendor/README.md).

## Development

The project overview is in [CLAUDE.md](CLAUDE.md); working rules in [RULES.md](RULES.md) and technical decisions in [AGENTS.md](AGENTS.md).
Version 2.0.1 (see the release notes in [NOTES.md](NOTES.md)) refines the dial on phones; 2.0.0 added the new design, the Unicorn theme and the more stable reading. The published version is recorded there too.
