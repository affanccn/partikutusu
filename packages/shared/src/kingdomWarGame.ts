import { z } from 'zod';

export const KINGDOM_WAR_GAME_ID = 'kingdom-war';
export const KINGDOM_WAR_MIN_PLAYERS = 2;
export const KINGDOM_WAR_MAX_PLAYERS = 4;
export const KINGDOM_WAR_MIN_PLAYERS_TO_CONTINUE = 2;

export const KINGDOM_WAR_PREP_DURATION_MS = 300_000;
export const KINGDOM_WAR_INITIAL_WOOD = 300;
export const KINGDOM_WAR_INITIAL_GOLD = 200;
export const KINGDOM_WAR_INITIAL_FOOD = 300;
export const KINGDOM_WAR_INITIAL_VILLAGERS = 5;

/** Kişi başı dakikalık üretim hızları */
export const KINGDOM_WAR_RATES_PER_MIN = {
  wood: 30,
  gold: 24,
  food: 36,
} as const;

export const KINGDOM_WAR_VILLAGER_COST_FOOD = 50;
export const KINGDOM_WAR_VILLAGER_TRAIN_MS = 10_000;
export const KINGDOM_WAR_MAX_TRAIN_QUEUE = 5;
export const KINGDOM_WAR_MAX_VILLAGERS = 25;

/** Harita dünya boyutları (25x17 karo, 64px karo) */
export const KINGDOM_WAR_TILE_SIZE = 64;
export const KINGDOM_WAR_MAP_COLS = 25;
export const KINGDOM_WAR_MAP_ROWS = 17;
export const KINGDOM_WAR_MAP_WIDTH = KINGDOM_WAR_MAP_COLS * KINGDOM_WAR_TILE_SIZE;
export const KINGDOM_WAR_MAP_HEIGHT = KINGDOM_WAR_MAP_ROWS * KINGDOM_WAR_TILE_SIZE;

export const KINGDOM_WAR_FACTION_COLORS = ['blue', 'red', 'yellow', 'purple'] as const;
export type KingdomWarFactionColor = (typeof KINGDOM_WAR_FACTION_COLORS)[number];

export const KINGDOM_WAR_VILLAGER_TASKS = ['idle', 'wood', 'gold', 'food', 'build'] as const;
export type KingdomWarVillagerTask = (typeof KINGDOM_WAR_VILLAGER_TASKS)[number];

export type KingdomWarResourceKind = 'wood' | 'gold' | 'food';

export type KingdomWarVillagerActivity = 'idle' | 'moving_to_node' | 'working' | 'returning';

export type KingdomWarPhase = 'PREPARATION' | 'GAME_OVER';

export const kingdomWarSettingsSchema = z.object({
  prepDurationSeconds: z.union([z.literal(180), z.literal(300), z.literal(420)]).default(300),
});

export type KingdomWarSettings = z.infer<typeof kingdomWarSettingsSchema>;

export const DEFAULT_KINGDOM_WAR_SETTINGS: KingdomWarSettings = {
  prepDurationSeconds: 300,
};

export const kingdomWarActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('ASSIGN_VILLAGER'),
    villagerId: z.string().trim().min(1).max(40),
    task: z.enum(['idle', 'wood', 'gold', 'food', 'build']),
    nodeId: z.string().trim().min(1).max(40).optional(),
  }),
  z.object({
    type: z.literal('ADJUST_TASK'),
    task: z.enum(['wood', 'gold', 'food', 'build']),
    delta: z.union([z.literal(1), z.literal(-1)]),
  }),
  z.object({
    type: z.literal('TRAIN_VILLAGER'),
  }),
  z.object({
    type: z.literal('CANCEL_TRAIN'),
  }),
]);

export type KingdomWarAction = z.infer<typeof kingdomWarActionSchema>;

export interface KingdomWarBuilding {
  id: string;
  kind: 'town_hall' | 'barracks';
  name: string;
  x: number;
  y: number;
}

export interface KingdomWarResourceNode {
  id: string;
  kind: KingdomWarResourceKind;
  variant: number;
  x: number;
  y: number;
}

export interface KingdomWarVillagerPublic {
  id: string;
  task: KingdomWarVillagerTask;
  activity: KingdomWarVillagerActivity;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  carrying: KingdomWarResourceKind | null;
  assignedNodeId: string | null;
}

export interface KingdomWarTrainQueueItem {
  id: string;
  remainingMs: number;
  totalMs: number;
}

export interface KingdomWarPublicPlayer {
  id: string;
  nickname: string;
  factionColor: KingdomWarFactionColor;
  isConnected: boolean;
  isRemoved: boolean;
}

export interface KingdomWarFinalSummary {
  playerId: string;
  nickname: string;
  factionColor: KingdomWarFactionColor;
  wood: number;
  gold: number;
  food: number;
  villagerCount: number;
  score: number;
}

/**
 * Herkese açık durum: hazırlık fazında hiçbir oyuncunun kaynak, köylü veya
 * eğitim kuyruğu bilgisi burada yer ALMAZ.
 */
export interface KingdomWarPublicState {
  phase: KingdomWarPhase;
  prepDurationSeconds: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: KingdomWarPublicPlayer[];
  finalSummary: KingdomWarFinalSummary[] | null;
  winnerIds: string[];
  statusMessage: string | null;
}

/**
 * Oyuncuya özel durum: yalnızca ilgili oyuncunun kendi krallığını içerir.
 */
export interface KingdomWarPrivateState {
  playerId: string;
  factionColor: KingdomWarFactionColor;
  resources: {
    wood: number;
    gold: number;
    food: number;
  };
  ratesPerMin: {
    wood: number;
    gold: number;
    food: number;
  };
  taskCounts: Record<KingdomWarVillagerTask, number>;
  buildings: KingdomWarBuilding[];
  resourceNodes: KingdomWarResourceNode[];
  villagers: KingdomWarVillagerPublic[];
  trainingQueue: KingdomWarTrainQueueItem[];
  maxVillagers: number;
  maxTrainQueue: number;
  villagerCostFood: number;
  villagerTrainMs: number;
  totalGathered: {
    wood: number;
    gold: number;
    food: number;
  };
}
