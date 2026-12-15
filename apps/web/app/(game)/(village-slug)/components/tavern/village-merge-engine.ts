import type { BuildingId } from '@pillage-first/types/models/building';
import type {
  VillageMergeBoard,
  VillageMergeDirection,
  VillageMergeSavedGame,
  VillageMergeTile,
} from './tavern-types';

export const VILLAGE_MERGE_GRID_SIZE = 4;
export const VILLAGE_MERGE_WIN_VALUE = 2048;

export type VillageMergeTileMetadata = {
  value: number;
  buildingId: BuildingId;
  label: string;
  tileClassName: string;
  badgeClassName: string;
};

const STANDARD_TILE_NUMBER_CLASS =
  'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]';
const CROWN_TILE_NUMBER_CLASS =
  'text-[#FFFDF5] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]';

export const VILLAGE_MERGE_PROGRESSION: readonly VillageMergeTileMetadata[] = [
  {
    value: 2,
    buildingId: 'WHEAT_FIELD',
    label: 'Wheat',
    tileClassName: 'bg-[#D9A73B] border-[#B98924] text-[#5C410A]',
    badgeClassName: STANDARD_TILE_NUMBER_CLASS,
  },
  {
    value: 4,
    buildingId: 'WOODCUTTER',
    label: 'Wood',
    tileClassName: 'bg-[#568750] border-[#426D3D] text-[#1D3B1A]',
    badgeClassName: STANDARD_TILE_NUMBER_CLASS,
  },
  {
    value: 8,
    buildingId: 'CLAY_PIT',
    label: 'Clay',
    tileClassName: 'bg-[#C96034] border-[#A74B24] text-[#54210D]',
    badgeClassName: STANDARD_TILE_NUMBER_CLASS,
  },
  {
    value: 16,
    buildingId: 'IRON_MINE',
    label: 'Iron',
    tileClassName: 'bg-[#566C84] border-[#42556B] text-[#1E2B3A]',
    badgeClassName: STANDARD_TILE_NUMBER_CLASS,
  },
  {
    value: 32,
    buildingId: 'GRANARY',
    label: 'Granary',
    tileClassName: 'bg-[#C98026] border-[#A66517] text-[#523007]',
    badgeClassName: STANDARD_TILE_NUMBER_CLASS,
  },
  {
    value: 64,
    buildingId: 'WAREHOUSE',
    label: 'Warehouse',
    tileClassName: 'bg-[#9E5230] border-[#7E3E22] text-[#421C0D]',
    badgeClassName: STANDARD_TILE_NUMBER_CLASS,
  },
  {
    value: 128,
    buildingId: 'MARKETPLACE',
    label: 'Marketplace',
    tileClassName: 'bg-[#2C7F7E] border-[#1F6362] text-[#0E3636]',
    badgeClassName: STANDARD_TILE_NUMBER_CLASS,
  },
  {
    value: 256,
    buildingId: 'BARRACKS',
    label: 'Barracks',
    tileClassName: 'bg-[#B63A4D] border-[#932A3B] text-[#4C111B]',
    badgeClassName: STANDARD_TILE_NUMBER_CLASS,
  },
  {
    value: 512,
    buildingId: 'SMITHY',
    label: 'Smithy',
    tileClassName: 'bg-[#BF4428] border-[#9B321A] text-[#521609]',
    badgeClassName: STANDARD_TILE_NUMBER_CLASS,
  },
  {
    value: 1024,
    buildingId: 'TOWN_HALL',
    label: 'Town Hall',
    tileClassName: 'bg-[#6E4BA3] border-[#553684] text-[#2B174A]',
    badgeClassName: STANDARD_TILE_NUMBER_CLASS,
  },
  {
    value: 2048,
    buildingId: 'MAIN_BUILDING',
    label: 'Main Building',
    tileClassName:
      'bg-[#D49412] border-[#A87208] text-[#573802] ring-2 ring-amber-300/60',
    badgeClassName: CROWN_TILE_NUMBER_CLASS,
  },
  {
    value: 4096,
    buildingId: 'HEROS_MANSION',
    label: "Hero's Mansion",
    tileClassName:
      'bg-[#3B59A6] border-[#2A4384] text-[#14234D] ring-2 ring-indigo-300/50',
    badgeClassName: CROWN_TILE_NUMBER_CLASS,
  },
  {
    value: 8192,
    buildingId: 'TREASURY',
    label: 'Treasury',
    tileClassName:
      'bg-[#963675] border-[#752559] text-[#420F31] ring-2 ring-fuchsia-300/50',
    badgeClassName: CROWN_TILE_NUMBER_CLASS,
  },
] as const;

