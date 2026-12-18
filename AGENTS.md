# AGENTS.md – Commands and working flow

For Claude, Codex and Gemini (Antigravity). Roles and models are in `TEAM.md`, hard limits in `RULES.md`, the project overview in `CLAUDE.md`.

## The project in 5 lines

- Browser guitar tuner: microphone pitch detection plus a reference tone mode.
- Plain HTML, CSS and ES-module JavaScript with the Web Audio API.
- No framework, backend, database, build step or `package.json`.
- Pitchy and fft.js are vendored in `vendor/`.
- Live on GitHub Pages from `main`: any push to `main` goes live.
- File map: see "Folder map" in `CLAUDE.md`.

## Commands (documented, not verified)

None of these has been run as part of onboarding. They become verified results only when a work package reports them as run.

- Local server (needed for the microphone, never use `file://`): `python -m http.server 8000`, then open `http://localhost:8000/`.
- Regression pages, opened on localhost:
  - `tests/accuracy.html` when pitch logic changes
  - `tests/presets.html` when presets or their storage change
  - `tests/selftest.html` as the general self-test
  - `tests/vendor-check.html` when anything in `vendor/` is touched
  - `tests/tracking.html` when `tracker.js` (acceptance, median, hold) changes
- Read-only Git check: `git --no-optional-locks status --porcelain`
- There is no build, lint or package install step.

## Working flow

1. The Chief explains the plan; the Director approves it together with its explicit permissions.
2. The Chief explicitly instructs every worker, in its task prompt, to read the relevant project documentation before starting: at least `AGENTS.md` (including Behaviour requirements and Technical decisions), `RULES.md`, and `CLAUDE.md` for the folder map. Workers do not reliably load these on their own. Workers implement in their own Orca worktrees on feature branches.
3. Tests on localhost, then a cross-vendor review of the diff, then `security-check`. Corrections follow until all three are clean.
4. The Chief integrates on the approved development branch and updates the docs.
5. One consolidated report to the Director when the whole work package is ready for acceptance.
6. Merge into `main`: separate Director approval. Push: another separate approval. Then verify the live site over HTTPS (microphone, reference tones, persistence).

### Bounded autonomous development

After the Director approves a development plan and its explicit permissions, the Chief coordinates implementation, testing, cross-vendor reviews, corrections, integration on an approved development branch and documentation without unnecessary intermediate approvals. Local commits inside the approved work package may be authorized upfront in that plan. Security checks run before committing and before merging. Merging into `main` and pushing stay separate, mandatory Director approvals.

### Parallel work

Independent tasks may run in parallel, each with a clear owner and its own worktree. Routine worker coordination is the Chief's responsibility.

### Resource-aware allocation

Quota use reported on 2026-12-17 was Claude 3%, Codex 65%, Antigravity 82%. These are temporary values, not project settings. Prefer Claude workers for implementation where appropriate, and keep Codex and Antigravity capacity for focused cross-vendor reviews. The Chief may redistribute approved tasks among the configured agents if a quota runs out. Cross-vendor review is never waived, and no new providers, subscriptions or costs are added without Director approval.

### Real-device checks

For changes that touch audio or microphone behaviour, the Chief gives the Director a short checklist and the Director confirms on their devices before the push. iOS Safari stays an open item unless a bug involves it.

### Per agent

- Claude (Chief and workers): reads `CLAUDE.md` with its imports.
- Codex and Gemini (Antigravity): read this file first, as the Chief instructs in the task prompt. They work in their own worktree, never merge into `main` and never push.


## Behaviour requirements

Moved verbatim from the previous `CLAUDE.md` (Core Features, Audio and Technical Requirements, User Interface). These must keep working; see `RULES.md`.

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


### Audio and Technical Requirements

- Request microphone permission only when required
- Microphone access (`getUserMedia`) requires a secure context
  (HTTPS or localhost)
- Initialize or resume the AudioContext through an explicit
  user interaction using a Start button
- Support mobile browsers, particularly iOS Safari
- Process audio locally without external transmission

### User Interface

- Responsive at 1280px and 375px viewport widths
- Large, readable tuner display
- Clear visual hierarchy and consistent styling
- Accessible controls and readable contrast
- Prioritize functionality and usability before visual polish

## Technical Decisions

- **Pitch detection:** Pitchy 4.1.0 (McLeod pitch method) with fft.js 4.0.4,
  both MIT. Accuracy was validated with synthetic signals (`tests/accuracy.html`).
