import { z } from 'zod';
import type { PlayerAvatarId, PlayerColorId } from './appearance';

export const SKY_DROP_GAME_ID = 'sky-drop';
export const SKY_DROP_MIN_PLAYERS = 1;
export const SKY_DROP_MAX_PLAYERS = 6;
export const SKY_DROP_MIN_PLAYERS_TO_CONTINUE = 1;
export const SKY_DROP_HEX_RADIUS = 1.15;
export const SKY_DROP_MESH_RADIUS = 1.04;
export const SKY_DROP_GRID_RADIUS = 4;
export const SKY_DROP_TILES_PER_LAYER = 61;
export const SKY_DROP_LAYER_SPACING = 6.5;
export const SKY_DROP_FALL_OUT_Y = -7.5;
export const SKY_DROP_COUNTDOWN_MS = 3_200;
export const SKY_DROP_ROUND_RESULT_MS = 4_500;
export const SKY_DROP_MAX_ROUND_MS = 150_000;
export const SKY_DROP_STAR_BONUS = 15;
export const SKY_DROP_BOUNCE_VELOCITY = 16.4;
export const SKY_DROP_GOLD_DECAY_MULTIPLIER = 2;

export const skyDropSettingsSchema = z.object({
  layerCount: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(3),
  tileDecayMs: z.union([z.literal(500), z.literal(700), z.literal(950)]).default(700),
  roundCount: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(3),
});

export type SkyDropSettings = z.infer<typeof skyDropSettingsSchema>;

export const DEFAULT_SKY_DROP_SETTINGS: SkyDropSettings = {
  layerCount: 3,
  tileDecayMs: 700,
  roundCount: 3,
};

export const skyDropActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('NEXT_ROUND') }),
  z.object({ type: z.literal('NOOP') }),
]);
export type SkyDropAction = z.infer<typeof skyDropActionSchema>;

export const skyDropStreamSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SYNC'),
    x: z.number().finite().min(-30).max(30),
    y: z.number().finite().min(-20).max(40),
    z: z.number().finite().min(-30).max(30),
    yaw: z.number().finite().min(-100).max(100),
    vy: z.number().finite().min(-40).max(30),
    grounded: z.boolean(),
    dashing: z.boolean(),
  }),
]);
export type SkyDropStream = z.infer<typeof skyDropStreamSchema>;

export interface SkyDropHexCell {
  index: number;
  q: number;
  r: number;
  x: number;
  z: number;
}

/** 0 = sağlam, 1 = çatlıyor, 2 = düştü */
export type SkyDropTileStatus = 0 | 1 | 2;

/**
 * Özel altıgen karo türleri (sunucu ve istemci seed üzerinden deterministik türetir):
 * - normal: standart karo
 * - bounce: bastığında yükseğe fırlatır
 * - ice: kaygan buz karosu (momentum korunur)
 * - gold: 2 kat daha uzun süre dayanır
 * - bomb: çökünce çevresindeki komşu karoları da çatlatır
 */
export type SkyDropTileKind = 'normal' | 'bounce' | 'ice' | 'gold' | 'bomb';

export interface SkyDropStar {
  id: string;
  layer: number;
  tileIndex: number;
  x: number;
  y: number;
  z: number;
}

export interface SkyDropPlayerPublic {
  id: string;
  nickname: string;
  color?: PlayerColorId;
  avatar?: PlayerAvatarId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vy: number;
  grounded: boolean;
  dashing: boolean;
  alive: boolean;
  isRemoved: boolean;
  roundScore: number;
  totalScore: number;
  starsCollected: number;
  eliminatedOrder: number | null;
}

export type SkyDropPhase = 'COUNTDOWN' | 'PLAYING' | 'ROUND_RESULT' | 'GAME_OVER';

export interface SkyDropPublicState {
  phase: SkyDropPhase;
  roundNumber: number;
  totalRounds: number;
  layerCount: number;
  tileDecayMs: number;
  seed: number;
  phaseEndsAt: number | null;
  serverNow: number;
  tileStates: SkyDropTileStatus[];
  stars: SkyDropStar[];
  players: SkyDropPlayerPublic[];
  /** PLAYING fazının başladığı sunucu zamanı (geri sayımdayken planlanan başlangıç) */
  roundStartedAt?: number;
  /** Kaos (karoların kendiliğinden çöküşü) başlangıç zamanı; yoksa null */
  chaosStartsAt?: number | null;
  lastRoundWinnerIds: string[];
  winnerIds: string[];
  statusMessage: string | null;
}

export interface SkyDropStreamBroadcast {
  kind: 'PLAYER_MOVE';
  playerId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vy: number;
  grounded: boolean;
  dashing: boolean;
  crackedTileKey?: number;
  /** Bu hareketle atılan oyuncunun çarpıp ittiği rakipler */
  knockbacks?: SkyDropKnockbackEvent[];
}

export interface SkyDropKnockbackEvent {
  targetId: string;
  dirX: number;
  dirZ: number;
}