const TILE_METADATA_BY_VALUE = new Map<number, VillageMergeTileMetadata>(
  VILLAGE_MERGE_PROGRESSION.map((tile) => [tile.value, tile]),
);

const FALLBACK_HIGH_TILE =
  VILLAGE_MERGE_PROGRESSION[VILLAGE_MERGE_PROGRESSION.length - 1]!;

export const getVillageMergeTileMetadata = (
  value: number,
): VillageMergeTileMetadata => {
  return (
    TILE_METADATA_BY_VALUE.get(value) ?? {
      ...FALLBACK_HIGH_TILE,
      value,
    }
  );
};

export const createEmptyBoard = (): VillageMergeBoard =>
  Array.from({ length: VILLAGE_MERGE_GRID_SIZE }, () =>
    Array.from({ length: VILLAGE_MERGE_GRID_SIZE }, () => null),
  );

const cloneBoardWithoutFlags = (board: VillageMergeBoard): VillageMergeBoard =>
  board.map((row) =>
    row.map((cell) =>
      cell
        ? {
            id: cell.id,
            value: cell.value,
          }
        : null,
    ),
  );

export const getEmptyCells = (
  board: VillageMergeBoard,
): { row: number; col: number }[] => {
  const empty: { row: number; col: number }[] = [];
  for (let row = 0; row < VILLAGE_MERGE_GRID_SIZE; row++) {
    for (let col = 0; col < VILLAGE_MERGE_GRID_SIZE; col++) {
      if (!board[row]?.[col]) {
        empty.push({ row, col });
      }
    }
  }
  return empty;
};

export const spawnRandomTile = (
  board: VillageMergeBoard,
  nextTileId: number,
  random: () => number = Math.random,
): {
  board: VillageMergeBoard;
  nextTileId: number;
  spawnedValue: number | null;
} => {
  const empty = getEmptyCells(board);
  if (empty.length === 0) {
    return { board, nextTileId, spawnedValue: null };
  }

  const pickIndex = Math.min(
    empty.length - 1,
    Math.floor(random() * empty.length),
  );
  const chosen = empty[pickIndex]!;
  const value = random() < 0.9 ? 2 : 4;

  const nextBoard = board.map((row, rowIndex) =>
    row.map((cell, colIndex) => {
      if (rowIndex === chosen.row && colIndex === chosen.col) {
        return {
          id: nextTileId,
          value,
          isNew: true,
        };
      }
      return cell;
    }),
  );

  return {
    board: nextBoard,
    nextTileId: nextTileId + 1,
    spawnedValue: value,
  };
};

export const getBoardTileValues = (board: VillageMergeBoard): number[] => {
  const values = new Set<number>();
  for (const row of board) {
    for (const cell of row) {
      if (cell) {
        values.add(cell.value);
      }
    }
  }
  return Array.from(values).toSorted((a, b) => a - b);
};

export const getHighestTileValue = (board: VillageMergeBoard): number => {
  let highest = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell && cell.value > highest) {
        highest = cell.value;
      }
    }
  }
  return highest;
};

export const canMakeAnyMove = (board: VillageMergeBoard): boolean => {
  for (let row = 0; row < VILLAGE_MERGE_GRID_SIZE; row++) {
    for (let col = 0; col < VILLAGE_MERGE_GRID_SIZE; col++) {
      const cell = board[row]?.[col];
      if (!cell) {
        return true;
      }
      const right = board[row]?.[col + 1];
      if (right && right.value === cell.value) {
        return true;
      }
      const down = board[row + 1]?.[col];
      if (down && down.value === cell.value) {
        return true;
      }
    }
  }
  return false;
};

export const createInitialVillageMergeGame = (
  random: () => number = Math.random,
): VillageMergeSavedGame => {
  let board = createEmptyBoard();
  let nextTileId = 1;

  const first = spawnRandomTile(board, nextTileId, random);
  board = first.board;
  nextTileId = first.nextTileId;

  const second = spawnRandomTile(board, nextTileId, random);
  board = second.board;
  nextTileId = second.nextTileId;

  return {
    board,
    score: 0,
    moveCount: 0,
    hasWon: false,
    keepPlaying: false,
    isGameOver: false,
    nextTileId,
  };
};

