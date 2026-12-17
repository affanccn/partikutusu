import { z } from 'zod';

export const BACKROOMS_GAME_ID = 'backrooms';
export const BACKROOMS_MIN_PLAYERS = 1;
export const BACKROOMS_MAX_PLAYERS = 4;
export const BACKROOMS_MAP_SIZE = 15;

export interface BackroomsCell {
  x: number;
  z: number;
}

export interface BackroomsPlayerState {
  id: string;
  nickname: string;
  x: number;
  z: number;
  yaw: number;
  battery: number;
  stamina: number;
  sanity: number;
  flashlightOn: boolean;
  status: 'playing' | 'spectator' | 'escaped';
}

export interface BackroomsPublicState {
  seed: number;
  items: BackroomsCell[];
  players: BackroomsPlayerState[];
  enemy: BackroomsCell;
  exitOpen: boolean;
  finished: boolean;
}

export const backroomsActionSchema = z.object({ type: z.literal('NOOP') });
export type BackroomsAction = z.infer<typeof backroomsActionSchema>;

export const backroomsStreamSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SYNC'),
    x: z.number().min(0).max(BACKROOMS_MAP_SIZE),
    z: z.number().min(0).max(BACKROOMS_MAP_SIZE),
    yaw: z.number().min(-100).max(100),
    battery: z.number().min(0).max(100),
    stamina: z.number().min(0).max(100),
    flashlightOn: z.boolean(),
  }),
  z.object({ type: z.literal('DIE') }),
]);
export type BackroomsStream = z.infer<typeof backroomsStreamSchema>;

function seededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function createBackroomsMaze(seed: number, size = BACKROOMS_MAP_SIZE) {
  const rand = seededRandom(seed);
  const cells = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const visit = (x: number, z: number) => {
    cells[z]![x] = true;
    const dirs = [
      [0, -2],
      [2, 0],
      [0, 2],
      [-2, 0],
    ].sort(() => rand() - 0.5);
    for (const [dx, dz] of dirs) {
      const nx = x + dx!,
        nz = z + dz!;
      if (nx > 0 && nz > 0 && nx < size - 1 && nz < size - 1 && !cells[nz]![nx]) {
        cells[z + dz! / 2]![x + dx! / 2] = true;
        visit(nx, nz);
      }
    }
  };
  visit(1, 1);
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) {
      if (
        !cells[z]![x] &&
        rand() > 0.87 &&
        ((cells[z - 1]![x] && cells[z + 1]![x]) || (cells[z]![x - 1] && cells[z]![x + 1]))
      ) {
        cells[z]![x] = true;
      }
    }
  }
  return cells;
}

export function createBackroomsItems(seed: number, maze = createBackroomsMaze(seed)) {
  const size = maze.length;
  const items: BackroomsCell[] = [];
  for (let z = 2; z < size - 2; z++) {
    for (let x = 2; x < size - 2; x++) {
      if (maze[z]![x] && (x * 13 + z * 5 + seed) % 17 === 2) items.push({ x, z });
    }
  }
  if (items.length < 3) {
    for (let z = 1; z < size - 1 && items.length < 3; z++) {
      for (let x = 1; x < size - 1 && items.length < 3; x++) {
        if (
          maze[z]![x] &&
          (x !== 1 || z !== 1) &&
          !items.some((item) => item.x === x && item.z === z)
        ) {
          items.push({ x, z });
        }
      }
    }
  }
  return items;
}
