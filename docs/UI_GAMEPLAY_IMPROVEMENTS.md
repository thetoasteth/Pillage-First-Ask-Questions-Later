# UI & Gameplay Improvements

A living record of meaningful UX and gameplay improvements added to **Pillage First! (Ask Questions Later)**.

> **Scope:** Include useful UX and gameplay improvements (workflow shortcuts, HUD cards, planning aids, helpful logs/tooltips, and meaningful interaction improvements). Skip small cosmetic or purely visual tweaks.

---

## Landing, World Picker & World Creation

### Illustrated Landing, World Picker and Create-World Screens

- **What changed:** Replaced the upstream-styled landing page, game world list and create-world form with an illustrated Pockets Edition design, and removed the upstream **Latest updates** links from the menus and footer.
- **Why it helps:** Players see the artwork, tribes and features this edition actually has, and can pick up a world or start a new one with fewer steps.
- **How it works:**
  - The landing page previews each tribe's village; **Play as the …** opens world creation with that tribe already chosen (`/game-worlds/create?tribe=<tribe>`).
  - The world picker draws the selected world's real village as last saved (buildings, scaffolding and wall, read through the read-only `GET /api/worlds/:slug/village`) with its details, active device, **Enter world** and the share, export, duplicate and delete actions. Sorting and filters appear once there is more than one world.
  - World creation uses illustrated tribe cards and one-tap speed and map size choices, all keyboard accessible.
- **Key files:**
  - `apps/web/app/(public)/(index)/page.tsx`
  - `apps/web/app/(public)/(game-worlds)/(index)/page.tsx`
  - `apps/web/app/(public)/(game-worlds)/(index)/components/world-village.tsx`
  - `pocket/worlds.ts`
  - `apps/web/app/(public)/(game-worlds)/(create)/components/create-new-game-world-form.tsx`
  - `apps/web/app/(public)/components/valley-brand.tsx`
  - `apps/web/app/(public)/utils/tribe-profiles.ts`

---

## Map & Combat Simulator

### Instant Map Switching (Route, Query & Tile Image Preloading)

- **What changed:** Switched the **Map** navigation link from `prefetch="intent"` to `prefetch="render"` (matching Resources and Village), added background prefetching of the Map's `/tiles`, `/me/map-filters`, `/me/map-markers`, and `/me/reputations` queries shortly after startup, appended `?v=#{$graphics-version}` consistently to oasis and border tile CSS rules, and added background caching and image pre-decoding of `/graphic-packs/<skin>/map/*` `.avif` tiles in both Local and Server modes.
- **Why it helps:** Clicking or tapping **Map** opens immediately without waiting on `/tiles` suspension or watching village, valley, and oasis tile images pop in afterward.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/layout.tsx`
  - `apps/web/app/(game)/providers/api-provider.tsx`
  - `apps/web/app/utils/pocket-asset-preloader.ts`
  - `apps/web/app/(game)/(village-slug)/(map)/components/cell.module.scss`

### Open in Simulator from Unoccupied Oases

- **What changed:** Added an **Actions → Open in simulator** link to unoccupied oasis popups on the Map.
- **Why it helps:** Eliminates manually transcribing animal icons and counts from the Map into the Rally Point Simulator.
- **How it works:**
  - Requires a **Rally Point (level 1+)** in the current village (shows a clear requirement note if none is built yet).
  - Opens the Rally Point **Simulator** tab with **Defender** pre-selected as **Nature (Oasis)** and the oasis's visible animals pre-filled via URL search parameters (`defenderTribe=nature` and `defenderTroops`).
  - Keeps attacker troops, Hero setup, and **Attack / Raid** mode in the player's control.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(map)/components/tile-modal.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/simulator/providers/combat-simulator-provider.tsx`
  - `apps/web/app/(game)/(village-slug)/utils/combat-simulator-params.ts`

---

## HUD, Queues & Resource Planning

### Tidier Desktop Header (Settings Menu + Status Card)

