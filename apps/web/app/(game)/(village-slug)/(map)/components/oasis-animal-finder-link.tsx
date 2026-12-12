import { useTranslation } from 'react-i18next';
import { PiPawPrint } from 'react-icons/pi';
import { Link } from 'react-router';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';

export const OasisAnimalFinderLink = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { coordinates } = currentVillage;

  return (
    <Link
      aria-label={t('Oasis animal finder')}
      data-tooltip-id="general-tooltip"
      data-tooltip-content={t('Oasis animal finder')}
      className="inline-flex rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      to={`../oasis-animal-finder?x=${coordinates.x}&y=${coordinates.y}`}
    >
      <PiPawPrint className="size-10 lg:size-12 bg-background rounded-full p-1 lg:p-2 border-4 border-border hover:bg-accent" />
    </Link>
  );
};
