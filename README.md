# Guitar Tuner

A precise, browser-based acoustic guitar tuner. Plain HTML, CSS and JavaScript,
no build step, no backend. All audio is processed locally in your browser.

**Live:** https://gunnarberlin.github.io/guitar-tuner-app/

## Features

- Real-time microphone pitch detection with needle display, note, frequency and cents deviation
- Reference tone mode: reference tones for all six strings (exact fundamental plus upper harmonics, audible on small phone speakers) with volume control
- Tuning presets: Standard, Drop D, Open E Major, Open G Minor, plus custom presets
- Reference pitch A4 = 440 Hz or 432 Hz
- Stage (dark) and Studio (light) themes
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

## Third-party libraries

Pitch detection uses [Pitchy](https://github.com/ianprime0509/pitchy) 4.1.0 and
[fft.js](https://github.com/indutny/fft.js) 4.0.4, both MIT licensed. Pinned
local copies, licences and sources are documented in [vendor/README.md](vendor/README.md).

## Development

Project rules and technical decisions are in [CLAUDE.md](CLAUDE.md).
