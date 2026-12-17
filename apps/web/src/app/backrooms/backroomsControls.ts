export type BackroomsControlMode = 'pc' | 'mobile';

export interface DeviceControlSignals {
  coarsePointer: boolean;
  finePointer: boolean;
  canHover: boolean;
  uaMobile?: boolean;
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
}

const MOBILE_UA_REGEX = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;

/**
 * Cihazın birincil giriş yöntemine göre PC (klavye + fare) veya Mobil (joystick + dokunmatik bakış)
 * kontrol modunu belirler. Dokunmatik ekranlı Windows laptoplar birincil işaretçisi fare/touchpad
 * (fine + hover) olduğu için doğru şekilde PC olarak algılanır.
 */
export function detectBackroomsControlMode(signals: DeviceControlSignals): BackroomsControlMode {
  if (signals.coarsePointer && !signals.canHover) {
    return 'mobile';
  }

  if (signals.uaMobile === true) {
    return 'mobile';
  }

  const isMobileUa =
    MOBILE_UA_REGEX.test(signals.userAgent) ||
    (signals.platform === 'MacIntel' && signals.maxTouchPoints > 1);

  if (isMobileUa && (!signals.finePointer || !signals.canHover)) {
    return 'mobile';
  }

  if (signals.coarsePointer && !signals.finePointer) {
    return 'mobile';
  }

  return 'pc';
}

export function detectBrowserBackroomsControlMode(): BackroomsControlMode {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'pc';
  }

  const match = (query: string) =>
    typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false;

  const nav = navigator as Navigator & {
    userAgentData?: { mobile?: boolean };
  };

  return detectBackroomsControlMode({
    coarsePointer: match('(pointer: coarse)'),
    finePointer: match('(pointer: fine)'),
    canHover: match('(hover: hover)'),
    uaMobile: nav.userAgentData?.mobile,
    userAgent: navigator.userAgent ?? '',
    platform: navigator.platform ?? '',
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
  });
}
