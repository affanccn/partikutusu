import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const ONE_CARD_GAME_ID = 'one-card';
export const ONE_CARD_MIN_PLAYERS = 2;
export const ONE_CARD_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const ONE_CARD_MIN_PLAYERS_TO_CONTINUE = 2;
export const ONE_CARD_TOTAL_HANDS = 3;
export const ONE_CARD_INITIAL_HAND_SIZE = 7;
export const ONE_CARD_TURN_DURATION_MS = 30_000;
export const ONE_CARD_HAND_RESULT_MS = 10_000;

export const oneCardSettingsSchema = z.object({
  totalHands: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(3),
  turnDurationSeconds: z.union([z.literal(20), z.literal(30), z.literal(45)]).default(30),
});

export type OneCardSettings = z.infer<typeof oneCardSettingsSchema>;

export const DEFAULT_ONE_CARD_SETTINGS: OneCardSettings = {
  totalHands: 3,
  turnDurationSeconds: 30,
};

export const ONE_CARD_COLORS = ['red', 'yellow', 'green', 'blue'] as const;
export type OneCardColor = (typeof ONE_CARD_COLORS)[number];
export type OneCardSuit = OneCardColor | 'wild';

export const ONE_CARD_VALUES = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'skip',
  'reverse',
  'draw2',
  'wild',
  'wild4',
] as const;

export type OneCardValue = (typeof ONE_CARD_VALUES)[number];

export interface OneCard {
  id: string;
  color: OneCardSuit;
  value: OneCardValue;
}

export function getOneCardPoints(card: OneCard): number {
  if (card.value === 'wild' || card.value === 'wild4') {
    return 50;
  }
  if (card.value === 'skip' || card.value === 'reverse' || card.value === 'draw2') {
    return 20;
  }
  return Number(card.value) || 0;
}

export function canPlayOneCard(
  card: OneCard,
  topCard: OneCard,
  activeColor: OneCardColor,
): boolean {
  if (card.color === 'wild') {
    return true;
  }
  if (card.color === activeColor) {
    return true;
  }
  return card.value === topCard.value;
}

export const oneCardGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PLAY_CARD'),
    cardId: z.string().trim().min(1, 'Kart seçilmelidir.'),
    chosenColor: z.enum(ONE_CARD_COLORS).optional(),
  }),
  z.object({
    type: z.literal('DRAW_CARD'),
  }),
  z.object({
    type: z.literal('PASS_TURN'),
  }),
  z.object({
    type: z.literal('CALL_ONE_CARD'),
  }),
  z.object({
    type: z.literal('CATCH_ONE_CARD'),
    targetPlayerId: z.string().trim().min(1, 'Hedef oyuncu seçilmelidir.'),
  }),
  z.object({
    type: z.literal('NEXT_HAND'),
  }),
]);

export type OneCardGameAction = z.infer<typeof oneCardGameActionSchema>;

export type OneCardGamePhase = 'PLAYING' | 'HAND_RESULT' | 'GAME_OVER';

export interface OneCardPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  handCount: number;
  hasCalledOneCard: boolean;
  score: number;
}

export interface OneCardHandResult {
  handIndex: number;
  winnerId: string;
  winnerNickname: string;
  pointsEarned: number;
  remainingPointsByPlayerId: Record<string, number>;
}

export interface OneCardGamePublicState {
  phase: OneCardGamePhase;
  handIndex: number;
  totalHands: number;
  topCard: OneCard;
  activeColor: OneCardColor;
  direction: 1 | -1;
  drawPileCount: number;
  currentTurnPlayerId: string;
  currentTurnNickname: string;
  catchablePlayerId: string | null;
  phaseEndsAt: number | null;
  serverNow: number;
  players: OneCardPublicPlayer[];
  handResult: OneCardHandResult | null;
  statusMessage: string | null;
}

export interface OneCardGamePrivateState {
  hand: OneCard[];
  isMyTurn: boolean;
  hasDrawnThisTurn: boolean;
  drawnPlayableCardId: string | null;
  playableCardIds: string[];
  canCallOneCard: boolean;
}
