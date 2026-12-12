# Pillage First! (Ask Questions Later) — Pockets Edition

This branch (`pockets-integration`) packages [**Pillage First! (Ask Questions Later)**](https://github.com/jurerotar/Pillage-First-Ask-Questions-Later) as a self-hosted [**Pockets**](https://github.com/runpockets/pockets) app with server-side `/data` persistence, illustrated village & valley artwork, and quality-of-life HUD improvements — while keeping upstream's `README.md` content (below the top Pockets banner), core game mechanics, and SQLite save schema intact for clean upstream collaboration.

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
- **Brotli/gzip compression:** Text assets (JS, CSS, HTML, WASM, SVG, JSON) are compressed once and cached in memory; API JSON responses are stream-compressed. Images, world exports, and live event streams are sent as-is. Makes first loads much faster over slow or long-distance links (e.g. remote Tailscale access).
- **Hybrid local play & background sync:** On high-latency HTTPS connections (e.g. remote Tailscale access), **Auto** play mode automatically shows a one-time **"Downloading assets locally"** startup screen to preload all game JS chunks, lazy building tabs, icon sprites, graphic packs, and village/valley illustrations, then checks out the world to your browser's OPFS SQLite engine so every click (switching Resources/Village, map, upgrades) runs locally with near-zero latency while uploading gzipped snapshots back to your Pocket's `/data` volume every 2 minutes (and on tab hide / logout) with single-writer leases, rolling backups (last 5 snapshots), and conflict/take-over recovery. Configurable per browser (**Auto**, **This device**, or **Pocket server**) from `/game-worlds` or the in-game sync status pill.
- **Zero outbound `previewApis`:** Completely self-contained with no external network requests required.
- **Declared `runtimeVariables`** (all optional; secrets auto-generate and persist in `DATA_DIR` when unset):
  - `API_TOKEN` *(secret)* — Admin token (32+ chars) for managing bug reports and stats at `/bugs`.
  - `UPLOAD_URL_SECRET` *(secret)* — Signing secret (32+ chars) for chunked game-world upload URLs.
  - `PUBLIC_BASE_URL` *(plain)* — Optional external origin for signed upload URLs behind a reverse proxy.
  - `ALLOWED_ORIGIN` *(plain)* — Optional comma-separated list of extra origins allowed for `/api/*` CORS.
  - `UPLOAD_LINK_TTL_MINUTES` *(plain)* — Upload link lifetime in minutes (default `1440`; `0` disables expiry).

---

## Visual Improvements

### Illustrated Valley & Village Backdrops

Flat circular placeholders on the **Resources** and **Village** views have been replaced with illustrated 16:10 backdrops in a storybook watercolor style that dynamically reflect whether your City Wall is built (`level 0` vs `level 1+`), with y-sorted building layers, theme-aware opaque tooltips, and dark-mode-safe artwork.

| Resources Valley (Walled) | Resources Valley (Unwalled) |
| :---: | :---: |
| ![Resources Valley Walled](./apps/web/public/illustrations/valley-backdrop.jpg) | ![Resources Valley Unwalled](./apps/web/public/illustrations/valley-backdrop-unwalled.jpg) |

| Village Courtyard (Walled) | Village Courtyard (Unwalled) |
| :---: | :---: |
| ![Village Courtyard Walled](./apps/web/public/illustrations/village-backdrop.jpg) | ![Village Courtyard Unwalled](./apps/web/public/illustrations/village-backdrop-unwalled.jpg) |

### Feathered Resource Biomes & Village Buildings

Resource fields use feathered watercolor-style biome artwork (`Woodcutter`, `Clay Pit`, `Iron Mine`, `Wheat Field`) and every village building has a matching transparent illustrated sprite (no SVG fallbacks remaining), with an orbiting golden progress arc while actively upgrading and a click-to-enlarge modal preview in the building **Overview** tab.

| Woodcutter | Clay Pit | Iron Mine | Wheat Field |
| :---: | :---: | :---: | :---: |
| <img src="./apps/web/public/illustrations/biome-wood.webp" width="140" alt="Woodcutter biome" /> | <img src="./apps/web/public/illustrations/biome-clay.webp" width="140" alt="Clay Pit biome" /> | <img src="./apps/web/public/illustrations/biome-iron.webp" width="140" alt="Iron Mine biome" /> | <img src="./apps/web/public/illustrations/biome-wheat.webp" width="140" alt="Wheat Field biome" /> |

| Main Building | Warehouse | Granary | Cranny | Under Construction |
| :---: | :---: | :---: | :---: | :---: |
| <img src="./apps/web/public/illustrations/building-main.webp" width="125" alt="Main Building" /> | <img src="./apps/web/public/illustrations/building-warehouse.webp" width="125" alt="Warehouse" /> | <img src="./apps/web/public/illustrations/building-granary.webp" width="125" alt="Granary" /> | <img src="./apps/web/public/illustrations/building-cranny.webp" width="125" alt="Cranny" /> | <img src="./apps/web/public/illustrations/building-scaffolding.webp" width="125" alt="Construction scaffolding" /> |
| **Rally Point** | **Barracks** | **Stable** | **Workshop** | **Hero's Mansion** |
| <img src="./apps/web/public/illustrations/building-rally-point.webp" width="125" alt="Rally Point" /> | <img src="./apps/web/public/illustrations/building-barracks.webp" width="125" alt="Barracks" /> | <img src="./apps/web/public/illustrations/building-stable.webp" width="125" alt="Stable" /> | <img src="./apps/web/public/illustrations/building-workshop.webp" width="125" alt="Workshop" /> | <img src="./apps/web/public/illustrations/building-heros-mansion.webp" width="125" alt="Hero's Mansion" /> |
| **Academy** | **Smithy** | **Sawmill** | **Grain Mill** | **Bakery** |
| <img src="./apps/web/public/illustrations/building-academy.webp" width="125" alt="Academy" /> | <img src="./apps/web/public/illustrations/building-smithy.webp" width="125" alt="Smithy" /> | <img src="./apps/web/public/illustrations/building-sawmill.webp" width="125" alt="Sawmill" /> | <img src="./apps/web/public/illustrations/building-grain-mill.webp" width="125" alt="Grain Mill" /> | <img src="./apps/web/public/illustrations/building-bakery.webp" width="125" alt="Bakery" /> |
| **Marketplace** | **Gatherer's Hut** | **Hunter's Lodge** | **Waterworks** | **Hospital** |
| <img src="./apps/web/public/illustrations/building-marketplace.webp" width="125" alt="Marketplace" /> | <img src="./apps/web/public/illustrations/building-gatherers-hut.webp" width="125" alt="Gatherer's Hut" /> | <img src="./apps/web/public/illustrations/building-hunters-lodge.webp" width="125" alt="Hunter's Lodge" /> | <img src="./apps/web/public/illustrations/building-waterworks.webp" width="125" alt="Waterworks" /> | <img src="./apps/web/public/illustrations/building-hospital.webp" width="125" alt="Hospital" /> |
| **Residence** | **Town Hall** | **Embassy** | **Treasury** | **Brewery** |
| <img src="./apps/web/public/illustrations/building-residence.webp" width="125" alt="Residence" /> | <img src="./apps/web/public/illustrations/building-town-hall.webp" width="125" alt="Town Hall" /> | <img src="./apps/web/public/illustrations/building-embassy.webp" width="125" alt="Embassy" /> | <img src="./apps/web/public/illustrations/building-treasury.webp" width="125" alt="Treasury" /> | <img src="./apps/web/public/illustrations/building-brewery.webp" width="125" alt="Brewery" /> |

### HUD, Typography & Polish
- **Refined theme & display typography:** Cleaner card borders, contrast-checked rarity/button/badge colors, opaque popover-styled hover tooltips across light and dark modes, and a cool "Castle Stone" slate dark theme that lets green actions and resource artwork stand out.
- **Uncluttered map views:** Compact level badges tuck into the bottom-right base of each field and building, with an orbiting golden ring on active upgrades and a top-right **Hide / Show level badges** eye toggle for clean viewing.
- **Building Overview artwork preview:** Resource and building illustrations appear on the right of the Overview card and open a full-resolution detail modal on click.
- **Illustrated notifications:** Browser notifications use concise, non-truncating titles with matching building/resource artwork icons, and in-app toast popups show matching building/resource thumbnails.
- **Pockets Version branding & upstream attribution:** Replaced upstream Discord, social, and in-game bug-report chrome with a clean **Pockets Version** badge and attribution links to the original open-source project.

---

## Gameplay & UX Improvements

All additions focus on planning visibility and interaction ergonomics without altering game balance (full breakdown in [docs/UI_GAMEPLAY_IMPROVEMENTS.md](./docs/UI_GAMEPLAY_IMPROVEMENTS.md)):

- **Expandable Troop Training Queue HUD Card:** Top-right edge-docked panel (mirroring the Construction Queue) showing active and queued unit batches across Barracks, Great Barracks, Stable, Great Stable, Workshop, Residence/Command Center, and Hospital/Asclepeion with live countdowns.
- **Projected Resource Readiness Warnings:** Projects village production (including negative wheat), storage caps, build durations, and Roman dual-queue lanes forward to warn before a scheduled building upgrade—or chained higher-level upgrades on the same field—would auto-cancel for lacking resources.
- **Open in Simulator from Unoccupied Oases:** One-click **Actions → Open in simulator** link in oasis popups that pre-fills Nature animals into the Rally Point Simulator.
- **Unified Game Tables, Hero Adventures & Auctions Polish:** Upgraded the shared `Table`, `UnitTable`, and `TabPanel` components to a cohesive container-fitting rounded style across the entire game—eliminating horizontal table clipping on **Hero → Adventures**, **Hero → Auctions** (with inline Silver balance, responsive sell controls, and compact Trade History), **Reports**, **Statistics**, **Village Overview**, **Troop Training**, and **Player Profiles**—alongside a 3-tile Adventures status strip, inline Hero health indicator, and paginated adventure log (`GET /me/hero/adventures/reports`).
- **Center Village Hover Summary:** Hover the miniature center village on the Resources view for population, slots, wall level, storage, and queue status.
- **Main Building Anchored to Center Slot 38:** Keeps the oversized centerpiece castle anchored at slot `38` during construction and rearrangement.
- **Resource Bar Storage Countdown Tooltips:** Hovering any top-bar resource progress bar/countdown explains whether the timer is counting down to a full or empty Warehouse/Granary, along with the exact projected time.
- **Desktop Hero HUD, Multi-Village Controls & Global Keyboard Shortcuts:** Restored the Hero status indicator (HP/XP bars, status, level-up star) to the desktop top bar alongside Previous/Next village buttons, clickable Culture Points progress tooltips, a 1-click light/dark theme toggle, collapsible `TroopList`, collision-free `/map` HUD docking, and global keyboard shortcuts (`1`/`2`/`3`/`h`/`r`/`q`/`o`/`[`/`]`/`?`).
- **Map Navigation, Troop Movement Badges & Oasis Finder Upgrades:** Added a floating jump-to-coordinates & recenter bar, Arrow/WASD panning and `+`/`-` zoom with persisted zoom level, URL target highlights, blue borders for player-owned oases, active troop-movement map badges, direct **Simulate** links in Oasis Animal Finder, and client-side sorting across both Oasis Finders.
- **Planning & Safety Ergonomics Across Buildings, Quests, Reports & Hero:** Added Warehouse/Granary overflow warnings before claiming resource quest rewards, live travel time/arrival/carry capacity previews when sending troops, live transfer summaries & **Split evenly** in Marketplace, time-to-afford countdowns on building costs, search & **Buildable now** filtering on building construction, live Hero attribute stat previews & 1-click resource production switching, top/keyboard report navigation with Unread-tab persistence, per-event Toast/Browser notification preferences, and confirmation dialogs on destructive actions (deleting worlds, reports, trade routes, farm lists, abandoning oases, and cancelling active builds).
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
