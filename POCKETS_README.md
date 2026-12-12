# Pillage First! (Ask Questions Later) — Pockets Edition

This branch (`pockets-integration`) packages [**Pillage First! (Ask Questions Later)**](https://github.com/jurerotar/Pillage-First-Ask-Questions-Later) as a self-hosted [**Pockets**](https://github.com/runpockets/pockets) app with server-side `/data` persistence, hand-painted village & valley artwork, and quality-of-life HUD improvements — while keeping upstream's `README.md` content (below the top Pockets banner), core game mechanics, and SQLite save schema intact for clean upstream collaboration.

> For upstream project info, motivation, and community links, see the original [README.md](./README.md).  
> For detailed UX and gameplay feature notes, see [docs/UI_GAMEPLAY_IMPROVEMENTS.md](./docs/UI_GAMEPLAY_IMPROVEMENTS.md).

---

## Run in Pockets

Install [Pockets](https://github.com/runpockets/pockets), then add this Pocket using any of the following:

- **In Pockets UI:** **New pocket → GitHub** and select `thetoasteth/Pillage-First-Ask-Questions-Later` (branch `pockets-integration`)
- **Via Pockets CLI:**
  ```bash
  pockets add thetoasteth/Pillage-First-Ask-Questions-Later
  ```
- **From a local clone:**
  ```bash
  pockets link .
  ```
  Then click **Build & start** in Pockets.

### Runtime & Configuration

- **Single non-root container:** `Containerfile` builds both the web frontend and Node game-engine server on `node:24-alpine`, serving on `0.0.0.0:8080` with a `GET /health` check.
- **Persistent storage (`/data`):** Worlds, SQLite databases, uploads, and auto-generated secrets are persisted under `DATA_DIR` (defaults to `/data`), shared across browsers and devices instead of being tied to a single browser's OPFS storage.
- **Declared `previewApis`:** `discord.com` (fetches the public member count for the community Discord invite badge).
- **Declared `runtimeVariables`** (all optional; secrets auto-generate and persist in `DATA_DIR` when unset):
  - `API_TOKEN` *(secret)* — Admin token (32+ chars) for managing bug reports and stats at `/bugs`.
  - `UPLOAD_URL_SECRET` *(secret)* — Signing secret (32+ chars) for chunked game-world upload URLs.
  - `PUBLIC_BASE_URL` *(plain)* — Optional external origin for signed upload URLs behind a reverse proxy.
  - `ALLOWED_ORIGIN` *(plain)* — Optional comma-separated list of extra origins allowed for `/api/*` CORS.
  - `UPLOAD_LINK_TTL_MINUTES` *(plain)* — Upload link lifetime in minutes (default `1440`; `0` disables expiry).

---

## Visual Improvements

### Illustrated Valley & Village Backdrops

Flat circular placeholders on the **Resources** and **Village** views have been replaced with hand-painted 16:10 backdrops that dynamically reflect whether your City Wall is built (`level 0` vs `level 1+`), with y-sorted building layers, theme-aware opaque tooltips, and dark-mode-safe artwork.

| Resources Valley (Walled) | Resources Valley (Unwalled) |
| :---: | :---: |
| ![Resources Valley Walled](./apps/web/public/illustrations/valley-backdrop.jpg) | ![Resources Valley Unwalled](./apps/web/public/illustrations/valley-backdrop-unwalled.jpg) |

| Village Courtyard (Walled) | Village Courtyard (Unwalled) |
| :---: | :---: |
| ![Village Courtyard Walled](./apps/web/public/illustrations/village-backdrop.jpg) | ![Village Courtyard Unwalled](./apps/web/public/illustrations/village-backdrop-unwalled.jpg) |

### Feathered Resource Biomes & Village Buildings

Resource fields use feathered watercolor biome artwork (`Woodcutter`, `Clay Pit`, `Iron Mine`, `Wheat Field`) and every village building has a matching hand-painted transparent sprite (no SVG fallbacks remaining), with an orbiting golden progress arc while actively upgrading and a click-to-enlarge modal preview in the building **Overview** tab.

| Woodcutter | Clay Pit | Iron Mine | Wheat Field |
| :---: | :---: | :---: | :---: |
| <img src="./apps/web/public/illustrations/biome-wood.png" width="140" alt="Woodcutter biome" /> | <img src="./apps/web/public/illustrations/biome-clay.png" width="140" alt="Clay Pit biome" /> | <img src="./apps/web/public/illustrations/biome-iron.png" width="140" alt="Iron Mine biome" /> | <img src="./apps/web/public/illustrations/biome-wheat.png" width="140" alt="Wheat Field biome" /> |

| Main Building | Warehouse | Granary | Cranny | Under Construction |
| :---: | :---: | :---: | :---: | :---: |
| <img src="./apps/web/public/illustrations/building-main.png" width="125" alt="Main Building" /> | <img src="./apps/web/public/illustrations/building-warehouse.png" width="125" alt="Warehouse" /> | <img src="./apps/web/public/illustrations/building-granary.png" width="125" alt="Granary" /> | <img src="./apps/web/public/illustrations/building-cranny.png" width="125" alt="Cranny" /> | <img src="./apps/web/public/illustrations/building-scaffolding.png" width="125" alt="Construction scaffolding" /> |
| **Rally Point** | **Barracks** | **Stable** | **Workshop** | **Hero's Mansion** |
| <img src="./apps/web/public/illustrations/building-rally-point.png" width="125" alt="Rally Point" /> | <img src="./apps/web/public/illustrations/building-barracks.png" width="125" alt="Barracks" /> | <img src="./apps/web/public/illustrations/building-stable.png" width="125" alt="Stable" /> | <img src="./apps/web/public/illustrations/building-workshop.png" width="125" alt="Workshop" /> | <img src="./apps/web/public/illustrations/building-heros-mansion.png" width="125" alt="Hero's Mansion" /> |
| **Academy** | **Smithy** | **Sawmill** | **Grain Mill** | **Bakery** |
| <img src="./apps/web/public/illustrations/building-academy.png" width="125" alt="Academy" /> | <img src="./apps/web/public/illustrations/building-smithy.png" width="125" alt="Smithy" /> | <img src="./apps/web/public/illustrations/building-sawmill.png" width="125" alt="Sawmill" /> | <img src="./apps/web/public/illustrations/building-grain-mill.png" width="125" alt="Grain Mill" /> | <img src="./apps/web/public/illustrations/building-bakery.png" width="125" alt="Bakery" /> |
| **Marketplace** | **Gatherer's Hut** | **Hunter's Lodge** | **Waterworks** | **Hospital** |
| <img src="./apps/web/public/illustrations/building-marketplace.png" width="125" alt="Marketplace" /> | <img src="./apps/web/public/illustrations/building-gatherers-hut.png" width="125" alt="Gatherer's Hut" /> | <img src="./apps/web/public/illustrations/building-hunters-lodge.png" width="125" alt="Hunter's Lodge" /> | <img src="./apps/web/public/illustrations/building-waterworks.png" width="125" alt="Waterworks" /> | <img src="./apps/web/public/illustrations/building-hospital.png" width="125" alt="Hospital" /> |
| **Residence** | **Town Hall** | **Embassy** | **Treasury** | **Brewery** |
| <img src="./apps/web/public/illustrations/building-residence.png" width="125" alt="Residence" /> | <img src="./apps/web/public/illustrations/building-town-hall.png" width="125" alt="Town Hall" /> | <img src="./apps/web/public/illustrations/building-embassy.png" width="125" alt="Embassy" /> | <img src="./apps/web/public/illustrations/building-treasury.png" width="125" alt="Treasury" /> | <img src="./apps/web/public/illustrations/building-brewery.png" width="125" alt="Brewery" /> |

### HUD, Typography & Polish
- **Refined theme & display typography:** Cleaner card borders, contrast-checked rarity/button/badge colors, and opaque popover-styled hover tooltips across light and dark modes.
- **Uncluttered map views:** Only compact level badges appear over resource fields and courtyard buildings, with full stats on hover and an orbiting golden ring around actively upgrading slots.
- **Building Overview artwork preview:** Resource and building illustrations appear on the right of the Overview card and open an enlarged detail modal on click.

---

## Gameplay & UX Improvements

All additions focus on planning visibility and interaction ergonomics without altering game balance (full breakdown in [docs/UI_GAMEPLAY_IMPROVEMENTS.md](./docs/UI_GAMEPLAY_IMPROVEMENTS.md)):

- **Expandable Troop Training Queue HUD Card:** Top-right edge-docked panel (mirroring the Construction Queue) showing active and queued unit batches across Barracks, Great Barracks, Stable, Great Stable, Workshop, Residence/Command Center, and Hospital/Asclepeion with live countdowns.
- **Projected Resource Readiness Warnings:** Projects village production (including negative wheat), storage caps, build durations, and Roman dual-queue lanes forward to warn before a scheduled building upgrade—or chained higher-level upgrades on the same field—would auto-cancel for lacking resources.
- **Open in Simulator from Unoccupied Oases:** One-click **Actions → Open in simulator** link in oasis popups that pre-fills Nature animals into the Rally Point Simulator.
- **Past Adventures Log:** Paginated adventure history table right on the **Hero → Adventures** tab showing outcome, loot with item tooltips, HP before → after, XP earned, and report links (`GET /me/hero/adventures/reports`).
- **Direct One-Click Upgrades & Center Village Summary:** Click level badges directly to upgrade across viewports, and hover the miniature center village on the Resources view for population, slots, wall level, storage, and queue status.
- **Main Building Anchored to Center Slot 38:** Keeps the oversized centerpiece castle anchored at slot `38` during construction and rearrangement.
- **Getting Started Guide:** Added `/getting-started` under Resources navigation for new players.

---

## Server Persistence & Reliability Improvements

- **Server-Side SQLite Engine (`pocket/`):** Runs each game world in a Node SQLite worker thread backed by `/data`, pushing live event notifications to connected clients over SSE (`EventSource`).
- **Browser Save Migration:** Detects existing browser OPFS saves and offers one-click migration into `/data` from both the Game Worlds list and the world-not-found screen, keeping the browser copy intact as a backup.
- **Sleep/Wake Scheduler Hardening:** Prevents timers from stalling at `0:00:00` after laptop sleep or tab throttling by slicing long wall-clock timeouts, flushing overdue events on wake/RPC, and resyncing React Query caches when returning to the tab.

---

## Upstream Collaboration Philosophy

This branch is intentionally structured to stay easy to rebase/merge with [jurerotar/Pillage-First-Ask-Questions-Later](https://github.com/jurerotar/Pillage-First-Ask-Questions-Later):

- **No custom SQLite schema migrations** — world `.sqlite` files remain 100% compatible with upstream exports/imports.
- **No balance or core-mechanics forks** — combat, economy, hero systems, and unfinished upstream features (such as Hero Inventory) are left for upstream so work stays additive rather than competing.
- **Original `README.md` content preserved** — upstream's README stays intact below a short top Pockets banner, while full Pocket documentation lives in `POCKETS_README.md`, `POCKETS.md`, `POCKETS_CHANGES.md`, and `docs/UI_GAMEPLAY_IMPROVEMENTS.md`.
