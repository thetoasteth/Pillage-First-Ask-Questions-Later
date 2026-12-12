import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FaHome } from 'react-icons/fa';
import { GiBasket } from 'react-icons/gi';
import { LuBookMarked, LuShield, LuWheat } from 'react-icons/lu';
import { PiPathBold, PiPawPrint } from 'react-icons/pi';
import { Link, useLocation } from 'react-router';
import { env } from '@pillage-first/utils/env';
import { CopySectionLinkButton } from 'app/(public)/components/copy-section-link-button';
import { PageMetadata } from 'app/(public)/components/page-metadata';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from 'app/components/ui/breadcrumb';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from 'app/components/ui/table';

type SectionHeadingProps = {
  id: string;
  children: ReactNode;
};

const SectionHeading = ({ id, children }: SectionHeadingProps) => (
  <Text
    as="h2"
    className="mt-4 scroll-mt-4 border-b border-border pb-2 !text-2xl"
  >
    {children}
    <CopySectionLinkButton
      sectionId={id}
      sectionType="section"
    />
  </Text>
);

const worldSettings = [
  {
    setting: 'Map size',
    options: '100×100, 200×200',
    recommended: '100×100',
  },
  {
    setting: 'Speed',
    options: '1×, 2×, 3×, 5×, 10×',
    recommended: '1× (classic pace) or 2× (faster builds & training)',
  },
  {
    setting: 'Seed',
    options: 'Any string (auto-generated)',
    recommended: 'Keep the generated seed',
  },
  {
    setting: 'Tribe',
    options: 'Gauls, Romans, Teutons, Egyptians, Huns',
    recommended: 'Gauls or Egyptians',
  },
];

const tribes = [
  {
    name: 'Gauls (Default)',
    playstyle: 'Defensive & balanced',
    perks:
      '2× Cranny storage, Trapper building (captures attackers), fastest merchants (24 fields/hr, 750 capacity), solid Palisade wall (+2.5%/lvl).',
  },
  {
    name: 'Romans',
    playstyle: 'Strong late-game economy & elite troops',
    perks:
      'Build 1 resource field and 1 village building at the same time, strongest wall bonus (+3%/lvl, low durability), Hero gains 100 strength/point (vs. 80), Horse Drinking Trough, 2× Trade Office bonus.',
  },
  {
    name: 'Teutons',
    playstyle: 'Aggressive early raiding',
    perks:
      'Cheap raiders, highest-durability Earth Wall (durability 5, +2%/lvl), largest merchants (1,000 capacity, 12 fields/hr), Brewery building.',
  },
  {
    name: 'Egyptians',
    playstyle: 'Booming economy & defense',
    perks:
      'Double Hero resource production bonus, Waterworks building (boosts oasis bonuses), sturdy Stone Wall (+2.5%/lvl, durability 4), 750-capacity merchants.',
  },
  {
    name: 'Huns',
    playstyle: 'Fast offensive cavalry',
    perks:
      'High-speed offense, fast merchants (20 fields/hr, 500 capacity), weak Makeshift Wall (+1.5%/lvl, durability 1).',
  },
];

const firstHourSteps = [
  {
    number: '01',
    title: 'Upgrade your resource fields',
    meta: 'Resources view',
    icon: <LuWheat />,
    description:
      'Upgrade your lowest-level Woodcutters, Clay Pits, Iron Mines, and Wheat Fields to level 1–2. Every building and troop consumes Wheat upkeep per hour, so keep free crop production positive. Early upgrades mainly use Wood and Clay, with Iron ramping up once you train troops.',
  },
  {
    number: '02',
    title: 'Send your Hero on an adventure',
    meta: 'Hero → Adventures',
    icon: <PiPathBold />,
    description:
      'You start with 3 adventure points and earn more over time (scaled by world speed). Adventures take around 8–12 minutes at 1× speed and reward Hero XP plus a chance at items, silver, or troops. Spend your 4 attribute points per level on Resource Production and Fighting Strength early on.',
  },
  {
    number: '03',
    title: 'Claim quest rewards as you go',
    meta: 'Quests view',
    icon: <LuBookMarked />,
    description:
      'Watch the counter badge on the Quests icon in the top bar. Upgrading fields, raising key buildings, and finishing adventures unlock Village and Global quests that award resources, troops, hero XP, and items immediately on collection.',
  },
  {
    number: '04',
    title: 'Build storage and raise your Main Building',
    meta: 'Village view',
    icon: <FaHome />,
    description:
      'Build a Warehouse (Wood, Clay, Iron) and Granary (Wheat) so income and quest rewards do not overflow. Upgrade your Main Building to level 3 for faster construction and build a Rally Point on its dedicated village slot.',
  },
  {
    number: '05',
    title: 'Unlock the Barracks and train troops',
    meta: 'Military',
    icon: <LuShield />,
    description:
      'Once your Main Building is level 3 and your Rally Point is level 1, construct a Barracks to train your first infantry. Next, build an Academy to research stronger units, a Smithy to upgrade them globally, and a Stable for cavalry.',
  },
];

