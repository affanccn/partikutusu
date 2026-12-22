const FEEDBACK_STORAGE_KEY = 'parti:feedback-enabled';

let audioCtx: AudioContext | null = null;
let audioUnlockedByGesture = false;
let gestureListenerAttached = false;
let audioDeviceFailed = false;

function markUserGestureUnlocked(): void {
  audioUnlockedByGesture = true;
}

function attachGestureUnlockListeners(): void {
  if (gestureListenerAttached || typeof window === 'undefined') return;
  gestureListenerAttached = true;
  const opts: AddEventListenerOptions = { capture: true, passive: true, once: true };
  window.addEventListener('pointerdown', markUserGestureUnlocked, opts);
  window.addEventListener('touchstart', markUserGestureUnlocked, opts);
  window.addEventListener('keydown', markUserGestureUnlocked, opts);
}

function hasUserInteraction(): boolean {
  if (audioUnlockedByGesture) return true;
  if (typeof navigator !== 'undefined') {
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } })
      .userActivation;
    if (ua?.hasBeenActive) {
      audioUnlockedByGesture = true;
      return true;
    }
  }
  return false;
}

if (typeof window !== 'undefined') {
  attachGestureUnlockListeners();
}

export function __resetFeedbackAudioForTests(): void {
  audioCtx = null;
  audioUnlockedByGesture = false;
  gestureListenerAttached = false;
  audioDeviceFailed = false;
  attachGestureUnlockListeners();
}

export function isFeedbackEnabled(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(FEEDBACK_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setFeedbackEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(FEEDBACK_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Depolama kısıtlıysa sessiz geç
  }
}

function playFeedbackBeep(ctx: AudioContext, kind: 'tap' | 'success'): void {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = kind === 'success' ? 660 : 480;
    gain.gain.setValueAtTime(0.03, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.065);
  } catch {
    // Ses cihazı başlatılamazsa sessiz geç
  }
}

export function triggerActionFeedback(kind: 'tap' | 'success' = 'tap'): void {
  if (!isFeedbackEnabled() || typeof window === 'undefined') {
    return;
  }

  attachGestureUnlockListeners();

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'success' ? [14, 24, 18] : 10);
    }
  } catch {
    // Titreşim desteklenmiyorsa sessiz geç
  }

  // İlk kullanıcı dokunuşundan önce veya ses aygıtı hata verdiyse AudioContext başlatma
  if (audioDeviceFailed || !hasUserInteraction()) {
    return;
  }

  try {
    const AudioConstructor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioConstructor) {
      return;
    }
    audioCtx ??= new AudioConstructor();
    const state = audioCtx.state as string;
    if (state === 'closed') {
      audioCtx = null;
      return;
    }
    if (state === 'suspended' || state === 'interrupted') {
      const ctxRef = audioCtx;
      void Promise.resolve(ctxRef.resume())
        .then(() => {
          if (ctxRef.state === 'running') {
            playFeedbackBeep(ctxRef, kind);
          }
        })
        .catch(() => {
          // iOS Safari'de InvalidStateError ("Failed to start the audio device") dahil tüm ses hatalarını yut
          audioDeviceFailed = true;
        });
      return;
    }
    playFeedbackBeep(audioCtx, kind);
  } catch {
    audioDeviceFailed = true;
  }
}
