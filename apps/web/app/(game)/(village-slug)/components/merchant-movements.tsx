import { useTranslation } from 'react-i18next';
import type { IconType } from 'react-icons';
import { LuArrowLeft, LuArrowRight, LuUndo2 } from 'react-icons/lu';
import { useMarketplaceMerchants } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/marketplace/hooks/use-marketplace-merchants';
import { MovementBadge } from 'app/(game)/(village-slug)/components/movement-badge';
import { useCurrentVillage } from 'app/(game)/(village-slug)/hooks/current-village/use-current-village';
import { useEventsByType } from 'app/(game)/(village-slug)/hooks/use-events-by-type';
import {
  getCarriedResources,
  groupMerchantMovements,
  type MerchantMovementEvent,
} from 'app/(game)/(village-slug)/utils/merchant-movements';
import { Icon } from 'app/components/icon';
import { useIntl } from 'app/hooks/use-intl';

type MerchantMovementProps = {
  label: string;
  events: MerchantMovementEvent[];
  directionIcon: IconType;
  href?: string;
};

const MerchantMovement = ({
  label,
  events,
  directionIcon: DirectionIcon,
  href,
}: MerchantMovementProps) => {
  const { formatNumber } = useIntl();
  const { t } = useTranslation();

  if (events.length === 0) {
    return null;
  }

  const { wood, clay, iron, wheat } = getCarriedResources(events);
  const carried = [
    { name: t('ICONS.wood'), amount: wood },
    { name: t('ICONS.clay'), amount: clay },
    { name: t('ICONS.iron'), amount: iron },
    { name: t('ICONS.wheat'), amount: wheat },
  ]
    .filter(({ amount }) => amount > 0)
    .map(({ name, amount }) => `${name} ${formatNumber(amount)}`)
    .join(', ');
  const title = `${label} (${events.length})`;

  return (
    <MovementBadge
      icon={
        <span className="relative">
          <Icon
            type="merchantAmount"
            shouldShowTooltip={false}
            className="size-4 lg:size-6"
          />
          <DirectionIcon
            aria-hidden
            className="absolute -bottom-1 -right-1 size-3 rounded-full bg-background stroke-3 shadow"
          />
        </span>
      }
      tooltipContent={carried ? `${title}: ${carried}` : title}
      count={events.length}
      earliestResolvesAt={Math.min(
        ...events.map(({ resolvesAt }) => resolvesAt),
      )}
      href={href}
    />
  );
};

export const MerchantMovements = () => {
  const { t } = useTranslation();
  const { currentVillage } = useCurrentVillage();
  const { eventsByType: resourceTransferEvents } =
    useEventsByType('resourceTransfer');
  const { availableMerchantAmount } = useMarketplaceMerchants();

  const { incoming, outgoing, returning } = groupMerchantMovements(
    resourceTransferEvents,
    currentVillage.id,
  );

  const marketplace = currentVillage.buildingFields.find(
    ({ buildingId }) => buildingId === 'MARKETPLACE',
  );
  const href =
    marketplace && marketplace.level >= 1
      ? `village/${marketplace.id}?tab=merchants`
      : undefined;

  return (
    <>
      <MerchantMovement
        label={t('Incoming merchants')}
        events={incoming}
        directionIcon={LuArrowLeft}
        href={href}
      />
      <MerchantMovement
        label={t('Outgoing merchants')}
        events={outgoing}
        directionIcon={LuArrowRight}
        href={href}
      />
      {/* A return time only matters while there is nobody left to send. */}
      {availableMerchantAmount === 0 && (
        <MerchantMovement
          label={t('Returning merchants')}
          events={returning}
          directionIcon={LuUndo2}
          href={href}
        />
      )}
    </>
  );
};
