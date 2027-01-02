import { clsx } from 'clsx';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { BuildingField as BuildingFieldType } from '@pillage-first/types/models/building-field';

type EmptyBuildingFieldProps = {
  buildingFieldId: BuildingFieldType['id'];
  isSnapTarget?: boolean;
  isDropTargetHint?: boolean;
  isRearrangingMode?: boolean;
  onRearrangeTap?: () => void;
};

export const EmptyBuildingField = ({
  buildingFieldId,
  isSnapTarget = false,
  isDropTargetHint = false,
  isRearrangingMode = false,
  onRearrangeTap,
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
    return (
      <Link
        prefetch="intent"
        draggable={false}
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

  const handleClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (isRearrangingMode) {
      event.preventDefault();
      onRearrangeTap?.();
    }
  };

  return (
    <Link
      draggable={false}
      to={`${buildingFieldId}`}
      relative="route"
      data-building-field-id={buildingFieldId}
      aria-label={slotLabel}
      onClick={handleClick}
      className={clsx(
        'pointer-events-auto group relative flex size-[6.8cqw] items-center justify-center rounded-full transition-transform duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
        isSnapTarget ? 'scale-116' : 'hover:scale-108',
      )}
    >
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
              fill={isSnapTarget ? '#fbbf24' : '#d4c08f'}
              className="dark:fill-[#4d4332]"
              opacity={isSnapTarget ? 0.7 : 0.45}
            />
            <ellipse
              cx="50"
              cy="56"
              rx="34"
              ry="16"
              fill="none"
              stroke={isSnapTarget ? '#fffbeb' : '#f5ecd2'}
              strokeWidth={isSnapTarget ? '3' : '2.5'}
              strokeDasharray="7 5"
              className={clsx(
                'transition-opacity',
                isSnapTarget
                  ? 'opacity-100'
                  : isDropTargetHint
                    ? 'opacity-90'
                    : 'opacity-65 group-hover:opacity-100',
              )}
            />
          </>
        ) : (
          <>
            <ellipse
              cx="50"
              cy="58"
              rx="37.5"
              ry="17.8"
              fill="#2b331d"
              opacity={isSnapTarget ? 0.28 : 0.16}
            />
            <ellipse
              cx="50"
              cy="55.5"
              rx="35.5"
              ry="16.2"
              fill={isSnapTarget ? '#fbbf24' : '#ebe0be'}
              className={clsx(
                'transition-opacity',
                isSnapTarget
                  ? 'opacity-72'
                  : isDropTargetHint
                    ? 'dark:fill-[#5e523a] opacity-65 group-hover:opacity-85'
                    : 'dark:fill-[#4a4232] opacity-38 group-hover:opacity-75',
              )}
            />
            <ellipse
              cx="50"
              cy="55.5"
              rx="32.5"
              ry="14.2"
              fill="none"
              stroke={isSnapTarget ? '#fffbeb' : '#fff8e0'}
              strokeWidth={isSnapTarget ? '2.8' : '2'}
              className={clsx(
                'transition-opacity',
                isSnapTarget
                  ? 'opacity-100'
                  : isDropTargetHint
                    ? 'opacity-85'
                    : 'opacity-48 group-hover:opacity-95',
              )}
            />
          </>
        )}
        <g
          className={clsx(
            'transition-opacity',
            isSnapTarget ? 'opacity-100' : 'opacity-52 group-hover:opacity-100',
          )}
          stroke="#4d3d24"
          strokeWidth="3.5"
          strokeLinecap="round"
        >
          <line
            x1="50"
            y1="47.5"
            x2="50"
            y2="63.5"
            className="dark:stroke-[#f2e6c9]"
          />
          <line
            x1="42"
            y1="55.5"
            x2="58"
            y2="55.5"
            className="dark:stroke-[#f2e6c9]"
          />
        </g>
      </svg>
    </Link>
  );
};
