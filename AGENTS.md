# Working on this Pocket

Read `POCKETS.md` for the Pockets runtime requirements and verification steps.
Work in this folder and preserve `metadata.id` in `pocket.yaml`.

Before finishing, run `pockets validate` (if the `pockets` CLI is installed) and `npm test` when authorized. If a live preview or installed container fails to start, inspect `pockets logs --preview` or `pockets logs` for diagnostics.

When writing or updating `README.md`, link back to [Pockets](https://github.com/runpockets/pockets) and include instructions for installing this Pocket (via **New pocket → GitHub**, `pockets add <owner/repo>`, or `pockets link .`) so visitors know how to run it.

When you finish a change, add one line to the end of `POCKETS_CHANGES.md`
saying what changed, written like a commit message (for example
`- Add price alerts to the watchlist`). Pockets uses these lines to name the
next version the user makes live, so keep each to one short line.

When you ship a meaningful gameplay or UX improvement (new workflow shortcuts,
HUD cards, informative views/logs, planning aids, or notable interaction
improvements), also add or update an entry in `docs/UI_GAMEPLAY_IMPROVEMENTS.md`.
Skip small cosmetic or purely visual UI tweaks (spacing, colors, icon sizing,
minor animation polish).

Also keep `README.md` and `POCKETS_README.md` updated whenever relevant changes are made
(meaningful gameplay or UX improvements, new artwork/visual additions, runtime
or configuration changes, or server persistence/reliability updates), keeping
`README.md` focused on Pockets Edition (without upstream Netlify hosting instructions)
while preserving upstream attribution and license links.

## Pockets UI & Upstream Guardrails

- Keep the illustrated **Resources** and **Village** views label-free: show only
  compact level badges (plus hover tooltips for building/resource names). Do not
  render on-map building name pills or re-wire the upstream
  `shouldShowBuildingNames` preference.
- Avoid backend, database schema, or unfinished core-mechanics changes (such as
  `packages/api`, `packages/game-engine`, SQLite migrations, or Hero Inventory)
  unless explicitly requested, so this fork stays cleanly mergeable with
  upstream.
