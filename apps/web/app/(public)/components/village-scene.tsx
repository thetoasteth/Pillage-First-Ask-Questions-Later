import type { BuildingField } from '@pillage-first/types/models/building-field';
import type { PlayableTribe } from '@pillage-first/types/models/tribe';
import { isWallBuilding } from 'app/(game)/(village-slug)/(village)/components/village-backdrop';
import { getVillageBuildingVisualSpec } from 'app/(game)/(village-slug)/(village)/components/village-building-visual-spec';
import { DEFAULT_VILLAGE_SLOT_POSITIONS } from 'app/(game)/(village-slug)/(village)/utils/village-courtyard-geometry';
import type { VillageCustomLayout } from 'app/(game)/(village-slug)/(village)/utils/village-layout-storage';
import { getBuildingIllustrationSrc } from 'app/(game)/utils/building-illustration-src';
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
  const backdrop = `${wall && wall.level > 0 ? 'walled' : 'unwalled'}-${tribe}`;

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
          const slot = layout?.slots[String(id)];
          const position =
            slot?.top !== undefined && slot.left !== undefined
              ? { top: slot.top, left: slot.left }
              : DEFAULT_VILLAGE_SLOT_POSITIONS[id];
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

          return (
            <img
              key={id}
              src={src}
              alt=""
              className="absolute aspect-square -translate-1/2 object-contain"
              style={{
                left: `${position.left}%`,
                scale: slot?.flipped ? '-1 1' : undefined,
                top: `${position.top + spec.offsetYCqw * WIDTH_TO_HEIGHT_PCT}%`,
                width: `${spec.sizeCqw}%`,
                zIndex: Math.round(position.top),
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
