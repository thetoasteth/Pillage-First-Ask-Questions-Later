import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { IconType } from 'react-icons';
import { GiWheat } from 'react-icons/gi';
import { LuBookMarked, LuDices, LuScrollText } from 'react-icons/lu';
import { MdFace, MdOutlineHolidayVillage } from 'react-icons/md';
import { PiListChecks } from 'react-icons/pi';
import { TbMap2 } from 'react-icons/tb';
import { Link, useLocation } from 'react-router';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { PlayableTribe } from '@pillage-first/types/models/tribe';
import { CopySectionLinkButton } from 'app/(public)/components/copy-section-link-button';
import { PageMetadata } from 'app/(public)/components/page-metadata';
import {
  PalisadeEdge,
  ValleyFooter,
  ValleyHeader,
  valleyButtonClassName,
  valleyContainerClassName,
  valleyHeadingClassName,
  valleyLinkClassName,
  valleyOutlineButtonClassName,
  valleySubheadingClassName,
  valleyTwoColumnClassName,
} from 'app/(public)/components/valley-brand';
import { VillageScene } from 'app/(public)/components/village-scene';
import { tribeProfiles } from 'app/(public)/utils/tribe-profiles';
import { PageContents } from 'app/components/page-contents';

// What every new world starts with.
const startingVillage: BuildingField[] = [
  { id: 38, buildingId: 'MAIN_BUILDING', level: 1 },
  { id: 39, buildingId: 'RALLY_POINT', level: 1 },
];

const tableOfContents = [
  { id: 'creating-your-world', label: 'Your world' },
  { id: 'choosing-a-tribe', label: 'Tribes' },
  { id: 'interface-overview', label: 'Finding your way' },
  { id: 'first-hour', label: 'First hour' },
  { id: 'building-prerequisites', label: 'Buildings' },
  { id: 'unique-features', label: 'What’s different' },
  { id: 'combat-oases-expansion', label: 'Combat and expansion' },
  { id: 'offline-and-backups', label: 'Saves and backups' },
];

const worldSettings = [
  {
    setting: 'Tribe',
    options: 'Gauls, Romans, Teutons, Huns or Egyptians',
    recommended: 'Gauls or Egyptians',
  },
  {
    setting: 'Speed',
    options: '1x, 2x, 3x, 5x or 10x',
    recommended: '1x for the classic pace, 2x for faster building and training',
  },
  {
    setting: 'Map size',
    options: '100x100 or 200x200',
    recommended: '100x100',
  },
  {
    setting: 'Seed',
    options: 'Decides how the map is laid out',
    recommended: 'Keep the generated one',
  },
];

const tribes: { id: PlayableTribe; perks: string }[] = [
  {
    id: 'gauls',
    perks:
      'Crannies hide twice as much, Trappers capture attackers, and merchants are the fastest at 24 fields an hour, carrying 750 each. The Palisade adds 2.5% defence per level.',
  },
  {
    id: 'romans',
    perks:
      'Build a resource field and a village building at the same time. The City Wall gives the highest bonus, 3% per level, but breaks easily. The hero gains 100 strength per point instead of 80.',
  },
  {
    id: 'teutons',
    perks:
      'Raiders are cheap, and merchants carry the most at 1,000 each, though they are the slowest at 12 fields an hour. The Earth Wall adds 2% per level and is the hardest to break down.',
  },
  {
    id: 'huns',
    perks:
      'Fast cavalry, and merchants that cover 20 fields an hour with 500 each. The Makeshift Wall is the weakest, at 1.5% per level.',
  },
  {
    id: 'egyptians',
    perks:
      'The hero produces twice the resources, and the Waterworks raises oasis bonuses. The Stone Wall adds 2.5% per level and is hard to break down. Merchants carry 750 each.',
  },
];

