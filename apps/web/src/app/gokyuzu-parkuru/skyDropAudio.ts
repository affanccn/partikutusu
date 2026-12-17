import { isFeedbackEnabled } from '../../lib/feedback';

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !isFeedbackEnabled()) return null;
  try {
    if (!sharedCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      sharedCtx = new Ctor();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume();
    }
    return sharedCtx;
  } catch {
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
  jump: () => playTone(260, 520, 0.12, 'triangle', 0.09),
  dash: () => playTone(440, 180, 0.16, 'sawtooth', 0.07),
  crack: () => playTone(190, 110, 0.07, 'square', 0.04),
  star: () => {
    playTone(587, 880, 0.11, 'sine', 0.09);
    setTimeout(() => playTone(880, 1175, 0.14, 'triangle', 0.08), 55);
  },
  fall: () => playTone(320, 85, 0.38, 'sawtooth', 0.09),
  countdownTick: (finalGo: boolean) =>
    playTone(finalGo ? 784 : 440, finalGo ? 1046 : 440, finalGo ? 0.22 : 0.09, 'sine', 0.09),
};