- **What changed:** The desktop top-right row now shows only **Tavern**, **Statistics** and a **⚙ menu**; Keyboard shortcuts, theme toggle, Preferences and Logout moved into that menu. Population, Culture points and the Hero chip are grouped into a single status card on the second row.
- **Why it helps:** Gameplay actions (Tavern notifications, Statistics) stand out from app chrome, Logout is no longer a one-click mis-tap next to Settings, and the right-hand stats line up with the village selector instead of floating as unlabeled numbers.
- **How it works:**
  - The ⚙ trigger keeps the Pocket sync status dot and highlights while on Preferences; the menu shows the `?` shortcut hint.
  - Culture points gain a mini progress bar toward the next village slot (turns green when a slot is ready).
  - The Hero chip shows labeled **HP** / **XP** bars, level, status badge and the unspent-attribute star.
  - Below `xl` (1280px) the card compacts (no culture bar, no HP/XP labels or level text, tighter padding) so it never slides under the centre nav; full values remain in tooltips.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/layout.tsx`
  - `apps/web/app/components/ui/dropdown-menu.tsx`

### Expandable Troop Training Queue HUD Card

- **What changed:** Added a top-right edge-docked expandable HUD card mirroring the Construction Queue, including active **Smithy** unit improvements.
- **Why it helps:** Makes active and queued unit training/healing and ongoing Smithy unit upgrades visible from any screen without opening each military building individually.
- **How it works:**
  - Groups active and queued `troopTraining` batches across Barracks, Great Barracks, Stable, Great Stable, Workshop, Residence/Command Center, and Hospital/Asclepeion.
  - Also surfaces active current-village `unitImprovement` events from the Smithy (with compact dock slot, upgrade arrow sub-icon, level transition `prev → next`, live countdown, and direct link to the Smithy's **Unit improvement** tab) whenever a Smithy upgrade is running.
  - Displays next-unit and total batch countdowns and links directly to each building's training, healing, or improvement tab.
  - Both the **Construction Queue** and **Training Queue** panels auto-collapse when clicking or tapping elsewhere by default, and include a persisted lock icon toggle (`Lock` / `Unlock`) in their expanded header to stay open until explicitly collapsed.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/components/training-queue.tsx`
  - `apps/web/app/(game)/(village-slug)/components/construction-queue.tsx`
  - `apps/web/app/(game)/(village-slug)/hooks/use-hud-panel-lock.ts`
  - `apps/web/app/(game)/(village-slug)/components/__tests__/training-queue.test.tsx`
  - `apps/web/app/(game)/(village-slug)/components/__tests__/queue-collapse-lock.test.tsx`
  - `apps/web/app/(game)/(village-slug)/layout.tsx`

### Merchant Movement Badges

- **What changed:** Added incoming and outgoing merchant badges to the left-hand movement strip, plus a returning badge when no merchants are free.
- **Why it helps:** Shows when the next delivery lands, or when you can send again, without opening the Marketplace.
- **How it works:**
  - Each badge counts down to the earliest arrival and shows the number of trips; its tooltip totals the resources being carried.
  - Clicking a badge opens the Marketplace's **Merchants** tab.
  - Merchant badges sit below troop movements, so they never push an incoming attack down.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/components/merchant-movements.tsx`
  - `apps/web/app/(game)/(village-slug)/components/movement-badge.tsx`
  - `apps/web/app/(game)/(village-slug)/components/troop-movements.tsx`
  - `apps/web/app/(game)/(village-slug)/utils/merchant-movements.ts`
  - `apps/web/app/(game)/(village-slug)/components/__tests__/merchant-movements.test.tsx`

### Marketplace Room on Arrival & Fill to Capacity

- **What changed:** The send resources form shows how much of each resource the target village will have room for when merchants arrive, warns when a shipment won't fit, and adds a **Fill to capacity** button. The same form opens from the map.
- **Why it helps:** Resources over the Warehouse or Granary limit are lost on arrival, and checking used to mean switching villages.
- **How it works:**
  - Room counts the target's production during the trip and the merchants, loot and gathering trips that land first. Space is also set aside for deliveries already on their way that land later.
  - **Fill to capacity** is limited by stock, room and free merchants. When merchants are short, it tops up the resources that will be lowest at the target, relative to storage.
  - A fill leaves two minutes of production spare, so it still fits after reviewing and confirming.
  - The warning never blocks sending. Room is for the first trip only when **Repeat** is above 1, and trade routes or raids that have not left yet are not counted.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/utils/target-room.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/hooks/use-target-village-room.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/components/resource-selector.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/components/send-resources-form.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/utils/__tests__/target-room.test.ts`

### Build Queue Protection When Sending Resources

