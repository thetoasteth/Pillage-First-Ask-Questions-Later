import { clsx } from 'clsx';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { PlayableTribe } from '@pillage-first/types/models/tribe';
import { PageMetadata } from 'app/(public)/components/page-metadata';
import {
  ValleyAttribution,
  ValleyBrand,
  valleyButtonClassName,
  valleyLinkClassName,
  valleyOutlineButtonClassName,
} from 'app/(public)/components/valley-brand';
import {
  type TribeProfile,
  tribeProfiles,
} from 'app/(public)/utils/tribe-profiles';
import { PageContents } from 'app/components/page-contents';
import { POCKETS_URL, PocketsIcon } from 'app/components/pockets-brand';

// Keeps the hero and every section on the same 76rem column at any width.
const containerClassName = 'px-5 md:px-[max(5vw,calc((100%-76rem)/2))]';
const headingClassName =
  'font-grenze text-5xl leading-none font-semibold text-balance md:text-[56px]';
const subheadingClassName = 'text-2xl leading-tight font-bold';
const twoColumnClassName = 'grid gap-x-14 gap-y-10 md:grid-cols-2';

const tribeOrder: PlayableTribe[] = [
  'romans',
  'gauls',
  'teutons',
  'huns',
  'egyptians',
];

const activities = [
  {
    title: 'Build villages',
    description: 'Raise and upgrade your buildings, then settle new villages.',
    src: '/illustrations/tribes/gauls/building-main.webp',
  },
  {
    title: 'Manage resources',
    description: 'Balance wood, clay, iron and wheat to keep growing.',
    src: '/illustrations/biome-wheat.webp',
  },
  {
    title: 'Train troops',
    description: 'Raise infantry, cavalry and siege weapons.',
    src: '/illustrations/building-barracks.webp',
  },
  {
    title: 'Start adventures',
    description: 'Send your hero out for experience, items and silver.',
    src: '/illustrations/building-heros-mansion.webp',
  },
  {
    title: 'Wage war',
    description: 'Raid for resources, clear oases and conquer rivals.',
    src: '/illustrations/building-workshop.webp',
  },
];

const pocketsFeatures = [
  {
    title: 'Saved to your server',
    description:
      'Worlds live on your Pocket, with up to five rolling backups of each.',
  },
  {
    title: 'Play on any device',
    description:
      'Move between desktop, tablet and phone. Your progress syncs and hands over automatically.',
  },
  {
    title: 'Quick on any connection',
    description:
      'Auto mode runs the game in your browser when your server is far away, then syncs back.',
  },
  {
    title: 'Plan ahead',
    description:
      'See construction and training queues on every screen, with warnings when resources will fall short.',
  },
];

const principles = [
  {
    title: 'Play on your time',
    description:
      'Life comes first. The game works with your schedule, rewarding good planning instead of constant check-ins and perfectly timed logins.',
  },
  {
    title: 'No accounts',
    description:
      'Open the game and start playing. There is no registration, and your worlds stay under your control.',
  },
  {
    title: 'No monetization hooks',
    description:
      'No premium queues, no paid boosts and no mechanics that are worse on purpose until money is involved.',
  },
];

const navigationLinkClassName =
  'rounded-md px-3 py-2.5 transition-colors outline-none hover:text-primary focus-visible:outline-3 focus-visible:outline-ring';

