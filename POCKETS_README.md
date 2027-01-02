# Pillage First! (Ask Questions Later) — Pockets Edition

This branch (`pockets-integration`) packages [**Pillage First! (Ask Questions Later)**](https://github.com/jurerotar/Pillage-First-Ask-Questions-Later) as a self-hosted [**Pockets**](https://github.com/runpockets/pockets) app with server-side `/data` persistence, illustrated village & valley artwork, and quality-of-life improvements — while keeping core game mechanics and SQLite saves compatible with upstream.

> For a quick overview and install guide, see [README.md](./README.md).  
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
- **Play modes.** Choose **Auto**, **This device**, or **Server** in Preferences. Auto uses local SQLite on supported HTTPS browsers when Pocket latency reaches 50 ms, and automatically runs in **Server** mode over plain HTTP LAN hosts (such as mobile browsers connecting to a local Proxmox IP). Local play syncs ~3 seconds after the last action, every two minutes, on tab hide, and on logout, and mirrors sync metadata in IndexedDB alongside `localStorage`. If the Pocket is unreachable, the open game retries by itself, starting after 5 seconds and backing off to once a minute.
- **Changing devices.** Switching devices is automatic: clean tabs release their lease on close (`pagehide`) or after 15 seconds hidden, and opening the world on another device automatically requests a live flush-and-handoff from any still-open session so you land straight in the latest save with zero prompts. Paused tabs resume automatically on focus once the other device steps away (or with one click on **Resume on this device**). You can also use **Save & switch device** under the header cloud icon anytime to hand off manually.
- **Conflicts.** Conflict prompts only appear for true offline divergence (unsynced local edits on a device when the server already has a newer save) or an unmatched legacy local copy—shown as a single clean card without extra browser `confirm()` popups. Compare device and server times, optionally download a local backup, and choose which save to keep (Pocket automatically saves a rolling backup before replacing the server save).
- **Recovery.** In **Preferences → Pocket sync & local play → Recover a backup**, download or restore one of up to five server copies created before snapshot replacements. Restore checks your lease and saves the outgoing world first. Only changes that reached the server are available here. Tavern progress is separate.
- **Self-contained:** Zero outbound `previewApis` required.
- **Optional `runtimeVariables`** (secrets auto-generate in `DATA_DIR` when unset):
  - `API_TOKEN` _(secret)_ — Admin token (32+ chars) for `/bugs`.
  - `UPLOAD_URL_SECRET` _(secret)_ — Signing secret (32+ chars) for chunked world uploads.
  - `PUBLIC_BASE_URL` _(plain)_ — External origin for signed upload URLs behind a reverse proxy.
  - `ALLOWED_ORIGIN` _(plain)_ — Comma-separated extra origins allowed for `/api/*` CORS.
  - `UPLOAD_LINK_TTL_MINUTES` _(plain)_ — Upload link expiry in minutes (default `1440`; `0` disables expiry).

---

## Verifying sync

Run `npm test` from the repository root with a supported Node version. The Pocket tests use temporary directories, SQLite databases and an ephemeral loopback port. The device tests simulate independent browser stores, worker messages and connection failures. They leave installed worlds untouched.

Run `npm run test:sync:browser` to check the built Pocket in two separate Chrome or Playwright Chromium profiles. The test creates a temporary world on localhost, renames the village on both devices, checks the takeover lock, downloads and restores a backup, then verifies an offline edit in server mode and a server edit in local mode. It uses real browser storage and removes the test world on exit.

For a fresh build, run these commands from the repository root with the workspace dependencies installed.

```sh
npm run inject-graphics
VITE_API_URL=same-origin VITE_SERVER_STORAGE=true npm run build --workspace=@pillage-first/web
npm exec --workspace=@pillage-first/web -- vite build --config "$PWD/pocket/vite.engine.config.ts"
npm run test:sync:browser
```

The browser test looks for `apps/web/build/client` first. You can move the generated web build from `apps/web/build` to `apps/web/dist/pocket` to keep it out of Pockets source snapshots. The test also reads that location. The container builds its own assets.

## Visual Improvements

### Valley & Village Backdrops

Illustrated **Resources** and **Village** backdrops update automatically once your City Wall is built (`level 0` vs `level 1+`), and the Resources view layers composition-aware transparent terrain overlays (`standard-base`, per-slot variable patches for slots `1`/`5`/`10`, `cropper-15`, and `cropper-18`) directly onto all six tribe valley backdrops so every village type (`4446` through `00018`) forms a cohesive, road-aligned landscape with centered field level badges.

|                            Resources Valley (Walled)                            |                                Resources Valley (Unwalled)                                 |
| :-----------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------: |
| ![Resources Valley Walled](./apps/web/public/illustrations/valley-backdrop.jpg) | ![Resources Valley Unwalled](./apps/web/public/illustrations/valley-backdrop-unwalled.jpg) |

|                            Village Courtyard (Walled)                             |                                 Village Courtyard (Unwalled)                                 |
| :-------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------: |
| ![Village Courtyard Walled](./apps/web/public/illustrations/village-backdrop.jpg) | ![Village Courtyard Unwalled](./apps/web/public/illustrations/village-backdrop-unwalled.jpg) |

### Resources & Village Buildings

Custom artwork for all 4 resource types and all 37 village buildings (plus Under Construction scaffolding) with bold outlines, accentuated hero features, foreground wall & gatehouse occlusion layers, courtyard roads woven around the building rings across all six tribes, balanced architectural building sizing, two evenly spaced concentric circles of circular courtyard plots with on-map drag-and-snap (and swap-snap) rearrangement (including the Rally Point) and horizontal building flipping, click-to-enlarge full-resolution previews in each building's **Overview** tab, and a **Hide / Show level badges** toggle.

|                                         Woodcutter                                         |                                         Clay Pit                                         |                                         Iron Mine                                         |                                         Wheat Field                                          |
| :----------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------: |
| <img src="./apps/web/public/illustrations/biome-wood.webp" width="140" alt="Woodcutter" /> | <img src="./apps/web/public/illustrations/biome-clay.webp" width="140" alt="Clay Pit" /> | <img src="./apps/web/public/illustrations/biome-iron.webp" width="140" alt="Iron Mine" /> | <img src="./apps/web/public/illustrations/biome-wheat.webp" width="140" alt="Wheat Field" /> |

|                                               Main Building                                                |                                                     Warehouse                                                     |                                                Great Warehouse                                                |                                                   Granary                                                   |                                                       Great Granary                                                       |
| :--------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------: |
|      <img src="./apps/web/public/illustrations/building-main.webp" width="125" alt="Main Building" />      |         <img src="./apps/web/public/illustrations/building-warehouse.webp" width="125" alt="Warehouse" />         | <img src="./apps/web/public/illustrations/building-great-warehouse.webp" width="125" alt="Great Warehouse" /> |        <img src="./apps/web/public/illustrations/building-granary.webp" width="125" alt="Granary" />        |         <img src="./apps/web/public/illustrations/building-great-granary.webp" width="125" alt="Great Granary" />         |
|                                                **Barracks**                                                |                                                **Great Barracks**                                                 |                                                  **Stable**                                                   |                                              **Great Stable**                                               |                                                 **Horse Drinking Trough**                                                 |
|      <img src="./apps/web/public/illustrations/building-barracks.webp" width="125" alt="Barracks" />       |    <img src="./apps/web/public/illustrations/building-great-barracks.webp" width="125" alt="Great Barracks" />    |          <img src="./apps/web/public/illustrations/building-stable.webp" width="125" alt="Stable" />          |   <img src="./apps/web/public/illustrations/building-great-stable.webp" width="125" alt="Great Stable" />   | <img src="./apps/web/public/illustrations/building-horse-drinking-trough.webp" width="125" alt="Horse Drinking Trough" /> |
|                                              **Rally Point**                                               |                                               **Tournament Square**                                               |                                                 **Workshop**                                                  |                                           **Stonemason's Lodge**                                            |                                                    **Hero's Mansion**                                                     |
|   <img src="./apps/web/public/illustrations/building-rally-point.webp" width="125" alt="Rally Point" />    | <img src="./apps/web/public/illustrations/building-tournament-square.webp" width="125" alt="Tournament Square" /> |        <img src="./apps/web/public/illustrations/building-workshop.webp" width="125" alt="Workshop" />        | <img src="./apps/web/public/illustrations/building-stonemason.webp" width="125" alt="Stonemason's Lodge" /> |        <img src="./apps/web/public/illustrations/building-heros-mansion.webp" width="125" alt="Hero's Mansion" />         |
|                                                **Academy**                                                 |                                                    **Smithy**                                                     |                                               **Iron Foundry**                                                |                                                 **Sawmill**                                                 |                                                       **Brickyard**                                                       |
|       <img src="./apps/web/public/illustrations/building-academy.webp" width="125" alt="Academy" />        |            <img src="./apps/web/public/illustrations/building-smithy.webp" width="125" alt="Smithy" />            |    <img src="./apps/web/public/illustrations/building-iron-foundry.webp" width="125" alt="Iron Foundry" />    |        <img src="./apps/web/public/illustrations/building-sawmill.webp" width="125" alt="Sawmill" />        |             <img src="./apps/web/public/illustrations/building-brickyard.webp" width="125" alt="Brickyard" />             |
|                                               **Grain Mill**                                               |                                                    **Bakery**                                                     |                                                **Marketplace**                                                |                                              **Trade Office**                                               |                                                        **Cranny**                                                         |
|    <img src="./apps/web/public/illustrations/building-grain-mill.webp" width="125" alt="Grain Mill" />     |            <img src="./apps/web/public/illustrations/building-bakery.webp" width="125" alt="Bakery" />            |     <img src="./apps/web/public/illustrations/building-marketplace.webp" width="125" alt="Marketplace" />     |   <img src="./apps/web/public/illustrations/building-trade-office.webp" width="125" alt="Trade Office" />   |                <img src="./apps/web/public/illustrations/building-cranny.webp" width="125" alt="Cranny" />                |
|                                             **Gatherer's Hut**                                             |                                                **Hunter's Lodge**                                                 |                                                  **Trapper**                                                  |                                                **Hospital**                                                 |                                                      **Asclepeion**                                                       |
| <img src="./apps/web/public/illustrations/building-gatherers-hut.webp" width="125" alt="Gatherer's Hut" /> |    <img src="./apps/web/public/illustrations/building-hunters-lodge.webp" width="125" alt="Hunter's Lodge" />     |         <img src="./apps/web/public/illustrations/building-trapper.webp" width="125" alt="Trapper" />         |       <img src="./apps/web/public/illustrations/building-hospital.webp" width="125" alt="Hospital" />       |            <img src="./apps/web/public/illustrations/building-asclepeion.webp" width="125" alt="Asclepeion" />            |
|                                               **Residence**                                                |                                                **Command Center**                                                 |                                                 **Town Hall**                                                 |                                                 **Embassy**                                                 |                                                       **Treasury**                                                        |
|     <img src="./apps/web/public/illustrations/building-residence.webp" width="125" alt="Residence" />      |    <img src="./apps/web/public/illustrations/building-command-center.webp" width="125" alt="Command Center" />    |       <img src="./apps/web/public/illustrations/building-town-hall.webp" width="125" alt="Town Hall" />       |        <img src="./apps/web/public/illustrations/building-embassy.webp" width="125" alt="Embassy" />        |              <img src="./apps/web/public/illustrations/building-treasury.webp" width="125" alt="Treasury" />              |
|                                               **Waterworks**                                               |                                                    **Brewery**                                                    |                                            **Under Construction**                                             |                                                                                                             |                                                                                                                           |
|    <img src="./apps/web/public/illustrations/building-waterworks.webp" width="125" alt="Waterworks" />     |           <img src="./apps/web/public/illustrations/building-brewery.webp" width="125" alt="Brewery" />           | <img src="./apps/web/public/illustrations/building-scaffolding.webp" width="125" alt="Under Construction" />  |                                                                                                             |                                                                                                                           |

### Tribe Artwork Packs (On-Demand Loading)

Tribe-themed illustration packs live under `/illustrations/tribes/<tribe>/` and are loaded and cached **only when you play that tribe**, while other tribes reuse the default European set without extra downloads.

- **Egyptians:** Dedicated Nile oasis valley & courtyard backdrops (walled Egyptian Stone Wall + unwalled) and 33 wall-matched, flippable **`2.5:1` Shallow Symmetric Dimetric (`23.6° · 45°`, equal `±21.8°` ground edges)** Egyptian buildings & construction scaffolding with a symmetrical Pharaoh's Pylon Palace Main Building and Nile aqueduct Waterworks.
- **Romans:** Dedicated Mediterranean Tuscan valley & courtyard backdrops (walled City Wall + unwalled) and all 33 Roman-buildable sprites (core landmarks, Horse Drinking Trough, utility workshops, and construction scaffolding) in wall-matched, flippable **`2.5:1` Shallow Symmetric Dimetric** with top-centered daylighting, calm city-wall brickwork/terracotta washes, and a symmetrical twin-wing Main Building.
- **Teutons:** Dedicated Earth Wall valley & courtyard backdrops paired with the northern European unwalled backdrops and 38 wall-matched, flippable **`2.5:1` Shallow Symmetric Dimetric** medieval buildings (the default European set plus the 5 tribe-exclusive structures), featuring a symmetrical half-timbered Castle Keep Main Building and Teutonic Brewery.
- **Gauls:** Dedicated Celtic woodland valley & courtyard backdrops (walled wooden Palisade + unwalled) and 19 wall-matched, flippable **`2.5:1` Shallow Symmetric Dimetric** Celtic timber-and-thatch buildings plus the Gaulish Trapper.
- **Huns:** Dedicated golden Eurasian steppe valley & courtyard backdrops (walled staked Makeshift Wall + unwalled) and 19 wall-matched, flippable **`2.5:1` Shallow Symmetric Dimetric** Hunnic yurt-and-timber buildings plus the Hunnic Command Center.
- **Spartans:** Dedicated Peloponnesian Laconia valley & courtyard backdrops (walled Cyclopean Defensive Wall + unwalled) and 8 wall-matched, flippable **`2.5:1` Shallow Symmetric Dimetric** Greek landmark buildings plus the Greek Asclepeion, sharing classical Roman utility buildings via cross-tribe pack fallback.
- All tribes share the unified Woodcutter, bold warm-ochre Clay Pit, grass-free Iron Mine, and bold cartoon Wheat Field resource sprites.

#### All Six Tribes — Populated Village Previews

|                      Romans (City Wall)                       |                     Spartans (Defensive Wall)                     |                       Egyptians (Stone Wall)                        |
| :-----------------------------------------------------------: | :---------------------------------------------------------------: | :-----------------------------------------------------------------: |
| ![Roman Village](./docs/artwork/previews/village-romans.webp) | ![Spartan Village](./docs/artwork/previews/village-spartans.webp) | ![Egyptian Village](./docs/artwork/previews/village-egyptians.webp) |

|                       Teutons (Earth Wall)                        |                        Gauls (Palisade)                        |                    Huns (Makeshift Wall)                     |
| :---------------------------------------------------------------: | :------------------------------------------------------------: | :----------------------------------------------------------: |
| ![Teutonic Village](./docs/artwork/previews/village-teutons.webp) | ![Gaulish Village](./docs/artwork/previews/village-gauls.webp) | ![Hunnic Village](./docs/artwork/previews/village-huns.webp) |

#### Roman 2.5:1 Shallow Symmetric Dimetric Buildings

|                                                                 Main Building                                                                 |                                                            Embassy                                                             |                                                      Barracks                                                       |                                                         Great Barracks                                                          |
| :-------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------: |
|             <img src="./apps/web/public/illustrations/tribes/romans/building-main.webp" width="125" alt="Roman Main Building" />              |       <img src="./apps/web/public/illustrations/tribes/romans/building-embassy.webp" width="125" alt="Roman Embassy" />        | <img src="./apps/web/public/illustrations/tribes/romans/building-barracks.webp" width="125" alt="Roman Barracks" /> | <img src="./apps/web/public/illustrations/tribes/romans/building-great-barracks.webp" width="125" alt="Roman Great Barracks" /> |
|                                                                 **Town Hall**                                                                 |                                                       **Hero's Mansion**                                                       |                                                    **Treasury**                                                     |                                                           **Smithy**                                                            |
|             <img src="./apps/web/public/illustrations/tribes/romans/building-town-hall.webp" width="125" alt="Roman Town Hall" />             | <img src="./apps/web/public/illustrations/tribes/romans/building-heros-mansion.webp" width="125" alt="Roman Hero's Mansion" /> | <img src="./apps/web/public/illustrations/tribes/romans/building-treasury.webp" width="125" alt="Roman Treasury" /> |         <img src="./apps/web/public/illustrations/tribes/romans/building-smithy.webp" width="125" alt="Roman Smithy" />         |
|                                                           **Horse Drinking Trough**                                                           |                                                         **Grain Mill**                                                         |                                                     **Bakery**                                                      |                                                        **Iron Foundry**                                                         |
| <img src="./apps/web/public/illustrations/tribes/romans/building-horse-drinking-trough.webp" width="125" alt="Roman Horse Drinking Trough" /> |    <img src="./apps/web/public/illustrations/tribes/romans/building-grain-mill.webp" width="125" alt="Roman Grain Mill" />     |   <img src="./apps/web/public/illustrations/tribes/romans/building-bakery.webp" width="125" alt="Roman Bakery" />   |   <img src="./apps/web/public/illustrations/tribes/romans/building-iron-foundry.webp" width="125" alt="Roman Iron Foundry" />   |

#### Spartan 2.5:1 Shallow Symmetric Dimetric Buildings

|                                                      Main Building                                                       |                                                        Barracks                                                         |                                                           Great Barracks                                                            |                                                         Town Hall                                                         |                                                           Hero's Mansion                                                           |                                                        Treasury                                                         |
| :----------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------: |
| <img src="./apps/web/public/illustrations/tribes/spartans/building-main.webp" width="115" alt="Spartan Main Building" /> | <img src="./apps/web/public/illustrations/tribes/spartans/building-barracks.webp" width="115" alt="Spartan Barracks" /> | <img src="./apps/web/public/illustrations/tribes/spartans/building-great-barracks.webp" width="115" alt="Spartan Great Barracks" /> | <img src="./apps/web/public/illustrations/tribes/spartans/building-town-hall.webp" width="115" alt="Spartan Town Hall" /> | <img src="./apps/web/public/illustrations/tribes/spartans/building-heros-mansion.webp" width="115" alt="Spartan Hero's Mansion" /> | <img src="./apps/web/public/illustrations/tribes/spartans/building-treasury.webp" width="115" alt="Spartan Treasury" /> |

#### Egyptian Highlights

|                                    Egyptian Valley (Walled)                                     |                                     Egyptian Village Courtyard (Walled)                                     |
| :---------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------: |
| ![Egyptian Valley Walled](./apps/web/public/illustrations/tribes/egyptians/valley-backdrop.jpg) | ![Egyptian Village Courtyard Walled](./apps/web/public/illustrations/tribes/egyptians/village-backdrop.jpg) |

|                                                       Main Building                                                        |                                                          Waterworks                                                           |                                                         Granary                                                         |                                                         Treasury                                                          |                                                            Great Barracks                                                             |
| :------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------------: |
| <img src="./apps/web/public/illustrations/tribes/egyptians/building-main.webp" width="125" alt="Egyptian Main Building" /> | <img src="./apps/web/public/illustrations/tribes/egyptians/building-waterworks.webp" width="125" alt="Egyptian Waterworks" /> | <img src="./apps/web/public/illustrations/tribes/egyptians/building-granary.webp" width="125" alt="Egyptian Granary" /> | <img src="./apps/web/public/illustrations/tribes/egyptians/building-treasury.webp" width="125" alt="Egyptian Treasury" /> | <img src="./apps/web/public/illustrations/tribes/egyptians/building-great-barracks.webp" width="125" alt="Egyptian Great Barracks" /> |

### Roman Isometric Building Samples

The [grid preview](./docs/artwork/roman-isometric/grid-preview.webp) shows a [Main Building](./docs/artwork/roman-isometric/main-building.png), [Barracks](./docs/artwork/roman-isometric/barracks.png), and [Marketplace](./docs/artwork/roman-isometric/marketplace.png). These standalone samples each use a transparent 512 × 512 PNG and occupy one 448 × 224 isometric diamond. Align pixel coordinate `(256, 376)` to the tile center or `(256, 488)` to its front tip, measured from the image’s top-left corner. Scale the sprite and anchor together if your grid uses a different tile size.

### Theme & UI Polish

- **Light & dark themes:** Refined typography, contrast, and a dark slate palette with a theme toggle in the top-bar ⚙ menu.
- **Illustrated notifications:** Concise browser notifications with building/resource icons and matching thumbnails on in-app toasts.
- **Pockets branding:** Clean **Pillage First!** header with a compact **Pockets Edition** badge linking to this repository and upstream attribution links.

---

## Gameplay & UX Improvements

Focused on planning clarity and everyday ergonomics without changing game balance (see [docs/UI_GAMEPLAY_IMPROVEMENTS.md](./docs/UI_GAMEPLAY_IMPROVEMENTS.md) for the full list):

- **Illustrated Landing, World Picker & World Creation:** Pockets Edition landing page with tribe previews, a world picker showing the selected world's actual village (buildings and wall as last saved) with its details and actions, and one-tap tribe, speed and map size choices when creating a world. Upstream **Latest updates** links are removed from the menus.
- **Construction & Troop Training Queue HUDs:** Expandable bottom-left Construction Queue and top-right Training Queue panels (active/queued training, healing, and Smithy improvements with live countdowns and direct building links) that auto-collapse on outside click by default and offer a persisted lock icon to stay open until explicitly collapsed.
- **Merchant Movement Badges:** Incoming and outgoing merchant countdowns in the left-hand movement strip, with carried-resource tooltips and a link to the Marketplace; returning merchants appear when none are free.
- **Scheduled Upgrade Resource Warnings:** Projects production, storage caps, and build times forward to flag scheduled upgrades (and chained follow-ups) that would run short of resources at start time. Merchants, loot and gathering trips that arrive in time are counted, with a package icon on upgrades that depend on them.
- **Map & Oasis Tools:** Floating jump-to-coordinates/recenter bar, Arrow/WASD panning, persisted zoom, active troop-movement badges, sortable Oasis Finders, and one-click **Open in simulator** on unoccupied oases.
- **Hero, Adventures & Auctions:** Restored desktop Hero HUD (HP/XP bars and status), Adventures status strip with paginated past adventures log, and responsive non-clipping tables across Auctions, Reports, Statistics, and Overview.
- **Tidier Desktop Header:** Top-right keeps only **Tavern**, **Statistics** and a ⚙ menu (keyboard shortcuts, theme, preferences, logout); Population, Culture-point progress bar and a labeled HP/XP Hero chip share one status card aligned with the village selector.
- **Planning & Safety Aids:** Storage full/empty countdown tooltips, quest reward overflow warnings, live troop travel/carry previews, Marketplace **Room on arrival**, overflow and build queue warnings, queue-safe **Fill to capacity** and **Split evenly**, building search, **Buildable now** filters, clearer additional-copy badges and max-level unlock hints for extra Granaries/Warehouses/Crannies, click/tap outside detail screens to return to whichever main view you were on (**Resources**, **Village**, or **Map**), confirmation prompts on destructive actions, and global keyboard shortcuts (`1`/`2`/`3`/`h`/`r`/`q`/`o`/`t`/`[`/`]`/`?`).
- **Illustrated Getting Started Guide & FAQ:** `/getting-started` covers world settings, tribes, the first hour, building requirements and expansion; `/frequently-asked-questions` explains saves, devices, backups and updates as they work on your Pocket.
- **Optional Tavern (Pillage 2048, Tavern Dice & Crack the Vault):** Achievement-unlocked, centered uniform-height **Tavern** modal (`T` shortcut, top bar, mobile **More** menu, expanded Construction Queue link, and **Quests → Tavern** tab) featuring a custom illustrated candlelit tavern header, header trophy achievements switcher, golden-underline game tabs, live active-build countdown strip, **Pillage 2048** (unlocked at Main Building Lv. 3 or 25 pop), **Tavern Dice** (Farkle on stitched green felt vs. the Innkeeper, unlocked on building a Marketplace), and **Crack the Vault** (medieval Mastermind code breaker, unlocked at 100 total population)—all auto-saved and persisted in `/data/tavern.json` with revision checks and server-side merging, with zero balance or SQLite save-schema changes.

---

## Server Persistence & Reliability

- **Server-Side SQLite Engine (`pocket/`):** Runs each world in a Node SQLite worker thread backed by `/data`, pushing live updates over SSE.
- **Browser Save Migration:** One-click migration from existing browser OPFS saves into `/data` while keeping the browser copy as backup.
- **Sleep/Wake Scheduler Hardening:** Prevents timers from stalling at `0:00:00` after laptop sleep or tab throttling by slicing long timers and resyncing on wake.
- **Stream & Shutdown Hardening:** Guards gzipped snapshot uploads, world-creation streams, and compressed downloads against client disconnects so aborted requests cannot crash Node, closes SSE and idle keep-alive sockets promptly on `SIGTERM`/`SIGINT` so SQLite WAL checkpoints complete before container stop timeouts, and logs timestamped crash/signal diagnostics.

---

## Upstream Compatibility

This fork stays easy to merge with [jurerotar/Pillage-First-Ask-Questions-Later](https://github.com/jurerotar/Pillage-First-Ask-Questions-Later):

- **No custom SQLite schema migrations** — world `.sqlite` files remain compatible with upstream exports/imports.
- **No balance or core-mechanics forks** — combat, economy, and unfinished upstream systems stay untouched.
