import {
  DEFAULT_PLAYER_AVATAR,
  PLAYER_COLOR_IDS,
  isValidPlayerAvatar,
  isValidPlayerColor,
  type PlayerAvatarId,
  type PlayerColorId,
} from '@parti/shared';

const APPEARANCE_KEY = 'parti-kutusu:appearance:v1';
const HIDE_REACTIONS_KEY = 'parti-kutusu:hide-reactions:v1';

export interface SavedAppearance {
  avatar: PlayerAvatarId;
  color: PlayerColorId;
}

export function loadSavedAppearance(): SavedAppearance {
  if (typeof window === 'undefined') {
    return { avatar: DEFAULT_PLAYER_AVATAR, color: PLAYER_COLOR_IDS[0] };
  }
  try {
    const raw = window.localStorage.getItem(APPEARANCE_KEY);
    if (!raw) {
      return { avatar: DEFAULT_PLAYER_AVATAR, color: PLAYER_COLOR_IDS[0] };
    }
    const parsed = JSON.parse(raw) as Partial<SavedAppearance>;
    return {
      avatar: isValidPlayerAvatar(parsed.avatar) ? parsed.avatar : DEFAULT_PLAYER_AVATAR,
      color: isValidPlayerColor(parsed.color) ? parsed.color : PLAYER_COLOR_IDS[0],
    };
  } catch {
    return { avatar: DEFAULT_PLAYER_AVATAR, color: PLAYER_COLOR_IDS[0] };
  }
}

export function saveAppearancePreference(pref: Partial<SavedAppearance>): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const current = loadSavedAppearance();
    const next: SavedAppearance = {
      avatar: isValidPlayerAvatar(pref.avatar) ? pref.avatar : current.avatar,
      color: isValidPlayerColor(pref.color) ? pref.color : current.color,
    };
    window.localStorage.setItem(APPEARANCE_KEY, JSON.stringify(next));
  } catch {
    // Gizli sekme veya depolama kısıtında sessiz geç
  }
}

export function loadHideReactions(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(HIDE_REACTIONS_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveHideReactions(hidden: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(HIDE_REACTIONS_KEY, hidden ? '1' : '0');
  } catch {
    // Sessiz geç
  }
}
