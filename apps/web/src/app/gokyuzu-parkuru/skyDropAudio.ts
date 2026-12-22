const SKY_DROP_MUTE_KEY = 'parti:skydrop-muted';

let sharedCtx: AudioContext | null = null;
let audioUnlockedByGesture = false;
let gestureListenerAttached = false;
let audioDeviceFailed = false;

function markUserGesture(): void {
  audioUnlockedByGesture = true;
}

function attachGestureUnlock(): void {
  if (gestureListenerAttached || typeof window === 'undefined') return;
  gestureListenerAttached = true;
  const opts: AddEventListenerOptions = { capture: true, passive: true, once: true };
  window.addEventListener('pointerdown', markUserGesture, opts);
  window.addEventListener('touchstart', markUserGesture, opts);
  window.addEventListener('keydown', markUserGesture, opts);
}

if (typeof window !== 'undefined') {
  attachGestureUnlock();
}

export function isSkyDropMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SKY_DROP_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSkyDropMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SKY_DROP_MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Depolama kısıtlıysa sessizce geç
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || isSkyDropMuted() || audioDeviceFailed) return null;
  attachGestureUnlock();
  const ua =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation
      : undefined;
  if (!audioUnlockedByGesture && !ua?.hasBeenActive) {
    return null;
  }
  try {
    if (!sharedCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      sharedCtx = new Ctor();
    }
    const state = sharedCtx.state as string;
    if (state === 'closed') {
      sharedCtx = null;
      return null;
    }
    if (state === 'suspended' || state === 'interrupted') {
      void Promise.resolve(sharedCtx.resume()).catch(() => {
        audioDeviceFailed = true;
      });
      return null;
    }
    return sharedCtx;
  } catch {
    audioDeviceFailed = true;
    return null;
  }
}

function playTone(
  startFreq: number,
  endFreq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ses çalma engellendiyse sessizce geç
  }
}

export const skyDropAudio = {
  isMuted: isSkyDropMuted,
  setMuted: setSkyDropMuted,
  jump: () => playTone(260, 540, 0.12, 'triangle', 0.09),
  bounce: () => {
    playTone(320, 920, 0.16, 'triangle', 0.095);
    setTimeout(() => playTone(640, 1280, 0.12, 'sine', 0.065), 45);
  },
  land: () => playTone(145, 90, 0.06, 'sine', 0.045),
  dash: () => playTone(460, 190, 0.16, 'sawtooth', 0.07),
  bump: () => {
    playTone(170, 55, 0.15, 'square', 0.095);
    setTimeout(() => playTone(320, 120, 0.09, 'triangle', 0.065), 18);
  },
  bomb: () => {
    playTone(135, 42, 0.28, 'sawtooth', 0.11);
    setTimeout(() => playTone(240, 68, 0.18, 'square', 0.065), 25);
  },
  crack: () => playTone(190, 110, 0.07, 'square', 0.04),
  star: () => {
    playTone(587, 880, 0.09, 'sine', 0.085);
    setTimeout(() => playTone(880, 1175, 0.1, 'triangle', 0.08), 55);
    setTimeout(() => playTone(1175, 1568, 0.13, 'sine', 0.075), 115);
  },
  fall: () => playTone(320, 80, 0.4, 'sawtooth', 0.09),
  chaos: () => {
    playTone(520, 360, 0.14, 'sawtooth', 0.08);
    setTimeout(() => playTone(620, 420, 0.18, 'sawtooth', 0.085), 165);
  },
  countdownTick: (finalGo: boolean) =>
    playTone(finalGo ? 784 : 440, finalGo ? 1046 : 440, finalGo ? 0.22 : 0.09, 'sine', 0.09),
  roundWin: () => {
    playTone(523, 659, 0.12, 'triangle', 0.085);
    setTimeout(() => playTone(659, 784, 0.12, 'triangle', 0.085), 95);
    setTimeout(() => playTone(784, 1047, 0.22, 'sine', 0.095), 195);
  },
};
