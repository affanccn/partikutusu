import { z } from 'zod';
import { EMOJI_PUZZLE_CATEGORIES, type EmojiPuzzleCategory } from './emojiPuzzles';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const EMOJI_GUESS_GAME_ID = 'emoji-guess';
export const EMOJI_GUESS_MIN_PLAYERS = 2;
export const EMOJI_GUESS_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const EMOJI_GUESS_MIN_PLAYERS_TO_CONTINUE = 2;
export const EMOJI_GUESS_TOTAL_ROUNDS = 8;
export const EMOJI_GUESS_DURATION_MS = 40_000;
export const EMOJI_GUESS_HINT_DELAY_MS = 15_000;
export const EMOJI_GUESS_REVEAL_DURATION_MS = 8_000;

export const emojiGuessSettingsSchema = z.object({
  category: z.union([z.literal('all'), z.enum(EMOJI_PUZZLE_CATEGORIES)]).default('all'),
  roundCount: z.union([z.literal(6), z.literal(8), z.literal(12)]).default(8),
  guessDurationSeconds: z.union([z.literal(30), z.literal(40), z.literal(60)]).default(40),
});

export type EmojiGuessSettings = z.infer<typeof emojiGuessSettingsSchema>;

export const DEFAULT_EMOJI_GUESS_SETTINGS: EmojiGuessSettings = {
  category: 'all',
  roundCount: 8,
  guessDurationSeconds: 40,
};

export function buildEmojiPattern(answer: string, revealFirstLetters: boolean): string {
  const words = answer.trim().split(/\s+/);
  return words
    .map((word) => {
      let seenFirstLetter = false;
      const chars: string[] = [];
      for (const ch of word) {
        if (/[\p{L}\p{N}]/u.test(ch)) {
          if (revealFirstLetters && !seenFirstLetter) {
            chars.push(ch.toLocaleUpperCase('tr-TR'));
            seenFirstLetter = true;
          } else {
            chars.push('_');
          }
        } else {
          chars.push(ch);
        }
      }
      return chars.join(' ');
    })
    .join(' / ');
}

export const emojiGuessTextSchema = z
  .string({ required_error: 'Tahmin metni zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(1, 'Tahmin boş olamaz.').max(60, 'Tahmin çok uzun.'));

export const emojiGuessGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_GUESS'),
    text: emojiGuessTextSchema,
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type EmojiGuessGameAction = z.infer<typeof emojiGuessGameActionSchema>;

export type EmojiGuessGamePhase = 'GUESSING' | 'REVEAL' | 'GAME_OVER';

export interface EmojiGuessPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface EmojiGuessSolverInfo {
  playerId: string;
  nickname: string;
  rank: number;
  pointsAwarded: number;
}

export interface EmojiGuessRoundReveal {
  answer: string;
  solvers: EmojiGuessSolverInfo[];
}

export interface EmojiGuessGamePublicState {
  phase: EmojiGuessGamePhase;
  roundIndex: number;
  totalRounds: number;
  category: EmojiPuzzleCategory;
  emojis: string;
  pattern: string;
  hintRevealed: boolean;
  phaseEndsAt: number | null;
  serverNow: number;
  players: EmojiGuessPublicPlayer[];
  solvedPlayerIds: string[];
  solvedCount: number;
  totalActiveCount: number;
  reveal: EmojiGuessRoundReveal | null;
  statusMessage: string | null;
}

export interface EmojiGuessGamePrivateState {
  hasSolved: boolean;
  myRank: number | null;
  myPointsThisRound: number;
  wrongAttempts: number;
}
