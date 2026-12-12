import { clsx } from 'clsx';
import { use } from 'react';
import { FaGithub } from 'react-icons/fa6';
import { Link, useLocation } from 'react-router';
import { PageMetadata } from 'app/(public)/components/page-metadata';
import { PageContents } from 'app/components/page-contents';
import {
  POCKETS_URL,
  PocketsIcon,
  PocketsVersionBadge,
  UPSTREAM_REPO_URL,
} from 'app/components/pockets-brand';
import { Text } from 'app/components/text';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
import { CookieContext } from 'app/providers/cookie-context';
import screenshotsData from './assets/screenshots.json' with { type: 'json' };
import Landing from './mdx/landing.mdx';
import Motivation from './mdx/motivation.mdx';
import OpenSource from './mdx/open-source.mdx';

const screenshots = [
  {
    base: 'image-1',
    alt: 'Resources view',
  },
  {
    base: 'image-2',
    alt: 'Village view',
  },
  {
    base: 'image-3',
    alt: 'Map view',
  },
  {
    base: 'image-4',
    alt: 'Building view',
  },
  {
    base: 'image-5',
    alt: 'Resources details',
  },
];

const screenshotSizes =
  '(min-width: 80rem) 15rem, (min-width: 64rem) calc(20vw - 1rem), 15rem';

