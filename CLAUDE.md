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

- Harmonic-enriched tone generator for tuning by ear (exact fundamental
  plus harmonics 2-6, see Technical Decisions)
- Six direct-access buttons, one for each guitar string
- Target frequencies follow the selected tuning preset
- Microphone analysis and tone generation must be mutually exclusive
- Dedicated volume slider using a Web Audio API GainNode
- Moderate default output volume of 30%
- Smooth fade-in and fade-out to avoid audible clicks
- A playing tone is stopped when the page becomes hidden and never
  resumes automatically
- Clicking the already-selected Reference Tone mode button stops a
  playing tone (the mode stays selected)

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
- The selector is a custom themed dropdown (a listbox, not a native
  select), shared by both modes: Built-in and Custom groups, preset name
  plus notes, a checkmark on the selected preset, keyboard support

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
- Microphone access (`getUserMedia`) requires a secure context
  (HTTPS or localhost)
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
- **Reference tone waveform:** a `PeriodicWave` with default normalization
  instead of a pure sine, so small smartphone speakers can reproduce the
  upper partials of low strings. Sine-phase coefficients (`WAVE_IMAG` in
  `tone.js`, index 0 = DC): `[0, 1.0, 0.5, 0.35, 0.25, 0.15, 0.10]`, i.e.
  fundamental plus harmonics 2-6; `WAVE_REAL` is all zeros. All partials are
  exact integer multiples, so the fundamental stays at the target frequency.
  Normalization puts the fundamental at about 63.2% of the former sine
  amplitude (about -4 dB).
- **Reference tone gain curve:** `gainFor(v) = v^GAIN_EXPONENT` with
  `GAIN_EXPONENT = 0.9595` (input clamped to 0..1), replacing the former
  `v²`. 0% gives 0, 100% gives 1; the 30% default gives gain 0.315.
- **Reference tone string compensation:** `STRING_COMP_DB = [4, 3, 2, 0, 0, -1.84]`
  in `script.js`, in dB by string index from low E (index 0) to high E
  (index 5), applied by position so it also follows alternative presets.
  Passed as `tone.play(freq, compDb)`. Master gain is
  `min(1, gainFor(volume) * compensation)`: it is capped at 1, so the output
  cannot clip at any volume, and the boost of the low strings fades out at
  high volumes (low E: full boost up to about 62% slider). Values were
  chosen by listening on a smartphone, not by measurement.
- **Audio lifecycle:** when the page becomes hidden (`visibilitychange` with
  `document.hidden`, e.g. screen lock, switching app or tab), an active
  reference tone is stopped with `stopTone(true)` (resetting the string
  buttons and status) and `tone.dispose()` releases the tone's AudioContext;
  the handler then returns. When the page is visible again nothing
  tone-related resumes: the user must start a tone explicitly. The existing
  resume of a suspended microphone AudioContext on becoming visible is
  unchanged.
- **`tone.dispose()`:** it now reads the current fade gain, anchors it, ramps
  it linearly to exactly 0 over 6 ms (`DISPOSE_FADE_S`) and closes the
  context after 40 ms (previously an exponential fade and a 120 ms timeout).
  It still resets state, nulls the nodes, stops the oscillator and closes
  the context.
- **`pagehide`:** the handler itself is unchanged (`stop()` for the
  microphone and `tone.dispose()`); it remains as the fallback for
  navigation and closing, and it uses the modified `dispose()` above.
- **Preset dropdown:** custom listbox (markup in `index.html`, `.dd-*` styles
  in `style.css`, logic around `renderSelect()` in `script.js`). The listbox
  itself takes focus and carries `aria-activedescendant`; `aria-selected`
  marks the real selection, separate from the keyboard-active option. It
  uses the existing theme variables, and selection still goes through
  `selectPreset()`.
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
  pitch filtering, needle display, theme, tone mode, preset UI and
  tuning dropdown, page-visibility handling
- `pitch-math.js` – pure helpers for note, frequency and cents maths
- `presets.js` – built-in and custom presets, validation,
  localStorage persistence (no DOM, no audio)
- `tone.js` – reference tone generator (harmonic PeriodicWave oscillator,
  fade and volume GainNodes, gain curve and string compensation cap)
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
  Microphone tests need HTTPS or localhost: a plain-HTTP LAN address is not
  a secure context.
- After each deployment to GitHub Pages, verify the live application
  over HTTPS (microphone, reference tones, persistence).
- Test pages in `tests/` are regression tools: run the relevant one
  when changing pitch logic or presets. Extensive benchmarks, parameter
  sweeps and optimization studies are not required for every change
  unless explicitly requested.
- Prefer practical user testing for visual and UX changes.
- Read only relevant file sections; avoid re-reading unchanged files.

## Status (Version 1.0.1)

All core features and the theme switch are implemented. Version 1.0.1 adds
improved reference-tone audibility, the audio lifecycle fix, the tuning
dropdown and the Reference Tone mode button toggle. The app is live on
GitHub Pages: https://gunnarberlin.github.io/guitar-tuner-app/

Open:

- Verify on a real iOS Safari device (not yet documented as tested)

## Known Issues

None currently reported.

## Future Extensions

Not part of version 1.0:

- Creative Tuning Generator
- Tuning preset import and export
- Favourite presets
