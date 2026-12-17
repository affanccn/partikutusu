import { afterEach, describe, expect, it } from 'vitest';
import {
  BLUFF_GAME_ID,
  BLUFF_INTRO_MS,
  BLUFF_MAX_OPTIONS,
  BLUFF_QUESTIONS,
  BLUFF_REVEAL_DURATION_MS,
  BLUFF_SELECT_DURATION_MS,
  ERROR_CODES,
  bluffLieTextSchema,
  normalizeBluffAnswer,
  type BluffQuestion,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createBluffGame } from '../games/bluffGame';
import { GameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

const SAMPLE_QUESTIONS: readonly BluffQuestion[] = [
  {
    id: 't1',
    category: 'Test',
    text: 'Türkiye’nin en kalabalık şehri ___ şehridir.',
    answer: 'İstanbul',
  },
  {
    id: 't2',
    category: 'Test',
    text: 'Güneş’e en yakın gezegen ___ gezegenidir.',
    answer: 'Merkür',
  },
  { id: 't3', category: 'Test', text: 'Çanakkale Boğazı ___ ilindedir.', answer: 'Çanakkale' },
  {
    id: 't4',
    category: 'Test',
    text: 'Beyoğlu’ndaki tarihi yeraltı hattı ___ hattıdır.',
    answer: 'Tünel',
  },
  { id: 't5', category: 'Test', text: 'Kutup ayısının derisi ___ renktedir.', answer: 'siyah' },
];

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    nickname: `Oyuncu${idx + 1}`,
  }));
}

function makeDeterministicBluff(
  questions: readonly BluffQuestion[] = SAMPLE_QUESTIONS,
  initialNow = 1_000_000,
) {
  let currentNow = initialNow;
  let counter = 1000;
  const game = createBluffGame({
    questions,
    nextInt: (min, max) => {
      counter += 1;
      return min + (counter % (max - min + 1));
    },
    now: () => currentNow,
  });

  return {
    game,
    advanceTime: (ms: number) => {
      currentNow += ms;
    },
  };
}