- **What changed:** The send resources form warns when a shipment would leave the sending village short for queued upgrades, and by how much. **Reduce to protect queue** and **Reduce and rebalance** fix it in one click, and **Fill to capacity** and **Split evenly** keep back what the queue needs.
- **Why it helps:** A queued upgrade that can't be paid for when its slot opens is cancelled, along with later queued levels on the same field.
- **How it works:**
  - Runs the construction queue projection with and without the shipment. Upgrades that already fall short are not blamed on it.
  - **Reduce to protect queue** lowers each resource to the most that can leave without cancelling any queued upgrade. **Reduce and rebalance** also refills the freed space with other resources, within what the queue, stock and target can take.
  - When a fill keeps resources back, a note says how much, with a **Fill anyway** button. Typed amounts are never capped.
  - Every **Repeat** trip is counted. Later troop training, trade routes and upgrades that are not queued are not.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/utils/queue-impact.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/hooks/use-queue-impact.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/components/queue-impact-warning.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/components/resource-selector.tsx`
  - `apps/web/app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/utils/__tests__/queue-impact.test.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/components/__tests__/resource-selector.test.tsx`

### Projected Resource Readiness Warnings on Scheduled Upgrades

- **What changed:** Added projected resource readiness warnings to scheduled building upgrades in both the Construction Queue HUD card and the Village Overview construction table.
- **Why it helps:** Prevents surprise auto-cancellations by alerting you upfront when a scheduled upgrade won't have enough resources—or will be cancelled alongside an earlier failing upgrade on the same field—by the time its slot starts, without flagging builds that production will cover in time.
- **How it works:**
  - Projects resources forward from the village's base snapshot using hourly production (including negative wheat), Warehouse/Granary capacity caps, active build end times, `buildingDuration` modifiers, and chronological Roman dual-queue lanes.
  - Deducts each affordable scheduled upgrade sequentially, highlights only the specific resources projected to be short at start time, and flags chained higher-level upgrades on the same field that would be auto-cancelled with it.
  - Surfaces warning icons with exact projected-shortfall tooltips on expanded cards, compact slots, the collapsed queue toggle, and Overview table rows—updating live as you drag to reorder the queue. Tapping any flagged queue row or Overview status label opens the same shortfall, chained-cancellation, or delivery timing details in a compact popover on mobile and desktop.
  - Displays a live total queue completion countdown right beside the **Construction queue** header (accounting for active builds, scheduled durations, and Roman parallel lanes) with a hover/tap finish clock time (`Queue finishes at/on …`).
  - Counts merchants, troop loot and gathering trips already on their way, if they arrive before the slot opens and fit in storage. Trade routes and raids that have not produced a return trip yet are not counted.
  - Upgrades that depend on a delivery show a package icon and when it arrives. If a delivery is too late, the warning stays and its tooltip says by how much.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness.ts`
  - `apps/web/app/(game)/(village-slug)/hooks/use-incoming-deliveries.ts`
  - `apps/web/app/(game)/(village-slug)/hooks/__tests__/use-scheduled-building-upgrade-readiness.test.ts`
  - `apps/web/app/(game)/(village-slug)/components/construction-queue.tsx`
  - `apps/web/app/(game)/(village-slug)/components/village-construction-table.tsx`

### Resource Bar Storage Countdown Tooltips

- **What changed:** Added hover tooltips to the progress bar and countdown timer on each top-bar resource counter.
- **Why it helps:** Makes it immediately clear what each resource countdown represents (time until Warehouse/Granary fills or runs empty) along with the exact projected clock time.
- **How it works:**
  - Displays `Time until Warehouse/Granary is full (at/on …)` for positive production, `Time until Warehouse/Granary is empty (at/on …)` for negative production, and clear status text when already full, empty, or at `0/h` production.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/components/resource-counter.tsx`
  - `apps/web/app/(game)/(village-slug)/components/__tests__/resource-counter.test.ts`

### Illustrated Getting Started Guide & FAQ

- **What changed:** Rebuilt the **Getting started** guide and the **FAQ** in the same illustrated design as the landing page, and rewrote both for Pockets Edition.
- **Why it helps:** New players get a guide that matches what they see in the game, and the answers about saves, devices, backups and updates now describe how the Pocket works instead of the upstream hosted site.
- **How it works:**
  - Getting started opens on the real starting village and keeps its section links in view while you scroll. **Play as the …** opens world creation with that tribe already chosen.
  - FAQ questions are grouped and open one by one. A link to a question (`/frequently-asked-questions#<question>`) opens its answer, and all earlier question links still work.
  - Corrected the guide: new worlds already start with a Rally Point, and the Huns have no Command Center in the current game.
- **Key files:**
  - `apps/web/app/(public)/(getting-started)/page.tsx`
  - `apps/web/app/(public)/(frequently-asked-questions)/page.tsx`
  - `apps/web/app/(public)/(frequently-asked-questions)/questions.tsx`

### Cleaner Notifications with Building & Resource Artwork

- **What changed:** Simplified browser notification titles and bodies so they no longer clip or repeat details, attached matching building/resource illustrations as browser notification icons (with app-icon fallback and click-to-focus), and added matching illustrated thumbnails to in-app toast popups.
- **Key files:**
  - `apps/web/app/(game)/components/notifier.tsx`
  - `apps/web/app/(game)/utils/building-illustration-src.ts`

---

## Resources & Village Views

### Fixed Concentric Courtyard Circles, Drag-and-Snap Swap, Foreground Wall Occlusion & Balanced Scale Hierarchy

