import type { KingdomWarFactionColor } from '@parti/shared';
import { KINGDOM_WAR_ATLAS_HASHES } from './atlasHashes';

export interface AtlasAnimSpec {
  readonly prefix: string;
  readonly count: number;
  readonly frameRate: number;
  readonly repeat?: number;
}

export const REQUIRED_WORLD_ANIMS: readonly AtlasAnimSpec[] = [
  { prefix: 'water_foam', count: 16, frameRate: 10 },
  { prefix: 'water_rock', count: 16, frameRate: 8 },
  { prefix: 'tree1', count: 8, frameRate: 6 },
  { prefix: 'tree2', count: 8, frameRate: 6 },
  { prefix: 'tree3', count: 8, frameRate: 6 },
  { prefix: 'tree4', count: 8, frameRate: 6 },
  { prefix: 'bush1', count: 8, frameRate: 6 },
  { prefix: 'bush2', count: 8, frameRate: 6 },
  { prefix: 'fire', count: 8, frameRate: 9 },
  { prefix: 'gold_hl', count: 6, frameRate: 7 },
  { prefix: 'sheep_grass', count: 12, frameRate: 7 },
  { prefix: 'sheep_idle', count: 6, frameRate: 6 },
  { prefix: 'dust', count: 8, frameRate: 14, repeat: 0 },
];

export const REQUIRED_WORLD_STATIC_FRAMES: readonly string[] = [
  'water_bg',
  'shadow',
  'stump_1',
  'stump_2',
  'stump_3',
  'stump_4',
  'rock_1',
  'rock_2',
  'rock_3',
  'rock_4',
  'cloud_1',
  'cloud_2',
  'ruin_tower',
  'ruin_house_1',
  'ruin_house_2',
  'camp_blue',
  'camp_red',
  'camp_yellow',
  'camp_purple',
  'flag_blue',
  'flag_red',
  'flag_yellow',
  'flag_purple',
  'dirt_c0_r0',
  'dirt_c1_r0',
  'dirt_c2_r0',
  'dirt_c0_r1',
  'dirt_c1_r1',
  'dirt_c2_r1',
  'dirt_c0_r2',
  'dirt_c1_r2',
  'dirt_c2_r2',
  'forest_floor_c0_r0',
  'forest_floor_c1_r0',
  'forest_floor_c2_r0',
  'forest_floor_c0_r1',
  'forest_floor_c1_r1',
  'forest_floor_c2_r1',
  'forest_floor_c0_r2',
  'forest_floor_c1_r2',
  'forest_floor_c2_r2',
  'gold_stone_1',
  'gold_stone_2',
  'gold_stone_3',
  'icon_wood',
  'icon_gold',
  'icon_meat',
  'arrow',
  'tool_axe',
  'tool_dagger',
  'tile_c0_r0',
  'tile_c1_r0',
  'tile_c2_r0',
  'tile_c0_r1',
  'tile_c1_r1',
  'tile_c2_r1',
  'tile_c0_r2',
  'tile_c1_r2',
  'tile_c2_r2',
  'tile_c5_r0',
  'tile_c6_r0',
  'tile_c7_r0',
  'tile_c5_r1',
  'tile_c6_r1',
  'tile_c7_r1',
  'tile_c5_r2',
  'tile_c6_r2',
  'tile_c7_r2',
  'tile_c5_r3',
  'tile_c6_r3',
  'tile_c7_r3',
];

export const REQUIRED_FACTION_STATIC_FRAMES: readonly string[] = [
  'castle',
  'barracks',
  'house_farm',
  'house_warehouse',
  'house_blacksmith',
  'watchtower',
  'monastery',
  'faction_flag',
  'faction_sword',
];

export const REQUIRED_FACTION_ANIMS: readonly AtlasAnimSpec[] = [
  // Köylü (Pawn)
  { prefix: 'pawn_idle', count: 8, frameRate: 8 },
  { prefix: 'pawn_run', count: 6, frameRate: 10 },
  { prefix: 'pawn_run_axe', count: 6, frameRate: 10 },
  { prefix: 'pawn_run_pickaxe', count: 6, frameRate: 10 },
  { prefix: 'pawn_run_knife', count: 6, frameRate: 10 },
  { prefix: 'pawn_run_wood', count: 6, frameRate: 9 },
  { prefix: 'pawn_run_gold', count: 6, frameRate: 9 },
  { prefix: 'pawn_run_meat', count: 6, frameRate: 9 },
  { prefix: 'pawn_chop', count: 6, frameRate: 10 },
  { prefix: 'pawn_mine', count: 6, frameRate: 10 },
  { prefix: 'pawn_harvest', count: 4, frameRate: 8 },
  // Askerler (Piyade, Okçu, Mızraklı, Kalkanlı, Keşiş + talim/savaş animasyonları)
  { prefix: 'warrior_idle', count: 8, frameRate: 8 },
  { prefix: 'warrior_run', count: 6, frameRate: 10 },
  { prefix: 'warrior_attack', count: 4, frameRate: 9, repeat: 0 },
  { prefix: 'warrior_guard', count: 6, frameRate: 7 },
  { prefix: 'warrior_attack2', count: 4, frameRate: 9, repeat: 0 },
  { prefix: 'archer_idle', count: 6, frameRate: 8 },
  { prefix: 'archer_run', count: 4, frameRate: 10 },
  { prefix: 'archer_shoot', count: 8, frameRate: 10, repeat: 0 },
  { prefix: 'lancer_idle', count: 12, frameRate: 9 },
  { prefix: 'lancer_run', count: 6, frameRate: 10 },
  { prefix: 'lancer_attack', count: 3, frameRate: 8, repeat: 0 },
  { prefix: 'monk_idle', count: 6, frameRate: 8 },
  { prefix: 'monk_run', count: 4, frameRate: 10 },
  { prefix: 'monk_heal', count: 11, frameRate: 11, repeat: 0 },
  { prefix: 'monk_heal_fx', count: 11, frameRate: 12, repeat: 0 },
];

const ATLAS_BASE = '/images/games/kingdom-war/atlas';

export function getWorldAtlasUrls(): { png: string; json: string } {
  const v = KINGDOM_WAR_ATLAS_HASHES.world;
  return {
    png: `${ATLAS_BASE}/world-atlas.png?v=${v}`,
    json: `${ATLAS_BASE}/world-atlas.json?v=${v}`,
  };
}

export function getFactionAtlasUrls(color: KingdomWarFactionColor): { png: string; json: string } {
  const v = KINGDOM_WAR_ATLAS_HASHES[color];
  return {
    png: `${ATLAS_BASE}/faction-${color}.png?v=${v}`,
    json: `${ATLAS_BASE}/faction-${color}.json?v=${v}`,
  };
}
