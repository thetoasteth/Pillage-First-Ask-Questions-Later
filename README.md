<p align="center">
  <picture>
    <source media="(min-width: 768px)" srcset="./.github/assets/landing/readme-logo-desktop.svg">
    <img src="./.github/pillage-first-logo.svg" width="70%" alt="Pillage First! (Ask Questions Later) logo">
  </picture>
</p>

# Pillage First! (Ask Questions Later) — Pockets Edition

An open-source, single-player browser strategy game inspired by Travian, packaged for [**Pockets**](https://github.com/runpockets/pockets) with server-side `/data` persistence, automatic cross-device sync, illustrated valley & village artwork, and quality-of-life HUD improvements.

Build villages, manage resources, train troops, send your hero on adventures, and wage war at your own pace — with zero accounts, zero pay-to-win mechanics, and SQLite world saves that stay compatible with upstream [**Pillage First!**](https://github.com/jurerotar/Pillage-First-Ask-Questions-Later).

|                       Illustrated Resources Valley                       |                 Illustrated Village (Romans)                  |
| :----------------------------------------------------------------------: | :-----------------------------------------------------------: |
| ![Resources Valley](./apps/web/public/illustrations/valley-backdrop.jpg) | ![Roman Village](./docs/artwork/previews/village-romans.webp) |

|                             Spartans                              |                              Egyptians                              |                             Gauls                              |                             Huns                             |
| :---------------------------------------------------------------: | :-----------------------------------------------------------------: | :------------------------------------------------------------: | :----------------------------------------------------------: |
| ![Spartan Village](./docs/artwork/previews/village-spartans.webp) | ![Egyptian Village](./docs/artwork/previews/village-egyptians.webp) | ![Gaulish Village](./docs/artwork/previews/village-gauls.webp) | ![Hunnic Village](./docs/artwork/previews/village-huns.webp) |

> See [POCKETS_README.md](./POCKETS_README.md) for the full 37-building & 6-tribe artwork gallery, and [docs/UI_GAMEPLAY_IMPROVEMENTS.md](./docs/UI_GAMEPLAY_IMPROVEMENTS.md) for the complete list of gameplay and UX improvements.

---

## Run in Pockets

Install [**Pockets**](https://github.com/runpockets/pockets), then add this Pocket using any of the following:

- **In Pockets UI:** choose **New pocket → GitHub** and select `thetoasteth/Pillage-First-Ask-Questions-Later` (`pockets-integration`).
- **Via Pockets CLI:**

  ```sh
  pockets add thetoasteth/Pillage-First-Ask-Questions-Later
  ```

- **From a local clone:**

  ```sh
  pockets link .
  ```

  Then click **Build & start** in Pockets.

---

## What Pockets Edition Adds

- **Server-side persistence (`/data`):** Worlds, SQLite databases, Tavern progress, uploads, and auto-generated secrets persist under `DATA_DIR` (default `/data`), shared across browsers and devices.
- **Automatic cross-device sync:** Switch between desktop, tablet, and phone with zero-click handoff — clean tabs automatically yield their lease when closed or hidden, active tabs flush pending edits automatically when you open the game elsewhere, and paused tabs resume automatically when you return. If the server drops out, the open game reconnects by itself without needing another action. Up to five rolling server backups are kept before every snapshot replacement.
- **Adaptive play modes:** **Auto** (default) runs local browser SQLite on high-latency HTTPS connections and direct **Server** mode on fast LAN / plain HTTP hosts (such as mobile browsers on a local IP). Switch modes or recover a backup anytime in **Preferences → Pocket sync & local play**.
- **Illustrated artwork & drag-to-swap village:** Walled/unwalled valley and village backdrops with composition-aware layered resource terrain overlays across all 13 village types (`4446`–`00018`), foreground wall occlusion and courtyard roads woven around the building circles, all 37 village buildings across 6 tribe packs (Romans, Spartans, Egyptians, Teutons, Gauls, Huns — all 150 sprites unified in calm, wall-matched, flippable `2.5:1` Shallow Symmetric Dimetric with symmetrical Main Buildings, carved side emblems on major halls, and balanced Great vs. standard building sizing) + 4 resource biomes, and two evenly spaced concentric courtyard circles where you can drag-and-snap to move/swap (including the Rally Point) or flip buildings horizontally directly on the map.
- **Illustrated landing, world picker & world creation:** Tribe previews on the landing page, a world picker showing each world's village as you left it, and one-tap tribe, speed and map size choices when creating a world.
- **Illustrated getting started guide & FAQ:** A first-hour walkthrough with tribes and building requirements, plus answers on saves, devices, backups and updates for Pockets.
- **HUD, Map & mobile ergonomics:** Instant Map preloading, auto-collapsing Construction and Troop Training queue HUDs with lock-open toggles, merchant arrival badges, Marketplace **Fill to capacity** with overflow and build queue warnings, scheduled-upgrade resource shortfall warnings that count incoming deliveries, zoomed pan-able mobile Resources/Village views, one-click **Open in simulator** from map oases, and full keyboard shortcuts (`?`).
- **Optional Tavern mini-games:** Achievement-unlocked **Pillage 2048**, **Tavern Dice** (Farkle), and **Crack the Vault** (Mastermind) persisted in `/data/tavern.json` without touching game balance or world saves.

---

## Runtime & Configuration

- **Single non-root container:** Multi-stage `node:24-alpine` build serving the web app and Node SQLite game-engine workers on `0.0.0.0:8080` with `GET /health` and Brotli/gzip compression.
- **Self-contained:** No outbound `previewApis` or external services required.
- **Optional `runtimeVariables`** (secrets auto-generate in `DATA_DIR` when unset):
  - `API_TOKEN` _(secret)_ — Admin token (32+ chars) for `/bugs`.
  - `UPLOAD_URL_SECRET` _(secret)_ — Signing secret (32+ chars) for chunked world uploads.
  - `PUBLIC_BASE_URL` _(plain)_ — External origin for signed upload URLs behind a reverse proxy.
  - `ALLOWED_ORIGIN` _(plain)_ — Comma-separated extra origins allowed for `/api/*` CORS.
  - `UPLOAD_LINK_TTL_MINUTES` _(plain)_ — Upload link expiry in minutes (default `1440`; `0` disables expiry).

### Local Verification

```sh
npm test                  # Server, persistence, and two-device sync tests
npm run test:sync:browser # Real two-browser Playwright SQLite sync test (requires built client & engine)
```

---

## Upstream & License

Forked from [**Pillage First! (Ask Questions Later)**](https://github.com/jurerotar/Pillage-First-Ask-Questions-Later) created by Jure Rotar and [contributors](./CONTRIBUTORS.md). Core game mechanics and SQLite world schemas remain upstream-compatible so `.sqlite3` exports can move cleanly between builds.

Licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0-or-later)**. See [LICENSE.md](./LICENSE.md) for details.