const LandingScreenshotsSection = () => {
  const { uiColorScheme } = use(CookieContext);

  const { timestamp } = screenshotsData;

  return (
    <section className="bg-background pt-4 lg:pt-8">
      <div className="max-w-7xl px-2 mx-auto">
        <div className="flex flex-row overflow-x-auto lg:grid lg:grid-cols-5 gap-4 pb-4 lg:pb-0 scrollbar-hidden snap-x snap-mandatory">
          {screenshots.map((screenshot) => {
            const path = `/landing/${screenshot.base}-${uiColorScheme}-${timestamp}`;

            return (
              <div
                key={screenshot.base}
                className="w-60 shrink-0 lg:w-auto snap-center"
              >
                <Link to="/game-worlds/create">
                  <img
                    src={`${path}-240.avif`}
                    srcSet={`
                      ${path}-240.avif 240w,
                      ${path}-480.avif 480w,
                      ${path}-720.avif 720w
                    `}
                    sizes={screenshotSizes}
                    alt={screenshot.alt}
                    width={1170}
                    height={2100}
                    className="block rounded-lg border border-border w-full h-auto"
                    loading="lazy"
                  />
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

const CTASection = () => {
  return (
    <section className="bg-background py-8 lg:py-12">
      <div className="max-w-7xl px-2 mx-auto flex flex-col items-center gap-2">
        <Text
          as="h2"
          className="text-center"
        >
          Ready to pillage?
        </Text>
        <Text className="text-center mb-2">
          Create your first game world below, or continue playing on your
          existing worlds.
        </Text>
        <div className="flex flex-wrap gap-2 justify-center">
          <Link
            to="/game-worlds/create"
            className={buttonVariants()}
          >
            Create new world
          </Link>
          <Link
            to="/game-worlds"
            className={buttonVariants({ variant: 'outline' })}
          >
            Your game worlds
          </Link>
        </div>
      </div>
    </section>
  );
};

const principles = [
  {
    title: 'Play on your time',
    description:
      'We know life comes first. The game should work with your schedule, rewarding good planning instead of constant check-ins and perfectly timed logins.',
  },
  {
    title: 'No downloads, no accounts',
    description:
      'Open the game and start playing. No installation and no registration. Your game stays on your device, under your control.',
  },
  {
    title: 'No monetization hooks in the design',
    description:
      'No premium queues, no paid boosts and no mechanics that are worse on purpose until money is involved.',
  },
];

const MotivationSection = () => {
  return (
    <section className="pt-4 lg:pt-0">
      <div className="max-w-7xl min-h-75 p-2 mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="w-full mb-8 md:mb-0 order-2 flex items-center">
          <div className="w-full border-y border-border divide-y">
            {principles.map((principle, index) => (
              <div
                key={principle.title}
                className="grid grid-cols-[3rem_1fr] gap-3 py-4 md:grid-cols-[4rem_1fr] md:gap-5 md:py-6"
              >
                <Text
                  as="span"
                  className="font-mono text-3xl md:text-4xl leading-none text-foreground/40"
                >
                  0{index + 1}
                </Text>
                <div className="flex flex-col gap-2">
                  <Text
                    as="h3"
                    className="font-bold"
                  >
                    {principle.title}
                  </Text>
                  <Text className="text-foreground/80 text-sm leading-snug">
                    {principle.description}
                  </Text>
                </div>
              </div>
            ))}

            <div className="py-4 md:py-6">
              <Text className="max-w-xl text-lg font-medium leading-7">
                Built for the player who misses the long-form strategy loop, but
                not the obligation to live inside it.
              </Text>
            </div>
          </div>
        </div>

        <div className="flex flex-col w-full lg:my-20 gap-4 z-10 order-1">
          <Text
            as="h2"
            className="text-foreground"
          >
            Motivation behind Pillage First!
          </Text>

          <div className="text-foreground">
            <Motivation />
          </div>
        </div>
      </div>
    </section>
  );
};

const questions = [
  {
    question: 'Are there differences between Travian and Pillage First!?',
    answer:
      'Yes, there are a few! The main ones include new buildings, the removal of the capital village mechanic, an expanded artifact system, new hero items, and more NPC interactions.',
  },
  {
    question: 'Can I create more than one game world at a time?',
    answer:
      'Yes! You may create as many game worlds as you wish. You may also duplicate or export and share your game worlds with other players.',
  },
  {
    question: 'Why single player?',
    answer:
      'We want to provide each player with the ability to customize their own unique gameplay experience. This is not possible in a multiplayer environment.',
  },
  {
    question: 'Does the game continue even if I close the app?',
    answer:
      "Yes! You're free to close the app at any time and the game will pick off right next time you open it again! Units will continue to be trained, buildings will continue to be constructed and troops will continue to raid exactly as they would if you kept the app running.",
  },
  {
    question: 'Can game worlds be shared between devices?',
    answer:
      'Yes! You can do so by either manually exporting and re-importing game world file, or by using an automatic method, which is only possible to do with devices on the same network.',
  },
];

const FAQSection = () => {
  return (
    <section className="py-8 lg:py-12">
      <div className="max-w-7xl p-2 mx-auto grid grid-cols-1 md:grid-cols-[0.8fr_1.2fr] gap-8">
        <div className="flex flex-col gap-3">
          <Text as="h2">Frequently asked questions</Text>
          <Text>
            Short answers for the things people usually want to know before
            starting a world.
          </Text>
        </div>

        <div className="divide-y divide-border border-y">
          {questions.map((item) => (
            <details
              key={item.question}
              className="group py-4"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Text
                  as="h3"
                  className="font-bold"
                >
                  {item.question}
                </Text>
                <span
                  aria-hidden="true"
                  className="text-2xl leading-none transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <Text className="pt-3 pr-8">{item.answer}</Text>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
};

const OpenSourceSection = () => {
  return (
    <section className="dark:bg-background overflow-hidden pt-4 lg:pt-0 -mb-4">
      <div className="max-w-7xl min-h-75 p-2 mx-auto grid grid-cols-1 md:grid-cols-2">
        <div className="flex flex-col w-full lg:my-20 gap-4 z-10">
          <Text as="h2">Pillage First! is an open-source technology!</Text>

          <div>
            <OpenSource />
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <a
              rel="noopener noreferrer"
              target="_blank"
              href={POCKETS_URL}
              className={clsx(
                buttonVariants({ variant: 'outline' }),
                'w-fit border-[#ECECEC]/15 bg-[#181816] text-[#ECECEC] hover:border-[#6BCB8B]/55 hover:bg-[#222220] hover:text-[#ECECEC]',
              )}
            >
              <PocketsIcon
                tone="dark"
                className="size-4"
              />
              <span className="font-mono font-semibold tracking-[-0.02em]">
                Pockets
              </span>
            </a>
            <a
              rel="noopener noreferrer"
              target="_blank"
              href={UPSTREAM_REPO_URL}
              className={clsx(
                buttonVariants({ variant: 'outline' }),
                'w-fit',
              )}
            >
              <FaGithub className="size-4" />
              Original project on GitHub
            </a>
          </div>
        </div>

        <div className="w-full mt-16 relative">
          <FaGithub
            className="
              absolute -right-40 -top-80 md:-right-20 md:top-10 lg:-right-4 lg:top-4
              text-[#101411] dark:text-foreground
              opacity-40 md:opacity-80
              size-100 md:size-130 lg:size-150
            "
            aria-hidden
          />
        </div>
      </div>
    </section>
  );
};

const HomePage = () => {
  const { pathname } = useLocation();

  return (
    <PageContents>
      <PageMetadata
        title="Pillage First! (Ask Questions Later)"
        description="Pillage First! (Ask Questions Later) is an open-source, single-player, strategy game inspired by Travian. Build villages, manage resources, train troops, start adventures and wage war in persistent, offline-first game worlds."
        pathname={pathname}
      />
      <main>
        <div className="max-w-7xl mx-auto flex py-8 lg:py-12 lg:-mt-6 flex-col lg:flex-row gap-2 px-2 justify-center items-center">
          <section className="flex flex-col flex-1 gap-4 justify-center">
            <PocketsVersionBadge className="w-fit" />
            <Text
              as="h1"
              className="text-3xl font-medium leading-tight lg:text-5xl"
            >
              <b>Pillage First! (Ask Questions Later)</b>
            </Text>

            <Landing />

            <div className="flex flex-wrap gap-2">
              <Link
                to="/game-worlds/create"
                className={buttonVariants()}
              >
                Create new world
              </Link>
              <Link
                to="/game-worlds"
                className={buttonVariants({ variant: 'outline' })}
              >
                Your game worlds
              </Link>
            </div>
          </section>
        </div>
        <LandingScreenshotsSection />
        <CTASection />
        <MotivationSection />
        <FAQSection />
        <OpenSourceSection />
      </main>
    </PageContents>
  );
};

export default HomePage;
