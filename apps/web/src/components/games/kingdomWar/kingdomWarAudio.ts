const STORAGE_KEY = 'parti:kw-sfx-muted:v1';

export type KingdomWarSfxKind =
  'battle_horn' | 'attack' | 'alert' | 'alliance' | 'victory' | 'click';

let audioCtx: AudioContext | null = null;
let gestureUnlocked = false;
let gestureListenersAttached = false;
let audioDeviceFailed = false;

function onFirstGesture(): void {
  gestureUnlocked = true;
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
  audioCtx = null;
  gestureUnlocked = false;
  gestureListenersAttached = false;
  audioDeviceFailed = false;
  attachGestureListeners();
}

export function isKingdomWarMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setKingdomWarMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Gizli sekme veya depolama kısıtında sessiz geç
  }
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
      case 'attack':
        scheduleTone(ctx, 520, 260, 0.09, 0, 0.035, 'triangle');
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
      case 'click':
      default:
        scheduleTone(ctx, 480, 560, 0.055, 0, 0.028, 'sine');
        break;
    }
  } catch {
    // Ses üretimi başarısız olsa bile oyun akışı asla durmaz
  }
}

export function playKingdomWarSfx(kind: KingdomWarSfxKind): void {
  if (typeof window === 'undefined' || isKingdomWarMuted()) return;
  attachGestureListeners();
  if (audioDeviceFailed || !hasUserGesture()) return;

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
          if (ctxRef.state === 'running' && !isKingdomWarMuted()) {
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