- **What changed:** Arranged the Village screen into two fixed, evenly spaced concentric courtyard building circles (13 equally spaced outer slots + 7 equally spaced inner slots around the central Main Building) with circular build-plot pads and courtyard roads redrawn to weave cleanly between buildings across all six tribe backdrops, replaced free-drag positioning with **on-map drag-and-snap** (with live **swap-snap** when dropping onto another building, movable Rally Point support, plus a **Move buildings** toggle for touch drag, tap-to-swap, and 1-tap **horizontal building flipping** synced across devices and shown in World Picker previews), added per-tribe foreground wall & gatehouse occlusion overlays so southern outer buildings tuck naturally behind the perimeter wall and gatehouses when built, unified all 150 village building sprites across all six tribes in a calm, wall-matched, flippable `2.5:1` Shallow Symmetric Dimetric (`23.6° · 45°`, equal `±21.8°` ground edges) style with top-centered daylighting, symmetrical courtyard-free Main Buildings, and monochrome carved bas-relief side emblems on major halls, and balanced architectural building sizes so landmarks and Great variants stand out cleanly above standard storage and craft workshops.
- **Why it helps:** Keeps every building aligned to clean circular spacing and symmetrical ground axes so buildings on the left and right halves of the village can flip horizontally to face inward toward the central plaza without breaking grid or lighting consistency — with moves persisted atomically in SQLite (`PATCH /villages/:villageId/building-fields`) and horizontal flip states carried cleanly across swaps, Rally Point relocations, World Picker previews, and cross-device sync.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(village)/hooks/use-rearrange-building-fields.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/components/village-building-visual-spec.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/components/occupied-building-field.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/components/empty-building-field.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/components/building-field.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/page.tsx`
  - `apps/web/app/(public)/components/village-scene.tsx`

### Compact Corner-Anchored Level Badges & Clean-View Toggle

- **What changed:** Moved field and building level badges from dead-center to a compact bottom-right base anchor and added a persistent **Hide / Show level badges** eye toggle in the top-right corner of the map frame.
- **Why it helps:** Keeps building roofs, facades, and low-profile structures like the Cranny unobstructed while preserving one-click upgrading and letting you admire your village cleanly at any time (actively upgrading/queued badges always remain visible, and hovering any building reveals its badge).
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/components/border-indicator.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/components/occupied-building-field.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/components/building-upgrade-indicator.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/providers/village-map-context.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/page.tsx`

### Center Village Hover Summary Tooltip

- **What changed:** Hovering the miniature center village on the Resources view now displays a summary tooltip with village name, coordinates, population, built slots, wall level, Warehouse/Granary capacity, and active construction queue count.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(village)/page.tsx`

### Main Building Locked to Center Slot

- **What changed:** Enforced that the Main Building can only be built in or kept on center slot `38` on both frontend and backend, keeping village layouts anchored around the center castle.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-construction-tabs.tsx`
  - `packages/api/src/utils/buildings.ts`

### Complete Building Artwork, All 6 Tribe Packs & On-Demand Tribe Asset Loading

- **What changed:** Unified all 150 village building sprites across all 6 tribes (**Teutons/default** 38 including the 5 tribe exclusives, **Egyptians** 33, **Romans** 33, **Gauls** 19, **Huns** 19, and **Spartans** 8 Greek landmarks + Roman classical utility fallback) in a calm, wall-matched, flippable `2.5:1` Shallow Symmetric Dimetric (`23.6° · 45°`, equal `±21.8°` ground edges) style matching each tribe's perimeter wall brushwork, roof palette, and ink weight — complete with symmetrical courtyard-free Main Buildings, monochrome carved side bas-reliefs on major civic/military/storage halls, clean bare walls on small workshops, and clear silhouette differentiation (e.g., 1-silo Granary vs. 3-silo Great Granary, crane-free Warehouse vs. gantry-crane Great Warehouse) — paired with dedicated walled & unwalled valley/courtyard backdrops for all 6 tribes (Stone Wall, City Wall, Earth Wall, Palisade, Makeshift Wall, Cyclopean Defensive Wall), bold cartoon Wheat Field, warm-ochre Clay Pit, and grass-free Iron Mine resource sprites, and tribe-scoped lazy preloading with content-hashed illustration cache invalidation.
- **Why it helps:** Gives every building type and every playable tribe its own distinct visual identity without bloating downloads for players of other tribes or duplicating shared files on disk.
- **How it works:**
  - `getBuildingIllustrationSrc` and `getBackdropIllustrationSrc` resolve tribe overrides along `getTribeIllustrationPackChain(tribe)` via `TRIBE_ILLUSTRATION_OVERRIDES` and fall back seamlessly to the default European set with zero 404 requests.
  - `preloadPocketAssetsIfNeeded` skips `/illustrations/tribes/*` during initial startup, and `TribeAssetPreloader` calls `preloadTribeIllustrationsIfNeeded(tribe)` only for the active player's tribe pack chain, persisting cached files and local `blob:` URLs per build.
- **Key files:**
  - `apps/web/app/(game)/utils/building-illustration-src.ts`
  - `apps/web/app/utils/pocket-asset-preloader.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/components/building-illustration.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/components/village-backdrop.tsx`
  - `apps/web/app/(game)/(village-slug)/layout.tsx`
  - `apps/web/app/(game)/components/notifier.tsx`

---

## Hero, Auctions & Unified Tables

### Unified Container-Fitting Tables & Polished Hero / Auctions Screens