const views: {
  description: string;
  icon: IconType;
  name: string;
  shortcut: string;
}[] = [
  {
    name: 'Resources',
    icon: GiWheat,
    shortcut: '1',
    description:
      'Your 18 fields of wood, clay, iron and wheat. Select one to upgrade it.',
  },
  {
    name: 'Village',
    icon: MdOutlineHolidayVillage,
    shortcut: '2',
    description:
      'Everything inside the walls: storage, military and special buildings.',
  },
  {
    name: 'Map',
    icon: TbMap2,
    shortcut: '3',
    description: 'Other villages, empty land to settle and oases.',
  },
  {
    name: 'Hero',
    icon: MdFace,
    shortcut: 'H',
    description: 'Attributes, equipment, adventures and auctions.',
  },
  {
    name: 'Quests',
    icon: LuBookMarked,
    shortcut: 'Q',
    description: 'Village and global goals, with rewards to collect.',
  },
  {
    name: 'Reports',
    icon: LuScrollText,
    shortcut: 'R',
    description: 'Battles, loot, adventures and deliveries.',
  },
  {
    name: 'Overview',
    icon: PiListChecks,
    shortcut: 'O',
    description: 'All your villages, production and culture points.',
  },
  {
    name: 'Tavern',
    icon: LuDices,
    shortcut: 'T',
    description: 'Mini-games to unlock and play while you wait.',
  },
];

const firstHourSteps = [
  {
    title: 'Upgrade your resource fields',
    description:
      'Take your lowest Woodcutters, Clay Pits, Iron Mines and Wheat Fields to level 1 or 2. Buildings and troops eat wheat every hour, so keep your free crop above zero.',
    src: '/illustrations/biome-wheat.webp',
  },
  {
    title: 'Send your hero on an adventure',
    description:
      'You start with 3 adventure points and earn more over time. An adventure is 8 to 12 minutes away at 1x speed, and brings back experience and a chance of items, silver or troops. Put your first attribute points into resource production and fighting strength.',
    src: '/illustrations/building-heros-mansion.webp',
  },
  {
    title: 'Collect quest rewards as you go',
    description:
      'The number on the Quests icon shows how many are ready. Upgrades and adventures complete quests that pay out resources, troops, hero experience and items.',
    src: '/illustrations/building-treasury.webp',
  },
  {
    title: 'Build storage and raise your Main Building',
    description:
      'A Warehouse holds wood, clay and iron, and a Granary holds wheat. Anything over the limit is lost. Take the Main Building to level 3 to build faster and unlock more.',
    src: '/illustrations/building-warehouse.webp',
  },
  {
    title: 'Build a Barracks and train troops',
    description:
      'Your Rally Point is already standing, so the Barracks unlocks once the Main Building reaches level 3. After that, an Academy researches stronger units, a Smithy improves them and a Stable trains cavalry.',
    src: '/illustrations/building-barracks.webp',
  },
];

const buildingPrerequisites = [
  {
    goal: 'Train infantry',
    building: 'Barracks',
    prerequisites: 'Main Building 3, Rally Point 1',
    image: 'barracks',
  },
  {
    goal: 'Trade and move resources',
    building: 'Marketplace',
    prerequisites: 'Main Building 3, Warehouse 1, Granary 1',
    image: 'marketplace',
  },
  {
    goal: 'Send idle troops gathering',
    building: 'Gatherer’s Hut',
    prerequisites: 'Main Building 3, Warehouse 3, Granary 3',
    image: 'gatherers-hut',
  },
  {
    goal: 'Research new units',
    building: 'Academy',
    prerequisites: 'Main Building 3, Barracks 3',
    image: 'academy',
  },
  {
    goal: 'Improve your troops',
    building: 'Smithy',
    prerequisites: 'Main Building 3, Academy 1',
    image: 'smithy',
  },
  {
    goal: 'Train cavalry',
    building: 'Stable',
    prerequisites: 'Academy 5, Smithy 3',
    image: 'stable',
  },
  {
    goal: 'Capture wild animals',
    building: 'Hunter’s Lodge',
    prerequisites: 'Main Building 5, Rally Point 5',
    image: 'hunters-lodge',
  },
  {
    goal: 'Annex oases',
    building: 'Hero’s Mansion',
    prerequisites: 'Main Building 3, Rally Point 1',
    image: 'heros-mansion',
  },
  {
    goal: 'Train settlers',
    building: 'Residence',
    prerequisites: 'Main Building 5',
    image: 'residence',
  },
  {
    goal: 'Hold celebrations',
    building: 'Town Hall',
    prerequisites: 'Main Building 10, Academy 10',
    image: 'town-hall',
  },
];

const uniqueFeatures = [
  {
    title: 'Gatherer’s Hut',
    description:
      'Send idle troops out safely to bring back equal shares of all four resources. Parties grow from 14 troops at level 1 to 508 at level 20.',
    image: 'gatherers-hut',
  },
  {
    title: 'Hunter’s Lodge',
    description:
      'Hunting parties capture wild animals to defend your village, up to crocodiles, tigers and elephants at level 5. It also makes animal cages for your hero.',
    image: 'hunters-lodge',
  },
  {
    title: 'Upgrades that apply everywhere',
    description:
      'Improve a unit in the Smithy once and it is improved in all your villages, for good.',
    image: 'smithy',
  },
  {
    title: 'No capital village',
    description:
      'Resource fields can reach level 20 in any village, not just one.',
    image: 'main',
  },
];