const Hero = ({ tribe }: { tribe: TribeProfile }) => {
  return (
    <section
      className={clsx(
        containerClassName,
        'relative flex flex-col overflow-hidden pb-16 md:min-h-200',
      )}
    >
      <img
        src={tribe.valleySrc}
        srcSet={tribe.valleySrcSet}
        sizes="(min-width: 73.75rem) 140vw, (min-width: 48rem) 1560px, 800px"
        alt={`A walled settlement of the ${tribe.name} in a wide valley`}
        width={1280}
        height={800}
        fetchPriority="high"
        className="absolute top-0 left-1/2 h-auto w-250 max-w-none -translate-x-1/2 md:left-0 md:w-390 md:translate-x-0 md:-translate-y-[17%] min-[73.75rem]:w-[140%]"
      />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,27,20,.72)_0,rgba(17,27,20,0)_130px,rgba(17,27,20,0)_300px,#17231b_490px)] md:bg-[linear-gradient(90deg,rgba(17,27,20,.93)_0%,rgba(17,27,20,.82)_34%,rgba(17,27,20,0)_62%)]" />

      <header className="relative flex flex-wrap items-center justify-between gap-4 py-6.5">
        <ValleyBrand />
        <nav
          aria-label="Main"
          className="hidden rounded-lg bg-background px-2.5 text-lg font-bold md:flex md:gap-2"
        >
          <Link
            to="/game-worlds"
            className={navigationLinkClassName}
          >
            Game worlds
          </Link>
          <a
            href="#tribes"
            className={navigationLinkClassName}
          >
            Tribes
          </a>
          <Link
            to="/getting-started"
            className={navigationLinkClassName}
          >
            Getting started
          </Link>
        </nav>
      </header>

      <div className="relative max-w-140 pt-88 md:pt-24">
        <h1 className="font-grenze leading-[.9] font-semibold">
          <span className="block text-[62px] tracking-[-.01em] md:text-[104px]">
            Pillage First!
          </span>
          <span className="mt-2.5 block text-[31px] leading-none font-medium md:text-5xl">
            (Ask Questions Later)
          </span>
        </h1>
        <p className="mt-6.5 max-w-120 text-[22px] leading-[1.45] text-pretty">
          An open-source, single-player strategy game inspired by Travian. Build
          villages, manage resources, train troops, start adventures and wage
          war in persistent game worlds.
        </p>
        <div className="mt-8 flex flex-wrap gap-3.5 text-[21px]">
          <Link
            to="/game-worlds/create"
            className={clsx(valleyButtonClassName, 'h-14.5 px-6.5')}
          >
            Create new world
          </Link>
          <Link
            to="/game-worlds"
            className={clsx(
              valleyOutlineButtonClassName,
              'h-14.5 border-2 border-foreground px-6',
            )}
          >
            Your game worlds
          </Link>
        </div>
      </div>

      <svg
        aria-hidden="true"
        width="100%"
        height="30"
        className="absolute -bottom-px left-0 hidden md:block"
      >
        <defs>
          <pattern
            id="palisade"
            width="24"
            height="30"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M1 30V11L12 0L23 11V30Z"
              fill="#17231b"
            />
          </pattern>
        </defs>
        <rect
          width="100%"
          height="30"
          fill="url(#palisade)"
        />
      </svg>
    </section>
  );
};

type TribesSectionProps = {
  tribe: TribeProfile;
  onTribeChange: (tribe: PlayableTribe) => void;
};

const TribesSection = ({ tribe, onTribeChange }: TribesSectionProps) => {
  return (
    <section
      id="tribes"
      className={clsx(containerClassName, 'pt-18 pb-24')}
    >
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 className={headingClassName}>Choose your tribe</h2>
        <div className="flex flex-wrap gap-2">
          {tribeOrder.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === tribe.id}
              onClick={() => onTribeChange(id)}
              className="min-h-11.5 rounded-lg border-2 border-input px-4.5 text-[19px] font-bold transition-colors outline-none hover:border-primary focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {tribeProfiles[id].name}
            </button>
          ))}
        </div>
      </div>
      <div className={clsx(twoColumnClassName, 'mt-10 items-center')}>
        <img
          src={tribe.villageSrc}
          srcSet={tribe.villageSrcSet}
          sizes="(min-width: 48rem) 50vw, 100vw"
          alt={`A full village of the ${tribe.name} inside its walls`}
          width={1280}
          height={800}
          loading="lazy"
          className="block h-auto w-full rounded-xl"
        />
        <div>
          <h3 className="font-grenze text-[44px] leading-none font-semibold">
            {tribe.name}
          </h3>
          <p className="mt-2.5 text-2xl text-primary">{tribe.playstyle}</p>
          <p className="mt-5.5 max-w-[46ch]">{tribe.strengths}</p>
          <p className="mt-4 max-w-[46ch]">
            {tribe.wallName}: {tribe.wallSummary}
          </p>
          <Link
            to={`/game-worlds/create?tribe=${tribe.id}`}
            className={clsx(
              valleyLinkClassName,
              'mt-6.5 inline-block py-2.5 font-bold',
            )}
          >
            Play as the {tribe.name}
          </Link>
        </div>
      </div>
    </section>
  );
};

