import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const THIS_OR_THAT_GAME_ID = 'this-or-that';
export const THIS_OR_THAT_MIN_PLAYERS = 2;
export const THIS_OR_THAT_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const THIS_OR_THAT_MIN_PLAYERS_TO_CONTINUE = 2;
export const THIS_OR_THAT_TOTAL_ROUNDS = 10;
export const THIS_OR_THAT_CHOOSE_DURATION_MS = 25_000;
export const THIS_OR_THAT_REVEAL_DURATION_MS = 8_000;

export const thisOrThatSettingsSchema = z.object({
  roundCount: z.union([z.literal(6), z.literal(10), z.literal(15)]).default(10),
  chooseDurationSeconds: z.union([z.literal(15), z.literal(25), z.literal(40)]).default(25),
});

export type ThisOrThatSettings = z.infer<typeof thisOrThatSettingsSchema>;

export const DEFAULT_THIS_OR_THAT_SETTINGS: ThisOrThatSettings = {
  roundCount: 10,
  chooseDurationSeconds: 25,
};

export type ThisOrThatSide = 'A' | 'B';

export const thisOrThatGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SELECT_SIDE'),
    side: z.enum(['A', 'B']),
  }),
  z.object({
    type: z.literal('NEXT_ROUND'),
  }),
]);

export type ThisOrThatGameAction = z.infer<typeof thisOrThatGameActionSchema>;

export type ThisOrThatGamePhase = 'CHOOSING' | 'REVEAL' | 'GAME_OVER';

export interface ThisOrThatPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface ThisOrThatRevealSidePlayer {
  id: string;
  nickname: string;
}

export interface ThisOrThatRoundReveal {
  sideAPlayers: ThisOrThatRevealSidePlayer[];
  sideBPlayers: ThisOrThatRevealSidePlayer[];
}

export interface ThisOrThatPairCompatibility {
  playerAId: string;
  playerANickname: string;
  playerBId: string;
  playerBNickname: string;
  matchCount: number;
  comparedRounds: number;
  percent: number;
}

export interface ThisOrThatGamePublicState {
  phase: ThisOrThatGamePhase;
  roundIndex: number;
  totalRounds: number;
  prompt: string;
  optionA: string;
  optionB: string;
  phaseEndsAt: number | null;
  serverNow: number;
  players: ThisOrThatPublicPlayer[];
  submittedCount: number;
  totalActiveCount: number;
  reveal: ThisOrThatRoundReveal | null;
  tasteTwins: ThisOrThatPairCompatibility[];
  allPairs: ThisOrThatPairCompatibility[];
  statusMessage: string | null;
}

export interface ThisOrThatGamePrivateState {
  mySide: ThisOrThatSide | null;
  hasSubmitted: boolean;
}
