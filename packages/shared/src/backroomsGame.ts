import { z } from 'zod';

export const BACKROOMS_GAME_ID = 'backrooms';
export const BACKROOMS_MIN_PLAYERS = 1;
export const BACKROOMS_MAX_PLAYERS = 4;
export const BACKROOMS_MAP_SIZE = 81;
const BACKROOMS_AREA_COUNT = 4;

export interface BackroomsCell {
  x: number;
  z: number;
}

export interface BackroomsSetPiece extends BackroomsCell {
  type: 'desk' | 'shelf' | 'cabinet' | 'column' | 'generator';
  rotation: number;
}

export interface BackroomsRoom extends BackroomsCell {
  width: number;
  depth: number;
  row: number;
  column: number;
  type: 'office' | 'archive' | 'utility' | 'lobby';
}

export interface BackroomsLayout {
  maze: boolean[][];
  rooms: BackroomsRoom[];
  setPieces: BackroomsSetPiece[];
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
  paused: boolean;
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
  z.object({ type: z.literal('PAUSE'), paused: z.boolean() }),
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

function carveCell(maze: boolean[][], x: number, z: number) {
  if (z > 0 && x > 0 && z < maze.length - 1 && x < maze.length - 1) maze[z]![x] = true;
}

function carveRoom(maze: boolean[][], room: BackroomsRoom, random: () => number) {
  const max = maze.length - 2;
  const left = Math.max(1, Math.min(max, room.x));
  const top = Math.max(1, Math.min(max, room.z));
  const right = Math.max(left, Math.min(max, room.x + room.width - 1));
  const bottom = Math.max(top, Math.min(max, room.z + room.depth - 1));

  for (let z = top; z <= bottom; z++) {
    for (let x = left; x <= right; x++) carveCell(maze, x, z);
  }

  // Offset alcoves make each room footprint irregular instead of a repeated grid of boxes.
  const alcoveCount = 1 + Math.floor(random() * 3);
  for (let i = 0; i < alcoveCount; i++) {
    const width = 2 + Math.floor(random() * 4);
    const depth = 2 + Math.floor(random() * 4);
    const side = Math.floor(random() * 4);
    const x =
      side === 0 ? left - width + 1 : side === 1 ? right : left + Math.floor(random() * room.width);
    const z =
      side === 2 ? top - depth + 1 : side === 3 ? bottom : top + Math.floor(random() * room.depth);
    for (let dz = 0; dz < depth; dz++) {
      for (let dx = 0; dx < width; dx++) carveCell(maze, x + dx, z + dz);
    }
  }

  // A few rooms have internal partitions, always with two or more wide openings.
  if (room.width < 9 || room.depth < 9 || random() < 0.42) return;
  const vertical = random() > 0.5;
  if (vertical) {
    const wallX = left + 3 + Math.floor(random() * Math.max(1, right - left - 5));
    for (let z = top + 1; z < bottom; z++) maze[z]![wallX] = false;
    for (let door = 0; door < 2; door++) {
      const doorZ = top + 1 + Math.floor(random() * Math.max(1, bottom - top - 1));
      maze[doorZ]![wallX] = true;
      maze[Math.max(top + 1, doorZ - 1)]![wallX] = true;
    }
  } else {
    const wallZ = top + 3 + Math.floor(random() * Math.max(1, bottom - top - 5));
    for (let x = left + 1; x < right; x++) maze[wallZ]![x] = false;
    for (let door = 0; door < 2; door++) {
      const doorX = left + 1 + Math.floor(random() * Math.max(1, right - left - 1));
      maze[wallZ]![doorX] = true;
      maze[wallZ]![Math.max(left + 1, doorX - 1)] = true;
    }
  }
}

function carveCorridor(maze: boolean[][], from: BackroomsCell, to: BackroomsCell, width: number) {
  const carveSegment = (start: BackroomsCell, end: BackroomsCell) => {
    let x = start.x;
    let z = start.z;
    const stepX = Math.sign(end.x - x);
    const stepZ = Math.sign(end.z - z);
    const vertical = stepX === 0;
    while (x !== end.x || z !== end.z) {
      const radius = Math.floor(width / 2);
      for (let offset = -radius; offset <= radius; offset++) {
        carveCell(maze, x + (vertical ? offset : 0), z + (vertical ? 0 : offset));
      }
      if (x !== end.x) x += stepX;
      else if (z !== end.z) z += stepZ;
    }
    const radius = Math.floor(width / 2);
    for (let offset = -radius; offset <= radius; offset++) {
      carveCell(maze, x + (vertical ? offset : 0), z + (vertical ? 0 : offset));
    }
  };

  const horizontalFirst = (from.x + from.z + to.x * 3 + to.z) % 2 === 0;
  const middleX = Math.round((from.x + to.x) / 2);
  const middleZ = Math.round((from.z + to.z) / 2);
  const bendX = middleX + (horizontalFirst ? 0 : Math.round(Math.sin(from.x + to.z) * 3));
  const bendZ = middleZ + (horizontalFirst ? Math.round(Math.cos(from.z + to.x) * 3) : 0);
  const firstBend = horizontalFirst ? { x: bendX, z: from.z } : { x: from.x, z: bendZ };
  const secondBend = horizontalFirst ? { x: bendX, z: to.z } : { x: to.x, z: bendZ };
  carveSegment(from, firstBend);
  carveSegment(firstBend, secondBend);
  carveSegment(secondBend, to);
}

function createSetPieces(maze: boolean[][], seed: number): BackroomsSetPiece[] {
  const size = maze.length;
  const random = seededRandom(seed ^ 0x61c88647);
  const candidates: BackroomsCell[] = [];
  for (let z = 3; z < size - 3; z++) {
    for (let x = 3; x < size - 3; x++) {
      if (
        !maze[z]![x] ||
        Math.hypot(x - 1, z - 1) < 8 ||
        Math.hypot(x - (size - 2), z - (size - 2)) < 8
      )
        continue;
      let openNeighbors = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (maze[z + dz]?.[x + dx]) openNeighbors++;
        }
      }
      // Keep props in broad rooms, away from the narrow connectors between them.
      if (openNeighbors >= 8) candidates.push({ x, z });
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
  }

