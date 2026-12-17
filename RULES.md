# RULES.md

## Never (without the Director's explicit approval)

- Merge into `main`, push or deploy, because `main` is the live GitHub Pages site.
- Edit `vendor/` by hand, because the files are pinned copies; upgrades follow `vendor/README.md`.
- Rename the `guitarTuner.*` localStorage keys or change the stored preset format, because users would lose their presets.
- Store audio recordings or sensitive data, because the app processes audio locally only.
- Add dependencies, frameworks, a build step, a backend or a CDN, because the app is deliberately plain.
- Read or print secret values, because there should be none and any leak is hard to undo.
- Touch existing branches, directories or the Orca hidden-project setting, because they are outside this work.
- Change Orca settings, because the team setup was agreed deliberately.
- Make remote requests without explicit approval, because every remote request leaves the local machine. The Director's approval of a push covers that push and the live HTTPS verification that belongs to it, nothing else.
- Run microphone analysis and the reference tone at the same time, because the modes are mutually exclusive.
- Skip the cross-vendor review or add providers, subscriptions or costs, because review quality and budget are the Director's call.

## Ask me first

- New features or unrelated optimizations, because scope stays tight.
- Dependency changes, because each one is a long-term cost.
- Changes to audio gain values or pitch-detection parameters, because they were tuned by listening and by test.
- Deleting files or branches, because deletion is hard to reverse.
- Any commit outside an approved work package, because commits record the Director's project history.
- Real-device checks, because only the Director has the devices.

## Always

- Test through localhost, never `file://`, because the microphone needs a secure context.
- Run the relevant `tests/` page when pitch logic or presets change, because they catch regressions cheaply.
- Run a cross-vendor review and `security-check` before committing and merging, because the author should not be the only reader.
- Verify the live site over HTTPS after every deployment (microphone, reference tones, persistence), because local success is not live success.
- Preserve existing functionality and stored user presets, because users rely on them.
- Explain a plan before implementing, and keep reports short, because the Director decides on summaries.
- Tell every worker explicitly which project documents to read before it starts (see `AGENTS.md`), because workers do not reliably load them on their own.
- Route everything through the Chief, because the Director talks only to the Chief.
