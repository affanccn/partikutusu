import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const PISTI_GAME_ID = 'pisti';
export const PISTI_MIN_PLAYERS = 2;
export const PISTI_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;

export const PISTI_SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
export type PistiSuit = (typeof PISTI_SUITS)[number];

export const PISTI_RANKS = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const;
export type PistiRank = (typeof PISTI_RANKS)[number];

export interface PistiCard {
  readonly id: string;
  readonly suit: PistiSuit;
  readonly rank: PistiRank;
}

export const pistiSettingsSchema = z.object({
  handCount: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(3),
  turnDurationSeconds: z.union([z.literal(20), z.literal(25), z.literal(35)]).default(25),
});

export type PistiSettings = z.infer<typeof pistiSettingsSchema>;
export const DEFAULT_PISTI_SETTINGS: PistiSettings = pistiSettingsSchema.parse({});

export const pistiActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PLAY_CARD'),
    cardId: z.string().trim().min(1).max(24),
  }),
  z.object({
    type: z.literal('NEXT_HAND'),
  }),
]);

export type PistiAction = z.infer<typeof pistiActionSchema>;

export type PistiPhase = 'PLAYING' | 'HAND_RESULT' | 'GAME_OVER';

export interface PistiLastEvent {
  id: number;
  playerId: string;
  nickname: string;
  card: PistiCard;
  kind: 'place' | 'capture' | 'pisti' | 'vale_pisti';
  capturedCount: number;
  pointsBanner: string | null;
}

export interface PistiPublicPlayer {
  id: string;
  nickname: string;
  score: number;
  handCount: number;
  capturedCount: number;
  pistiCount: number;
  valePistiCount: number;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface PistiHandScoreBreakdown {
  playerId: string;
  nickname: string;
  cardPoints: number;
  pistiPoints: number;
  majorityBonus: number;
  handTotal: number;
  cumulativeScore: number;
  capturedCount: number;
  pistiCount: number;
  valePistiCount: number;
}

export interface PistiHandResult {
  handIndex: number;
  revealedHiddenCards: PistiCard[];
  breakdowns: PistiHandScoreBreakdown[];
}

export interface PistiPublicState {
  phase: PistiPhase;
  handIndex: number;
  totalHands: number;
  currentTurnPlayerId: string;
  currentTurnNickname: string;
  tableTopCard: PistiCard | null;
  tablePileCount: number;
  hiddenBottomCount: number;
  deckRemaining: number;
  lastEvent: PistiLastEvent | null;
  players: PistiPublicPlayer[];
  handResult: PistiHandResult | null;
  phaseEndsAt: number | null;
  serverNow: number;
  winnerIds: string[];
  statusMessage: string | null;
}

export interface PistiPrivateState {
  hand: PistiCard[];
  isMyTurn: boolean;
}

// ==================== SAF (PURE) KURAL MOTORU ====================

export function createStandard52Deck(): PistiCard[] {
  const deck: PistiCard[] = [];
  for (const suit of PISTI_SUITS) {
    for (const rank of PISTI_RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return deck;
}

export function shufflePistiDeck(
  deck: readonly PistiCard[],
  rng: () => number = Math.random,
): PistiCard[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export interface PistiPlayEvaluation {
  captured: boolean;
  isPisti: boolean;
  isValePisti: boolean;
  capturedCards: PistiCard[];
  nextTablePile: PistiCard[];
}

/**
 * Masaya oynanan tek kartın sonucunu saf olarak hesaplar.
 * - Masa boş değilse ve (aynı değer VEYA Vale) ise yığın alınır.
 * - Masada tek kart varken aynı değerle alırsa Pişti (10p); Vale ile tek Vale alırsa Vale Pişti (20p).
 * - Vale ile Vale olmayan tek kartı almak normal almadır (Pişti sayılmaz).
 */
export function evaluatePistiPlay(
  tablePile: readonly PistiCard[],
  playedCard: PistiCard,
): PistiPlayEvaluation {
  if (tablePile.length === 0) {
    return {
      captured: false,
      isPisti: false,
      isValePisti: false,
      capturedCards: [],
      nextTablePile: [playedCard],
    };
  }

  const topCard = tablePile[tablePile.length - 1]!;
  const sameRank = topCard.rank === playedCard.rank;
  const isJack = playedCard.rank === 'J';

  if (sameRank || isJack) {
    const isSingle = tablePile.length === 1;
    const isValePisti = isSingle && sameRank && isJack;
    const isPisti = isSingle && sameRank && !isJack;
    return {
      captured: true,
      isPisti,
      isValePisti,
      capturedCards: [...tablePile, playedCard],
      nextTablePile: [],
    };
  }

  return {
    captured: false,
    isPisti: false,
    isValePisti: false,
    capturedCards: [],
    nextTablePile: [...tablePile, playedCard],
  };
}

export function scorePistiCard(card: PistiCard): number {
  if (card.rank === 'A' || card.rank === 'J') {
    return 1;
  }
  if (card.suit === 'clubs' && card.rank === '2') {
    return 2;
  }
  if (card.suit === 'diamonds' && card.rank === '10') {
    return 3;
  }
  return 0;
}

export function scorePistiHand(
  entries: ReadonlyArray<{
    playerId: string;
    nickname: string;
    capturedCards: readonly PistiCard[];
    pistiCount: number;
    valePistiCount: number;
    previousScore: number;
  }>,
): PistiHandScoreBreakdown[] {
  const maxCards = Math.max(0, ...entries.map((e) => e.capturedCards.length));
  const maxHolders = entries.filter((e) => e.capturedCards.length === maxCards && maxCards > 0);
  // Kart çoğunluğu bonusu (+3) yalnızca tek kişi en fazla karta sahipse verilir
  const majorityWinnerId = maxHolders.length === 1 ? maxHolders[0]!.playerId : null;

  return entries.map((entry) => {
    const cardPoints = entry.capturedCards.reduce((sum, c) => sum + scorePistiCard(c), 0);
    const pistiPoints = entry.pistiCount * 10 + entry.valePistiCount * 20;
    const majorityBonus = entry.playerId === majorityWinnerId ? 3 : 0;
    const handTotal = cardPoints + pistiPoints + majorityBonus;
    return {
      playerId: entry.playerId,
      nickname: entry.nickname,
      cardPoints,
      pistiPoints,
      majorityBonus,
      handTotal,
      cumulativeScore: entry.previousScore + handTotal,
      capturedCount: entry.capturedCards.length,
      pistiCount: entry.pistiCount,
      valePistiCount: entry.valePistiCount,
    };
  });
}
