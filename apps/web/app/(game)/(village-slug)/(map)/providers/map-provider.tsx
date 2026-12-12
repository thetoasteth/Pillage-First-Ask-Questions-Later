import { type PropsWithChildren, useCallback, useMemo, useState } from 'react';
import { calculateGridLayout } from '@pillage-first/utils/map';
import { useMediaQuery } from 'app/(game)/(village-slug)/hooks/dom/use-media-query';
import { useServer } from 'app/(game)/(village-slug)/hooks/use-server';
import { MapContext } from './map-context';

const MAX_MAGNIFICATION = 5;
const MIN_MAGNIFICATION = 2;
const DEFAULT_MAGNIFICATION = 4;
const MAGNIFICATION_STORAGE_KEY = 'pf:map-magnification';

const readStoredMagnification = (): number => {
  if (typeof window === 'undefined') {
    return DEFAULT_MAGNIFICATION;
  }

  try {
    const raw = window.localStorage.getItem(MAGNIFICATION_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_MAGNIFICATION;
    }

    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) {
      return DEFAULT_MAGNIFICATION;
    }

    return Math.min(MAX_MAGNIFICATION, Math.max(MIN_MAGNIFICATION, parsed));
  } catch {
    return DEFAULT_MAGNIFICATION;
  }
};

const persistMagnification = (nextMagnification: number) => {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(
      MAGNIFICATION_STORAGE_KEY,
      String(nextMagnification),
    );
  } catch {
    // Ignore storage quota or private browsing errors.
  }
};

export const MapProvider = ({ children }: PropsWithChildren) => {
  const { mapSize } = useServer();
  const isWiderThanLg = useMediaQuery('(min-width: 1024px)');

  const [magnification, setMagnification] = useState<number>(
    readStoredMagnification,
  );

  const { gridSize } = calculateGridLayout(mapSize);
  const tileBaseSize = isWiderThanLg ? 20 : 15;
  const tileSize = tileBaseSize * magnification;

  const increaseMagnification = useCallback(() => {
    setMagnification((prevState) => {
      if (prevState >= MAX_MAGNIFICATION) {
        return prevState;
      }

      const nextState = prevState + 1;
      persistMagnification(nextState);
      return nextState;
    });
  }, []);

  const decreaseMagnification = useCallback(() => {
    setMagnification((prevState) => {
      if (prevState <= MIN_MAGNIFICATION) {
        return prevState;
      }

      const nextState = prevState - 1;
      persistMagnification(nextState);
      return nextState;
    });
  }, []);

  const value = useMemo(
    () => ({
      magnification,
      increaseMagnification,
      decreaseMagnification,
      tileSize,
      gridSize,
      MAX_MAGNIFICATION,
      MIN_MAGNIFICATION,
    }),
    [
      magnification,
      tileSize,
      gridSize,
      increaseMagnification,
      decreaseMagnification,
    ],
  );

  return <MapContext value={value}>{children}</MapContext>;
};
