# Pillage First! (Ask Questions Later) — Pockets Edition

This branch (`pockets-integration`) packages [**Pillage First! (Ask Questions Later)**](https://github.com/jurerotar/Pillage-First-Ask-Questions-Later) as a self-hosted [**Pockets**](https://github.com/runpockets/pockets) app with server-side `/data` persistence, illustrated village & valley artwork, and quality-of-life improvements — while keeping core game mechanics and SQLite saves compatible with upstream.

> For original project info and community links, see [README.md](./README.md).  
> For full UX and gameplay feature notes, see [docs/UI_GAMEPLAY_IMPROVEMENTS.md](./docs/UI_GAMEPLAY_IMPROVEMENTS.md).

---

## Run in Pockets

Install [Pockets](https://github.com/runpockets/pockets), then add this Pocket using any of the following:

- **In Pockets UI:** **New pocket → GitHub** and select `thetoasteth/Pillage-First-Ask-Questions-Later` (`pockets-integration`)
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

- **Single non-root container:** Builds the web client and Node game-engine server on `node:24-alpine`, serving on `0.0.0.0:8080` with `GET /health` and Brotli/gzip compression.
- **Persistent storage (`/data`):** Worlds, SQLite databases, uploads, and auto-generated secrets live under `DATA_DIR` (default `/data`), shared across browsers and devices.
- **Hybrid local play & background sync:** On higher-latency connections (such as remote Tailscale), **Auto** mode preloads assets once and runs the world locally in your browser's OPFS SQLite engine for instant clicks, syncing snapshots back to `/data` every 2 minutes (and on tab hide / logout) with rolling backups and lock recovery. Switchable per browser (**Auto**, **This device**, or **Pocket server**).
- **Self-contained:** Zero outbound `previewApis` required.
- **Optional `runtimeVariables`** (secrets auto-generate in `DATA_DIR` when unset):
  - `API_TOKEN` *(secret)* — Admin token (32+ chars) for `/bugs`.
  - `UPLOAD_URL_SECRET` *(secret)* — Signing secret (32+ chars) for chunked world uploads.
  - `PUBLIC_BASE_URL` *(plain)* — External origin for signed upload URLs behind a reverse proxy.
  - `ALLOWED_ORIGIN` *(plain)* — Comma-separated extra origins allowed for `/api/*` CORS.
  - `UPLOAD_LINK_TTL_MINUTES` *(plain)* — Upload link expiry in minutes (default `1440`; `0` disables expiry).

---

## Visual Improvements

### Valley & Village Backdrops

Illustrated **Resources** and **Village** backdrops update automatically once your City Wall is built (`level 0` vs `level 1+`).

| Resources Valley (Walled) | Resources Valley (Unwalled) |
| :---: | :---: |
| ![Resources Valley Walled](./apps/web/public/illustrations/valley-backdrop.jpg) | ![Resources Valley Unwalled](./apps/web/public/illustrations/valley-backdrop-unwalled.jpg) |

| Village Courtyard (Walled) | Village Courtyard (Unwalled) |
| :---: | :---: |
| ![Village Courtyard Walled](./apps/web/public/illustrations/village-backdrop.jpg) | ![Village Courtyard Unwalled](./apps/web/public/illustrations/village-backdrop-unwalled.jpg) |

### Resources & Village Buildings

Custom artwork for all 4 resource types and all 25 village buildings, with click-to-enlarge full-resolution previews in each building's **Overview** tab and a **Hide / Show level badges** toggle on the map views.

| Woodcutter | Clay Pit | Iron Mine | Wheat Field |
| :---: | :---: | :---: | :---: |
| <img src="./apps/web/public/illustrations/biome-wood.webp" width="140" alt="Woodcutter" /> | <img src="./apps/web/public/illustrations/biome-clay.webp" width="140" alt="Clay Pit" /> | <img src="./apps/web/public/illustrations/biome-iron.webp" width="140" alt="Iron Mine" /> | <img src="./apps/web/public/illustrations/biome-wheat.webp" width="140" alt="Wheat Field" /> |

| Main Building | Warehouse | Granary | Cranny | Under Construction |
| :---: | :---: | :---: | :---: | :---: |
| <img src="./apps/web/public/illustrations/building-main.webp" width="125" alt="Main Building" /> | <img src="./apps/web/public/illustrations/building-warehouse.webp" width="125" alt="Warehouse" /> | <img src="./apps/web/public/illustrations/building-granary.webp" width="125" alt="Granary" /> | <img src="./apps/web/public/illustrations/building-cranny.webp" width="125" alt="Cranny" /> | <img src="./apps/web/public/illustrations/building-scaffolding.webp" width="125" alt="Under Construction" /> |
| **Rally Point** | **Barracks** | **Stable** | **Workshop** | **Hero's Mansion** |
| <img src="./apps/web/public/illustrations/building-rally-point.webp" width="125" alt="Rally Point" /> | <img src="./apps/web/public/illustrations/building-barracks.webp" width="125" alt="Barracks" /> | <img src="./apps/web/public/illustrations/building-stable.webp" width="125" alt="Stable" /> | <img src="./apps/web/public/illustrations/building-workshop.webp" width="125" alt="Workshop" /> | <img src="./apps/web/public/illustrations/building-heros-mansion.webp" width="125" alt="Hero's Mansion" /> |
| **Academy** | **Smithy** | **Sawmill** | **Grain Mill** | **Bakery** |
| <img src="./apps/web/public/illustrations/building-academy.webp" width="125" alt="Academy" /> | <img src="./apps/web/public/illustrations/building-smithy.webp" width="125" alt="Smithy" /> | <img src="./apps/web/public/illustrations/building-sawmill.webp" width="125" alt="Sawmill" /> | <img src="./apps/web/public/illustrations/building-grain-mill.webp" width="125" alt="Grain Mill" /> | <img src="./apps/web/public/illustrations/building-bakery.webp" width="125" alt="Bakery" /> |
| **Marketplace** | **Gatherer's Hut** | **Hunter's Lodge** | **Waterworks** | **Hospital** |
| <img src="./apps/web/public/illustrations/building-marketplace.webp" width="125" alt="Marketplace" /> | <img src="./apps/web/public/illustrations/building-gatherers-hut.webp" width="125" alt="Gatherer's Hut" /> | <img src="./apps/web/public/illustrations/building-hunters-lodge.webp" width="125" alt="Hunter's Lodge" /> | <img src="./apps/web/public/illustrations/building-waterworks.webp" width="125" alt="Waterworks" /> | <img src="./apps/web/public/illustrations/building-hospital.webp" width="125" alt="Hospital" /> |
| **Residence** | **Town Hall** | **Embassy** | **Treasury** | **Brewery** |
| <img src="./apps/web/public/illustrations/building-residence.webp" width="125" alt="Residence" /> | <img src="./apps/web/public/illustrations/building-town-hall.webp" width="125" alt="Town Hall" /> | <img src="./apps/web/public/illustrations/building-embassy.webp" width="125" alt="Embassy" /> | <img src="./apps/web/public/illustrations/building-treasury.webp" width="125" alt="Treasury" /> | <img src="./apps/web/public/illustrations/building-brewery.webp" width="125" alt="Brewery" /> |

### Theme & UI Polish

- **Light & dark themes:** Refined typography, contrast, and a dark slate palette with a 1-click theme toggle in the top bar.
- **Illustrated notifications:** Concise browser notifications with building/resource icons and matching thumbnails on in-app toasts.
- **Pockets branding:** Clean **Pillage First!** header with a compact **Pockets Edition** badge linking to this repository and upstream attribution links.

---

## Gameplay & UX Improvements

Focused on planning clarity and everyday ergonomics without changing game balance (see [docs/UI_GAMEPLAY_IMPROVEMENTS.md](./docs/UI_GAMEPLAY_IMPROVEMENTS.md) for the full list):

- **Troop Training Queue HUD:** Expandable top-right panel showing active and queued training/healing batches across all military buildings with live countdowns.
- **Scheduled Upgrade Resource Warnings:** Projects production, storage caps, and build times forward to flag scheduled upgrades (and chained follow-ups) that would run short of resources at start time.
- **Map & Oasis Tools:** Floating jump-to-coordinates/recenter bar, Arrow/WASD panning, persisted zoom, active troop-movement badges, sortable Oasis Finders, and one-click **Open in simulator** on unoccupied oases.
- **Hero, Adventures & Auctions:** Restored desktop Hero HUD (HP/XP bars and status), Adventures status strip with paginated past adventures log, and responsive non-clipping tables across Auctions, Reports, Statistics, and Overview.
- **Planning & Safety Aids:** Storage full/empty countdown tooltips, quest reward overflow warnings, live troop travel/carry previews, Marketplace **Split evenly**, building search & **Buildable now** filters, confirmation prompts on destructive actions, and global keyboard shortcuts (`1`/`2`/`3`/`h`/`r`/`q`/`o`/`[`/`]`/`?`).
- **Getting Started Guide:** In-app `/getting-started` guide under Resources navigation.

---

## Server Persistence & Reliability

- **Server-Side SQLite Engine (`pocket/`):** Runs each world in a Node SQLite worker thread backed by `/data`, pushing live updates over SSE.
- **Browser Save Migration:** One-click migration from existing browser OPFS saves into `/data` while keeping the browser copy as backup.
- **Sleep/Wake Scheduler Hardening:** Prevents timers from stalling at `0:00:00` after laptop sleep or tab throttling by slicing long timers and resyncing on wake.

---

## Upstream Compatibility

This fork stays easy to merge with [jurerotar/Pillage-First-Ask-Questions-Later](https://github.com/jurerotar/Pillage-First-Ask-Questions-Later):

- **No custom SQLite schema migrations** — world `.sqlite` files remain compatible with upstream exports/imports.
- **No balance or core-mechanics forks** — combat, economy, and unfinished upstream systems stay untouched.
- **Upstream `README.md` preserved** — original README content remains intact below the top Pockets callout banner.
