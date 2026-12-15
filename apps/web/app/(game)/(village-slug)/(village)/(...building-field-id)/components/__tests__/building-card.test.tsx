// @vitest-environment happy-dom

import { cleanup, render, within } from '@testing-library/react';
import type { ContextType, ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { getBuildingDefinition } from '@pillage-first/game-assets/utils/buildings';
import type { Building } from '@pillage-first/types/models/building';
import { assessBuildingRequirements } from '@pillage-first/utils/game/building-requirements';
import {
  BuildingCard,
  BuildingOverview,
  BuildingRequirements,
  formatOrdinal,
} from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-card';
import { BuildingFieldContext } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/providers/building-field-context';

const mockCurrentVillage = {
  buildingFields: [
    { id: 19, buildingId: 'GRANARY', level: 5 },
    { id: 38, buildingId: 'MAIN_BUILDING', level: 3 },
  ],
};

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (key === 'BUILDINGS.GRANARY.NAME') {
        return 'Granary';
      }
      if (key === 'BUILDINGS.GRANARY.DESCRIPTION') {
        return 'Granary description';
      }
      if (key === 'BUILDINGS.CRANNY.NAME') {
        return 'Cranny';
      }
      if (key === 'BUILDINGS.CRANNY.DESCRIPTION') {
        return 'Cranny description';
      }
      if (key === 'BUILDINGS.MAIN_BUILDING.NAME') {
        return 'Main Building';
      }

      if (!params) {
        return key;
      }

      let result = key;
      for (const [paramKey, paramValue] of Object.entries(params)) {
        result = result.replaceAll(`{{${paramKey}}}`, String(paramValue));
      }
      return result;
    },
  }),
}));

vi.mock(
  'app/(game)/(village-slug)/hooks/current-village/use-current-village',
  () => ({
    useCurrentVillage: () => ({
      currentVillage: mockCurrentVillage,
    }),
  }),
);

type BuildingFieldContextValue = ContextType<typeof BuildingFieldContext>;

const createBuildingFieldContextValue = (
  overrides?: Partial<BuildingFieldContextValue>,
): BuildingFieldContextValue => ({
  buildingFieldId: 20,
  buildingField: null,
  doesBuildingExist: false,
  actualLevel: 0,
  virtualLevel: 0,
  isUpgrading: false,
  isDowngrading: false,
  maxLevelByBuildingId: new Map<Building['id'], number>([
    ['GRANARY', 5],
    ['MAIN_BUILDING', 3],
  ]),
  buildingIdsInQueue: new Set(),
  nextInstanceNumberByBuildingId: new Map<Building['id'], number>([
    ['GRANARY', 2],
  ]),
  buildingDuration: 1,
  serverEffectValueByEffectId: new Map(),
  ...overrides,
});

const renderWithProviders = (
  children: ReactNode,
  contextOverrides?: Partial<BuildingFieldContextValue>,
) =>
  render(
    <MemoryRouter>
      <BuildingFieldContext
        value={createBuildingFieldContextValue(contextOverrides)}
      >
        {children}
      </BuildingFieldContext>
    </MemoryRouter>,
  );

describe(formatOrdinal, () => {
  test('formats standard and teen ordinal numbers', () => {
    expect(formatOrdinal(1)).toBe('1st');
    expect(formatOrdinal(2)).toBe('2nd');
    expect(formatOrdinal(3)).toBe('3rd');
    expect(formatOrdinal(4)).toBe('4th');
    expect(formatOrdinal(11)).toBe('11th');
    expect(formatOrdinal(12)).toBe('12th');
    expect(formatOrdinal(13)).toBe('13th');
    expect(formatOrdinal(21)).toBe('21st');
    expect(formatOrdinal(22)).toBe('22nd');
    expect(formatOrdinal(23)).toBe('23rd');
  });
});

describe('Additional building copy clarity', () => {
  afterEach(cleanup);

  test('renders plain building heading without copy badge for first instance', () => {
    const granary = getBuildingDefinition('GRANARY');
    const assessment = assessBuildingRequirements({
      building: granary,
      tribe: 'romans',
      maxLevelByBuildingId: new Map([['MAIN_BUILDING', 1]]),
      buildingIdsInQueue: new Set(),
    });

    const { container } = renderWithProviders(
      <BuildingCard
        buildingId="GRANARY"
        buildingConstructionReadinessAssessment={assessment}
      >
        <BuildingOverview />
      </BuildingCard>,
    );

    const view = within(container);
    expect(view.getByRole('heading', { level: 2 }).textContent).toBe('Granary');
    expect(view.queryByText(/copy/i)).toBeNull();
  });

  test('shows ordinal copy badge, max-level explanation, and Existing requirement when locked', () => {
    const granary = getBuildingDefinition('GRANARY');
    const assessment = assessBuildingRequirements({
      building: granary,
      tribe: 'romans',
      maxLevelByBuildingId: new Map([
        ['GRANARY', 5],
        ['MAIN_BUILDING', 3],
      ]),
      buildingIdsInQueue: new Set(),
    });

    const { container } = renderWithProviders(
      <BuildingCard
        buildingId="GRANARY"
        buildingInstanceNumber={2}
        buildingConstructionReadinessAssessment={assessment}
      >
        <BuildingOverview />
        <BuildingRequirements />
      </BuildingCard>,
    );

    const view = within(container);
    expect(view.getByRole('heading', { level: 2 }).textContent).toBe('Granary');
    expect(view.getByText('2nd copy')).toBeDefined();
    expect(
      view.getByText(
        'Additional copy — upgrade an existing Granary to max level (20) to unlock.',
      ),
    ).toBeDefined();
    expect(view.getByText(/Existing/)).toBeDefined();
    expect(view.getByText('level 20 (max)')).toBeDefined();
  });

  test('shows stacking explanation when an additional copy is unlocked', () => {
    const cranny = getBuildingDefinition('CRANNY');
    const assessment = assessBuildingRequirements({
      building: cranny,
      tribe: 'romans',
      maxLevelByBuildingId: new Map([['CRANNY', 10]]),
      buildingIdsInQueue: new Set(),
    });

    const { container } = renderWithProviders(
      <BuildingCard
        buildingId="CRANNY"
        buildingInstanceNumber={3}
        buildingConstructionReadinessAssessment={assessment}
      >
        <BuildingOverview />
      </BuildingCard>,
    );

    const view = within(container);
    expect(view.getByRole('heading', { level: 2 }).textContent).toBe('Cranny');
    expect(view.getByText('3rd copy')).toBeDefined();
    expect(
      view.getByText(
        'Additional copy — stacks with your existing Cranny in this village.',
      ),
    ).toBeDefined();
  });
});
