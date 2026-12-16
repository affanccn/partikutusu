import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const BOMB_GAME_ID = 'bomb';
export const BOMB_MIN_PLAYERS = 2;
export const BOMB_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const BOMB_MIN_PLAYERS_TO_CONTINUE = 2;
export const BOMB_INITIAL_LIVES = 3;
export const BOMB_MIN_FUSE_MS = 10_000;
export const BOMB_MAX_FUSE_MS = 20_000;
export const BOMB_PASS_MIN_REMAINING_MS = 3_000;

export const bombSettingsSchema = z.object({
  initialLives: z.union([z.literal(2), z.literal(3), z.literal(5)]).default(3),
  fuseSpeed: z
    .enum(['fast', 'normal', 'slow'], {
      errorMap: () => ({ message: 'Fitil hızı hızlı, normal veya yavaş olmalıdır.' }),
    })
    .default('normal'),
});

export type BombSettings = z.infer<typeof bombSettingsSchema>;

export const DEFAULT_BOMB_SETTINGS: BombSettings = {
  initialLives: 3,
  fuseSpeed: 'normal',
};

export const bombWordInputSchema = z
  .string({ required_error: 'Kelime zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Kelimede geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim())
  .pipe(
    z
      .string()
      .min(2, 'Kelime en az 2 harf olmalıdır.')
      .max(30, 'Kelime en fazla 30 harf olabilir.'),
  );

export const bombGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_WORD'),
    word: bombWordInputSchema,
  }),
]);

export type BombGameAction = z.infer<typeof bombGameActionSchema>;

export type BombGamePhase = 'PLAYING' | 'GAME_OVER';

export interface BombPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  lives: number;
  wordsAccepted: number;
  isAlive: boolean;
  score: number;
}

export interface BombLastEvent {
  seq: number;
  type: 'word' | 'explosion' | 'leave';
  playerId: string;
  nickname: string;
  word?: string;
  syllable: string;
}

export interface BombRecentWord {
  word: string;
  nickname: string;
}

export interface BombGamePublicState {
  phase: BombGamePhase;
  maxLives: number;
  currentHolderId: string | null;
  currentHolderNickname: string | null;
  currentSyllable: string;
  usedWordCount: number;
  recentWords: BombRecentWord[];
  players: BombPublicPlayer[];
  lastEvent: BombLastEvent | null;
  winnerId: string | null;
  winnerNickname: string | null;
  serverNow: number;
  statusMessage: string | null;
}

export interface BombGamePrivateState {
  isMyTurn: boolean;
  myLives: number;
}
