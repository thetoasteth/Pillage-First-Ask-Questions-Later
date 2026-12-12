import { useTranslation } from 'react-i18next';
import { PiListMagnifyingGlass } from 'react-icons/pi';
import { Link } from 'react-router';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';

export const OasisBonusFinderLink = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { coordinates } = currentVillage;

  return (
    <Link
      aria-label={t('Oasis bonus finder')}
      data-tooltip-id="general-tooltip"
      data-tooltip-content={t('Oasis bonus finder')}
      className="inline-flex rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      to={`../oasis-bonus-finder?x=${coordinates.x}&y=${coordinates.y}`}
    >
      <PiListMagnifyingGlass className="size-10 lg:size-12 bg-background rounded-full p-1 lg:p-2 border-4 border-border hover:bg-accent" />
    </Link>
  );
};