type SlideLineResult = {
  line: (VillageMergeTile | null)[];
  gainedScore: number;
  moved: boolean;
  nextTileId: number;
};

const slideLineLeft = (
  line: (VillageMergeTile | null)[],
  startingNextTileId: number,
): SlideLineResult => {
  const compact = line.filter(
    (tile): tile is VillageMergeTile => tile !== null,
  );
  const result: (VillageMergeTile | null)[] = [];
  let gainedScore = 0;
  let nextTileId = startingNextTileId;

  let index = 0;
  while (index < compact.length) {
    const current = compact[index]!;
    const next = compact[index + 1];

    if (next && current.value === next.value) {
      const mergedValue = current.value * 2;
      result.push({
        id: nextTileId,
        value: mergedValue,
        isMerged: true,
      });
      nextTileId += 1;
      gainedScore += mergedValue;
      index += 2;
    } else {
      result.push({
        id: current.id,
        value: current.value,
      });
      index += 1;
    }
  }

  while (result.length < VILLAGE_MERGE_GRID_SIZE) {
    result.push(null);
  }

  let moved = false;
  for (let i = 0; i < VILLAGE_MERGE_GRID_SIZE; i++) {
    const before = line[i];
    const after = result[i];
    if (
      (before === null) !== (after === null) ||
      (before &&
        after &&
        (before.id !== after.id || before.value !== after.value))
    ) {
      moved = true;
      break;
    }
  }

  return {
    line: result,
    gainedScore,
    moved,
    nextTileId,
  };
};

export type VillageMergeMoveResult = {
  game: VillageMergeSavedGame;
  moved: boolean;
  gainedScore: number;
  justWon: boolean;
};

export const applyVillageMergeMove = (
  game: VillageMergeSavedGame,
  direction: VillageMergeDirection,
  random: () => number = Math.random,
): VillageMergeMoveResult => {
  if (game.isGameOver || (game.hasWon && !game.keepPlaying)) {
    return {
      game,
      moved: false,
      gainedScore: 0,
      justWon: false,
    };
  }

  const workingBoard = cloneBoardWithoutFlags(game.board);
  const nextBoard = createEmptyBoard();
  let moved = false;
  let gainedScore = 0;
  let nextTileId = game.nextTileId;

  for (let i = 0; i < VILLAGE_MERGE_GRID_SIZE; i++) {
    const line: (VillageMergeTile | null)[] = [];
    for (let j = 0; j < VILLAGE_MERGE_GRID_SIZE; j++) {
      if (direction === 'left') {
        line.push(workingBoard[i]![j]!);
      } else if (direction === 'right') {
        line.push(workingBoard[i]![VILLAGE_MERGE_GRID_SIZE - 1 - j]!);
      } else if (direction === 'up') {
        line.push(workingBoard[j]![i]!);
      } else {
        line.push(workingBoard[VILLAGE_MERGE_GRID_SIZE - 1 - j]![i]!);
      }
    }

    const slid = slideLineLeft(line, nextTileId);
    nextTileId = slid.nextTileId;
    gainedScore += slid.gainedScore;
    if (slid.moved) {
      moved = true;
    }

    for (let j = 0; j < VILLAGE_MERGE_GRID_SIZE; j++) {
      const tile = slid.line[j] ?? null;
      if (direction === 'left') {
        nextBoard[i]![j] = tile;
      } else if (direction === 'right') {
        nextBoard[i]![VILLAGE_MERGE_GRID_SIZE - 1 - j] = tile;
      } else if (direction === 'up') {
        nextBoard[j]![i] = tile;
      } else {
        nextBoard[VILLAGE_MERGE_GRID_SIZE - 1 - j]![i] = tile;
      }
    }
  }

  if (!moved) {
    return {
      game,
      moved: false,
      gainedScore: 0,
      justWon: false,
    };
  }

  const spawned = spawnRandomTile(nextBoard, nextTileId, random);
  const highestTile = getHighestTileValue(spawned.board);
  const justWon = !game.hasWon && highestTile >= VILLAGE_MERGE_WIN_VALUE;
  const hasWon = game.hasWon || justWon;
  const isGameOver = !canMakeAnyMove(spawned.board);

  return {
    game: {
      board: spawned.board,
      score: game.score + gainedScore,
      moveCount: game.moveCount + 1,
      hasWon,
      keepPlaying: game.keepPlaying,
      isGameOver,
      nextTileId: spawned.nextTileId,
    },
    moved: true,
    gainedScore,
    justWon,
  };
};
