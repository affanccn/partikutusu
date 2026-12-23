const SFX_STORAGE_KEY = 'parti:kw-sfx-muted:v1';
const MUSIC_STORAGE_KEY = 'parti:kw-music-muted:v1';

export type KingdomWarMusicTrack = 'prep' | 'battle' | 'none';

export type KingdomWarSfxKind =
  | 'sword'
  | 'arrow'
  | 'complete'
  | 'victory'
  | 'defeat'
  | 'battle_horn'
  | 'attack'
  | 'alert'
  | 'alliance'
  | 'click';

const MUSIC_URLS: Record<Exclude<KingdomWarMusicTrack, 'none'>, string> = {
  prep: '/audio/games/kingdom-war/music-prep.mp3',
  battle: '/audio/games/kingdom-war/music-battle.mp3',
};

const MUSIC_TARGET_VOLUME: Record<Exclude<KingdomWarMusicTrack, 'none'>, number> = {
  prep: 0.24,
  battle: 0.32,
};

const SFX_URLS: Partial<Record<KingdomWarSfxKind, { url: string; volume: number }>> = {
  sword: { url: '/audio/games/kingdom-war/sfx-sword.wav', volume: 0.34 },
  arrow: { url: '/audio/games/kingdom-war/sfx-arrow.wav', volume: 0.32 },
  complete: { url: '/audio/games/kingdom-war/sfx-complete.wav', volume: 0.38 },
  victory: { url: '/audio/games/kingdom-war/sfx-victory.mp3', volume: 0.45 },
  defeat: { url: '/audio/games/kingdom-war/sfx-defeat.wav', volume: 0.42 },
};

const COMBAT_SFX_THROTTLE_MS = 260;
const CROSSFADE_DURATION_MS = 800;
const CROSSFADE_STEP_MS = 50;

let audioCtx: AudioContext | null = null;
let gestureUnlocked = false;
let gestureListenersAttached = false;
let audioDeviceFailed = false;

let desiredMusicTrack: KingdomWarMusicTrack = 'none';
let activeMusicTrack: KingdomWarMusicTrack = 'none';
let musicElements: Partial<Record<Exclude<KingdomWarMusicTrack, 'none'>, HTMLAudioElement>> = {};
let sfxElements: Partial<Record<KingdomWarSfxKind, HTMLAudioElement>> = {};
let crossfadeTimer: ReturnType<typeof setInterval> | null = null;
let lastCombatSfxAt: Partial<Record<'sword' | 'arrow', number>> = {};

function clearCrossfadeTimer(): void {
  if (crossfadeTimer !== null) {
    clearInterval(crossfadeTimer);
    crossfadeTimer = null;
  }
}

function getOrCreateMusicElement(
  track: Exclude<KingdomWarMusicTrack, 'none'>,
): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  const existing = musicElements[track];
  if (existing) return existing;
  try {
    const el = new Audio(MUSIC_URLS[track]);
    el.loop = true;
    el.preload = 'none';
    el.volume = 0;
    musicElements[track] = el;
    return el;
  } catch {
    return null;
  }
}