describe('bluffGame birim testleri', () => {
  const servicesToDestroy: RoomService[] = [];

  afterEach(() => {
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
  });

  it('soru bankası en az 40 doğrulanmış soru içerir ve doğru cevap gizli kalır', () => {
    expect(BLUFF_QUESTIONS.length).toBeGreaterThanOrEqual(40);
    for (const q of BLUFF_QUESTIONS) {
      expect(q.text).toContain('___');
    }
    const { game, advanceTime } = makeDeterministicBluff([
      {
        id: 'only1',
        category: 'Bilim',
        text: 'Gizli cevap ___ kelimesidir.',
        answer: 'XyzGizliCevap',
      },
    ]);

    const players = makePlayers(3);
    let state = game.createInitialState(players, {
      questionCount: 5,
      writingDurationSeconds: 45,
      selectingDurationSeconds: 30,
    });

    // QUESTION_INTRO public state sızdırmaz
    const pubIntro = game.getPublicState(state);
    expect(pubIntro.reveal).toBeNull();
    expect(JSON.stringify(pubIntro)).not.toContain('XyzGizliCevap');

    // Süre dolmadan onTick aynı referansı döndürmeli
    advanceTime(2_000);
    expect(game.onTick!(state, 2_000)).toBe(state);

    // WRITING fazı
    advanceTime(BLUFF_INTRO_MS);
    state = game.onTick!(state, BLUFF_INTRO_MS);
    expect(state.phase).toBe('WRITING');
    expect(JSON.stringify(game.getPublicState(state))).not.toContain('XyzGizliCevap');
    expect(JSON.stringify(game.getPrivateState(state, 'p1'))).not.toContain('XyzGizliCevap');

    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_LIE', text: 'Birinci Yalan' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_LIE', text: 'İkinci Yalan' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p3', { type: 'SUBMIT_LIE', text: 'Üçüncü Yalan' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // Herkes yazınca erken geçiş -> SELECTING
    expect(state.phase).toBe('SELECTING');
    const pubSelecting = game.getPublicState(state);
    expect(pubSelecting.reveal).toBeNull();
    expect(pubSelecting.options).toHaveLength(4);
    for (const opt of pubSelecting.options) {
      expect('ownerIds' in opt).toBe(false);
      expect('isCorrect' in opt).toBe(false);
    }

    // p1 kendi yalanını privateState'ten tanır ama seçemez; başka oyuncunun yalanını privateState'te görmez
    const priv1 = game.getPrivateState(state, 'p1')!;
    const priv2 = game.getPrivateState(state, 'p2')!;
    expect(priv1.ownOptionId).toBeTruthy();
    expect(priv1.ownOptionId).not.toBe(priv2.ownOptionId);

    const selfSelect = game.handleAction(state, 'p1', {
      type: 'SELECT_ANSWER',
      optionId: priv1.ownOptionId!,
    });
    expect(selfSelect.ok).toBe(false);
    if (!selfSelect.ok) {
      expect(selfSelect.code).toBe(ERROR_CODES.INVALID_ACTION);
    }
  });

  it('normalizasyon Türkçe karakter ve noktalamayı katlar, kontrol/görünmez karakterleri reddeder', () => {
    expect(normalizeBluffAnswer('  İstanbul  ')).toBe(normalizeBluffAnswer('istanbul'));
    expect(normalizeBluffAnswer('İSTANBUL.')).toBe(normalizeBluffAnswer('istanbul'));
    expect(normalizeBluffAnswer('Merkür')).toBe(normalizeBluffAnswer('Merkur'));
    expect(normalizeBluffAnswer('Çanakkale!')).toBe(normalizeBluffAnswer('Canakkale'));
    expect(normalizeBluffAnswer('  Üzüm   Şırası ')).toBe('uzum sirasi');

    expect(bluffLieTextSchema.safeParse('ab\u200Bcd').success).toBe(false);
    expect(bluffLieTextSchema.safeParse('ab\ncd').success).toBe(false);
    expect(bluffLieTextSchema.safeParse('  tek   kelime  ').data).toBe('tek kelime');

    const { game, advanceTime } = makeDeterministicBluff([
      { id: 'q_ist', category: 'Test', text: 'Şehir ___ şehridir.', answer: 'İstanbul' },
    ]);
    let state = game.createInitialState(makePlayers(3));
    advanceTime(BLUFF_INTRO_MS);
    state = game.onTick!(state, BLUFF_INTRO_MS);

    for (const badLie of ['İstanbul', 'istanbul', 'İSTANBUL.', '  iStAnBuL!! ']) {
      const res = game.handleAction(state, 'p1', { type: 'SUBMIT_LIE', text: badLie });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe(ERROR_CODES.INVALID_ACTION);
        expect(res.message).toContain('doğru olabilir');
      }
    }

    // Reddedildikten sonra p1 başka bir yalan yazabilir
    const retry = game.handleAction(state, 'p1', { type: 'SUBMIT_LIE', text: 'Ankara' });
    expect(retry.ok).toBe(true);
  });

  it('aynı yalanı birleştirir, puanları doğru dağıtır (+2 doğru, +1 yalan)', () => {
    const { game, advanceTime } = makeDeterministicBluff([
      { id: 'q_mer', category: 'Bilim', text: 'Gezegen ___ gezegenidir.', answer: 'Merkür' },
    ]);
    let state = game.createInitialState(makePlayers(4));
    advanceTime(BLUFF_INTRO_MS);
    state = game.onTick!(state, BLUFF_INTRO_MS);

    // p1 ve p2 normalize edilince aynı yalanı yazar -> birleştirilmeli
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_LIE', text: 'Venüs' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_LIE', text: 'venus.' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p3', { type: 'SUBMIT_LIE', text: 'Mars' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p4', { type: 'SUBMIT_LIE', text: 'Jüpiter' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('SELECTING');
    // 1 doğru + 3 benzersiz yalan = 4 seçenek (Venüs ve venus birleşti)
    expect(state.options).toHaveLength(4);

    const priv1 = game.getPrivateState(state, 'p1')!;
    const priv2 = game.getPrivateState(state, 'p2')!;
    expect(priv1.ownOptionId).toBe(priv2.ownOptionId);
    const mergedLieOptionId = priv1.ownOptionId!;
    const correctOptionId = state.options.find((o) => o.isCorrect)!.id;

    // p1, p2 doğruyu seçer (+2'şer), p3 ve p4 birleşik yalanı seçer (p1 ve p2'ye +2'şer daha)
    state = (
      game.handleAction(state, 'p1', { type: 'SELECT_ANSWER', optionId: correctOptionId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SELECT_ANSWER', optionId: correctOptionId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p3', { type: 'SELECT_ANSWER', optionId: mergedLieOptionId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p4', { type: 'SELECT_ANSWER', optionId: mergedLieOptionId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(4); // +2 doğru + 2 kişi yalanını seçti
    expect(state.scores.p2).toBe(4); // +2 doğru + 2 kişi yalanını seçti
    expect(state.scores.p3).toBe(0);
    expect(state.scores.p4).toBe(0);
    expect(state.reveal?.correctAnswer).toBe('Merkür');
  });

  it('hiç yalan gelmezse SELECTING atlanıp puansız REVEAL olur; 12 oyuncuda en fazla 12 seçenek üretilir', () => {
    const { game, advanceTime } = makeDeterministicBluff([
      { id: 'q1', category: 'Bilim', text: 'Soru ___ metni.', answer: 'doğru' },
    ]);
    let state = game.createInitialState(makePlayers(3), {
      questionCount: 5,
      writingDurationSeconds: 30,
      selectingDurationSeconds: 30,
    });
    advanceTime(BLUFF_INTRO_MS);
    state = game.onTick!(state, BLUFF_INTRO_MS);

    // 30 sn dolunca hiç yalan yok -> doğrudan REVEAL, puan 0
    advanceTime(30_000);
    state = game.onTick!(state, 30_000);
    expect(state.phase).toBe('REVEAL');
    expect(state.reveal?.correctAnswer).toBe('doğru');
    expect(state.scores).toEqual({ p1: 0, p2: 0, p3: 0 });

    // 12 oyunculu odada tümü farklı yalan yazsa bile gerçek cevapla birlikte en fazla 13 seçenek üretilir
    const { game: game12, advanceTime: adv12 } = makeDeterministicBluff([
      { id: 'q12', category: 'Bilim', text: 'Soru ___ metni.', answer: 'gerçek' },
    ]);
    let state12 = game12.createInitialState(makePlayers(12));
    adv12(BLUFF_INTRO_MS);
    state12 = game12.onTick!(state12, BLUFF_INTRO_MS);
    for (let i = 1; i <= 12; i += 1) {
      state12 = (
        game12.handleAction(state12, `p${i}`, { type: 'SUBMIT_LIE', text: `Yalan ${i}` }) as {
          ok: true;
          state: typeof state12;
        }
      ).state;
    }
    expect(state12.phase).toBe('SELECTING');
    expect(state12.options.length).toBeLessThanOrEqual(BLUFF_MAX_OPTIONS);
  });

  it('yalan yazmayan oyuncu seçim yapabilir, kalıcı çıkışta yalan listede kalır ve süre sonunda GAME_OVER olur', () => {
    const { game, advanceTime } = makeDeterministicBluff([
      { id: 'q1', category: 'Test', text: 'Soru ___ bir.', answer: 'elma' },
    ]);
    let state = game.createInitialState(makePlayers(3), {
      questionCount: 5,
      writingDurationSeconds: 30,
      selectingDurationSeconds: 30,
    });
    advanceTime(BLUFF_INTRO_MS);
    state = game.onTick!(state, BLUFF_INTRO_MS);

    // Sadece p1 ve p2 yazar, p3 yazmaz
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_LIE', text: 'armut' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_LIE', text: 'kiraz' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // Yazma süresi biter -> SELECTING
    advanceTime(30_000);
    state = game.onTick!(state, 30_000);
    expect(state.phase).toBe('SELECTING');

    // p2 kalıcı çıkar -> yazdığı 'kiraz' seçeneği listede KALIR
    state = game.onPlayerLeave!(state, 'p2', true);
    expect(state.options.some((o) => o.text === 'kiraz')).toBe(true);

    // Yalan yazmamış olan p3 hâlâ seçim yapabilir
    const armutOpt = state.options.find((o) => o.text === 'armut')!;
    const p3Select = game.handleAction(state, 'p3', {
      type: 'SELECT_ANSWER',
      optionId: armutOpt.id,
    });
    expect(p3Select.ok).toBe(true);
    if (!p3Select.ok) return;
    state = p3Select.state;

    // p1 kalıcı çıkarsa kalan tek aktif p3 seçmiş olduğundan SELECTING -> REVEAL
    // Önce süre dolumuyla test edelim: 30 sn dolunca REVEAL -> 12 sn dolunca GAME_OVER
    advanceTime(BLUFF_SELECT_DURATION_MS);
    state = game.onTick!(state, BLUFF_SELECT_DURATION_MS);
    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(1);

    advanceTime(BLUFF_REVEAL_DURATION_MS);
    state = game.onTick!(state, BLUFF_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
  });

  it('RoomService reconnect sırasında oyuncunun myLie bilgisini geri getirir', () => {
    let clock = 1_000_000;
    const registry = new GameRegistry();
    registry.register(
      createBluffGame({
        questions: SAMPLE_QUESTIONS,
        now: () => clock,
      }),
    );

    const service = new RoomService(registry, loadConfig({ gameTickMs: 1_000 }));
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.joinRoom(p1.roomCode, 'Ayşe', 's3');

    service.selectGame('s1', BLUFF_GAME_ID);
    service.setReady('s2', true);
    service.setReady('s3', true);
    service.startGame('s1');

    clock += BLUFF_INTRO_MS;
    const room = service.getRoom(p1.roomCode)!;
    const mod = registry.get(BLUFF_GAME_ID)!;
    room.gameState = mod.onTick!(room.gameState, BLUFF_INTRO_MS);

    service.handleGameAction('s2', { type: 'SUBMIT_LIE', text: 'Sahte Cevap' });
    service.handleDisconnect('s2');

    const reconnectData = service.reconnectPlayer(
      p1.roomCode,
      p2.playerId,
      p2.sessionToken,
      's2-new',
    );
    const priv = reconnectData.gamePrivate?.state as {
      myLie: string | null;
      hasSubmittedLie: boolean;
    };
    expect(priv.hasSubmittedLie).toBe(true);
    expect(priv.myLie).toBe('Sahte Cevap');
  });

  it('özel seçim süresi (selectingDurationSeconds) ayarı SELECTING faz süresini belirler', () => {
    const { game, advanceTime } = makeDeterministicBluff();
    let state = game.createInitialState(makePlayers(3), {
      questionCount: 5,
      writingDurationSeconds: 30,
      selectingDurationSeconds: 45,
    });

    advanceTime(BLUFF_INTRO_MS);
    state = game.onTick!(state, BLUFF_INTRO_MS);
    expect(state.phase).toBe('WRITING');

    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_LIE', text: 'Sahte bir' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_LIE', text: 'Sahte iki' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p3', { type: 'SUBMIT_LIE', text: 'Sahte üç' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('SELECTING');
    expect(state.phaseEndsAt).toBe(state.clockMs + 45_000);
  });
});
