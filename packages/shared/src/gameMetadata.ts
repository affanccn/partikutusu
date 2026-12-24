import type { GameMatchFormat } from './tournament';

export const GAME_TAGS = [
  'yazi',
  'blof',
  'refleks',
  'kart',
  'cizim',
  'bilgi',
  'sosyal',
  'kelime',
  'harita',
] as const;

export type GameTag = (typeof GAME_TAGS)[number];

export const GAME_TAG_LABELS: Readonly<Record<GameTag, string>> = {
  yazi: 'Yazı',
  blof: 'Blöf & Rol',
  refleks: 'Refleks',
  kart: 'Kart',
  cizim: 'Çizim',
  bilgi: 'Bilgi',
  sosyal: 'Sosyal',
  kelime: 'Kelime',
  harita: 'Harita',
};

export const GAME_DURATION_FILTERS = ['any', 'short', 'medium', 'long'] as const;
export type GameDurationFilter = (typeof GAME_DURATION_FILTERS)[number];

export const GAME_DURATION_LABELS: Readonly<Record<GameDurationFilter, string>> = {
  any: 'Tüm Süreler',
  short: 'Kısa (≤5 dk)',
  medium: 'Orta (6–9 dk)',
  long: 'Uzun (10+ dk)',
};

export interface SharedGameMetadata {
  readonly tags: readonly GameTag[];
  readonly estimatedMinutes: number;
  readonly matchFormat?: GameMatchFormat;
}

export const SHARED_GAME_METADATA: Readonly<Record<string, SharedGameMetadata>> = {
  backrooms: { tags: ['refleks', 'sosyal'], estimatedMinutes: 12 },
  'sky-drop': { tags: ['refleks', 'sosyal'], estimatedMinutes: 5 },
  'kingdom-war': { tags: ['sosyal', 'refleks'], estimatedMinutes: 5 },
  'secret-counter': { tags: ['sosyal'], estimatedMinutes: 2 },
  'spy-game': { tags: ['blof', 'sosyal'], estimatedMinutes: 10 },
  'bluff-game': { tags: ['blof', 'yazi', 'bilgi'], estimatedMinutes: 8 },
  'draw-game': { tags: ['cizim', 'kelime'], estimatedMinutes: 8 },
  'mafia-game': { tags: ['blof', 'sosyal'], estimatedMinutes: 12 },
  'word-chain': { tags: ['kelime', 'refleks'], estimatedMinutes: 5 },
  'telephone-game': { tags: ['cizim', 'yazi', 'sosyal'], estimatedMinutes: 12 },
  herd: { tags: ['sosyal', 'bilgi'], estimatedMinutes: 5 },
  dial: { tags: ['sosyal', 'kelime'], estimatedMinutes: 6 },
  'two-truths': { tags: ['blof', 'yazi', 'sosyal'], estimatedMinutes: 6 },
  'who-said': { tags: ['yazi', 'sosyal'], estimatedMinutes: 6 },
  closest: { tags: ['bilgi', 'blof'], estimatedMinutes: 6 },
  sort: { tags: ['bilgi'], estimatedMinutes: 5 },
  delay: { tags: ['refleks', 'bilgi', 'yazi'], estimatedMinutes: 2 },
  spoonerism: { tags: ['kelime', 'refleks'], estimatedMinutes: 5 },
  'name-city': { tags: ['kelime', 'yazi'], estimatedMinutes: 8 },
  'emoji-guess': { tags: ['bilgi', 'kelime'], estimatedMinutes: 6 },
  'one-clue': { tags: ['kelime', 'sosyal'], estimatedMinutes: 6 },
  bomb: { tags: ['kelime', 'refleks'], estimatedMinutes: 4 },
  'story-chain': { tags: ['yazi', 'sosyal'], estimatedMinutes: 12 },
  'who-most': { tags: ['sosyal'], estimatedMinutes: 6 },
  'this-or-that': { tags: ['sosyal'], estimatedMinutes: 5 },
  timing: { tags: ['refleks'], estimatedMinutes: 4 },
  faucet: { tags: ['refleks'], estimatedMinutes: 4 },
  'one-two': { tags: ['refleks', 'blof'], estimatedMinutes: 5 },
  'water-fight': { tags: ['refleks', 'sosyal'], estimatedMinutes: 6 },
  'one-card': { tags: ['kart', 'refleks'], estimatedMinutes: 6 },
  'where-is': { tags: ['harita', 'bilgi'], estimatedMinutes: 7 },
  eyeball: { tags: ['refleks', 'bilgi'], estimatedMinutes: 6 },
  'who-am-i': { tags: ['blof', 'sosyal', 'bilgi'], estimatedMinutes: 8 },
  'higher-lower': { tags: ['bilgi'], estimatedMinutes: 5 },
  'flag-capital': { tags: ['bilgi', 'harita'], estimatedMinutes: 5 },
  pisti: { tags: ['kart'], estimatedMinutes: 6 },
  mangala: { tags: ['bilgi'], estimatedMinutes: 8, matchFormat: 'two-player-match' },
  'turkish-checkers': { tags: ['bilgi'], estimatedMinutes: 10, matchFormat: 'two-player-match' },
  'tiny-swords-chess': { tags: ['bilgi'], estimatedMinutes: 10, matchFormat: 'two-player-match' },
  'okey-101': { tags: ['kart', 'bilgi'], estimatedMinutes: 12 },
};

export function getSharedGameMetadata(gameId: string): SharedGameMetadata {
  return SHARED_GAME_METADATA[gameId] ?? { tags: ['sosyal'], estimatedMinutes: 6 };
}

export function matchesDurationFilter(
  estimatedMinutes: number,
  filter: GameDurationFilter,
): boolean {
  switch (filter) {
    case 'short':
      return estimatedMinutes <= 5;
    case 'medium':
      return estimatedMinutes >= 6 && estimatedMinutes <= 9;
    case 'long':
      return estimatedMinutes >= 10;
    case 'any':
    default:
      return true;
  }
}

export interface LobbyRandomPickPayload {
  pickedGameId: string;
  candidates: string[];
  pickedAt: number;
  filter: {
    duration: GameDurationFilter;
    tag: GameTag | 'any';
  };
}
