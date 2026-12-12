import { clsx } from 'clsx';
import { type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HeroItem } from '@pillage-first/types/models/hero-item';
import { Text } from 'app/components/text';
import {
  Popover,
  PopoverArrow,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';

type ItemTooltipProps = {
  item: HeroItem;
  children: ReactNode;
  className?: string;
};

const itemRarityClassNameByRarity = {
  common: 'text-foreground',
  uncommon: 'text-emerald-700 dark:text-emerald-400',
  rare: 'text-blue-700 dark:text-blue-400',
  epic: 'text-purple-700 dark:text-purple-400',
} satisfies Record<HeroItem['rarity'], string>;

// t('artifact')
// t('consumable')
// t('currency')
// t('wearable')
// t('common')
// t('uncommon')
// t('rare')
// t('epic')

export const ItemTooltip = ({
  item,
  children,
  className,
}: ItemTooltipProps) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const openedByHoverRef = useRef(false);
  const itemDescriptionKey = `ITEMS.${item.name}.DESCRIPTION`;
  const itemName = t(`ITEMS.${item.name}.NAME`);
  const itemDescription = t(itemDescriptionKey);

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        openedByHoverRef.current = false;
        setOpen(nextOpen);
      }}
    >
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={itemName}
            className={clsx(
              'inline-flex w-fit cursor-help flex-col items-center gap-1 rounded-xs bg-transparent p-0 text-inherit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
              className,
            )}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse' && !open) {
                openedByHoverRef.current = true;
                setOpen(true);
              }
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse' && openedByHoverRef.current) {
                openedByHoverRef.current = false;
                setOpen(false);
              }
            }}
          >
            {children}
          </button>
        }
      />
      <PopoverContent
        className="max-w-72 p-3 text-left"
        side="top"
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse' && openedByHoverRef.current) {
            setOpen(true);
          }
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse' && openedByHoverRef.current) {
            openedByHoverRef.current = false;
            setOpen(false);
          }
        }}
      >
        <PopoverArrow />
        <div className="flex flex-col gap-1">
          <Text
            as="span"
            className="font-medium"
          >
            {itemName}
          </Text>
          <Text
            as="span"
            className="font-medium"
          >
            <span className={itemRarityClassNameByRarity[item.rarity]}>
              {t(item.rarity)}
            </span>{' '}
            <span className="text-muted-foreground">{t(item.category)}</span>
          </Text>
          <Text
            as="span"
            className="text-muted-foreground"
          >
            {itemDescription}
          </Text>
        </div>
      </PopoverContent>
    </Popover>
  );
};