const ActivitiesSection = () => {
  return (
    <section className="bg-meadow text-meadow-foreground">
      <div className={clsx(containerClassName, 'py-21')}>
        <h2 className={headingClassName}>From one village to an empire</h2>
        <ul className="mt-11 grid grid-cols-2 gap-x-6 gap-y-9 md:grid-cols-3 lg:grid-cols-5">
          {activities.map((activity) => (
            <li key={activity.title}>
              <img
                src={activity.src}
                alt=""
                width={320}
                height={320}
                loading="lazy"
                className="block h-42.5 w-full object-contain"
              />
              <h3 className="mt-4 text-[23px] leading-tight font-bold">
                {activity.title}
              </h3>
              <p className="mt-1.5 text-lg leading-snug">
                {activity.description}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const PocketsSection = () => {
  return (
    <section
      id="pockets"
      className={clsx(containerClassName, 'pt-22 pb-24')}
    >
      <div className={clsx(twoColumnClassName, 'items-end gap-y-6')}>
        <h2 className={clsx(headingClassName, 'flex items-center gap-4.5')}>
          <PocketsIcon
            tone="dark"
            className="size-11"
          />
          Pockets Edition
        </h2>
        <p className="text-[22px] text-pretty">
          Pillage First!, self-hosted on{' '}
          <a
            href={POCKETS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={valleyLinkClassName}
          >
            Pockets
          </a>
          , with your worlds saved to your own server, illustrated villages and
          extra planning tools.
        </p>
      </div>
      <div className={clsx(twoColumnClassName, 'mt-12')}>
        <div>
          <img
            src={tribeProfiles.egyptians.villageSrc}
            srcSet={tribeProfiles.egyptians.villageSrcSet}
            sizes="(min-width: 48rem) 50vw, 100vw"
            alt="Illustrated Egyptian village with its buildings arranged inside the walls"
            width={1280}
            height={800}
            loading="lazy"
            className="block h-auto w-full rounded-xl"
          />
          <h3 className={clsx(subheadingClassName, 'mt-5')}>
            Villages you can arrange
          </h3>
          <p className="mt-1.5">
            Every building is illustrated in your tribe’s own style. Drag and
            flip them inside the walls to lay out the village your way.
          </p>
        </div>
        <ul className="flex flex-col gap-5.5">
          {pocketsFeatures.map((feature) => (
            <li
              key={feature.title}
              className="border-t border-border pt-4"
            >
              <h3 className={subheadingClassName}>{feature.title}</h3>
              <p className="mt-1.5">{feature.description}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="relative mt-14 flex flex-col overflow-hidden rounded-xl bg-[#1d1c19]">
        <img
          src="/villages/tavern-1920.webp"
          alt="Candlelit tavern table beside a leaded window at night"
          width={960}
          height={291}
          loading="lazy"
          className="h-42.5 w-full object-cover object-[62%_50%] md:absolute md:top-0 md:right-0 md:h-full md:w-auto md:max-w-none md:[mask-image:linear-gradient(90deg,transparent_0,#000_40%)]"
        />
        <div className="relative flex min-h-45 max-w-129 flex-col justify-center px-5 py-10 md:px-12 md:py-12">
          <h3 className="font-grenze text-[42px] leading-none font-semibold">
            The Tavern{' '}
            <span
              aria-hidden="true"
              className="text-[.8em]"
            >
              🎲
            </span>
          </h3>
          <p className="mt-3.5">
            Unlock Pillage 2048, Tavern Dice and Crack the Vault through
            achievements, and play while your builders work.
          </p>
        </div>
      </div>
    </section>
  );
};

const PrinciplesSection = () => {
  return (
    <section className="bg-card">
      <div className={clsx(containerClassName, twoColumnClassName, 'py-21')}>
        <div>
          <h2 className={headingClassName}>
            A time-friendly alternative to Travian
          </h2>
          <p className="mt-5.5 max-w-[42ch] text-[22px] text-pretty">
            Built for the player who misses the long-form strategy loop, but not
            the obligation to live inside it.
          </p>
        </div>
        <ul className="flex flex-col gap-7">
          {principles.map((principle) => (
            <li key={principle.title}>
              <h3 className={subheadingClassName}>{principle.title}</h3>
              <p className="mt-1.5">{principle.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const LandingFooter = () => {
  return (
    <footer className="border-t border-[#40513f] pb-safe">
      <div
        className={clsx(
          containerClassName,
          'flex flex-wrap justify-between gap-x-10 gap-y-4 pt-7.5 pb-10 text-[17px] text-muted-foreground',
        )}
      >
        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-x-6 gap-y-1.5 text-foreground"
        >
          <Link
            to="/game-worlds"
            className={valleyLinkClassName}
          >
            Your game worlds
          </Link>
          <Link
            to="/game-worlds/import"
            className={valleyLinkClassName}
          >
            Import game world
          </Link>
          <Link
            to="/getting-started"
            className={valleyLinkClassName}
          >
            Getting started
          </Link>
          <Link
            to="/frequently-asked-questions"
            className={valleyLinkClassName}
          >
            FAQ
          </Link>
        </nav>
        <ValleyAttribution className="max-w-[62ch]" />
      </div>
    </footer>
  );
};

const HomePage = () => {
  const { pathname } = useLocation();
  const [selectedTribe, setSelectedTribe] = useState<PlayableTribe>('romans');
  const tribe = tribeProfiles[selectedTribe];

  return (
    <PageContents>
      <PageMetadata
        title="Pillage First! (Ask Questions Later) | Pockets Edition"
        description="Pillage First! (Ask Questions Later) is an open-source, single-player strategy game inspired by Travian. Build villages, manage resources, train troops, start adventures and wage war in persistent game worlds."
        pathname={pathname}
      />
      <div className="text-xl leading-[1.45]">
        <main>
          <Hero tribe={tribe} />
          <TribesSection
            tribe={tribe}
            onTribeChange={setSelectedTribe}
          />
          <ActivitiesSection />
          <PocketsSection />
          <PrinciplesSection />
        </main>
        <LandingFooter />
      </div>
    </PageContents>
  );
};

export default HomePage;
