import type { PlayableTribe } from '@pillage-first/types/models/tribe';

export type TribeProfile = {
  id: PlayableTribe;
  name: string;
  playstyle: string;
  strengths: string;
  wallName: string;
  wallSummary: string;
  wallBonus: string;
  valleySrc: string;
  valleySrcSet: string;
  villageSrc: string;
  villageSrcSet: string;
  mainBuildingSrc: string;
};

export const createSrcSet = (name: string, widths: number[]): string =>
  widths.map((width) => `/villages/${name}-${width}.webp ${width}w`).join(', ');

const createTribeProfile = (
  profile: Omit<
    TribeProfile,
    | 'valleySrc'
    | 'valleySrcSet'
    | 'villageSrc'
    | 'villageSrcSet'
    | 'mainBuildingSrc'
  >,
): TribeProfile => ({
  ...profile,
  valleySrc: `/villages/valley-${profile.id}-1280.webp`,
  valleySrcSet: createSrcSet(`valley-${profile.id}`, [1280, 2560, 3840]),
  villageSrc: `/villages/village-${profile.id}-1280.webp`,
  villageSrcSet: createSrcSet(`village-${profile.id}`, [1280, 2560]),
  // The default illustration set is the Teuton one.
  mainBuildingSrc:
    profile.id === 'teutons'
      ? '/illustrations/building-main.webp'
      : `/illustrations/tribes/${profile.id}/building-main.webp`,
});

export const tribeProfiles: Record<PlayableTribe, TribeProfile> = {
  gauls: createTribeProfile({
    id: 'gauls',
    name: 'Gauls',
    playstyle: 'Defensive and beginner-friendly',
    strengths:
      'Has double Cranny storage, the Trapper building and the fastest merchants.',
    wallName: 'Palisade',
    wallSummary: 'a solid defence bonus, with balanced durability.',
    wallBonus: '+2.5% per level, balanced durability.',
  }),
  romans: createTribeProfile({
    id: 'romans',
    name: 'Romans',
    playstyle: 'Strong late game, elite troops',
    strengths:
      'Builds a field and a building at the same time. Gets a stronger hero, the Horse Drinking Trough and a more effective Trade Office.',
    wallName: 'City Wall',
    wallSummary: 'the highest defence bonus, with low durability.',
    wallBonus: '+3% per level, low durability.',
  }),
  teutons: createTribeProfile({
    id: 'teutons',
    name: 'Teutons',
    playstyle: 'Aggressive early raiding',
    strengths:
      'Has cheap, fast-training raiders, the largest merchants and a Brewery that boosts attacks.',
    wallName: 'Earth Wall',
    wallSummary: 'a modest defence bonus, with the highest durability.',
    wallBonus: '+2% per level, highest durability.',
  }),
  huns: createTribeProfile({
    id: 'huns',
    name: 'Huns',
    playstyle: 'Fast offensive cavalry',
    strengths:
      'Has high-speed cavalry, Command Center expansion slots and swift merchants.',
    wallName: 'Makeshift Wall',
    wallSummary: 'a small defence bonus, and fragile.',
    wallBonus: '+1.5% per level, fragile.',
  }),
  egyptians: createTribeProfile({
    id: 'egyptians',
    name: 'Egyptians',
    playstyle: 'Booming economy, sturdy defence',
    strengths:
      'Has double hero resource production, Waterworks to boost oases and cost-effective defenders.',
    wallName: 'Stone Wall',
    wallSummary: 'a solid defence bonus, with high durability.',
    wallBonus: '+2.5% per level, high durability.',
  }),
};