function applyMusicTransition(): void {
  clearCrossfadeTimer();
  if (typeof window === 'undefined') return;

  const targetTrack: KingdomWarMusicTrack =
    isKingdomWarMusicMuted() || !hasUserGesture() ? 'none' : desiredMusicTrack;

  const prevEl = activeMusicTrack !== 'none' ? (musicElements[activeMusicTrack] ?? null) : null;

  if (targetTrack === 'none') {
    activeMusicTrack = 'none';
    for (const key of ['prep', 'battle'] as const) {
      const el = musicElements[key];
      if (!el) continue;
      try {
        el.volume = 0;
        el.pause();
      } catch {
        // iOS/tarayıcı ses durdurma hatası oyunu etkilemez
      }
    }
    return;
  }

  const nextEl = getOrCreateMusicElement(targetTrack);
  if (!nextEl) return;

  const targetVol = MUSIC_TARGET_VOLUME[targetTrack];
  if (activeMusicTrack === targetTrack && !nextEl.paused) {
    try {
      nextEl.volume = targetVol;
    } catch {
      // Yoksay
    }
    return;
  }

  activeMusicTrack = targetTrack;
  const fadingOutEl = prevEl && prevEl !== nextEl ? prevEl : null;
  const startOutVol = fadingOutEl ? fadingOutEl.volume : 0;

  try {
    nextEl.volume = 0;
    const playPromise = nextEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      void playPromise.catch(() => {
        // iOS veya tarayıcı autoplay reddi — oyunu asla durdurma
        if (activeMusicTrack === targetTrack) {
          activeMusicTrack = 'none';
        }
      });
    }
  } catch {
    if (activeMusicTrack === targetTrack) {
      activeMusicTrack = 'none';
    }
    return;
  }

  const totalSteps = Math.max(1, Math.round(CROSSFADE_DURATION_MS / CROSSFADE_STEP_MS));
  let step = 0;
  crossfadeTimer = setInterval(() => {
    step += 1;
    const t = Math.min(1, step / totalSteps);
    try {
      nextEl.volume = Math.min(1, Math.max(0, targetVol * t));
      if (fadingOutEl) {
        fadingOutEl.volume = Math.min(1, Math.max(0, startOutVol * (1 - t)));
      }
    } catch {
      // Yoksay
    }
    if (t >= 1) {
      clearCrossfadeTimer();
      if (fadingOutEl) {
        try {
          fadingOutEl.volume = 0;
          fadingOutEl.pause();
        } catch {
          // Yoksay
        }
      }
    }
  }, CROSSFADE_STEP_MS);
}

function onFirstGesture(): void {
  gestureUnlocked = true;
  if (desiredMusicTrack !== 'none' && !isKingdomWarMusicMuted()) {
    applyMusicTransition();
  }
}

function attachGestureListeners(): void {
  if (gestureListenersAttached || typeof window === 'undefined') return;
  gestureListenersAttached = true;
  const opts: AddEventListenerOptions = { capture: true, passive: true, once: true };
  window.addEventListener('pointerdown', onFirstGesture, opts);
  window.addEventListener('touchstart', onFirstGesture, opts);
  window.addEventListener('keydown', onFirstGesture, opts);
}

function hasUserGesture(): boolean {
  if (gestureUnlocked) return true;
  if (typeof navigator !== 'undefined') {
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } })
      .userActivation;
    if (ua?.hasBeenActive) {
      gestureUnlocked = true;
      return true;
    }
  }
  return false;
}

if (typeof window !== 'undefined') {
  attachGestureListeners();
}

export function __resetKingdomWarAudioForTests(): void {
  clearCrossfadeTimer();
  for (const key of ['prep', 'battle'] as const) {
    try {
      musicElements[key]?.pause();
    } catch {
      // Yoksay
    }
  }
  audioCtx = null;
  gestureUnlocked = false;
  gestureListenersAttached = false;
  audioDeviceFailed = false;
  desiredMusicTrack = 'none';
  activeMusicTrack = 'none';
  musicElements = {};
  sfxElements = {};
  lastCombatSfxAt = {};
  attachGestureListeners();
}

export function isKingdomWarSfxMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SFX_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setKingdomWarSfxMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SFX_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Gizli sekme veya depolama kısıtında sessiz geç
  }
}

export function isKingdomWarMusicMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUSIC_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setKingdomWarMusicMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUSIC_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Gizli sekme veya depolama kısıtında sessiz geç
  }
  applyMusicTransition();
}

/** Geriye dönük uyumluluk için efekt sesi kısayolları */
export function isKingdomWarMuted(): boolean {
  return isKingdomWarSfxMuted();
}

export function setKingdomWarMuted(muted: boolean): void {
  setKingdomWarSfxMuted(muted);
}

/**
 * Krallıkların Savaşı fon müziği parçasını yumuşak geçişle (crossfade) değiştirir.
 * iPhone/iOS güvenliği: İlk dokunuştan önce oynatmaz, dokunuş gelince otomatik başlar.
 */
export function setKingdomWarMusicTrack(track: KingdomWarMusicTrack): void {
  desiredMusicTrack = track;
  if (typeof window === 'undefined') return;
  attachGestureListeners();
  applyMusicTransition();
}

export function stopKingdomWarMusic(): void {
  setKingdomWarMusicTrack('none');
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  endFreq: number,
  durationSec: number,
  delaySec: number,
  volume: number,
  type: OscillatorType,
): void {
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + durationSec);
  }
  gain.gain.setValueAtTime(Math.max(0.0001, volume), start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.01);
}

