import type PhaserType from 'phaser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildKingdomWarPhaserConfig } from '../components/games/KingdomWarView';
import {
  __resetKingdomWarAudioForTests,
  isKingdomWarMusicMuted,
  isKingdomWarMuted,
  isKingdomWarSfxMuted,
  playKingdomWarSfx,
  setKingdomWarMusicMuted,
  setKingdomWarMusicTrack,
  setKingdomWarMuted,
  setKingdomWarSfxMuted,
  stopKingdomWarMusic,
} from '../components/games/kingdomWar/kingdomWarAudio';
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
    __resetKingdomWarAudioForTests();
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

  it('kingdomWarAudio ses aç/kapa tercihini saklar, ilk dokunuş öncesi açılmaz ve iOS InvalidStateError hatasında oyunu durdurmaz', async () => {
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

    // Sessize alma tercihi
    expect(isKingdomWarMuted()).toBe(false);
    setKingdomWarMuted(true);
    expect(isKingdomWarMuted()).toBe(true);

    window.dispatchEvent(new Event('touchstart'));
    playKingdomWarSfx('battle_horn');
    expect(ctorSpy).not.toHaveBeenCalled();

    // Sesi açınca ilk dokunuş yoksa açılmaz
    __resetKingdomWarAudioForTests();
    setKingdomWarMuted(false);
    playKingdomWarSfx('battle_horn');
    expect(ctorSpy).not.toHaveBeenCalled();

    // İlk dokunuştan sonra iOS hatası sessizce yutulur ve sonraki çağrılar oyunu durdurmaz
    window.dispatchEvent(new Event('pointerdown'));
    expect(() => playKingdomWarSfx('attack')).not.toThrow();
    expect(ctorSpy).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(() => playKingdomWarSfx('battle_horn')).not.toThrow();
    expect(ctorSpy).toHaveBeenCalledTimes(1);
  });

  it('müzik ve efekt tercihleri ayrı saklanır; ilk dokunuş öncesi müzik çalmaz ve Audio.play reddi oyunu durdurmaz', async () => {
    const originalAudio = window.Audio;
    const playMock = vi.fn(() =>
      Promise.reject(new DOMException('Not allowed on iOS', 'NotAllowedError')),
    );
    const pauseMock = vi.fn();
    const audioCtorSpy = vi.fn(() => ({
      loop: false,
      preload: 'none',
      volume: 0,
      paused: true,
      currentTime: 0,
      play: playMock,
      pause: pauseMock,
    }));
    window.Audio = audioCtorSpy as unknown as typeof Audio;

    try {
      // Müzik ve efekt ayrı ayrı kapatılıp hatırlanır
      expect(isKingdomWarMusicMuted()).toBe(false);
      expect(isKingdomWarSfxMuted()).toBe(false);
      setKingdomWarMusicMuted(true);
      expect(isKingdomWarMusicMuted()).toBe(true);
      expect(isKingdomWarSfxMuted()).toBe(false);
      setKingdomWarSfxMuted(true);
      expect(isKingdomWarSfxMuted()).toBe(true);

      // İlk dokunuş öncesi setKingdomWarMusicTrack Audio oluşturmaz
      setKingdomWarMusicMuted(false);
      setKingdomWarSfxMuted(false);
      setKingdomWarMusicTrack('prep');
      expect(audioCtorSpy).not.toHaveBeenCalled();

      // İlk dokunuş gelince prep müziği başlar, play() reddi sessizce yakalanır
      window.dispatchEvent(new Event('touchstart'));
      expect(audioCtorSpy).toHaveBeenCalledWith('/audio/games/kingdom-war/music-prep.mp3');
      expect(playMock).toHaveBeenCalledTimes(1);
      await Promise.resolve();

      // Savaş müziğine geçiş ve kılıç/ok/tamamlandı/zafer/yenilgi SFX çağrıları hata atmaz
      expect(() => setKingdomWarMusicTrack('battle')).not.toThrow();
      expect(() => playKingdomWarSfx('sword')).not.toThrow();
      expect(() => playKingdomWarSfx('arrow')).not.toThrow();
      expect(() => playKingdomWarSfx('complete')).not.toThrow();
      expect(() => playKingdomWarSfx('victory')).not.toThrow();
      expect(() => playKingdomWarSfx('defeat')).not.toThrow();
      expect(() => stopKingdomWarMusic()).not.toThrow();
    } finally {
      window.Audio = originalAudio;
    }
  });
});