- **What changed:** Upgraded the shared `Table`, `UnitTable`, `OverflowContainer`, `TabPanel`, and `FixedWidthLayout` card styling across the entire game to a single cohesive rounded-card visual language, and tightened column layouts across **Hero → Adventures**, **Hero → Auctions** (Buy, Sell, Pending sales, Trade history), **Reports**, **Statistics**, **Village Construction**, **Troop Training**, and **Player Profiles**.
- **Why it helps:** Eliminates horizontal clipping and inconsistent spreadsheet borders across the fixed-width game cards (`max-w-xl`) on both desktop and narrow mobile screens, while making Hero Adventures and Auctions much faster to scan.
- **How it works:**
  - Switched the shared `Table` primitive from `table-fixed w-max` with heavy vertical column rules to `w-full table-auto` with rounded borders, unified muted small-caps-feel headers, subtle horizontal row dividers, and tabular numbers so every table in the app matches visually.
  - Added a 3-card status strip (**Available**, **Next point**, **Est. duration**), inline Hero health bar, and contextual readiness/low-health departure bar on **Hero → Adventures**, paired with a compact **Past adventures** log table (`#`, `Outcome`, two-line `Health` delta + before → after, `XP` + total XP, and smart compact `Date` with full timestamp tooltips).
  - Updated **Hero → Auctions** with an inline **Silver** balance pill on Buy/Sell, responsive sell-amount controls (removing the overflowing fixed-width slider container), compact Buy/Pending/History tables, and shared smart timestamps (`HH:MM` today / `Dec 12` earlier) across Adventures, Auction History, and Reports.
  - Aligned and fixed dark-mode row highlights/text contrast across **Reports**, **Statistics** (Server Overview, Population Rankings, Village Rankings), **Village Construction**, **Troop Training**, and **Player Profiles**.
- **Key files:**
  - `apps/web/app/components/ui/table.tsx`
  - `apps/web/app/components/ui/tabs.tsx`
  - `apps/web/app/(game)/components/unit-table.tsx`
  - `apps/web/app/(game)/(village-slug)/fixed-width-layout.tsx`
  - `apps/web/app/(game)/(village-slug)/components/building-layout.tsx`
  - `apps/web/app/(game)/(village-slug)/utils/format-compact-timestamp.ts`
  - `apps/web/app/(game)/(village-slug)/(hero)/components/hero-adventures.tsx`
  - `apps/web/app/(game)/(village-slug)/(hero)/components/hooks/use-adventures-actions-error-bag.tsx`
  - `apps/web/app/(game)/(village-slug)/(hero)/components/auctions-buy-item.tsx`
  - `apps/web/app/(game)/(village-slug)/(hero)/components/auctions-sell-item.tsx`
  - `apps/web/app/(game)/(village-slug)/(hero)/components/auctions-trade-history.tsx`
  - `apps/web/app/(game)/(village-slug)/(reports)/components/reports-table.tsx`
  - `apps/web/app/(game)/(village-slug)/(statistics)/components/population-rankings.tsx`
  - `apps/web/app/(game)/(village-slug)/(statistics)/components/village-rankings.tsx`
  - `apps/web/app/(game)/(village-slug)/(statistics)/components/game-world-overview.tsx`
  - `apps/web/app/(game)/(village-slug)/components/village-construction-table.tsx`
  - `apps/web/app/(game)/(village-slug)/components/troop-training-table.tsx`
  - `apps/web/app/(game)/(village-slug)/(players)/(...player-slug)/page.tsx`

---

## Navigation, Planning & Workflow Polish (Frontend UX Audit)

### Desktop Hero HUD, Multi-Village Controls, Keyboard Shortcuts, Click-Outside Return & Collision-Free HUD

- **What changed:** Restored the Hero indicator (avatar, HP/XP bars, dead/away badge, level-up star, rich tooltip) to the desktop top bar, added `<` / `>` Previous/Next village switcher buttons (with population counts in the village dropdown), turned Culture Points into a clickable Overview link with expansion progress tooltips, added a 1-click light/dark theme toggle, wired global keyboard shortcuts (`1`/`2`/`3`/`h`/`r`/`q`/`o`/`[`/`]`/`?`), added click/tap outside any detail screen container (`FixedWidthLayout`) to return straight to whichever main view was active (**Resources**, **Village**, or **Map**, while ignoring drags, text selections, header/HUD controls, open modals/menus, and letting a first outside click collapse an unlocked open queue before navigating), made `TroopList` collapsible/accessible, and hid `TrainingQueue` on `/map` so map controls never collide.
- **Why it helps:** Gives desktop players immediate visibility into Hero status and village expansion while making multi-village navigation instantaneous and eliminating overlapping floating HUD panels across desktop, tablet, and mobile viewports.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/layout.tsx`
  - `apps/web/app/(game)/(village-slug)/fixed-width-layout.tsx`
  - `apps/web/app/(game)/(village-slug)/__tests__/fixed-width-layout.test.tsx`
  - `apps/web/app/(game)/(village-slug)/(map)/page.tsx`
  - `apps/web/app/(game)/(village-slug)/components/troop-list.tsx`
  - `apps/web/app/(game)/(village-slug)/components/training-queue.tsx`
  - `apps/web/app/(game)/(village-slug)/components/construction-queue.tsx`
  - `apps/web/app/(game)/(village-slug)/components/troop-movements.tsx`

### World Map Navigation, Movement Badges & Oasis Finder Upgrades

- **What changed:** Added a floating coordinate jump `(x|y)` & recenter bar, Arrow/WASD panning and `+`/`-` zoom (persisted in `localStorage`), URL coordinate sync & target tile highlighting, distinct blue borders for player-owned oases, translucent theme-aware coordinate rulers, active troop-movement map tile badges (`shouldShowTroopMovements`), direct **Simulate** actions in Oasis Animal Finder, and client-side sorting + village origin presets across both Oasis Finders.
- **Why it helps:** Removes tedious manual map scrolling, makes your own oases and incoming/outgoing map targets immediately scannable, and lets players jump straight from Oasis Animal Finder into the Combat Simulator.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(map)/page.tsx`
  - `apps/web/app/(game)/(village-slug)/(map)/components/cell.tsx`
  - `apps/web/app/(game)/(village-slug)/(map)/components/tile-modal.tsx`
  - `apps/web/app/(game)/(village-slug)/(oasis-animal-finder)/page.tsx`
  - `apps/web/app/(game)/(village-slug)/(oasis-bonus-finder)/page.tsx`

