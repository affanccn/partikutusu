export interface RoomSession {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  nickname: string;
}

const STORAGE_KEY_PREFIX = 'parti:session:';

function getDevSlot(): string | null {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') {
    return null;
  }
  const slot = new URLSearchParams(window.location.search).get('slot')?.trim();
  if (slot && /^[a-zA-Z0-9_-]{1,16}$/.test(slot)) {
    return slot;
  }
  return null;
}

function getStorageKey(roomCode: string): string {
  const slot = getDevSlot();
  if (slot) {
    return `${STORAGE_KEY_PREFIX}slot_${slot}:${roomCode}`;
  }
  return `${STORAGE_KEY_PREFIX}${roomCode}`;
}

export function withDevSlotQuery(path: string): string {
  const slot = getDevSlot();
  if (!slot) {
    return path;
  }
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}slot=${encodeURIComponent(slot)}`;
}

export function getRoomSession(roomCode: string): RoomSession | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(getStorageKey(roomCode));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<RoomSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerId === 'string' &&
      typeof parsed.sessionToken === 'string' &&
      typeof parsed.nickname === 'string'
    ) {
      return parsed as RoomSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveRoomSession(session: RoomSession): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(getStorageKey(session.roomCode), JSON.stringify(session));
  } catch {
    // Depolama alanı dolu veya gizli mod kısıtlaması
  }
}

export function clearRoomSession(roomCode: string): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.removeItem(getStorageKey(roomCode));
  } catch {
    // Yoksay
  }
}
