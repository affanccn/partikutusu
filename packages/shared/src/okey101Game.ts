import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';

export const OKEY101_GAME_ID = 'okey-101';
export const OKEY101_MIN_PLAYERS = 2;
export const OKEY101_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;

export const OKEY_COLORS = ['red', 'blue', 'black', 'yellow'] as const;
export type OkeyTileColor = (typeof OKEY_COLORS)[number];

export interface OkeyTile {
  readonly id: string;
  readonly color: OkeyTileColor | null;
  readonly number: number | null; // 1..13 (sahte okey için null)
  readonly isFakeOkey: boolean;
  readonly copy: 0 | 1;
}

export interface OkeySpec {
  readonly color: OkeyTileColor;
  readonly number: number; // 1..13
}

export type OkeyMeldKind = 'group' | 'run' | 'pair';

export interface OkeyOpenedMeld {
  readonly id: string;
  readonly ownerId: string;
  readonly ownerNickname: string;
  readonly kind: OkeyMeldKind;
  readonly tiles: OkeyTile[];
  readonly points: number;
}

export const okey101SettingsSchema = z.object({
  handCount: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(3),
  turnDurationSeconds: z.union([z.literal(30), z.literal(45), z.literal(60)]).default(45),
});

export type Okey101Settings = z.infer<typeof okey101SettingsSchema>;
export const DEFAULT_OKEY101_SETTINGS: Okey101Settings = okey101SettingsSchema.parse({});

export const okey101ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('DRAW_DECK') }),
  z.object({ type: z.literal('DRAW_DISCARD') }),
  z.object({
    type: z.literal('OPEN_SERIES'),
    melds: z
      .array(z.array(z.string().min(1).max(24)).min(3).max(13))
      .min(1)
      .max(7),
  }),
  z.object({
    type: z.literal('OPEN_PAIRS'),
    pairs: z
      .array(z.tuple([z.string().min(1).max(24), z.string().min(1).max(24)]))
      .min(5)
      .max(11),
  }),
  z.object({
    type: z.literal('ADD_MELD'),
    tileIds: z.array(z.string().min(1).max(24)).min(2).max(13),
  }),
  z.object({
    type: z.literal('LAY_OFF'),
    tileId: z.string().min(1).max(24),
    targetMeldId: z.string().min(1).max(32),
  }),
  z.object({
    type: z.literal('DISCARD'),
    tileId: z.string().min(1).max(24),
  }),
  z.object({ type: z.literal('NEXT_HAND') }),
]);

export type Okey101Action = z.infer<typeof okey101ActionSchema>;

export type Okey101Phase = 'PLAYING' | 'HAND_RESULT' | 'GAME_OVER';
export type Okey101TurnStage = 'DRAW' | 'DISCARD';