### Live Send-Troops, Marketplace & Building Affordability Planning Aids

- **What changed:** Added a live target/distance/travel-time/arrival/carry-capacity preview bar to Send Troops, live selected-resource/merchant/travel-time summary plus **Split evenly** & **Clear** buttons in Marketplace, time-to-afford countdowns on building costs and field tooltips, search + **Buildable now** filtering and thumbnails on Construction Tabs, and Hero/village-defense prefill + stale-result notice in the Combat Simulator.
- **Why it helps:** Eliminates clicking through confirmation modals just to check travel durations, merchant usage, or when a building becomes affordable.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/components/send-troops/components/troop-selection-form.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/hooks/use-resource-affordability-eta.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-card.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-construction-tabs.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/components/send-resources-form.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/simulator/components/combat-simulator-load-troops-button.tsx`

### Quest Overflow Warnings, Reports Triage, Hero Attributes & Per-Event Notifications

- **What changed:** Added live Warehouse/Granary overflow warnings + confirmation before claiming resource quest rewards (plus Village/Global collectable badges and status filtering), top + keyboard (`←`/`→`/`Esc`) Report Detail navigation with Unread-tab position preservation and Select-All/Clear filter controls, live Hero attribute `+delta` previews + 1-click resource production selector + touch/keyboard-accessible `ItemTooltip`, client-side search/filters/jump-to-rank on Statistics & Player Profiles, a per-event Toast/Browser notification preferences matrix, and destructive confirmation dialogs across World Deletion, Reports, Trade Routes, Farm Lists, Abandon Oasis, and active build cancellation.
- **Why it helps:** Prevents accidental resource waste and irreversible deletions while speeding up daily triage across Quests, Reports, Auctions, Hero, and Rankings.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(quests)/components/quest-list.tsx`
  - `apps/web/app/(game)/(village-slug)/(reports)/(...report-id)/page.tsx`
  - `apps/web/app/(game)/(village-slug)/(reports)/hooks/use-adjacent-reports.ts`
  - `apps/web/app/(game)/(village-slug)/(hero)/components/hero-attributes.tsx`
  - `apps/web/app/(game)/(village-slug)/(hero)/components/item-tooltip.tsx`
  - `apps/web/app/(game)/(village-slug)/(preferences)/components/notification-preferences.tsx`
  - `apps/web/app/(public)/(game-worlds)/(index)/components/server-card.tsx`

### Clearer Numbers, Wider Desktop Pages & Focused Training Tabs