- **Reading tracker (`tracker.js`, pure, tested by `tests/tracking.html`):** turns Pitchy's
  per-frame estimates into the displayed reading. A new note needs clarity 0.93; the note being
  tracked continues with clarity 0.90 if within 40 cents (decaying strings stay visible longer).
  A jump of more than 80 cents needs two consecutive consistent estimates; a jump to 2x, 3x, 4x,
  1/2, 1/3 or 1/4 of the note (octave and sub-harmonic errors of decaying or mixed signals) is
  only accepted within 250 ms after a fresh attack (level rise of 4 dB), so real octave and
  string changes still pass. Median of 5 estimates, of 9 while the newest is weak. After 300 ms
  without an accepted estimate the last reading is shown as held (a fresh attack ends the hold at
  once; a different note that is an octave or other harmonic still needs two frames) (dimmed, chip "HOLD", LEDs off,
  dial glow neutral); after 4 s the display clears. `TRACKER_LEGACY` reproduces version 1.0.2
  exactly and is only used for comparison tests. RMS gate -70 dBFS and range 60-500 Hz unchanged.
- **In-tune decision:** the window stays ±5 cents (green band, LEDs, chip and note colour use the
  same decision), with hysteresis: once in tune it stays in tune up to ±6 cents.
- **Far from the target:** more than 100 cents from the target string (for example after
  changing the tuning) the lit Flat or Sharp LED pulses at 3 Hz (period 334 ms; never more than three flashes per second, so WCAG 2.3.1 holds at any zoom level; 3.5 Hz was rejected because the area criterion fails under browser zoom) and the chip reads
  "◀◀ FLAT" / "SHARP ▶▶"; it ends at 90 cents or less. Based on the real deviation, not the
  clamped needle. No pulsing with reduced motion (the chip text remains).
- **Vendored libraries:** local pinned copies in `vendor/`, no CDN. Each file
  differs from the original by one import/export line. Do not edit by hand;
  for upgrades follow `vendor/README.md`.
- **Microphone:** mono `getUserMedia` with automatic gain control, noise
  suppression and echo cancellation requested off; the settings actually
  applied by the browser are checked and shown.
- **Note spelling:** pitch class 10 is always "Bb", never "A#", everywhere: string
  buttons, target line, tone status and the detected note on the tuner. One rule,
  `spellNoteName()` in `presets.js` (used by `noteLabel()` and the tuner display). Every
  other note keeps its sharp spelling (shown with ♯ on the big note).
  `pitch-math.js` still returns sharp names internally; detection maths is unchanged.
- **Custom tuning range:** each string has its own supported range for new and edited custom
  tunings: four semitones below to two above standard tuning, exactly seven notes per string
  (`MIDI_MIN = [36, 41, 46, 51, 55, 60]` C2 F2 Bb2 D#3 G3 C4, `MIDI_MAX = [42, 47, 52, 57, 61, 66]`
  in `presets.js`). These are supported product ranges, not a guarantee of safe string tension.
  Notes must still rise from the lowest to the highest string (unchanged rule).
- **Stored custom presets:** presets saved earlier keep loading under the former, wider rule
  (C2 minimum on every string; `STORED_MIDI_MIN` in `presets.js`), so nothing a user saved is
  dropped, rewritten or migrated; they stay selectable and playable and stay byte-identical in
  storage until the user saves. Editing such a preset moves out-of-range notes to the nearest
  allowed note and shows a hint; nothing is stored until the user presses Save.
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
  first paint to avoid a flash. Only these two are persisted
  (`guitarTuner.theme`). A third theme "Unicorn" (`unicorn.css`, `[data-theme="unicorn"]`)
  is a non-persistent Easter egg: horn button in the header or typing "unicorn"
  (`applyTheme` and section 6b in `script.js`); picking Stage or Studio, or pressing the
  horn again, returns to the previous theme. After a reload the saved Stage/Studio theme applies.
- **Dial geometry:** one drawing for all themes. Wider than 600 px: ±60 degree meter, pivot at
  the bottom. Up to 600 px: compact ±80 degree meter, pivot higher, radii at 86% (`GEOMETRY` in
  `script.js`). Marks, labels and needle share the angle factor; `centsToDeg()`, the needle
  animation and tracking work in base degrees, so geometry never changes readings.
- **LED indicators and dial glow (Stage, Studio):** smoked-glass lenses in a bezel
  lamp window (dark in Stage, light ivory and brass in Studio), tokens `--lens-*`,
  `--lamp-*`; the dial face glows in the state colour (`--glow-flat/-intune/-sharp`,
  driven by `.tuner[data-state]`, idle neutral). Presentation only; the lamp strip keeps its
  v1.0.2 height (bezel compensated in padding).
