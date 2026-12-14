import crypto from 'node:crypto';
import { DEFAULT_ERROR_MESSAGES, ERROR_CODES } from '@parti/shared';
import type { ServerRoom } from './types';

const TOTAL_CODES = 10_000;

export class RoomCapacityError extends Error {
  readonly code = ERROR_CODES.ROOM_CAPACITY_EXHAUSTED;

  constructor(message: string = DEFAULT_ERROR_MESSAGES.ROOM_CAPACITY_EXHAUSTED) {
    super(message);
    this.name = 'RoomCapacityError';
  }
}

export class RoomStore {
  private readonly rooms = new Map<string, ServerRoom>();

  get(code: string): ServerRoom | undefined {
    return this.rooms.get(code);
  }

  has(code: string): boolean {
    return this.rooms.has(code);
  }

  set(room: ServerRoom): void {
    this.rooms.set(room.code, room);
  }

  delete(code: string): boolean {
    return this.rooms.delete(code);
  }

  values(): IterableIterator<ServerRoom> {
    return this.rooms.values();
  }

  size(): number {
    return this.rooms.size;
  }

  generateUniqueCode(): string {
    if (this.rooms.size >= TOTAL_CODES) {
      throw new RoomCapacityError();
    }

    const start = crypto.randomInt(0, TOTAL_CODES);
    for (let offset = 0; offset < TOTAL_CODES; offset += 1) {
      const candidate = ((start + offset) % TOTAL_CODES).toString().padStart(4, '0');
      if (!this.rooms.has(candidate)) {
        return candidate;
      }
    }

    throw new RoomCapacityError();
  }
}
