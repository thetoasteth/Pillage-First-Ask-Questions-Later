import { useTranslation } from 'react-i18next';
import { LuX } from 'react-icons/lu';
import type { TroopMovementItemDto } from '@pillage-first/types/dtos/troop-movement';
import { useCancelTroopMovement } from 'app/(game)/(village-slug)/hooks/use-cancel-troop-movement';
import { useCountdown } from 'app/(game)/(village-slug)/hooks/use-countdown';
import { Button } from 'app/components/ui/button';
import { useTimeWindow } from 'app/hooks/use-time-window';

type CancelTroopMovementButtonProps = {
  movement: TroopMovementItemDto;
};

export const CancelTroopMovementButton = ({
  movement,
}: CancelTroopMovementButtonProps) => {
  const { t } = useTranslation();
  const cancelDeadline = Math.min(
    movement.startsAt + 60_000,
    movement.resolvesAt,
  );
  const canCancel = useTimeWindow(movement.startsAt, cancelDeadline);
  const currentTime = useCountdown();
  const { mutate: cancelTroopMovement, isPending: isCancelling } =
    useCancelTroopMovement();

  if (!canCancel) {
    return null;
  }

  const remainingSeconds = Math.max(
    0,
    Math.ceil((cancelDeadline - currentTime) / 1000),
  );
  const tooltipLabel = t('Cancel troop movement ({{seconds}}s remaining)', {
    seconds: remainingSeconds,
  });

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-6 shrink-0"
      aria-label={tooltipLabel}
      data-tooltip-id="general-tooltip"
      data-tooltip-content={tooltipLabel}
      disabled={isCancelling}
      onClick={() => cancelTroopMovement(movement.id)}
    >
      <LuX className="size-4" />
    </Button>
  );
};