type SectionProps = {
  children: ReactNode;
  className?: string;
  id: string;
  intro?: ReactNode;
  title: string;
};

const Section = ({ children, className, id, intro, title }: SectionProps) => (
  <section
    id={id}
    aria-labelledby={`${id}-title`}
    className={clsx(
      valleyContainerClassName,
      'scroll-mt-14 py-16 md:py-20',
      className,
    )}
  >
    <h2
      id={`${id}-title`}
      className={valleyHeadingClassName}
    >
      {title}
      <CopySectionLinkButton
        sectionId={id}
        sectionType="section"
      />
    </h2>
    {intro && (
      <p className="mt-4 max-w-[62ch] text-[22px] text-pretty">{intro}</p>
    )}
    {children}
  </section>
);

const Hero = () => (
  <section
    className={clsx(
      valleyContainerClassName,
      'relative flex flex-col overflow-hidden pb-14 md:pb-24',
    )}
  >
    <div className="absolute inset-x-0 top-0 h-90 md:inset-y-0 md:left-[34%] md:h-auto">
      <VillageScene
        buildingFields={startingVillage}
        label="A new village: a Main Building and a Rally Point on open ground"
        tribe="gauls"
      />
    </div>
    <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,27,20,.72)_0,rgba(17,27,20,0)_130px,rgba(17,27,20,0)_220px,#17231b_355px)] md:bg-[linear-gradient(90deg,#17231b_34%,rgba(23,35,27,.75)_46%,rgba(23,35,27,0)_66%)]" />

    <ValleyHeader />

    <div className="relative max-w-140 pt-60 md:pt-16">
      <h1 className="font-grenze text-[56px] leading-[.95] font-semibold md:text-[84px]">
        Getting started
      </h1>
      <p className="mt-5 max-w-120 text-[22px] leading-[1.45] text-pretty">
        Every world begins with one small village. Build it up, balance four
        resources, train armies, send your hero on adventures and expand at your
        own pace.
      </p>
      <div className="mt-8 flex flex-wrap gap-3.5 text-[21px]">
        <Link
          to="/game-worlds/create"
          className={clsx(valleyButtonClassName, 'h-14.5 px-6.5')}
        >
          Create new world
        </Link>
        <Link
          to="/frequently-asked-questions"
          className={clsx(
            valleyOutlineButtonClassName,
            'h-14.5 border-2 border-foreground px-6',
          )}
        >
          Read the FAQ
        </Link>
      </div>
    </div>
    <PalisadeEdge />
  </section>
);

