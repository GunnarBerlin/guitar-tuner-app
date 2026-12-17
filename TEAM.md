# TEAM.md

## Roles and models

| Role | Agent | Model | Effort |
|---|---|---|---|
| Chief (plans, coordinates, merges after approval, only contact for the Director) | Claude | Sonnet 5.5 | Medium |
| Worker / reviewer | Codex | GPT-6.3 Astra (fallback GPT-6.2 Sol) | Medium |
| Worker / reviewer | Antigravity (the Gemini agent) | Gemini 4 Hydrogen | Medium |

The `gemini` CLI is not installed; Antigravity is the intended Gemini agent. Author and reviewer of a change are always from different vendors.

## Orca settings (confirmed by the Director in Orca, 2026-12-17)

- Permissions: Approve for me (Auto)
- Nested worker depth: 1
- Coordinators approve worker permission prompts: enabled
- Auto-close finished workers: enabled

Do not change these without the Director's approval. Quota figures are temporary and are not recorded here (see `AGENTS.md`).

## What needs the Director's OK

- Merging into `main`, pushing, deploying.
- Commits outside an approved work package.
- Dependency or permission changes, deletions, remote requests, Orca setting changes.
- Anything outside the approved work package.

Routine worker permission prompts and worker coordination are the Chief's job. The Director communicates only through the Chief.