function synthesizeCue(ctx: AudioContext, kind: KingdomWarSfxKind): void {
  try {
    switch (kind) {
      case 'battle_horn':
        scheduleTone(ctx, 220, 220, 0.22, 0, 0.055, 'sawtooth');
        scheduleTone(ctx, 330, 330, 0.34, 0.16, 0.06, 'sawtooth');
        break;
      case 'sword':
      case 'attack':
        scheduleTone(ctx, 520, 260, 0.09, 0, 0.035, 'triangle');
        break;
      case 'arrow':
        scheduleTone(ctx, 920, 420, 0.08, 0, 0.03, 'sine');
        break;
      case 'complete':
        scheduleTone(ctx, 523, 523, 0.09, 0, 0.04, 'triangle');
        scheduleTone(ctx, 659, 659, 0.14, 0.08, 0.045, 'triangle');
        break;
      case 'alert':
        scheduleTone(ctx, 740, 580, 0.12, 0, 0.045, 'square');
        scheduleTone(ctx, 740, 580, 0.12, 0.14, 0.04, 'square');
        break;
      case 'alliance':
        scheduleTone(ctx, 440, 440, 0.11, 0, 0.04, 'sine');
        scheduleTone(ctx, 554, 554, 0.14, 0.09, 0.045, 'sine');
        scheduleTone(ctx, 659, 659, 0.18, 0.18, 0.05, 'sine');
        break;
      case 'victory':
        scheduleTone(ctx, 392, 392, 0.12, 0, 0.045, 'triangle');
        scheduleTone(ctx, 523, 523, 0.14, 0.11, 0.05, 'triangle');
        scheduleTone(ctx, 659, 659, 0.16, 0.23, 0.055, 'triangle');
        scheduleTone(ctx, 784, 784, 0.3, 0.36, 0.06, 'triangle');
        break;
      case 'defeat':
        scheduleTone(ctx, 330, 260, 0.16, 0, 0.045, 'sawtooth');
        scheduleTone(ctx, 240, 170, 0.28, 0.15, 0.05, 'sawtooth');
        break;
      case 'click':
      default:
        scheduleTone(ctx, 480, 560, 0.055, 0, 0.028, 'sine');
        break;
    }
  } catch {
    // Ses üretimi başarısız olsa bile oyun akışı asla durmaz
  }
}

function tryPlaySfxFile(kind: KingdomWarSfxKind): boolean {
  const spec = SFX_URLS[kind];
  if (!spec || typeof Audio === 'undefined') return false;
  try {
    let el = sfxElements[kind];
    if (!el) {
      el = new Audio(spec.url);
      el.preload = 'none';
      sfxElements[kind] = el;
    }
    el.volume = spec.volume;
    try {
      el.currentTime = 0;
    } catch {
      // Henüz yüklenmemiş ses öğesinde currentTime hatası yoksayılır
    }
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      void p.catch(() => {
        // iOS/tarayıcı hatası oyunu asla durdurmaz
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function playKingdomWarSfx(kind: KingdomWarSfxKind): void {
  if (typeof window === 'undefined' || isKingdomWarSfxMuted()) return;
  attachGestureListeners();
  if (!hasUserGesture()) return;

  if (kind === 'sword' || kind === 'arrow') {
    const now = Date.now();
    const prev = lastCombatSfxAt[kind] ?? 0;
    if (now - prev < COMBAT_SFX_THROTTLE_MS) return;
    lastCombatSfxAt[kind] = now;
  }

  // CC0 ses dosyası tanımlıysa doğrudan onu oynat (WebAudio cihazı arızalı olsa bile HTMLAudio deneyebilir)
  if (SFX_URLS[kind] && tryPlaySfxFile(kind)) {
    return;
  }

  if (audioDeviceFailed) return;

  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;

    audioCtx ??= new AudioCtor();
    const state = audioCtx.state as string;
    if (state === 'closed') {
      audioCtx = null;
      return;
    }
    if (state === 'suspended' || state === 'interrupted') {
      const ctxRef = audioCtx;
      void Promise.resolve(ctxRef.resume())
        .then(() => {
          if (ctxRef.state === 'running' && !isKingdomWarSfxMuted()) {
            synthesizeCue(ctxRef, kind);
          }
        })
        .catch(() => {
          audioDeviceFailed = true;
        });
      return;
    }
    synthesizeCue(audioCtx, kind);
  } catch {
    audioDeviceFailed = true;
  }
}
