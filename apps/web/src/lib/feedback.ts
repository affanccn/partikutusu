const FEEDBACK_STORAGE_KEY = 'parti:feedback-enabled';

let audioCtx: AudioContext | null = null;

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

export function triggerActionFeedback(kind: 'tap' | 'success' = 'tap'): void {
  if (!isFeedbackEnabled() || typeof window === 'undefined') {
    return;
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'success' ? [14, 24, 18] : 10);
    }
  } catch {
    // Titreşim desteklenmiyorsa sessiz geç
  }

  try {
    const AudioConstructor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioConstructor) {
      return;
    }
    audioCtx ??= new AudioConstructor();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = kind === 'success' ? 660 : 480;
    gain.gain.setValueAtTime(0.03, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.06);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.065);
  } catch {
    // Web Audio kısıtlıysa sessiz geç
  }
}
