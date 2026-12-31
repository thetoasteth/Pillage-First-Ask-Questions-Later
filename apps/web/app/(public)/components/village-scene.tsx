import { clsx } from 'clsx';
import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { PlayableTribe } from '@pillage-first/types/models/tribe';
import { isWallBuilding } from 'app/(game)/(village-slug)/(village)/components/village-backdrop';
import { getVillageBuildingVisualSpec } from 'app/(game)/(village-slug)/(village)/components/village-building-visual-spec';
import {
  getEffectiveSlotPosition,
  getRallyPointVisualSlotId,
} from 'app/(game)/(village-slug)/(village)/hooks/use-rearrange-building-fields';
import type { VillageCustomLayout } from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';
import {
  getBuildingIllustrationSrc,
  getVillageWallForegroundSrc,
} from 'app/(game)/utils/building-illustration-src';
import { createSrcSet } from 'app/(public)/utils/tribe-profiles';

const FIRST_VILLAGE_FIELD_ID = 19;
// The scene is 16:10, so 1% of its width is 1.6% of its height.
const WIDTH_TO_HEIGHT_PCT = 1.6;

export const villageSceneSizes = '(min-width: 64rem) max(75vw, 160vh), 120vw';

type VillageSceneProps = {
  buildingFields: BuildingField[];
  label: string;
  layout?: VillageCustomLayout | null;
  tribe: PlayableTribe;
};

/** Draws a village's buildings and wall, covering whatever box it is put in. */
export const VillageScene = ({
  buildingFields,
  label,
  layout,
  tribe,
}: VillageSceneProps) => {
  const wall = buildingFields.find(({ buildingId }) =>
    isWallBuilding(buildingId),
  );
  const wallLevel = wall?.level ?? 0;
  const backdrop = `${wallLevel > 0 ? 'walled' : 'unwalled'}-${tribe}`;
  const wallForegroundSrc = getVillageWallForegroundSrc({ tribe, wallLevel });
  const rallyPointVisualSlotId = getRallyPointVisualSlotId(layout);

  return (
    <div className="size-full [container-type:size]">
      <div
        role="img"
        aria-label={label}
        className="relative top-1/2 left-1/2 aspect-16/10 w-[max(100cqw,160cqh)] -translate-1/2"
      >
        <img
          src={`/villages/${backdrop}-1280.webp`}
          srcSet={createSrcSet(backdrop, [1280, 2560])}
          sizes={villageSceneSizes}
          alt=""
          width={1280}
          height={800}
          className="absolute inset-0 size-full"
        />
        {buildingFields.map(({ id, buildingId, level }) => {
          const position = getEffectiveSlotPosition(id, rallyPointVisualSlotId);
          const src =
            id >= FIRST_VILLAGE_FIELD_ID && !isWallBuilding(buildingId)
              ? getBuildingIllustrationSrc(buildingId, {
                  highRes: buildingId === 'MAIN_BUILDING',
                  level,
                  tribe,
                })
              : null;

          if (!src || !position) {
            return null;
          }

          const spec = getVillageBuildingVisualSpec(id, buildingId, level);
          const isFlipped = Boolean(
            id !== 38 && layout?.slots[String(id)]?.flipped,
          );

          return (
            <div
              key={id}
              className="absolute aspect-square -translate-1/2"
              style={{
                left: `${position.left}%`,
                top: `${position.top + spec.offsetYCqw * WIDTH_TO_HEIGHT_PCT}%`,
                width: `${spec.sizeCqw}%`,
                zIndex: Math.round(position.top),
              }}
            >
              <img
                src={src}
                alt=""
                className={clsx(
                  'relative size-full object-contain',
                  isFlipped && '-scale-x-100',
                )}
              />
            </div>
          );
        })}
        {wallForegroundSrc && (
          <img
            src={wallForegroundSrc}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-70 size-full object-cover"
          />
        )}
      </div>
    </div>
  );
};