  const pieces: BackroomsSetPiece[] = [];
  const minPieceDistance = Math.max(5, Math.floor(size / 16));
  const targetCount = Math.min(44, Math.floor(size * 0.48));
  const types: BackroomsSetPiece['type'][] = ['desk', 'shelf', 'cabinet', 'column', 'generator'];
  for (const candidate of candidates) {
    if (pieces.length >= targetCount) break;
    if (
      pieces.some(
        (piece) => Math.hypot(piece.x - candidate.x, piece.z - candidate.z) < minPieceDistance,
      )
    )
      continue;
    maze[candidate.z]![candidate.x] = false;
    pieces.push({
      ...candidate,
      type: types[Math.floor(random() * types.length)]!,
      rotation: Math.floor(random() * 4) * (Math.PI / 2),
    });
  }
  return pieces;
}

export function createBackroomsLayout(seed: number, size = BACKROOMS_MAP_SIZE): BackroomsLayout {
  const random = seededRandom(seed);
  const maze = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const innerStart = Math.max(2, Math.round(size * 0.085));
  const innerEnd = size - 1 - innerStart;
  const anchors = Array.from({ length: BACKROOMS_AREA_COUNT }, (_, index) =>
    Math.round(innerStart + ((innerEnd - innerStart) * index) / (BACKROOMS_AREA_COUNT - 1)),
  );
  const baseRoomSize = Math.max(7, Math.min(18, Math.round(size / 6)));
  const roomTypes: BackroomsRoom['type'][] = ['office', 'archive', 'utility', 'lobby'];
  const rooms: BackroomsRoom[] = [];

  for (let row = 0; row < BACKROOMS_AREA_COUNT; row++) {
    for (let column = 0; column < BACKROOMS_AREA_COUNT; column++) {
      const centerX = anchors[column]!;
      const centerZ = anchors[row]!;
      const width = Math.max(5, Math.min(size - 4, baseRoomSize + Math.floor(random() * 7) - 3));
      const depth = Math.max(5, Math.min(size - 4, baseRoomSize + Math.floor(random() * 7) - 3));
      const x = Math.max(1, Math.min(size - width - 1, centerX - Math.floor(width / 2)));
      const z = Math.max(1, Math.min(size - depth - 1, centerZ - Math.floor(depth / 2)));
      const room = {
        x,
        z,
        width,
        depth,
        row,
        column,
        type: roomTypes[
          (row * 2 + column + Math.floor(random() * roomTypes.length)) % roomTypes.length
        ]!,
      } satisfies BackroomsRoom;
      rooms.push(room);
      carveRoom(maze, room, random);
    }
  }

  // Wide dogleg connectors create loops and side wings between the large rooms.
  for (let row = 0; row < BACKROOMS_AREA_COUNT; row++) {
    for (let column = 0; column < BACKROOMS_AREA_COUNT; column++) {
      const room = rooms[row * BACKROOMS_AREA_COUNT + column]!;
      const center = {
        x: room.x + Math.floor(room.width / 2),
        z: room.z + Math.floor(room.depth / 2),
      };
      if (column < BACKROOMS_AREA_COUNT - 1) {
        const next = rooms[row * BACKROOMS_AREA_COUNT + column + 1]!;
        carveCorridor(
          maze,
          center,
          { x: next.x + Math.floor(next.width / 2), z: next.z + Math.floor(next.depth / 2) },
          random() > 0.58 ? 5 : 3,
        );
      }
      if (row < BACKROOMS_AREA_COUNT - 1) {
        const next = rooms[(row + 1) * BACKROOMS_AREA_COUNT + column]!;
        carveCorridor(
          maze,
          center,
          { x: next.x + Math.floor(next.width / 2), z: next.z + Math.floor(next.depth / 2) },
          random() > 0.78 ? 5 : 3,
        );
      }
    }
  }

  // Guarantee the shared spawn and exit rooms stay accessible after room variation.
  for (let z = 1; z <= Math.min(5, size - 2); z++) {
    for (let x = 1; x <= Math.min(5, size - 2); x++) carveCell(maze, x, z);
  }
  for (let z = size - 6; z < size - 1; z++) {
    for (let x = size - 6; x < size - 1; x++) carveCell(maze, x, z);
  }

  const setPieces = createSetPieces(maze, seed);
  return { maze, rooms, setPieces };
}

export function createBackroomsMaze(seed: number, size = BACKROOMS_MAP_SIZE) {
  return createBackroomsLayout(seed, size).maze;
}

export function createBackroomsItems(seed: number, maze = createBackroomsMaze(seed)) {
  const size = maze.length;
  const random = seededRandom(seed ^ 0x7f4a7c15);
  const candidates: BackroomsCell[] = [];
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) {
      if (
        maze[z]![x] &&
        Math.hypot(x - 1, z - 1) > 8 &&
        Math.hypot(x - (size - 2), z - (size - 2)) > 8
      )
        candidates.push({ x, z });
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
  }

  const targetCount = Math.max(5, Math.min(16, Math.round(size * 0.18)));
  const minimumDistance = Math.max(5, Math.floor(size / 13));
  const items: BackroomsCell[] = [];
  for (const candidate of candidates) {
    if (items.length >= targetCount) break;
    if (
      items.every(
        (item) => Math.hypot(item.x - candidate.x, item.z - candidate.z) >= minimumDistance,
      )
    )
      items.push(candidate);
  }
  for (const candidate of candidates) {
    if (items.length >= targetCount) break;
    if (!items.some((item) => item.x === candidate.x && item.z === candidate.z))
      items.push(candidate);
  }
  return items;
}
