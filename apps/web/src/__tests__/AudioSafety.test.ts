import type PhaserType from 'phaser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildKingdomWarPhaserConfig } from '../components/games/KingdomWarView';
import {
  __resetFeedbackAudioForTests,
  setFeedbackEnabled,
  triggerActionFeedback,
} from '../lib/feedback';

describe('iOS / Web Audio Güvenliği ve Phaser Ses Yapılandırması', () => {
  const originalAudioContext = window.AudioContext;

  afterEach(() => {
    window.AudioContext = originalAudioContext;
    window.localStorage.clear();
    __resetFeedbackAudioForTests();
    vi.restoreAllMocks();
  });

  it('Krallıkların Savaşı Phaser yapılandırması sesi tamamen kapalı (noAudio: true) başlatır', () => {
    const fakePhaser = {
      AUTO: 0,
      Scale: { RESIZE: 3, NO_CENTER: 0, CENTER_BOTH: 1 },
    } as unknown as typeof PhaserType;
    const parent = document.createElement('div');
    const config = buildKingdomWarPhaserConfig({
      Phaser: fakePhaser,
      parent,
      width: 844,
      height: 390,
      scene: {} as PhaserType.Types.Scenes.SceneType,
    });
    expect(config.audio).toEqual({ noAudio: true });
  });

  it('feedback.ts ilk kullanıcı dokunuşundan önce AudioContext oluşturmaz; iOS InvalidStateError reddi yakalanır', async () => {
    const resumeMock = vi.fn(() =>
      Promise.reject(new DOMException('Failed to start the audio device', 'InvalidStateError')),
    );
    const ctorSpy = vi.fn(() => ({
      state: 'suspended',
      currentTime: 0,
      destination: {},
      resume: resumeMock,
      createOscillator: vi.fn(),
      createGain: vi.fn(),
    }));
    window.AudioContext = ctorSpy as unknown as typeof AudioContext;

    setFeedbackEnabled(true);
    __resetFeedbackAudioForTests();

    // İlk dokunuş olmadan AudioContext açılmamalı
    triggerActionFeedback('tap');
    expect(ctorSpy).not.toHaveBeenCalled();

    // İlk dokunuştan sonra AudioContext denenir, InvalidStateError sessizce yakalanır
    window.dispatchEvent(new Event('touchstart'));
    expect(() => triggerActionFeedback('tap')).not.toThrow();
    expect(ctorSpy).toHaveBeenCalledTimes(1);
    expect(resumeMock).toHaveBeenCalledTimes(1);

    // Promise reddinin yakalanmış olduğunu doğrulamak için mikro-görevleri boşalt
    await Promise.resolve();
    await Promise.resolve();

    // Ses cihazı hata verdikten sonra tekrar AudioContext denemez ve oyun akışı bozulmaz
    expect(() => triggerActionFeedback('success')).not.toThrow();
    expect(ctorSpy).toHaveBeenCalledTimes(1);
  });
});