const GuideNavigation = () => (
  <nav
    aria-label="On this page"
    className="sticky top-0 z-40 border-b border-border bg-background"
  >
    <ul
      className={clsx(
        valleyContainerClassName,
        'flex gap-x-6 overflow-x-auto text-lg whitespace-nowrap',
      )}
    >
      {tableOfContents.map(({ id, label }) => (
        <li key={id}>
          <a
            href={`#${id}`}
            className="block rounded-sm py-3 font-bold transition-colors outline-none hover:text-primary focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring"
          >
            {label}
          </a>
        </li>
      ))}
    </ul>
  </nav>
);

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
      <div className="text-xl leading-[1.45]">
        <main>
          <Hero />
          <GuideNavigation />

          <Section
            id="creating-your-world"
            title="Create your world"
            intro="Speed, map size and tribe are fixed once the world is made. You can have as many worlds as you like, so try different settings."
          >
            <dl className="mt-10 grid gap-x-14 gap-y-7 md:grid-cols-2">
              {worldSettings.map(({ setting, options, recommended }) => (
                <div
                  key={setting}
                  className="border-t border-border pt-4"
                >
                  <dt className={valleySubheadingClassName}>{setting}</dt>
                  <dd className="mt-1.5">{options}</dd>
                  <dd className="mt-1.5 text-primary">
                    For your first world: {recommended}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-8 max-w-[62ch] text-muted-foreground">
              Faster worlds have more to work out at once. If 5x or 10x feels
              slow on a phone or an older device, use 1x to 3x.
            </p>
          </Section>

          <Section
            id="choosing-a-tribe"
            title="Choose your tribe"
            intro="Each tribe has its own troops, wall, merchants and bonuses."
            className="bg-card"
          >
            <ul className="mt-9">
              {tribes.map(({ id, perks }) => {
                const tribe = tribeProfiles[id];

                return (
                  <li
                    key={id}
                    className="grid grid-cols-[88px_minmax(0,1fr)] items-center gap-x-5 gap-y-3 border-t border-border py-6 md:grid-cols-[120px_minmax(0,4fr)_minmax(0,7fr)] md:gap-x-9"
                  >
                    <img
                      src={tribe.mainBuildingSrc}
                      alt=""
                      width={320}
                      height={320}
                      loading="lazy"
                      className="block h-auto w-full"
                    />
                    <div>
                      <h3 className="font-grenze text-[34px] leading-none font-semibold">
                        {tribe.name}
                      </h3>
                      <p className="mt-2 text-primary">{tribe.playstyle}</p>
                      <Link
                        to={`/game-worlds/create?tribe=${id}`}
                        className={clsx(
                          valleyLinkClassName,
                          'mt-1.5 inline-block py-1 font-bold',
                        )}
                      >
                        Play as the {tribe.name}
                      </Link>
                    </div>
                    <p className="col-span-2 md:col-span-1">{perks}</p>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section
            id="interface-overview"
            title="Find your way around"
            intro={
              <>
                These views are always close by.
                <span className="hidden md:inline">
                  {' '}
                  On a keyboard, press the key shown.
                </span>
              </>
            }
            className="bg-meadow text-meadow-foreground [--foreground:#1c2a1f] [--muted-foreground:#4a5a45]"
          >
            <ul className="mt-10 grid gap-x-9 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
              {views.map(({ name, icon: ViewIcon, shortcut, description }) => (
                <li key={name}>
                  <ViewIcon
                    aria-hidden="true"
                    className="size-9"
                  />
                  <h3
                    className={clsx(
                      valleySubheadingClassName,
                      'mt-3 flex items-center gap-2.5',
                    )}
                  >
                    {name}
                    <kbd className="hidden min-w-7 rounded-md border border-current px-1.5 text-center font-sans text-base leading-6 font-bold md:inline-block">
                      {shortcut}
                    </kbd>
                  </h3>
                  <p className="mt-1.5">{description}</p>
                </li>
              ))}
            </ul>
            <p className="mt-10 max-w-[62ch]">
              Look for the info buttons too. Many screens have one, with a short
              explanation of how things work.
            </p>
          </Section>

          <Section
            id="first-hour"
            title="Your first hour"
            intro="Five steps to a healthy economy and your first troops."
          >
            <ol className="mt-10 flex flex-col gap-10">
              {firstHourSteps.map((step, index) => (
                <li
                  key={step.title}
                  className="grid grid-cols-[96px_minmax(0,1fr)] items-start gap-x-5 md:grid-cols-[180px_minmax(0,1fr)] md:items-center md:gap-x-12"
                >
                  <img
                    src={step.src}
                    alt=""
                    width={320}
                    height={320}
                    loading="lazy"
                    className="block h-auto w-full"
                  />
                  <div className="max-w-[64ch]">
                    <h3 className="font-grenze text-[32px] leading-[1.05] font-semibold text-balance">
                      <span className="text-primary">{index + 1}.</span>{' '}
                      {step.title}
                    </h3>
                    <p className="mt-2.5">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          <Section
            id="building-prerequisites"
            title="What to build for what you want"
            intro="Numbers are the building levels you need first."
            className="bg-card"
          >
            <ul className="mt-10 grid gap-x-14 md:grid-cols-2">
              {buildingPrerequisites.map((row) => (
                <li
                  key={row.building}
                  className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-x-5 border-t border-border py-4"
                >
                  <img
                    src={`/illustrations/building-${row.image}.webp`}
                    alt=""
                    width={320}
                    height={320}
                    loading="lazy"
                    className="block h-auto w-full"
                  />
                  <div>
                    <h3 className={valleySubheadingClassName}>{row.goal}</h3>
                    <p className="mt-0.5 text-primary">{row.building}</p>
                    <p>Needs {row.prerequisites}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          <Section
            id="unique-features"
            title="What’s different from Travian"
            intro="Even if you have played Travian before, a few things work differently here."
          >
            <ul className="mt-10 grid gap-x-9 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {uniqueFeatures.map((feature) => (
                <li key={feature.title}>
                  <img
                    src={`/illustrations/building-${feature.image}.webp`}
                    alt=""
                    width={320}
                    height={320}
                    loading="lazy"
                    className="block h-40 w-full object-contain object-left"
                  />
                  <h3 className={clsx(valleySubheadingClassName, 'mt-4')}>
                    {feature.title}
                  </h3>
                  <p className="mt-1.5">{feature.description}</p>
                </li>
              ))}
            </ul>
          </Section>

          <Section
            id="combat-oases-expansion"
            title="Combat, oases and expansion"
            className="bg-card"
          >
            <div className="mt-10 grid gap-x-12 gap-y-12 lg:grid-cols-3">
              <div>
                <h3 className={valleySubheadingClassName}>Raid or attack</h3>
                <p className="mt-2.5">
                  <strong>Raid</strong> to steal resources. Both sides can have
                  survivors, which makes it the safer choice against weaker
                  targets.
                </p>
                <p className="mt-3">
                  <strong>Attack</strong> to fight until one side is wiped out.
                  Rams and catapults only work in an attack.
                </p>
                <p className="mt-3">
                  Troops defend differently against infantry and cavalry, so
                  match them to the threat. Your wall strengthens everyone
                  defending the village.
                </p>
                <p className="mt-3">
                  Don’t send one weak unit alone. With less than 83 attack it
                  dies even in an empty village.
                </p>
              </div>
              <div>
                <h3 className={valleySubheadingClassName}>Annex an oasis</h3>
                <ol className="mt-2.5 flex list-decimal flex-col gap-3 pl-6 marker:font-bold marker:text-primary">
                  <li>
                    Raise a Hero’s Mansion to level 10. Levels 15 and 20 each
                    allow one more oasis.
                  </li>
                  <li>
                    Attack a free oasis near that village with your hero and
                    enough troops to clear every animal. Your hero has to
                    survive.
                  </li>
                  <li>
                    The oasis joins the village and boosts its production.
                  </li>
                </ol>
                <p className="mt-3">
                  The map’s Oasis Bonus Finder and Oasis Animal Finder help you
                  choose one.
                </p>
              </div>
              <div>
                <h3 className={valleySubheadingClassName}>
                  Found a second village
                </h3>
                <ol className="mt-2.5 flex list-decimal flex-col gap-3 pl-6 marker:font-bold marker:text-primary">
                  <li>Raise a Residence to level 10.</li>
                  <li>Train 3 settlers there.</li>
                  <li>
                    Collect enough culture points. Buildings earn them every
                    day, and Town Hall celebrations add more. Overview shows
                    your progress.
                  </li>
                  <li>
                    Choose an empty tile on the map and send the settlers.
                  </li>
                </ol>
              </div>
            </div>
          </Section>

          <Section
            id="offline-and-backups"
            title="Saves and backups"
          >
            <div className={clsx(valleyTwoColumnClassName, 'mt-10')}>
              <div>
                <h3 className={valleySubheadingClassName}>
                  Close the tab whenever you like
                </h3>
                <p className="mt-2.5">
                  Your world is saved on your Pocket, so you can carry on from
                  any of your devices. When you come back, the game catches up:
                  building, training and troop movements finish in the order
                  they would have happened.
                </p>
              </div>
              <div>
                <h3 className={valleySubheadingClassName}>Keep a copy</h3>
                <p className="mt-2.5">
                  In{' '}
                  <Link
                    to="/game-worlds"
                    className={valleyLinkClassName}
                  >
                    Your game worlds
                  </Link>
                  , open a world’s menu and choose{' '}
                  <strong>Export game world</strong> to download it, then{' '}
                  <Link
                    to="/game-worlds/import"
                    className={valleyLinkClassName}
                  >
                    import it
                  </Link>{' '}
                  whenever you need it. <strong>Share game world</strong> makes
                  a link and QR code that last 24 hours.
                </p>
                <p className="mt-3">
                  The game is still in development, and a major update can leave
                  older worlds behind. Export the ones you care about before you
                  update.
                </p>
              </div>
            </div>
            <Link
              to="/game-worlds/create"
              className={clsx(
                valleyButtonClassName,
                'mt-12 h-14.5 px-6.5 text-[21px]',
              )}
            >
              Create new world
            </Link>
          </Section>
        </main>
        <ValleyFooter />
      </div>
    </PageContents>
  );
};

export default GettingStartedPage;
