export const PLAYER_AVATARS = [
  '🐶',
  '🐱',
  '🦊',
  '🐻',
  '🐼',
  '🐨',
  '🐯',
  '🦁',
  '🐮',
  '🐷',
  '🐸',
  '🐵',
  '🐔',
  '🐧',
  '🦉',
  '🐝',
  '🦋',
  '🐢',
  '🐙',
  '🐳',
  '🦄',
  '🦖',
  '🍕',
  '🍔',
  '🍟',
  '🌮',
  '🍩',
  '🍪',
  '🍓',
  '🍉',
  '🥑',
  '🌶️',
  '🚀',
  '⭐',
  '🎸',
  '🎯',
  '🎲',
  '🧩',
  '⚡',
  '🎈',
] as const;

export type PlayerAvatarId = (typeof PLAYER_AVATARS)[number];

export const DEFAULT_PLAYER_AVATAR: PlayerAvatarId = PLAYER_AVATARS[0];

export const PLAYER_COLOR_IDS = [
  'amber',
  'rose',
  'violet',
  'emerald',
  'cyan',
  'fuchsia',
  'orange',
  'sky',
  'lime',
  'pink',
  'teal',
  'indigo',
] as const;

export type PlayerColorId = (typeof PLAYER_COLOR_IDS)[number];

export interface PlayerColorDefinition {
  readonly id: PlayerColorId;
  readonly name: string;
  readonly bgHex: string;
  readonly textHex: string;
}

/**
 * 12 yüksek kontrastlı (WCAG AA >= 4.5:1) oyuncu rengi.
 */
export const PLAYER_COLORS: readonly PlayerColorDefinition[] = [
  { id: 'amber', name: 'Altın', bgHex: '#f59e0b', textHex: '#0b0917' },
  { id: 'rose', name: 'Mercan', bgHex: '#e11d48', textHex: '#ffffff' },
  { id: 'violet', name: 'Mor', bgHex: '#6d28d9', textHex: '#ffffff' },
  { id: 'emerald', name: 'Zümrüt', bgHex: '#10b981', textHex: '#0b0917' },
  { id: 'cyan', name: 'Turkuaz', bgHex: '#06b6d4', textHex: '#0b0917' },
  { id: 'fuchsia', name: 'Fuşya', bgHex: '#a21caf', textHex: '#ffffff' },
  { id: 'orange', name: 'Turuncu', bgHex: '#f97316', textHex: '#0b0917' },
  { id: 'sky', name: 'Gökyüzü', bgHex: '#38bdf8', textHex: '#0b0917' },
  { id: 'lime', name: 'Limon', bgHex: '#84cc16', textHex: '#0b0917' },
  { id: 'pink', name: 'Şeker', bgHex: '#f472b6', textHex: '#0b0917' },
  { id: 'teal', name: 'Deniz', bgHex: '#14b8a6', textHex: '#0b0917' },
  { id: 'indigo', name: 'Çivit', bgHex: '#4338ca', textHex: '#ffffff' },
] as const;

const COLOR_MAP: ReadonlyMap<PlayerColorId, PlayerColorDefinition> = new Map(
  PLAYER_COLORS.map((c) => [c.id, c]),
);

const AVATAR_SET: ReadonlySet<string> = new Set<string>(PLAYER_AVATARS);

export function isValidPlayerColor(value: unknown): value is PlayerColorId {
  return typeof value === 'string' && COLOR_MAP.has(value as PlayerColorId);
}

export function isValidPlayerAvatar(value: unknown): value is PlayerAvatarId {
  return typeof value === 'string' && AVATAR_SET.has(value);
}

export function getPlayerColorDefinition(color: PlayerColorId): PlayerColorDefinition {
  return COLOR_MAP.get(color) ?? PLAYER_COLORS[0]!;
}
