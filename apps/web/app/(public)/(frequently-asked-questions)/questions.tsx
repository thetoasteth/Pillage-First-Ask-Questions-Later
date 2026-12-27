import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { valleyLinkClassName } from 'app/(public)/components/valley-brand';
import { POCKETS_URL, UPSTREAM_REPO_URL } from 'app/components/pockets-brand';

export type FaqQuestion = {
  answer: ReactNode;
  /** Older link targets that should still open this question. */
  aliases?: string[];
  id: string;
  question: string;
};

export type FaqGroup = {
  id: string;
  questions: FaqQuestion[];
  title: string;
};

const PageLink = ({ children, to }: { children: ReactNode; to: string }) => (
  <Link
    to={to}
    className={valleyLinkClassName}
  >
    {children}
  </Link>
);

const ExternalLink = ({
  children,
  href,
}: {
  children: ReactNode;
  href: string;
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className={valleyLinkClassName}
  >
    {children}
  </a>
);

export const faqGroups: FaqGroup[] = [
  {
    id: 'starting-out',
    title: 'Starting out',
    questions: [
      {
        id: 'about-this-edition',
        question: 'What is the Pockets Edition?',
        answer: (
          <>
            <p>
              It is{' '}
              <ExternalLink href={UPSTREAM_REPO_URL}>
                Pillage First! by Jure Rotar
              </ExternalLink>
              , set up to run on your own server with{' '}
              <ExternalLink href={POCKETS_URL}>Pockets</ExternalLink>.
            </p>
            <p>
              It adds saves on your server, illustrated villages you can
              rearrange, construction and training queues on every screen, and
              the Tavern mini-games. The rules of the game are the same.
            </p>
          </>
        ),
      },
      {
        id: 'account-and-internet-connection',
        question: 'Do I need an account or an internet connection?',
        answer: (
          <>
            <p>
              You don’t need an account to play. Your device does need to reach
              your Pocket to load a world for the first time.
            </p>
            <p>
              If your browser is running the world itself, you can keep playing
              when the connection drops, and your progress is sent to your
              Pocket once it is back. Choose <strong>This device</strong> as the
              play mode in{' '}
              <PageLink to="/game-worlds">Your game worlds</PageLink> to always
              play that way.
            </p>
          </>
        ),
      },
      {
        id: 'first-game-world-settings',
        question: 'What settings should I choose for my first world?',
        answer: (
          <p>
            The ones already selected when you{' '}
            <PageLink to="/game-worlds/create">create a world</PageLink> are a
            good start: Gauls, a 100x100 map and 1x speed. Try 2x if you would
            like building and training to finish sooner. The seed decides how
            the map is laid out, so you can leave it alone.
          </p>
        ),
      },
      {
        id: 'change-game-world-settings',
        question: 'Can I change speed, map size or tribe later?',
        answer: (
          <p>
            No, they are fixed when the world is created. You can{' '}
            <PageLink to="/game-worlds/create">create another world</PageLink>{' '}
            with different settings and keep playing the first one.
          </p>
        ),
      },
      {
        id: 'first-steps-in-your-village',
        question: 'What should I do first in my village?',
        answer: (
          <>
            <ol>
              <li>Upgrade a few of your lowest resource fields.</li>
              <li>Send your hero on an adventure while they finish.</li>
              <li>
                Take your Main Building to level 3, then build a Barracks and
                train your first infantry.
              </li>
            </ol>
            <p>
              <PageLink to="/getting-started#first-hour">
                Your first hour
              </PageLink>{' '}
              goes through this in more detail.
            </p>
          </>
        ),
      },
      {
        id: 'mobile-application',
        question: 'Is there a mobile app?',
        answer: (
          <p>
            There is no app store version. The game works in a phone or tablet
            browser, and you can add it to your home screen to open it like an
            app.
          </p>
        ),
      },
    ],
  },
  {
    id: 'playing',
    title: 'Playing',
    questions: [
      {
        id: 'highest-supporter-game-world-speed',
        question: 'What speeds are available?',
        answer: (
          <p>
            1x, 2x, 3x, 5x and 10x. Faster worlds have more to work out at once,
            so try a slower one if the game lags.
          </p>
        ),
      },
      {
        id: 'game-continues-after-closing-app',
        aliases: ['how-game-continues-running-when-closed'],
        question: 'What happens to my world when I close the game?',
        answer: (
          <p>
            When you reopen it, the game catches up on the time that passed.
            Building, training and raids are settled in the order they would
            have happened.
          </p>
        ),
      },
      {
        id: 'pause-game-world-and-npc-attacks',
        question: 'Can I pause my world or turn off attacks while I’m away?',
        answer: (
          <p>
            Not yet. Both are planned by the original project. For now, the
            world catches up whenever you reopen it.
          </p>
        ),
      },
      {
        id: 'pay-to-win-elements',
        question: 'Can I pay for an advantage?',
        answer: (
          <p>
            No. There is nothing to buy: no paid features, ads, donations or
            sponsors.
          </p>
        ),
      },
      {
        id: 'in-game-wiki',
        question: 'Is there an in-game wiki?',
        answer: (
          <p>
            Not yet, though the original project plans one. Until then, look for
            the info buttons in the game, or read{' '}
            <PageLink to="/getting-started">Getting started</PageLink>.
          </p>
        ),
      },
      {
        id: 'differences-between-travian-and-pillage-first',
        question: 'How is it different from Travian?',
        answer: (
          <>
            <p>
              The biggest difference is that it is single-player. In the game
              itself:
            </p>
            <ul>
              <li>
                Troop upgrades are done once and apply in all your villages.
              </li>
              <li>
                There are new buildings: the Hunter’s Lodge and the Gatherer’s
                Hut.
              </li>
              <li>
                There is no capital village. Resource fields can reach level 20
                in every village.
              </li>
            </ul>
          </>
        ),
      },
    ],
  },
  {
    id: 'saves',
    title: 'Saves and updates',
    questions: [
      {
        id: 'game-world-storage',
        question: 'Where are my worlds saved?',
        answer: (
          <p>
            On your Pocket, so you can open them from any device that can reach
            it. When a browser runs the world itself, it keeps a copy and sends
            your progress back to the Pocket as you play.
          </p>
        ),
      },
      {
        id: 'switching-devices',
        question: 'Can I switch between devices?',
        answer: (
          <p>
            Yes. Open the world on the other device and it takes over from your
            latest save. A world is only played on one device at a time, so the
            first one pauses.
          </p>
        ),
      },
      {
        id: 'back-up-or-transfer-game-world',
        question: 'How do I back up or move a world?',
        answer: (
          <>
            <p>
              In <PageLink to="/game-worlds">Your game worlds</PageLink>, open
              the world’s menu and choose <strong>Export game world</strong>.
              You can{' '}
              <PageLink to="/game-worlds/import">import that file</PageLink>{' '}
              later, or on another Pocket.
            </p>
            <p>
              <strong>Share game world</strong> makes a link and QR code
              instead. Anyone who has it can import their own copy for 24 hours.
            </p>
          </>
        ),
      },
      {
        id: 'recover-a-backup',
        question: 'Can I go back to an earlier save?',
        answer: (
          <p>
            Often, yes. Your Pocket keeps up to five earlier copies of a world,
            made when a device sends it a newer save. In the game, open{' '}
            <strong>Preferences</strong> and choose{' '}
            <strong>Recover a backup</strong> to download or restore one.
          </p>
        ),
      },
      {
        id: 'updating-game-worlds-to-latest-version',
        question: 'How do worlds update to a new version?',
        answer: (
          <p>
            A world updates by itself when you open it. That works for worlds up
            to 19 releases behind the game. Older ones can’t be opened, so open
            the worlds you care about now and then.
          </p>
        ),
      },
      {
        id: 'game-world-stability-between-releases',
        question: 'Will my worlds keep working after updates?',
        answer: (
          <p>
            Most updates are fine. The game is still in development, though, and
            a major change can leave older worlds behind. Export the ones you
            care about before you update.
          </p>
        ),
      },
    ],
  },
  {
    id: 'the-project',
    title: 'About the project',
    questions: [
      {
        id: 'why-not-stick-with-original',
        question: 'Why not just play Travian?',
        answer: (
          <>
            <p>Jure Rotar, who created the game, puts it this way:</p>
            <blockquote>
              “While I love Travian, I (and many more like me) just don’t have
              the time to commit to it anymore. […] I want to be able to take a
              break, whenever life gets in the way, and for the game to respect
              that.”
            </blockquote>
          </>
        ),
      },
      {
        id: 'why-single-player',
        question: 'Why single-player?',
        answer: (
          <ul>
            <li>
              <strong>It fits you.</strong> Choose the pace and size of your
              world without anyone else having to agree.
            </li>
            <li>
              <strong>It respects your time.</strong> Nobody has to wake up at
              3am to send an attack.
            </li>
            <li>
              <strong>It keeps the project small.</strong> Without moderation,
              accounts and cheat prevention, the work goes into the game.
            </li>
            <li>
              <strong>It can work offline.</strong> There are no other players
              to wait for.
            </li>
          </ul>
        ),
      },
      {
        id: 'multiplayer',
        question: 'Will there be multiplayer?',
        answer: (
          <p>
            It isn’t planned. The original project is meant to stay
            single-player, but its code is open and was written so that someone
            could build a multiplayer version from it.
          </p>
        ),
      },
      {
        id: 'project-roadmap',
        question: 'What is coming next?',
        answer: (
          <p>
            The game itself is developed by the original project, in the
            developers’ free time and without fixed dates. Its plans include
            livelier rival villages that attack, trade and send help, plus a
            time skip and a vacation mode. The Pockets Edition picks up changes
            from there.
          </p>
        ),
      },
      {
        id: 'development-funding',
        question: 'How is development funded?',
        answer: (
          <p>
            It isn’t. Pillage First! is a passion project, made by Jure Rotar
            and other contributors in their free time. The Pockets Edition runs
            on your own server, so there is no hosting to pay for.
          </p>
        ),
      },
      {
        id: 'copyright-violations',
        question: 'Is it connected to Travian?',
        answer: (
          <p>
            No. Pillage First! is inspired by Travian but not affiliated with
            Travian Games GmbH. The original project wrote its code from scratch
            and does not allow Travian artwork, including altered versions of
            it.
          </p>
        ),
      },
    ],
  },
];
