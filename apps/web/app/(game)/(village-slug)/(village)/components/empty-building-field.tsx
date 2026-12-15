import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';

type EmptyBuildingFieldProps = {
  buildingFieldId: BuildingFieldType['id'];
  isArranging?: boolean;
  isDragging?: boolean;
  isInvalidDrop?: boolean;
  isMovable?: boolean;
};

export const EmptyBuildingField = ({
  buildingFieldId,
  isArranging = false,
  isDragging = false,
  isInvalidDrop = false,
  isMovable = false,
}: EmptyBuildingFieldProps) => {
  const { t } = useTranslation();
  const isRallyPointSlot = buildingFieldId === 39;
  const isWallSlot = buildingFieldId === 40;
  const isMainBuildingSlot = buildingFieldId === 38;

  const slotLabel = isRallyPointSlot
    ? t('Rally Point site')
    : isWallSlot
      ? t('Wall site')
      : isMainBuildingSlot
        ? t('Main Building site')
        : t('Building site');

  if (isWallSlot) {
    if (isArranging) {
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none flex size-[6.4cqw] items-center justify-center rounded-full border border-amber-100/40 bg-stone-900/35 text-amber-50/70 opacity-65 shadow-md"
        >
          <svg
            viewBox="0 0 40 40"
            aria-hidden="true"
            className="size-[55%]"
          >
            <path
              d="M 8 30 L 8 15 L 13 15 L 13 18 L 17 18 L 17 15 L 23 15 L 23 18 L 27 18 L 27 15 L 32 15 L 32 30 Z"
              fill="currentColor"
              opacity="0.9"
            />
            <path
              d="M 16 30 L 16 23 Q 20 19.5 24 23 L 24 30 Z"
              fill="#292524"
            />
          </svg>
        </div>
      );
    }

    return (
      <Link
        prefetch="intent"
        to={`${buildingFieldId}`}
        relative="route"
        data-building-field-id={buildingFieldId}
        aria-label={slotLabel}
        className="pointer-events-auto group relative flex size-[6.4cqw] items-center justify-center rounded-full border border-amber-100/60 bg-stone-900/45 backdrop-blur-[2px] text-amber-50 shadow-md transition-[background-color,border-color,transform] hover:scale-108 hover:border-amber-200 hover:bg-stone-900/65 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
      >
        <svg
          viewBox="0 0 40 40"
          aria-hidden="true"
          className="size-[55%]"
        >
          {/* Subtle gate/battlement crest indicating where to build the perimeter wall */}
          <path
            d="M 8 30 L 8 15 L 13 15 L 13 18 L 17 18 L 17 15 L 23 15 L 23 18 L 27 18 L 27 15 L 32 15 L 32 30 Z"
            fill="currentColor"
            opacity="0.9"
          />
          <path
            d="M 16 30 L 16 23 Q 20 19.5 24 23 L 24 30 Z"
            fill="#292524"
          />
        </svg>
      </Link>
    );
  }

  const plotSvg = (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="size-full"
    >
      {isRallyPointSlot ? (
        <>
          <ellipse
            cx="50"
            cy="56"
            rx="40"
            ry="20"
            fill="#d4c08f"
            className="dark:fill-[#4d4332]"
            opacity="0.45"
          />
          <ellipse
            cx="50"
            cy="56"
            rx="34"
            ry="16"
            fill="none"
            stroke="#f5ecd2"
            strokeWidth="2.5"
            strokeDasharray="7 5"
            className="opacity-65 group-hover:opacity-100 transition-opacity"
          />
        </>
      ) : (
        <>
          <ellipse
            cx="50"
            cy="58"
            rx="36"
            ry="17"
            fill="#2b331d"
            opacity="0.16"
          />
          <ellipse
            cx="50"
            cy="55"
            rx="34"
            ry="15.5"
            fill="#ebe0be"
            className={clsx(
              'dark:fill-[#4a4232] transition-opacity',
              isArranging && isMovable
                ? 'opacity-70 group-hover:opacity-95'
                : 'opacity-40 group-hover:opacity-75',
            )}
          />
          <ellipse
            cx="50"
            cy="55"
            rx="31"
            ry="13.5"
            fill="none"
            stroke={isArranging && isMovable ? '#fbbf24' : '#fff8e0'}
            strokeWidth={isArranging && isMovable ? '2.8' : '2'}
            strokeDasharray={isArranging && isMovable ? '7 4' : undefined}
            className={clsx(
              'transition-opacity',
              isArranging && isMovable
                ? 'opacity-90'
                : 'opacity-50 group-hover:opacity-95',
            )}
          />
        </>
      )}
      <g
        className="opacity-55 group-hover:opacity-100 transition-opacity"
        stroke="#4d3d24"
        strokeWidth="3.5"
        strokeLinecap="round"
      >
        <line
          x1="50"
          y1="47"
          x2="50"
          y2="63"
          className="dark:stroke-[#f2e6c9]"
        />
        <line
          x1="42"
          y1="55"
          x2="58"
          y2="55"
          className="dark:stroke-[#f2e6c9]"
        />
      </g>
    </svg>
  );

  if (isArranging) {
    if (!isMovable) {
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none group relative flex size-[6.4cqw] items-center justify-center rounded-full non-selectable opacity-65"
        >
          {plotSvg}
        </div>
      );
    }

    return (
      <button
        type="button"
        aria-label={t('Drag {{slot}}', { slot: slotLabel })}
        className={clsx(
          'pointer-events-auto group relative flex size-[6.4cqw] items-center justify-center rounded-full non-selectable touch-none cursor-grab active:cursor-grabbing transition-transform duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
          isDragging &&
            (isInvalidDrop
              ? 'scale-110 drop-shadow-[0_0_10px_rgba(239,68,68,0.9)]'
              : 'scale-110 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]'),
        )}
      >
        {plotSvg}
      </button>
    );
  }

  return (
    <Link
      to={`${buildingFieldId}`}
      relative="route"
      data-building-field-id={buildingFieldId}
      aria-label={slotLabel}
      className="pointer-events-auto group relative flex size-[6.4cqw] items-center justify-center rounded-full transition-transform duration-200 hover:scale-108 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
    >
      {plotSvg}
    </Link>
  );
};