const buildingPrerequisites = [
  {
    goal: 'Train infantry',
    building: 'Barracks',
    prerequisites: 'Main Building 3, Rally Point 1',
  },
  {
    goal: 'Research new units',
    building: 'Academy',
    prerequisites: 'Main Building 3, Barracks 3',
  },
  {
    goal: 'Upgrade troop stats (global)',
    building: 'Smithy',
    prerequisites: 'Main Building 3, Academy 1',
  },
  {
    goal: 'Train cavalry',
    building: 'Stable',
    prerequisites: 'Academy 5, Smithy 3',
  },
  {
    goal: 'Send idle troops to gather resources',
    building: "Gatherer's Hut",
    prerequisites: 'Main Building 3, Warehouse 3, Granary 3',
  },
  {
    goal: 'Capture wild oasis animals',
    building: "Hunter's Lodge",
    prerequisites: 'Main Building 5, Rally Point 5',
  },
  {
    goal: 'Trade & transfer resources',
    building: 'Marketplace',
    prerequisites: 'Main Building 3, Warehouse 1, Granary 1',
  },
  {
    goal: 'Train Settlers for a 2nd village',
    building: 'Residence',
    prerequisites: 'Main Building 5 (Settlers unlock at lvl 10 & 20)',
  },
  {
    goal: 'Annex nearby oases',
    building: "Hero's Mansion",
    prerequisites: 'Main Building 3, Rally Point 1 (slots at lvl 10, 15, 20)',
  },
  {
    goal: 'Host celebrations for Culture Points',
    building: 'Town Hall',
    prerequisites: 'Main Building 10, Academy 10',
  },
];

const tableOfContents = [
  { id: 'creating-your-world', label: 'Creating your first world' },
  { id: 'choosing-a-tribe', label: 'Choosing a tribe' },
  { id: 'interface-overview', label: 'Finding your way around' },
  { id: 'first-hour', label: 'Your first hour' },
  { id: 'building-prerequisites', label: 'Key building prerequisites' },
  { id: 'unique-features', label: 'Unique to Pillage First!' },
  { id: 'combat-oases-expansion', label: 'Combat, oases & expansion' },
  { id: 'offline-and-backups', label: 'Offline catch-up & backups' },
];

