# Guitar Tuner

## Project Goal

Build a precise, responsive, browser-based acoustic guitar tuner.
The application should be intuitive, visually appealing and
suitable for real-world use by guitarists.

## Technology Stack

- Plain HTML, CSS and JavaScript
- Web Audio API
- localStorage for persistent user data
- GitHub Pages for deployment
- No framework, backend, database or build process

## Core Features

### Tuner Mode

- Real-time microphone-based pitch detection
- Large, prominent graphical needle display
- Display detected note, frequency and target note
- Display pitch deviation in cents
- Clear indication: flat, in tune or sharp
- Stable, accurate and responsive visual feedback
- The tuner display is the primary focus of the application

### Reference Tone Mode

- Sine wave generator for tuning by ear
- Six direct-access buttons, one for each guitar string
- Target frequencies follow the selected tuning preset
- Microphone analysis and tone generation must be mutually exclusive
- Dedicated volume slider using a Web Audio API GainNode
- Moderate default output volume of 30%
- Smooth fade-in and fade-out to avoid audible clicks

### Reference Frequency

- A4 = 440 Hz (default) or 432 Hz
- Apply the selected reference frequency consistently
  to both operating modes

### Tuning Presets

- Built-in: Standard, Drop D, Open E Major, Open G Minor
  (definitions in `presets.js`)
- Selecting a preset updates all six target notes
- Built-in presets cannot be edited or deleted
- Custom presets can be created, selected, edited and deleted
- Reject empty or invalid submissions
- Provide a meaningful empty state
- Support Enter to save a new preset

### Persistence

localStorage keys (all prefixed `guitarTuner.`):

- `customPresets` – custom tuning presets
- `preset` – last selected tuning preset
- `a4` – selected reference frequency
- `volume` – last selected reference tone volume
- `theme` – Stage/Studio theme

Do not store audio recordings or sensitive information.

## Audio and Technical Requirements

- Request microphone permission only when required
- Initialize or resume the AudioContext through an explicit
  user interaction using a Start button
- Support mobile browsers, particularly iOS Safari
- Process audio locally without external transmission

## Technical Decisions

- **Pitch detection:** Pitchy 4.1.0 (McLeod pitch method) with fft.js 4.0.4,
  both MIT. Accuracy was validated with synthetic signals (`tests/accuracy.html`).
- **Vendored libraries:** local pinned copies in `vendor/`, no CDN. Each file
  differs from the original by one import/export line. Do not edit by hand;
  for upgrades follow `vendor/README.md`.
- **Microphone:** mono `getUserMedia` with automatic gain control, noise
  suppression and echo cancellation requested off; the settings actually
  applied by the browser are checked and shown.
- **Note spelling:** sharps everywhere except "Bb" in Open G Minor.
- **Reference tone volume:** default 30% (`DEFAULT_VOLUME` in `presets.js`,
  matching the generator default of 0.3 in `tone.js`).
- **Storage:** every localStorage access tolerates missing or blocked
  storage and falls back to defaults.
- **Theme:** dark "Stage" (default) and light "Studio", applied before
  first paint to avoid a flash.

## User Interface

- Responsive at 1280px and 375px viewport widths
- Large, readable tuner display
- Clear visual hierarchy and consistent styling
- Accessible controls and readable contrast
- Prioritize functionality and usability before visual polish

## File Structure

- `index.html` – page markup and early theme application
- `style.css` – styling for both themes, responsive at 1280px and 375px
- `script.js` – main module: UI wiring, microphone control,
  pitch filtering, needle display, theme, tone mode, preset UI
- `pitch-math.js` – pure helpers for note, frequency and cents maths
- `presets.js` – built-in and custom presets, validation,
  localStorage persistence (no DOM, no audio)
- `tone.js` – reference tone generator (sine oscillator, fade and
  volume GainNodes)
- `vendor/` – Pitchy and fft.js (licences and sources in `vendor/README.md`)
- `tests/` – browser test pages (accuracy, presets, selftest, vendor check)

## Working Rules

- Explain proposed changes before implementation; keep plans and
  reports concise.
- Develop and verify one feature at a time.
- Do not introduce additional dependencies or unrelated features
  without approval.
- Prioritize pitch detection accuracy.
- Keep testing proportional to the complexity and risk of the task.
- Test through a local web server (localhost), not via `file://`.
- After each deployment to GitHub Pages, verify the live application
  over HTTPS (microphone, reference tones, persistence).
- Test pages in `tests/` are regression tools: run the relevant one
  when changing pitch logic or presets. Extensive benchmarks, parameter
  sweeps and optimization studies are not required for every change
  unless explicitly requested.
- Prefer practical user testing for visual and UX changes.
- Read only relevant file sections; avoid re-reading unchanged files.

## Status (Version 1.0)

All core features and the theme switch are implemented. The app is live on
GitHub Pages: https://gunnarberlin.github.io/guitar-tuner-app/

Open:

- Verify on a real iOS Safari device (not yet documented as tested)

## Known Issues

Reported observations that still need to be reproduced:

- Low-frequency reference tones are difficult to hear.
- Audio continues playing when leaving the application.

## Future Extensions

Not part of version 1.0:

- Creative Tuning Generator
- Tuning preset import and export
- Favourite presets
