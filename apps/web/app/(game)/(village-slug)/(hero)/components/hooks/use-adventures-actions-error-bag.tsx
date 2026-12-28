import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Countdown } from 'app/(game)/(village-slug)/components/countdown';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useMeetsBuildingRequirements } from 'app/(game)/(village-slug)/hooks/current-village/use-village-building';
import { useGameNavigation } from 'app/(game)/(village-slug)/hooks/routes/use-game-navigation';
import { useHero } from 'app/(game)/(village-slug)/hooks/use-hero';
import { useHeroAdventures } from 'app/(game)/(village-slug)/hooks/use-hero-adventures';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';

type AdventureBlockerSeverity = 'info' | 'muted' | 'error';

export type AdventureBlocker = {
  id: string;
  severity: AdventureBlockerSeverity;
  message: ReactNode;
};

export const useAdventuresActionsErrorBag = () => {
  const { t } = useTranslation();
  const { available } = useHeroAdventures();
  const { hero, isHeroAlive } = useHero();
  const { currentVillage } = useCurrentVillage();
  const { playerVillages } = usePlayerVillageListing();
  const { getNewVillageUrl } = useGameNavigation();
  const hasRallyPoint = useMeetsBuildingRequirements([['RALLY_POINT', 1]]);

  const heroHomeVillage = playerVillages.find(
    ({ id }) => id === hero.villageId,
  );

  const blockers: AdventureBlocker[] = [];
  const movement =
    hero.status.type === 'adventure' || hero.status.type === 'travel'
      ? hero.status
      : null;

  if (movement) {
    blockers.push({
      id: 'hero-movement',
      severity: 'info',
      message: (
        <span>
          {movement.type === 'adventure'
            ? t('Your hero is currently on an adventure. Returns in ')
            : t('Your hero is travelling. Arrives in ')}
          <Countdown
            className="font-semibold text-foreground"
            endsAt={movement.endsAt}
          />
        </span>
      ),
    });
  }

  if (!isHeroAlive) {
    blockers.push({
      id: 'hero-dead',
      severity: 'error',
      message: (
        <span>
          {t(
            'Your hero is dead. You need to revive your hero before beginning an adventure.',
          )}{' '}
          <Link
            className="font-medium text-link underline-offset-2 hover:underline"
            to="?tab=default"
          >
            {t('Revive hero')}
          </Link>
        </span>
      ),
    });
  }

  if (
    hero.status.type === 'reinforcing' ||
    (hero.status.type === 'stationed' &&
      (hero.status.tileId !== currentVillage.tileId ||
        hero.villageId !== currentVillage.id))
  ) {
    blockers.push({
      id: 'hero-away',
      severity: 'error',
      message: (
        <span>
          {t('Hero must be positioned in its home village to start adventures')}
          {heroHomeVillage && hero.villageId !== currentVillage.id && (
            <>
              {' · '}
              <Link
                className="font-medium text-link underline-offset-2 hover:underline"
                to={getNewVillageUrl(heroHomeVillage.slug)}
              >
                {t('Go to {{village}}', { village: heroHomeVillage.name })}
              </Link>
            </>
          )}
        </span>
      ),
    });
  }

  if (available === 0) {
    blockers.push({
      id: 'no-points',
      severity: 'muted',
      message: t('You have no available adventure points.'),
    });
  }

  if (hero.villageId === currentVillage.id && !hasRallyPoint) {
    blockers.push({
      id: 'no-rally-point',
      severity: 'error',
      message: t(
        'Build a Rally Point before sending your hero on an adventure.',
      ),
    });
  }

  return {
    blockers,
  };
};
