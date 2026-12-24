import { PIRATE_ISLANDS_ATLAS_HASH } from './atlasHash';

export const PIRATE_ISLANDS_ATLAS_FRAMES = [
  'hull_fast',
  'hull_balanced',
  'hull_heavy',
  'shipwreck',
  'mod_cannon',
  'mod_mortar',
  'mod_sail',
  'mod_crew',
  'proj_cannonball',
  'proj_mortar',
  'icon_spyglass',
  'icon_compass',
  'flag_pirate',
  'captain',
  'treasure_chest',
  'res_gold',
  'res_wood',
  'bld_tavern',
  'bld_shipyard',
  'bld_lighthouse',
  'bld_fort',
  'island_dock',
  'sea_island',
  'sea_rock',
  'sea_skull_rock',
  'sea_cliff',
  'decor_palm',
  'decor_palm_lean',
  'bld_governor',
  'bld_governor_grand',
  'bld_lumber',
  'bld_forge',
  'bld_market',
  'mod_armor',
  'res_iron',
  'decor_oak',
  'decor_boulder',
  'decor_cottage',
] as const;

export type PirateIslandsAtlasFrameName = (typeof PIRATE_ISLANDS_ATLAS_FRAMES)[number];

export { PIRATE_ISLANDS_ATLAS_HASH };

export function getPirateIslandsAtlasUrls(): { png: string; json: string } {
  const base = '/images/games/pirate-islands/atlas/pirate-islands-atlas';
  return {
    png: `${base}.png?v=${PIRATE_ISLANDS_ATLAS_HASH}`,
    json: `${base}.json?v=${PIRATE_ISLANDS_ATLAS_HASH}`,
  };
}