export function generateSkyDropHexGrid(gridRadius = SKY_DROP_GRID_RADIUS): SkyDropHexCell[] {
  const cells: SkyDropHexCell[] = [];
  const sqrt3 = Math.sqrt(3);
  let index = 0;
  for (let r = -gridRadius; r <= gridRadius; r += 1) {
    const qMin = Math.max(-gridRadius, -r - gridRadius);
    const qMax = Math.min(gridRadius, -r + gridRadius);
    for (let q = qMin; q <= qMax; q += 1) {
      const x = SKY_DROP_HEX_RADIUS * sqrt3 * (q + r / 2);
      const z = SKY_DROP_HEX_RADIUS * 1.5 * r;
      cells.push({ index, q, r, x, z });
      index += 1;
    }
  }
  return cells;
}

export const SKY_DROP_HEX_GRID: readonly SkyDropHexCell[] = generateSkyDropHexGrid();

export function skyDropLayerY(layerIndex: number, layerCount: number): number {
  return (layerCount - 1 - layerIndex) * SKY_DROP_LAYER_SPACING;
}

export function skyDropTileFlatIndex(
  layerIndex: number,
  tileIndex: number,
  tilesPerLayer = SKY_DROP_TILES_PER_LAYER,
): number {
  return layerIndex * tilesPerLayer + tileIndex;
}

export function findSkyDropHexAt(
  x: number,
  z: number,
  grid: readonly SkyDropHexCell[] = SKY_DROP_HEX_GRID,
  maxDist = SKY_DROP_HEX_RADIUS * 1.02,
): SkyDropHexCell | null {
  let bestCell: SkyDropHexCell | null = null;
  let bestDist = maxDist;
  for (const cell of grid) {
    const dist = Math.hypot(x - cell.x, z - cell.z);
    if (dist <= bestDist) {
      bestDist = dist;
      bestCell = cell;
    }
  }
  return bestCell;
}

export function computeSkyDropSpawnPositions(
  playerCount: number,
  layerCount: number,
  grid: readonly SkyDropHexCell[] = SKY_DROP_HEX_GRID,
): Array<{ x: number; y: number; z: number; yaw: number }> {
  const spawnY = skyDropLayerY(0, layerCount);
  const count = Math.max(1, playerCount);
  const ringRadius = count === 1 ? 0 : 4.6;
  const positions: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  const usedCellIndices = new Set<number>();

  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const targetX = Math.cos(angle) * ringRadius;
    const targetZ = Math.sin(angle) * ringRadius;

    let bestCell = grid[0]!;
    let bestDist = Infinity;
    for (const cell of grid) {
      if (usedCellIndices.has(cell.index) && usedCellIndices.size < grid.length) {
        continue;
      }
      const d = Math.hypot(cell.x - targetX, cell.z - targetZ);
      if (d < bestDist) {
        bestDist = d;
        bestCell = cell;
      }
    }
    usedCellIndices.add(bestCell.index);
    const yaw = count === 1 ? 0 : Math.atan2(-bestCell.x, -bestCell.z);
    positions.push({
      x: bestCell.x,
      y: spawnY,
      z: bestCell.z,
      yaw,
    });
  }
  return positions;
}

const HEX_NEIGHBOR_CACHE: number[][] = (() => {
  const maxNeighborDist = SKY_DROP_HEX_RADIUS * 1.95;
  return SKY_DROP_HEX_GRID.map((cell) =>
    SKY_DROP_HEX_GRID.filter(
      (other) =>
        other.index !== cell.index &&
        Math.hypot(other.x - cell.x, other.z - cell.z) <= maxNeighborDist,
    ).map((other) => other.index),
  );
})();

export function getSkyDropHexNeighbors(tileIndex: number): readonly number[] {
  return HEX_NEIGHBOR_CACHE[tileIndex] ?? [];
}

/**
 * Tohum ve kat sayısına göre her karoya deterministik olarak özel tür atar.
 * Başlangıç halkasındaki (Kat 0) güvenli doğma karoları her zaman 'normal' bırakılır.
 */
export function generateSkyDropTileKinds(seed: number, layerCount: number): SkyDropTileKind[] {
  const total = Math.max(1, layerCount) * SKY_DROP_TILES_PER_LAYER;
  const kinds: SkyDropTileKind[] = Array<SkyDropTileKind>(total).fill('normal');

  // Spawn halkasındaki karoları belirle (en fazla 6 oyuncu için güvenli bölge)
  const reservedLayer0 = new Set<number>();
  for (const sp of computeSkyDropSpawnPositions(6, Math.max(1, layerCount))) {
    const cell = findSkyDropHexAt(sp.x, sp.z);
    if (cell) reservedLayer0.add(cell.index);
  }
  const center = findSkyDropHexAt(0, 0);
  if (center) reservedLayer0.add(center.index);

  let state = (seed ^ 0x9e3779b9) >>> 0;
  const nextRand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  for (let layer = 0; layer < layerCount; layer += 1) {
    for (let idx = 0; idx < SKY_DROP_TILES_PER_LAYER; idx += 1) {
      const roll = nextRand();
      if (layer === 0 && reservedLayer0.has(idx)) continue;
      const flat = skyDropTileFlatIndex(layer, idx);
      if (roll < 0.065) {
        kinds[flat] = 'bounce';
      } else if (roll < 0.145) {
        kinds[flat] = 'ice';
      } else if (roll < 0.205) {
        kinds[flat] = 'gold';
      } else if (roll < 0.26) {
        kinds[flat] = 'bomb';
      }
    }
  }
  return kinds;
}