- **What changed:** Building benefits now show labelled metrics (Population, Culture points, Capacity, Production /h, Training/Construction time) without false up-arrows on unchanged values, plus one merged "Enough resources in … (at …)" line. Additional multi-instance building cards (Granary, Warehouse, Cranny, Great Granary, Great Warehouse) now show a `2nd copy` / `3rd copy` badge, an inline note explaining whether an existing copy must reach max level to unlock or that it stacks with existing copies, and an `Existing <Building> level X (max)` requirement link instead of `2. Granary`. Quest cards label the chain bar as "Step X of Y" separately from current-step progress. The village selector is capped in width and its 4-4-4-6 row is labelled **Fields** (same on map tile modals). Barracks/Stable/Workshop only list researched units, with an Academy hint. Desktop pages widen to 768px at ≥1280px so Statistics and the Combat Simulator fit. Long timers read `Xd HH:MM:SS`. The population badge links to Statistics. Unbuilt structures on Overview collapse into a compact list.
- **Why it helps:** Removes misleading or ambiguous numbers and labels (field layout mistaken for stock, two conflicting quest fractions, unlabelled stat pairs, and `2. Granary` looking like a separate building tier) and stops tables and simulators clipping on desktop.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-card.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/__tests__/building-card.test.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/unit-production-buildings/unit-training.tsx`
  - `apps/web/app/(game)/(village-slug)/(quests)/components/quest-list.tsx`
  - `apps/web/app/(game)/(village-slug)/layout.tsx`
  - `apps/web/app/(game)/(village-slug)/fixed-width-layout.tsx`
  - `apps/web/app/utils/time.ts`

### Hybrid local play, device handoff and recovery

The header sync icon opens **Preferences → Pocket sync & local play**. On desktop it also shows the current status. Pending changes, saving, offline play, errors and conflicts have distinct indicators.

- **Save & switch device** waits for pending writes, verifies the save and releases the lease before returning to Game worlds. A failed transfer keeps the session open. Changing play modes uses the same checks.
- **Auto** selects local play in supported HTTPS browsers at 50 ms latency or above. Local snapshots sync after 10 seconds of inactivity, on the two-minute timer, on hide and on logout. While the Pocket is unreachable, both play modes retry by themselves after 5, 10, 20 and 40 seconds, then every minute, and straight away when the browser reports it is back online. A suspended browser can interrupt background sync.
- **Seamless cross-device handoff** lets you pick up the game on another device without chained lock or confirmation dialogs: local actions debounce-sync after ~3 seconds, clean tabs automatically yield their lease on `pagehide` or after 15 seconds hidden, and opening a world while another device is still open sends a live `handoff-requested` SSE ping so the old device flushes any pending edits and pauses cleanly before the new device loads the latest save. Paused tabs auto-resume on focus once the other device steps away (in-place in Server mode, clean auto-reload in Local mode), and sync metadata + device identity are mirrored in IndexedDB alongside `localStorage` so WebKit cannot orphan a clean OPFS copy.
- **Conflict recovery** only interrupts when genuine offline divergence or an unmatched local copy is detected, displaying a single clean card with local/server timestamps, optional local backup download, and one-click resolution (no redundant native `window.confirm()` popups). Offline changes stay on the original device until reconciled.
- **Recover a backup** lists up to five timestamped server copies made before snapshot replacements. Download a SQLite file or confirm a restore. The outgoing world is backed up before replacement.
- **Save integrity** uses per-world request queues, lease and version checks, world identity validation and upload receipts. A newer action stays pending when an older upload finishes. Local imports check SQLite integrity and game version before touching the playable file.
- **Returning to a device** opens its cached SQLite database with exclusive locking so the browser can include pending changes in a backup before loading a newer save. The browser regression test exercises this round trip with separate profiles.

- **Key files:**
  - `pocket/worlds.ts`
  - `pocket/sync.test.mjs`
  - `pocket/browser-sync.mjs`
  - `apps/web/app/(game)/components/pocket-save-times.tsx`
  - `apps/web/app/(game)/workers/replace-world-snapshot.ts`
  - `pocket/handler.ts`
  - `apps/web/app/utils/server-worlds-api.ts`
  - `apps/web/app/utils/pocket-sync.ts`
  - `apps/web/app/(game)/utils/timer.ts`
  - `apps/web/app/(game)/workers/stage-world-snapshot-worker.ts`
  - `apps/web/app/(game)/providers/utils/api-worker-manager.ts`
  - `apps/web/app/(game)/components/pocket-device-lock-overlay.tsx`
  - `apps/web/app/(game)/(village-slug)/components/pocket-sync-indicator.tsx`
  - `apps/web/app/(game)/error-boundary.tsx`
  - `apps/web/app/(public)/(game-worlds)/(index)/page.tsx`
  - `apps/web/app/(public)/(game-worlds)/(index)/components/server-card.tsx`

### Zoomed, Pan-able Mobile Village & Resources View + Cleaner Mobile HUD

- **What changed:** Upgraded the mobile (`< lg`) Resources and Village view from a squeezed letterboxed 16:10 strip to a full-height zoomed-in canvas (`~2.2×`) centered on the village with native finger drag-to-pan, edge directional pan arrows that auto-hide at boundaries, container-proportional (`@container` / `cqw`) building & resource sprites, and a quick **Zoom / Fit** toggle; decluttered the mobile top bar, collapsed the mobile resource bar to a sleek 2-row default (tap to expand capacity & timers), hid empty mobile Training/Troop corner cards, and slimmed the idle Construction Queue to a single compact pill.
- **Why it helps:** Removes the large dead space above/below the map on phones, makes every building and resource field generous and easy to tap without badge collisions, and eliminates overlapping header pills and overflowing countdown timers.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(village)/page.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/components/village-backdrop.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/components/occupied-building-field.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/components/empty-building-field.tsx`
  - `apps/web/app/(game)/(village-slug)/layout.tsx`
  - `apps/web/app/(game)/(village-slug)/components/resource-counter.tsx`
  - `apps/web/app/(game)/(village-slug)/providers/game-layout-provider.tsx`
  - `apps/web/app/(game)/(village-slug)/components/construction-queue.tsx`
  - `apps/web/app/(game)/(village-slug)/components/training-queue.tsx`
  - `apps/web/app/(game)/(village-slug)/components/troop-list.tsx`

---

