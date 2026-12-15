import { clsx } from 'clsx';
import { use } from 'react';
import { useTranslation } from 'react-i18next';
import { FaBookmark, FaRegBookmark } from 'react-icons/fa6';
import { BuildingFieldContext } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/providers/building-field-context';
import { useBookmarks } from 'app/(game)/(village-slug)/hooks/use-bookmarks';
import { Button } from 'app/components/ui/button';

type BookmarkProps = {
  tab: string;
};

export const Bookmark = ({ tab }: BookmarkProps) => {
  const { t } = useTranslation();
  const { buildingField } = use(BuildingFieldContext);
  const { bookmarks, updateBookmark } = useBookmarks();

  const { buildingId } = buildingField!;

  const isSelected = bookmarks[buildingId] === tab;
  const label = isSelected
    ? t(
        'Default tab when opening this building. Bookmark another tab to change.',
      )
    : t('Set as the default tab when opening this building');

  return (
    <Button
      type="button"
      variant="outline"
      aria-label={label}
      aria-pressed={isSelected}
      data-tooltip-id="general-tooltip"
      data-tooltip-content={label}
      className={clsx(
        'absolute top-0 right-12 z-10',
        isSelected &&
          'cursor-default hover:bg-card active:translate-y-0 dark:hover:bg-card/70',
      )}
      onClick={() => {
        if (!isSelected) {
          updateBookmark({ buildingId, tab });
        }
      }}
    >
      {!isSelected && <FaRegBookmark className="size-4" />}
      {isSelected && (
        <FaBookmark className="size-4 text-yellow-800 dark:text-yellow-400" />
      )}
    </Button>
  );
};
