import { useTranslation } from 'react-i18next';
import type { Building } from '@pillage-first/types/models/building';
import { BuildingIllustration } from 'app/(game)/(village-slug)/(village)/components/building-illustration';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from 'app/components/ui/dialog';

type BuildingIllustrationPreviewProps = {
  buildingId: Building['id'];
  level: number;
  showLevelInTitle?: boolean;
};

export const BuildingIllustrationPreview = ({
  buildingId,
  level,
  showLevelInTitle = true,
}: BuildingIllustrationPreviewProps) => {
  const { t } = useTranslation();
  const buildingName = t(`BUILDINGS.${buildingId}.NAME`);
  const enlargeLabel = t('Enlarge {{building}} illustration', {
    building: buildingName,
  });

  return (
    <Dialog>
      <DialogTrigger
        render={
          <button
            type="button"
            aria-label={enlargeLabel}
            title={enlargeLabel}
            className="flex cursor-zoom-in! items-center justify-center rounded-lg p-1 transition-transform duration-200 hover:scale-105 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BuildingIllustration
              buildingId={buildingId}
              level={level}
              className="size-36 sm:size-40 drop-shadow-[0_6px_14px_rgba(45,35,20,0.14)] dark:drop-shadow-[0_6px_16px_rgba(0,0,0,0.45)] select-none pointer-events-none"
            />
          </button>
        }
      />
      <DialogContent
        className="sm:max-w-2xl!"
        overlayClassName="bg-black/55 backdrop-blur-md"
      >
        <DialogHeader className="pr-8">
          <DialogTitle>
            {showLevelInTitle
              ? `${buildingName} - ${t('level {{level}}', { level })}`
              : buildingName}
          </DialogTitle>
          <DialogDescription>
            {t(`BUILDINGS.${buildingId}.DESCRIPTION`)}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-center py-2">
          <BuildingIllustration
            buildingId={buildingId}
            level={level}
            highRes
            className="size-[min(82vw,68vh,580px)] max-w-full drop-shadow-[0_12px_28px_rgba(45,35,20,0.18)] dark:drop-shadow-[0_12px_30px_rgba(0,0,0,0.55)] select-none pointer-events-none"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};