## Village Tavern & Optional Mini-Games

### Achievement-Unlocked Tavern, Pillage 2048, Tavern Dice & Crack the Vault

- **What changed:** Added an optional centered, uniform-height **Tavern** modal (top-bar dice button, mobile **More** menu, `T` keyboard shortcut, expanded Construction Queue link, and a dedicated **Quests → Tavern** tab) with a custom candlelit tavern header illustration, single-row golden-underline game tabs, header trophy achievements toggle (`🏆 X/16`), airy scoreboards, and three playable mini-games: **Pillage 2048**, **Tavern Dice** (push-your-luck Farkle on a stitched green felt mat vs. the Innkeeper), and **Crack the Vault** (medieval Mastermind).
- **Why it helps:** Gives players completely optional, zero-balance-impact mini-games while waiting on building timers—and surfaces unlockable mini-games and milestones right alongside Village and Global quests—without cluttering the illustrated Resources or Village views or touching core game mechanics / `.sqlite` saves.
- **How it works:**
  - Tracks Pocket-wide **Village Milestones** and **Tavern Mastery** achievements in `localStorage` (`pillage-first:tavern:v1`) with debounced background sync to `/data/tavern.json` (`GET`/`PUT /api/tavern`) and revision-checked writes and server-side merging of achievements, discovered tiles, high scores, and saved games. Competing boards/matches use timestamps (`boardUpdatedAt` / `gameUpdatedAt`) to select one save. An illustrated toast and an unseen dot flag new unlocks.
  - Unlocks **Pillage 2048** early via **First Foundations** (Main Building Level 3 or 25 village population), **Tavern Dice** via **Open for Business** (constructing a Marketplace), and **Crack the Vault** via **Bustling Hamlet** (100 total population), with live progress bars before unlock in both the Tavern modal and the **Quests → Tavern** tab (with one-click **Play** buttons once unlocked).
  - **Pillage 2048:** Maps classic `2`–`2048` tiles (plus endless `4096` / `8192`) to custom bold stylized ivory medieval SVG emblems inside strict `aspect-square` cells with bold direct tile numerals, an optional **Numbers / Art only** toggle, a discovered-tile progression strip, auto-saved boards, keyboard (`Arrows` / `WASD`) and touch swipe controls, and a live active-construction countdown banner at the top of the Tavern modal.
  - **Tavern Dice (Farkle):** Roll 6 carved ivory dice on the Tavern Walnut tabletop, tap scoring combinations (`1`s, `5`s, `3–6` of a kind, partial/full straights, three pairs), trigger **Hot Dice** re-rolls when all 6 dice score, and bank safely or push your luck while racing the Innkeeper to `4,000` points—complete with a collapsible scoring cheat sheet, personal stats (`Wins`, `Best turn`, `Fastest win`), keyboard shortcuts (`Space`/`R`/`B`), and auto-saved mid-match state.
  - **Crack the Vault (Mastermind):** Deduce a hidden 4-emblem vault code from 6 distinct medieval enamel tokens (Wheat, Wood, Clay, Iron, Shield, Crown — duplicates allowed) in 8 tries using exact-match and wrong-spot feedback pegs, with keyboard support (`1`–`6`, `Backspace`, `Enter`), collapsible legend, streaks, fewest-try tracking, and auto-saved games.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/components/tavern/village-merge-engine.ts`
  - `apps/web/app/(game)/(village-slug)/components/tavern/village-merge-icons.tsx`
  - `apps/web/app/(game)/(village-slug)/components/tavern/village-merge-game.tsx`
  - `apps/web/app/(game)/(village-slug)/components/tavern/tavern-dice-engine.ts`
  - `apps/web/app/(game)/(village-slug)/components/tavern/tavern-dice-face.tsx`
  - `apps/web/app/(game)/(village-slug)/components/tavern/tavern-dice-game.tsx`
  - `apps/web/app/(game)/(village-slug)/components/tavern/crack-vault-engine.ts`
  - `apps/web/app/(game)/(village-slug)/components/tavern/crack-vault-game.tsx`
  - `apps/web/app/(game)/(village-slug)/components/tavern/tavern-achievements.ts`
  - `apps/web/app/(game)/(village-slug)/components/tavern/tavern-achievements-list.tsx`
  - `apps/web/app/(game)/(village-slug)/components/tavern/tavern-storage.ts`
  - `apps/web/app/(game)/(village-slug)/components/tavern/tavern-dialog.tsx`
  - `apps/web/app/(game)/(village-slug)/components/tavern/tavern-watcher.tsx`
  - `apps/web/app/(game)/(village-slug)/components/tavern/use-tavern-progress.ts`
  - `apps/web/app/(game)/(village-slug)/components/tavern/__tests__/tavern.test.ts`
  - `pocket/tavern.ts`
  - `apps/web/app/(game)/(village-slug)/(quests)/page.tsx`
  - `apps/web/app/(game)/(village-slug)/layout.tsx`
  - `apps/web/app/(game)/(village-slug)/components/construction-queue.tsx`