const GettingStartedPage = () => {
  const { t } = useTranslation('public');
  const { pathname } = useLocation();

  const title = t('{{title}} | Pillage First!', {
    title: 'Getting started',
  });

  return (
    <PageContents>
      <PageMetadata
        title={title}
        description="Learn how to play Pillage First!: create your first world, pick a tribe, grow your starting village, use unique buildings, annex oases, and settle new villages."
        pathname={pathname}
      />
      <div className="flex flex-col gap-6 max-w-3xl px-2 lg:px-0 mx-auto">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink to="/">{t('Home')}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>{t('Getting started')}</BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <main className="flex flex-col gap-6">
          <header className="flex flex-col gap-3">
            <Text
              as="h1"
              className="text-3xl font-medium leading-tight lg:text-5xl"
            >
              Getting started
            </Text>
            <Text
              variant="muted"
              className="text-base"
            >
              Pillage First! is an open-source, offline-first, single-player
              browser strategy game inspired by Travian. Build villages, balance
              four resources, train armies, send your Hero on adventures, and
              expand across persistent worlds at your own pace.
            </Text>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                to="/game-worlds/create"
                className={buttonVariants()}
              >
                {t('Create new world')}
              </Link>
              <Link
                to="/frequently-asked-questions"
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('Frequently asked questions')}
              </Link>
            </div>
          </header>

          <nav
            aria-label="Guide sections"
            className="rounded-xl border border-border bg-card p-4 shadow-sm"
          >
            <Text
              as="span"
              className="block text-xs font-semibold uppercase text-muted-foreground mb-2"
            >
              On this page
            </Text>
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {tableOfContents.map((item, index) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="inline-flex items-center gap-2 text-sm font-medium text-foreground/85 hover:text-foreground hover:underline"
                  >
                    <span className="font-mono text-xs text-muted-foreground">
                      0{index + 1}
                    </span>
                    <span>{item.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <section
            id="creating-your-world"
            className="flex flex-col gap-3 scroll-mt-4"
          >
            <SectionHeading id="creating-your-world">
              1. Creating your first world
            </SectionHeading>
            <Text>
              Head to{' '}
              <Link
                to="/game-worlds/create"
                className="underline font-medium"
              >
                Create a new game world
              </Link>{' '}
              to configure your world. Speed, map size, and tribe are locked for
              that world once created, though you can create as many worlds as
              you like from{' '}
              <Link
                to="/game-worlds"
                className="underline font-medium"
              >
                Your game worlds
              </Link>
              .
            </Text>
            <div className="overflow-x-auto rounded-md">
              <Table className="table-auto">
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell className="text-left">
                      Setting
                    </TableHeaderCell>
                    <TableHeaderCell className="text-left">
                      Options
                    </TableHeaderCell>
                    <TableHeaderCell className="text-left">
                      Recommended for beginners
                    </TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {worldSettings.map((row) => (
                    <TableRow key={row.setting}>
                      <TableCell className="text-left font-medium">
                        {row.setting}
                      </TableCell>
                      <TableCell className="text-left">{row.options}</TableCell>
                      <TableCell className="text-left">
                        {row.recommended}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Alert variant="info">
              Higher speeds (5× and 10×) run more local simulation work in your
              browser. If you notice lag on mobile or older devices, stick to
              1×–3×.
            </Alert>
          </section>

          <section
            id="choosing-a-tribe"
            className="flex flex-col gap-3 scroll-mt-4"
          >
            <SectionHeading id="choosing-a-tribe">
              2. Choosing a tribe
            </SectionHeading>
            <Text>
              Each playable tribe has its own unit roster, wall characteristics,
              merchant capacity, and special buildings or bonuses.
            </Text>
            <div className="overflow-x-auto rounded-md">
              <Table className="table-auto">
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell className="text-left">
                      Tribe
                    </TableHeaderCell>
                    <TableHeaderCell className="text-left">
                      Playstyle
                    </TableHeaderCell>
                    <TableHeaderCell className="text-left">
                      Key perks
                    </TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tribes.map((tribe) => (
                    <TableRow key={tribe.name}>
                      <TableCell className="text-left font-medium whitespace-nowrap">
                        {tribe.name}
                      </TableCell>
                      <TableCell className="text-left">
                        {tribe.playstyle}
                      </TableCell>
                      <TableCell className="text-left">{tribe.perks}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          <section
            id="interface-overview"
            className="flex flex-col gap-3 scroll-mt-4"
          >
            <SectionHeading id="interface-overview">
              3. Finding your way around
            </SectionHeading>
            <Text>
              Once inside a game world, the top navigation bar connects all core
              views:
            </Text>
            <ul className="list-disc ml-5 flex flex-col gap-2">
              <li>
                <Text>
                  <strong>Resources</strong> (wheat icon): Your 18 outer
                  resource fields — Wood, Clay, Iron, and Wheat. Click any tile
                  to upgrade it.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Village</strong> (village icon): Inner slots for
                  infrastructure and military buildings, plus your outer wall
                  ring and Rally Point slot.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Map</strong> (map icon): Explore surrounding NPC
                  villages, empty settling tiles, and wild animal oases.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Hero</strong> (face icon): Manage Hero attributes,
                  resource production, equipment, revival, and{' '}
                  <strong>Adventures</strong>.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Quests</strong> (book icon): Track{' '}
                  <strong>Village</strong> and <strong>Global</strong>{' '}
                  milestones and collect rewards.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Reports</strong> (scroll icon): Review combat results,
                  raid loot, adventure outcomes, and merchant deliveries.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Overview</strong> (list icon): Summary of your
                  villages, production, population, and{' '}
                  <strong>Culture Points</strong> progress.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Info (i) buttons</strong>: Many screens and building
                  tabs include an info icon in the corner with quick in-game
                  explanations.
                </Text>
              </li>
            </ul>
          </section>

          <section
            id="first-hour"
            className="flex flex-col gap-4 scroll-mt-4"
          >
            <SectionHeading id="first-hour">4. Your first hour</SectionHeading>
            <Text>
              Follow these five steps to establish a healthy economy and unlock
              your first troops quickly:
            </Text>
            <div className="relative flex flex-col gap-4">
              <div
                className="absolute bottom-8 left-5 top-5 w-px bg-border md:left-6"
                aria-hidden
              />
              {firstHourSteps.map((step) => (
                <article
                  key={step.number}
                  className="relative grid grid-cols-[2.75rem_1fr] gap-4 md:grid-cols-[3.25rem_1fr]"
                >
                  <div className="relative z-10 flex size-10 items-center justify-center rounded-full border border-border bg-background shadow-sm md:size-12">
                    <span className="size-4 text-foreground md:size-5 [&_svg]:size-full">
                      {step.icon}
                    </span>
                  </div>
                  <div className="rounded-xl border border-border bg-card p-4 shadow-sm md:p-5">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-medium text-muted-foreground">
                        {step.number}
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {step.meta}
                      </span>
                    </div>
                    <Text
                      as="h3"
                      className="text-lg font-semibold"
                    >
                      {step.title}
                    </Text>
                    <Text
                      variant="muted"
                      className="mt-2"
                    >
                      {step.description}
                    </Text>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section
            id="building-prerequisites"
            className="flex flex-col gap-3 scroll-mt-4"
          >
            <SectionHeading id="building-prerequisites">
              5. Key building prerequisites
            </SectionHeading>
            <div className="overflow-x-auto rounded-md">
              <Table className="table-auto">
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell className="text-left">
                      Goal
                    </TableHeaderCell>
                    <TableHeaderCell className="text-left">
                      Building
                    </TableHeaderCell>
                    <TableHeaderCell className="text-left">
                      Prerequisites
                    </TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {buildingPrerequisites.map((row) => (
                    <TableRow key={row.building}>
                      <TableCell className="text-left">{row.goal}</TableCell>
                      <TableCell className="text-left font-medium whitespace-nowrap">
                        {row.building}
                      </TableCell>
                      <TableCell className="text-left">
                        {row.prerequisites}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          <section
            id="unique-features"
            className="flex flex-col gap-3 scroll-mt-4"
          >
            <SectionHeading id="unique-features">
              6. Features unique to Pillage First!
            </SectionHeading>
            <Text>
              Even if you have played Travian before, several mechanics work
              differently here and open up new strategies:
            </Text>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <GiBasket className="size-4 text-muted-foreground shrink-0" />
                  <Text
                    as="h3"
                    className="text-base font-semibold"
                  >
                    Gatherer&apos;s Hut
                  </Text>
                </div>
                <Text
                  variant="muted"
                  className="text-sm"
                >
                  Send idle troops on safe gathering expeditions to bring back
                  equal shares of all four resources. Upgrading it (up to level
                  20) increases the maximum party size from 14 up to 508 troops.
                </Text>
              </div>
              <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <PiPawPrint className="size-4 text-muted-foreground shrink-0" />
                  <Text
                    as="h3"
                    className="text-base font-semibold"
                  >
                    Hunter&apos;s Lodge
                  </Text>
                </div>
                <Text
                  variant="muted"
                  className="text-sm"
                >
                  Organizes periodic hunting parties that capture wild animals
                  to defend your village (up to level 5 for Crocodiles, Tigers,
                  and Elephants) and crafts Animal Cages your Hero can use
                  directly.
                </Text>
              </div>
              <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex flex-col gap-1.5">
                <Text
                  as="h3"
                  className="text-base font-semibold"
                >
                  Global Smithy upgrades
                </Text>
                <Text
                  variant="muted"
                  className="text-sm"
                >
                  Unit upgrades researched in the Smithy apply globally across
                  all of your villages permanently — you never have to
                  re-research the same unit in every village.
                </Text>
              </div>
              <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex flex-col gap-1.5">
                <Text
                  as="h3"
                  className="text-base font-semibold"
                >
                  No capital village limit
                </Text>
                <Text
                  variant="muted"
                  className="text-sm"
                >
                  The capital village restriction is removed: you can upgrade
                  resource fields up to level 20 in any village. You also have
                  built-in Oasis Bonus Finder and Oasis Animal Finder tools.
                </Text>
              </div>
            </div>
          </section>

          <section
            id="combat-oases-expansion"
            className="flex flex-col gap-3 scroll-mt-4"
          >
            <SectionHeading id="combat-oases-expansion">
              7. Combat, oases &amp; expansion
            </SectionHeading>

            <Text
              as="h3"
              className="text-lg font-semibold mt-1"
            >
              Attack vs. Raid
            </Text>
            <ul className="list-disc ml-5 flex flex-col gap-2">
              <li>
                <Text>
                  <strong>Raid</strong>: A skirmish aimed at stealing resources.
                  Both sides can leave survivors, making raids safer when
                  farming weaker targets.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Normal attack</strong>: Fight to the death until one
                  side is wiped out. Required for full clearing, siege weapons
                  (rams and catapults), and conquering.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Match units to their role</strong>: Every unit has
                  separate Attack, Defense vs. Infantry, and Defense vs. Cavalry
                  values. Never send a lone unit with less than 83 attack — it
                  will die to basic village defense even in an empty village.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Upgrade your wall</strong>: Your tribal wall
                  multiplies the defense of all troops stationed in the village.
                </Text>
              </li>
            </ul>

            <Text
              as="h3"
              className="text-lg font-semibold mt-2"
            >
              Annexing oases
            </Text>
            <ol className="list-decimal ml-5 flex flex-col gap-2">
              <li>
                <Text>
                  Build a <strong>Hero&apos;s Mansion</strong> to{' '}
                  <strong>level 10</strong> (1st oasis slot),{' '}
                  <strong>level 15</strong> (2nd), or <strong>level 20</strong>{' '}
                  (3rd).
                </Text>
              </li>
              <li>
                <Text>
                  Attack an unoccupied oasis within your village&apos;s radius
                  with enough troops to clear all wild animals,{' '}
                  <strong>including your Hero</strong> (your Hero must survive).
                </Text>
              </li>
              <li>
                <Text>
                  Once cleared with an open slot, the oasis attaches to that
                  village and boosts its resource production.
                </Text>
              </li>
            </ol>

            <Text
              as="h3"
              className="text-lg font-semibold mt-2"
            >
              Founding your second village
            </Text>
            <Text>
              To settle an empty tile on the map, you need three things:
            </Text>
            <ol className="list-decimal ml-5 flex flex-col gap-2">
              <li>
                <Text>
                  <strong>Residence level 10</strong> (unlocks your first
                  expansion slot; level 20 unlocks a second).
                </Text>
              </li>
              <li>
                <Text>
                  <strong>3 Settlers</strong> trained in the Residence (plus
                  starting resources to carry).
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Enough Culture Points (CP)</strong>, generated daily
                  by your buildings and boosted via{' '}
                  <strong>Town Hall celebrations</strong>. Track your progress
                  in the top HUD or <strong>Overview</strong> screen.
                </Text>
              </li>
            </ol>
          </section>

          <section
            id="offline-and-backups"
            className="flex flex-col gap-3 scroll-mt-4"
          >
            <SectionHeading id="offline-and-backups">
              8. Offline catch-up &amp; backups
            </SectionHeading>
            <ul className="list-disc ml-5 flex flex-col gap-2">
              <li>
                <Text>
                  <strong>Closing the tab is safe</strong>:{' '}
                  {env.SERVER_WORLD_STORAGE
                    ? 'Your world is persisted in your Pocket server volume (/data) and can be reopened across tabs or devices.'
                    : 'Your world is stored locally in your browser.'}{' '}
                  When you reopen it later, the game catches up on elapsed time
                  and resolves builds, training, and movements in chronological
                  order.
                </Text>
              </li>
              <li>
                <Text>
                  <strong>Export backups</strong>:{' '}
                  {env.SERVER_WORLD_STORAGE
                    ? 'Even though server worlds persist in /data, exporting snapshots before major updates is still good practice.'
                    : 'Clearing browser site data can remove local worlds.'}{' '}
                  In{' '}
                  <Link
                    to="/game-worlds"
                    className="underline font-medium"
                  >
                    Your game worlds
                  </Link>
                  , open a world&apos;s menu and choose{' '}
                  <strong>Export game world</strong> to save a{' '}
                  <code>.sqlite3</code> backup (restore via{' '}
                  <Link
                    to="/game-worlds/import"
                    className="underline font-medium"
                  >
                    Import game world
                  </Link>
                  ), or use <strong>Share game world</strong> to copy it to
                  another device with a 24-hour link or QR code.
                </Text>
              </li>
            </ul>
            <Alert>
              Pillage First! is in active development and major updates may
              occasionally break compatibility with older worlds. Export a
              backup before updating or experimenting, and check{' '}
              <Link
                to="/frequently-asked-questions"
                className="underline font-medium"
              >
                the FAQ
              </Link>{' '}
              for more details.
            </Alert>
          </section>
        </main>
      </div>
    </PageContents>
  );
};

export default GettingStartedPage;
