# UI & Gameplay Improvements

A living record of meaningful UX and gameplay improvements added to **Pillage First! (Ask Questions Later)**.

> **Scope:** Include useful UX and gameplay improvements (workflow shortcuts, HUD cards, planning aids, helpful logs/tooltips, and meaningful interaction improvements). Skip small cosmetic or purely visual tweaks.

---

## Map & Combat Simulator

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

### Expandable Troop Training Queue HUD Card
- **What changed:** Added a top-right edge-docked expandable HUD card mirroring the Construction Queue.
- **Why it helps:** Makes active and queued unit training/healing visible from any screen without opening each military building individually.
- **How it works:**
  - Groups active and queued `troopTraining` batches across Barracks, Great Barracks, Stable, Great Stable, Workshop, Residence/Command Center, and Hospital/Asclepeion.
  - Displays next-unit and total batch countdowns and links directly to each building's training or healing tab.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/components/training-queue.tsx`
  - `apps/web/app/(game)/(village-slug)/layout.tsx`

### Projected Resource Readiness Warnings on Scheduled Upgrades
- **What changed:** Added projected resource readiness warnings to scheduled building upgrades in both the Construction Queue HUD card and the Village Overview construction table.
- **Why it helps:** Prevents surprise auto-cancellations by alerting you upfront when a scheduled upgrade won't have enough resources—or will be cancelled alongside an earlier failing upgrade on the same field—by the time its slot starts, without flagging builds that production will cover in time.
- **How it works:**
  - Projects resources forward from the village's base snapshot using hourly production (including negative wheat), Warehouse/Granary capacity caps, active build end times, `buildingDuration` modifiers, and chronological Roman dual-queue lanes.
  - Deducts each affordable scheduled upgrade sequentially, highlights only the specific resources projected to be short at start time, and flags chained higher-level upgrades on the same field that would be auto-cancelled with it.
  - Surfaces warning icons with exact projected-shortfall tooltips on expanded cards, compact slots, the collapsed queue toggle, and Overview table rows—updating live as you drag to reorder the queue.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/hooks/use-scheduled-building-upgrade-readiness.ts`
  - `apps/web/app/(game)/(village-slug)/hooks/__tests__/use-scheduled-building-upgrade-readiness.test.ts`
  - `apps/web/app/(game)/(village-slug)/components/construction-queue.tsx`
  - `apps/web/app/(game)/(village-slug)/components/village-construction-table.tsx`

### Getting Started Guide
- **What changed:** Added an in-game **Getting Started** guide page under Resources navigation to help new players learn early-game progression.
- **Key files:**
  - `apps/web/app/(public)/(getting-started)/`

---

## Resources & Village Views

### Direct One-Click Upgrade from Level Badges
- **What changed:** Made field and building level badges directly clickable to trigger upgrades across viewports, with hover tooltips surfacing full building/resource details so map views stay uncluttered.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(village)/components/occupied-building-field.tsx`
  - `apps/web/app/(game)/(village-slug)/(village)/components/building-upgrade-indicator.tsx`

### Center Village Hover Summary Tooltip
- **What changed:** Hovering the miniature center village on the Resources view now displays a summary tooltip with village name, coordinates, population, built slots, wall level, Warehouse/Granary capacity, and active construction queue count.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(village)/page.tsx`

### Main Building Locked to Center Slot
- **What changed:** Enforced that the Main Building can only be built in or kept on center slot `38` on both frontend and backend, keeping village layouts anchored around the center castle.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/main-building/components/utils/building-field-rearrangement.ts`
  - `apps/web/app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-construction-tabs.tsx`
  - `packages/api/src/utils/buildings.ts`

---

## Hero & Adventures

### Past Adventures Log on the Hero Adventures Screen
- **What changed:** Added a paginated **Past adventures** log table directly beneath active/available adventures on the Hero Adventures tab.
- **Why it helps:** Lets you review recent adventure outcomes and loot right where you send the Hero out, without hunting through the main Reports tab.
- **How it works:** Displays adventure number, outcome and loot (with hover item tooltips), Hero health before → after, XP earned, timestamp, and links to each full adventure report via `GET /me/hero/adventures/reports`.
- **Key files:**
  - `apps/web/app/(game)/(village-slug)/(hero)/components/hero-adventures.tsx`
  - `apps/web/app/(game)/(village-slug)/(hero)/components/hooks/use-hero-adventure-reports.ts`
  - `packages/api/src/http/controllers/report-controllers.ts`
