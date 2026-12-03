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

- A4 = 440 Hz or 432 Hz
- Apply the selected reference frequency consistently
  to both operating modes

### Tuning Presets

- Standard tuning
- Common alternative tunings, including Drop D,
  Open E and Open G
- Selecting a preset updates all six target notes
- Built-in presets cannot be edited or deleted
- Custom presets can be created, selected, edited and deleted
- Reject empty or invalid submissions
- Provide a meaningful empty state
- Support Enter to save a new preset

### Persistence

Store the following in localStorage:

- Custom tuning presets
- Last selected tuning preset
- Selected reference frequency
- Last selected reference tone volume

Do not store audio recordings or sensitive information.

## Audio and Technical Requirements

- Use an established open-source pitch detection algorithm
- Evaluate accuracy, latency and signal clarity
- Verify the licence before integrating third-party code
- Request microphone permission only when required
- Initialize or resume the AudioContext through an explicit
  user interaction using a Start button
- Support mobile browsers, particularly iOS Safari
- Request disabled automatic gain control, noise suppression
  and echo cancellation where supported
- Process audio locally without external transmission

## User Interface

- Responsive at 1280px and 375px viewport widths
- Large, readable tuner display
- Clear visual hierarchy and consistent styling
- Accessible controls and readable contrast
- Prioritize functionality and usability before visual polish

## Development and Testing

- Test through a local web server using localhost
- Do not rely on opening index.html directly via file://
- Deploy and test on GitHub Pages using HTTPS
- Develop and verify one feature at a time
- Prioritize pitch detection accuracy
- Do not introduce additional dependencies without approval
- Do not implement unrelated features without approval
- Explain proposed changes before implementation

## Version 1.0 Status

All core features above are implemented.

Completed stretch feature:

- Stage/Studio theme switch (dark "Stage" default, light "Studio").
  The choice is saved in localStorage (`guitarTuner.theme`) and
  applied before first paint to avoid a flash.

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
- `vendor/` – pinned local copies of Pitchy 4.1.0 and fft.js 4.0.4
  (MIT, licences and sources documented in `vendor/README.md`)
- `tests/` – browser test pages (accuracy, presets, selftest,
  vendor check), run through the local web server

## Future Extensions

Not part of version 1.0:

- Creative Tuning Generator
- Tuning preset import and export
- Favourite presets

## Development Efficiency

- Keep implementation plans concise and focused.
- Prioritize working features over unnecessary optimization.
- Keep testing proportional to the complexity and risk of the task.
- Avoid extensive parameter sweeps, synthetic benchmarks and
  optimization studies unless explicitly requested.
- Prefer practical user testing for visual and UX changes.
- Read only relevant file sections using offset and limit.
- Avoid repeatedly reading entire unchanged files.
- Keep implementation reports concise.