export interface Okey101PublicPlayer {
  id: string;
  nickname: string;
  tileCount: number;
  hasOpened: boolean;
  openedMode: 'series' | 'pairs' | null;
  totalPenalty: number;
  /** PartyGameOverCard ile uyumluluk için (-totalPenalty olarak değil, ceza puanı gösterilir) */
  score: number;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface Okey101HandPenaltyRow {
  playerId: string;
  nickname: string;
  hasOpened: boolean;
  handPenalty: number;
  totalPenalty: number;
  isFinisher: boolean;
}

export interface Okey101HandResult {
  handIndex: number;
  finisherId: string | null;
  finisherNickname: string | null;
  finishedWithOkey: boolean;
  reason: string;
  rows: Okey101HandPenaltyRow[];
}

export interface Okey101PublicState {
  phase: Okey101Phase;
  handIndex: number;
  totalHands: number;
  currentTurnPlayerId: string;
  currentTurnNickname: string;
  turnStage: Okey101TurnStage;
  indicatorTile: OkeyTile;
  okeySpec: OkeySpec;
  deckRemaining: number;
  topDiscard: OkeyTile | null;
  topDiscardByNickname: string | null;
  openedMelds: OkeyOpenedMeld[];
  players: Okey101PublicPlayer[];
  handResult: Okey101HandResult | null;
  phaseEndsAt: number | null;
  serverNow: number;
  winnerIds: string[];
  statusMessage: string | null;
}

export interface Okey101PrivateState {
  hand: OkeyTile[];
  isMyTurn: boolean;
  turnStage: Okey101TurnStage;
  hasOpened: boolean;
  openedMode: 'series' | 'pairs' | null;
  lastDrawnTileId: string | null;
}

// ==================== SAF (PURE) 101 OKEY KURAL MOTORU ====================

export function createOkey106TileSet(): OkeyTile[] {
  const tiles: OkeyTile[] = [];
  for (const copy of [0, 1] as const) {
    for (const color of OKEY_COLORS) {
      for (let num = 1; num <= 13; num += 1) {
        tiles.push({
          id: `${color}-${num}-${copy}`,
          color,
          number: num,
          isFakeOkey: false,
          copy,
        });
      }
    }
  }
  tiles.push({ id: 'fake-0', color: null, number: null, isFakeOkey: true, copy: 0 });
  tiles.push({ id: 'fake-1', color: null, number: null, isFakeOkey: true, copy: 1 });
  return tiles;
}

export function deriveOkeySpec(indicatorTile: OkeyTile): OkeySpec {
  const color = indicatorTile.color ?? 'red';
  const num = indicatorTile.number ?? 1;
  return {
    color,
    number: num === 13 ? 1 : num + 1,
  };
}

export function isRealOkeyTile(tile: OkeyTile, okeySpec: OkeySpec): boolean {
  return !tile.isFakeOkey && tile.color === okeySpec.color && tile.number === okeySpec.number;
}

export interface ResolvedOkeyTile {
  readonly isWild: boolean;
  readonly color: OkeyTileColor | null;
  readonly number: number | null;
  readonly tile: OkeyTile;
}

export function resolveOkeyTile(tile: OkeyTile, okeySpec: OkeySpec): ResolvedOkeyTile {
  if (isRealOkeyTile(tile, okeySpec)) {
    return { isWild: true, color: null, number: null, tile };
  }
  if (tile.isFakeOkey) {
    return { isWild: false, color: okeySpec.color, number: okeySpec.number, tile };
  }
  return { isWild: false, color: tile.color, number: tile.number, tile };
}

export interface ValidatedOkeyMeld {
  readonly kind: 'group' | 'run';
  readonly orderedTiles: OkeyTile[];
  readonly points: number;
}

function validateGroup(resolved: readonly ResolvedOkeyTile[]): ValidatedOkeyMeld | null {
  const len = resolved.length;
  if (len < 3 || len > 4) return null;

  const nonWilds = resolved.filter((r) => !r.isWild);
  if (nonWilds.length === 0) return null;

  const targetNum = nonWilds[0]!.number!;
  const seenColors = new Set<OkeyTileColor>();
  for (const nw of nonWilds) {
    if (nw.number !== targetNum) return null;
    if (!nw.color || seenColors.has(nw.color)) return null;
    seenColors.add(nw.color);
  }

  // Sıralı dizilim: önce normal taşlar, sonra okeyler
  const wilds = resolved.filter((r) => r.isWild);
  const orderedTiles = [...nonWilds.map((r) => r.tile), ...wilds.map((r) => r.tile)];

  return {
    kind: 'group',
    orderedTiles,
    points: targetNum * len,
  };
}

function tryRunWindow(
  nonWilds: readonly ResolvedOkeyTile[],
  wilds: readonly ResolvedOkeyTile[],
  highAce: boolean,
): { orderedTiles: OkeyTile[]; points: number } | null {
  const totalLen = nonWilds.length + wilds.length;
  if (totalLen < 3 || totalLen > 13) return null;

  const mapped = nonWilds.map((nw) => ({
    val: highAce && nw.number === 1 ? 14 : nw.number!,
    tile: nw.tile,
  }));

  // Aynı sayı tekrarlanamaz
  const byVal = new Map<number, OkeyTile>();
  let minVal = 99;
  let maxVal = 0;
  for (const item of mapped) {
    if (byVal.has(item.val)) return null;
    byVal.set(item.val, item.tile);
    if (item.val < minVal) minVal = item.val;
    if (item.val > maxVal) maxVal = item.val;
  }

  const lowerBound = highAce ? 2 : 1;
  const upperBound = highAce ? 14 : 13;

  // 13-1-2 gibi döngüsel seri imkansız: highAce modunda 1 yalnızca 14 (12-13-1) olabilir
  if (maxVal - minVal + 1 > totalLen) return null;

  const earliestStart = Math.max(lowerBound, maxVal - totalLen + 1);
  const latestStart = Math.min(upperBound - totalLen + 1, minVal);
  if (earliestStart > latestStart) return null;

  let best: { orderedTiles: OkeyTile[]; points: number } | null = null;
  for (let start = earliestStart; start <= latestStart; start += 1) {
    let wildIdx = 0;
    const ordered: OkeyTile[] = [];
    let pts = 0;
    let ok = true;

    for (let v = start; v < start + totalLen; v += 1) {
      const exact = byVal.get(v);
      if (exact) {
        ordered.push(exact);
      } else if (wildIdx < wilds.length) {
        ordered.push(wilds[wildIdx]!.tile);
        wildIdx += 1;
      } else {
        ok = false;
        break;
      }
      // Taş sayı değeri (14 olarak konumlanan 1, yüz değeri 1 olarak sayılır)
      pts += v === 14 ? 1 : v;
    }

    if (ok && (!best || pts > best.points)) {
      best = { orderedTiles: ordered, points: pts };
    }
  }

  return best;
}

function validateRun(resolved: readonly ResolvedOkeyTile[]): ValidatedOkeyMeld | null {
  const len = resolved.length;
  if (len < 3 || len > 13) return null;

  const nonWilds = resolved.filter((r) => !r.isWild);
  if (nonWilds.length === 0) return null;

  const color = nonWilds[0]!.color;
  if (!color) return null;
  for (const nw of nonWilds) {
    if (nw.color !== color) return null;
  }

  const wilds = resolved.filter((r) => r.isWild);
  const lowResult = tryRunWindow(nonWilds, wilds, false);
  const highResult = tryRunWindow(nonWilds, wilds, true);

  let chosen = lowResult;
  if (highResult && (!chosen || highResult.points > chosen.points)) {
    chosen = highResult;
  }
  if (!chosen) return null;

  return {
    kind: 'run',
    orderedTiles: chosen.orderedTiles,
    points: chosen.points,
  };
}

/**
 * Tek bir perin (grup veya seri) geçerliliğini ve toplam puanını saf olarak doğrular.
 * - Grup: 3-4 taş, aynı sayı, farklı renkler.
 * - Seri: >=3 taş, aynı renk, ardışık sayılar (1-2-3 ve 12-13-1 geçerli; 13-1-2 GEÇERSİZ).
 * - Gerçek Okey jokerdir; Sahte Okey, okeyin temsil ettiği renk+sayı değerini taşır.
 */
export function validateOkeyMeld(
  tiles: readonly OkeyTile[],
  okeySpec: OkeySpec,
): ValidatedOkeyMeld | null {
  if (tiles.length < 3 || tiles.length > 13) return null;
  const resolved = tiles.map((t) => resolveOkeyTile(t, okeySpec));
  const group = validateGroup(resolved);
  const run = validateRun(resolved);
  if (group && run) {
    return group.points >= run.points ? group : run;
  }
  return group ?? run;
}

export function validateOkeyPair(
  pair: readonly [OkeyTile, OkeyTile],
  okeySpec: OkeySpec,
): { valid: boolean; points: number } {
  const a = resolveOkeyTile(pair[0], okeySpec);
  const b = resolveOkeyTile(pair[1], okeySpec);
  if (a.isWild && b.isWild) {
    return { valid: true, points: okeySpec.number * 2 };
  }
  if (a.isWild && !b.isWild) {
    return { valid: true, points: (b.number ?? 1) * 2 };
  }
  if (!a.isWild && b.isWild) {
    return { valid: true, points: (a.number ?? 1) * 2 };
  }
  if (a.color === b.color && a.number === b.number) {
    return { valid: true, points: (a.number ?? 1) * 2 };
  }
  return { valid: false, points: 0 };
}

/**
 * Bir oyuncunun elinde kalan taşların ceza puanını hesaplar:
 * - Elini açmamış oyuncu: 202 ceza
 * - Elini açmış oyuncu: kalan taşların sayı toplamı (elde kalan gerçek okey 101 ceza)
 * - Bitiren oyuncu okeyle bittiyse diğerlerinin cezası iki katına çıkar.
 */
export function calculateOkeyHandPenalty(
  remainingHand: readonly OkeyTile[],
  hasOpened: boolean,
  isFinisher: boolean,
  finishedWithOkey: boolean,
  okeySpec: OkeySpec,
): number {
  if (isFinisher) {
    return 0;
  }

  let base: number;
  if (!hasOpened) {
    base = 202;
  } else {
    base = remainingHand.reduce((sum, tile) => {
      if (isRealOkeyTile(tile, okeySpec)) {
        return sum + 101;
      }
      if (tile.isFakeOkey) {
        return sum + okeySpec.number;
      }
      return sum + (tile.number ?? 0);
    }, 0);
  }

  return finishedWithOkey ? base * 2 : base;
}
