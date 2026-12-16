import { afterEach, describe, expect, it } from 'vitest';
import {
  DRAW_DISCONNECT_GRACE_MS,
  DRAW_GAME_ID,
  DRAW_MAX_GUESS_FEED,
  DRAW_MAX_POINTS_PER_TURN,
  DRAW_PALETTE,
  DRAW_WORDS,
  DRAW_WORD_PICK_MS,
  ERROR_CODES,
  drawStreamEventSchema,
  normalizeCompactTurkishText,
  type DrawCanvasSnapshot,
  type DrawWordEntry,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDrawGame } from '../games/drawGame';
import { GameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

const TEST_WORDS: readonly DrawWordEntry[] = [
  { word: 'Galata Kulesi', category: 'Türkiye' },
  { word: 'Şeker', category: 'Yemek' },
  { word: 'Kedi', category: 'Hayvan' },
  { word: 'Vapur', category: 'Türkiye' },
];

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    nickname: `Oyuncu${idx + 1}`,
  }));
}

function makeDeterministicDraw(
  words: readonly DrawWordEntry[] = TEST_WORDS,
  initialNow = 1_000_000,
) {
  let currentNow = initialNow;
  const game = createDrawGame({
    words,
    nextInt: (min) => min,
    now: () => currentNow,
  });
  return {
    game,
    advanceTime: (ms: number) => {
      currentNow += ms;
    },
  };
}

describe('drawGame birim testleri', () => {
  const servicesToDestroy: RoomService[] = [];

  afterEach(() => {
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
  });

  it('kelime bankası 120-150 benzersiz kelime içerir ve kelime çizen dışında gizlidir', () => {
    expect(DRAW_WORDS.length).toBeGreaterThanOrEqual(120);
    expect(DRAW_WORDS.length).toBeLessThanOrEqual(150);
    const uniqueWords = new Set(DRAW_WORDS.map((w) => w.word.toLocaleLowerCase('tr-TR')));
    expect(uniqueWords.size).toBe(DRAW_WORDS.length);

    const { game, advanceTime } = makeDeterministicDraw([
      { word: 'Galata Kulesi', category: 'Türkiye' },
      { word: 'Şeker', category: 'Yemek' },
      { word: 'Vapur', category: 'Türkiye' },
    ]);

    let state = game.createInitialState(makePlayers(3), {
      roundCount: 1,
      drawDurationSeconds: 60,
    });

    const drawerId = state.currentDrawerId!;
    const drawerPrivPick = game.getPrivateState(state, drawerId)!;
    expect(drawerPrivPick.wordChoices).toHaveLength(3);

    // 3 seçenek dışı kelime reddedilir
    const invalidPick = game.handleAction(state, drawerId, {
      type: 'PICK_WORD',
      word: 'OlmayanKelime',
    });
    expect(invalidPick.ok).toBe(false);

    // Doğru olmayan oyuncu seçemez
    const nonDrawerPick = game.handleAction(state, 'p2', {
      type: 'PICK_WORD',
      word: drawerPrivPick.wordChoices[0]!,
    });
    expect(nonDrawerPick.ok).toBe(false);

    // 10 sn dolunca otomatik seçim
    advanceTime(DRAW_WORD_PICK_MS);
    state = game.onTick!(state, DRAW_WORD_PICK_MS);
    expect(state.phase).toBe('DRAWING');
    const chosenWord = game.getPrivateState(state, drawerId)!.chosenWord!;
    expect(chosenWord).toBeTruthy();

    // Tahmin edenin private/public state'inde kelime yok
    const pub = game.getPublicState(state);
    const p2Priv = game.getPrivateState(state, 'p2')!;
    expect(p2Priv.chosenWord).toBeNull();
    expect(p2Priv.wordChoices).toEqual([]);
    expect(JSON.stringify(pub)).not.toContain(chosenWord);
    expect(pub.wordMask).toContain('_');

    // "Galata Kulesi" için maske boşlukları korur, 1/3 ve 2/3 süresinde 1'er harf açar
    const spaceState = makeDeterministicDraw([
      { word: 'Galata Kulesi', category: 'Türkiye' },
      { word: 'Galata Kulesi', category: 'Türkiye' },
      { word: 'Galata Kulesi', category: 'Türkiye' },
    ]);
    let s2 = spaceState.game.createInitialState(makePlayers(3), {
      roundCount: 1,
      drawDurationSeconds: 60,
    });
    s2 = (
      spaceState.game.handleAction(s2, s2.currentDrawerId!, {
        type: 'PICK_WORD',
        word: 'Galata Kulesi',
      }) as { ok: true; state: typeof s2 }
    ).state;

    expect(spaceState.game.getPublicState(s2).wordMask).toBe('_ _ _ _ _ _   _ _ _ _ _ _');

    // Süre 1/3 öncesi -> onTick aynı referansı döner
    spaceState.advanceTime(10_000);
    expect(spaceState.game.onTick!(s2, 10_000)).toBe(s2);

    // 1/3 sonrası -> 1 harf açılır
    spaceState.advanceTime(11_000);
    s2 = spaceState.game.onTick!(s2, 11_000);
    expect(s2.revealedLetterIndices).toHaveLength(1);
    expect(s2.currentWord!.word[s2.revealedLetterIndices[0]!]).not.toBe(' ');

    // 2/3 sonrası -> 2. harf açılır
    spaceState.advanceTime(20_000);
    s2 = spaceState.game.onTick!(s2, 20_000);
    expect(s2.revealedLetterIndices).toHaveLength(2);
    expect(s2.currentWord!.word[s2.revealedLetterIndices[1]!]).not.toBe(' ');
  });

  it('stream doğrulama, turnId/strokeId kontrolleri, sınırlar ve kontrollü mutasyon çalışır', () => {
    const { game, advanceTime } = makeDeterministicDraw();
    let state = game.createInitialState(makePlayers(3));

    // WORD_PICK fazında stream reddedilir
    expect(
      game.handleStream!(state, state.currentDrawerId!, {
        type: 'CLEAR',
        turnId: state.turnId,
      }).ok,
    ).toBe(false);

    advanceTime(DRAW_WORD_PICK_MS);
    state = game.onTick!(state, DRAW_WORD_PICK_MS);
    const drawerId = state.currentDrawerId!;

    // Çizmeyen oyuncudan gelen akış reddedilir
    expect(
      game.handleStream!(state, 'p2', {
        type: 'CLEAR',
        turnId: state.turnId,
      }).ok,
    ).toBe(false);

    // Eski/yanlış turnId reddedilir
    expect(
      game.handleStream!(state, drawerId, {
        type: 'CLEAR',
        turnId: state.turnId + 99,
      }).ok,
    ).toBe(false);

    // Açık stroke yokken STROKE_APPEND ve STROKE_END reddedilir
    expect(
      game.handleStream!(state, drawerId, {
        type: 'STROKE_APPEND',
        turnId: state.turnId,
        strokeId: 'st1',
        points: [{ x: 10, y: 10 }],
      }).ok,
    ).toBe(false);
    expect(
      game.handleStream!(state, drawerId, {
        type: 'STROKE_END',
        turnId: state.turnId,
        strokeId: 'st1',
      }).ok,
    ).toBe(false);

    // Zod şema sınırları: 201 nokta, geçersiz renk, geçersiz koordinat, geçersiz boyut
    expect(
      drawStreamEventSchema.safeParse({
        type: 'STROKE_START',
        turnId: 1,
        strokeId: 's1',
        tool: 'pen',
        color: '#00ff00',
        size: 'md',
        points: [{ x: 10, y: 10 }],
      }).success,
    ).toBe(false);
    expect(
      drawStreamEventSchema.safeParse({
        type: 'STROKE_START',
        turnId: 1,
        strokeId: 's1',
        tool: 'pen',
        color: DRAW_PALETTE[0],
        size: 'xl',
        points: [{ x: 10, y: 10 }],
      }).success,
    ).toBe(false);
    expect(
      drawStreamEventSchema.safeParse({
        type: 'STROKE_START',
        turnId: 1,
        strokeId: 's1',
        tool: 'pen',
        color: DRAW_PALETTE[0],
        size: 'md',
        points: Array.from({ length: 201 }, () => ({ x: 5, y: 5 })),
      }).success,
    ).toBe(false);
    expect(
      drawStreamEventSchema.safeParse({
        type: 'STROKE_START',
        turnId: 1,
        strokeId: 's1',
        tool: 'pen',
        color: DRAW_PALETTE[0],
        size: 'md',
        points: [{ x: 1001, y: 10 }],
      }).success,
    ).toBe(false);
    expect(
      drawStreamEventSchema.safeParse({
        type: 'STROKE_START',
        turnId: 1,
        strokeId: 's1',
        tool: 'pen',
        color: DRAW_PALETTE[0],
        size: 'md',
        points: [{ x: 10, y: -1 }],
      }).success,
    ).toBe(false);

    // Kontrollü mutasyon: strokes referansı korunur, getStreamSnapshot kopya döndürür
    const strokesArrayRef = state.strokes;
    const startRes = game.handleStream!(state, drawerId, {
      type: 'STROKE_START',
      turnId: state.turnId,
      strokeId: 'st1',
      tool: 'pen',
      color: DRAW_PALETTE[1],
      size: 'md',
      points: [{ x: 100, y: 200 }],
    });
    expect(startRes.ok).toBe(true);
    expect(state.strokes).toBe(strokesArrayRef);

    const appendRes = game.handleStream!(state, drawerId, {
      type: 'STROKE_APPEND',
      turnId: state.turnId,
      strokeId: 'st1',
      points: [{ x: 150, y: 250 }],
    });
    expect(appendRes.ok).toBe(true);
    expect(state.strokes[0]?.points).toHaveLength(2);

    const snapshot = game.getStreamSnapshot!(state) as DrawCanvasSnapshot;
    expect(snapshot.turnId).toBe(state.turnId);
    expect(snapshot.strokes).toHaveLength(1);
    expect(snapshot.strokes).not.toBe(state.strokes);

    // 20.000 nokta üst sınırı
    state.totalPointCount = DRAW_MAX_POINTS_PER_TURN - 1;
    const overflowRes = game.handleStream!(state, drawerId, {
      type: 'STROKE_APPEND',
      turnId: state.turnId,
      strokeId: 'st1',
      points: [
        { x: 1, y: 1 },
        { x: 2, y: 2 },
      ],
    });
    expect(overflowRes.ok).toBe(false);
  });

  it('tahmin normalizasyonu ("galatakulesi", "ŞEKER."), yaklaştın, puan hesabı ve 40 kayıt sınırı çalışır', () => {
    expect(normalizeCompactTurkishText('ŞEKER.')).toBe(normalizeCompactTurkishText('seker'));
    expect(normalizeCompactTurkishText('Galata  Kulesi!')).toBe('galatakulesi');

    const { game, advanceTime } = makeDeterministicDraw([
      { word: 'Galata Kulesi', category: 'Türkiye' },
      { word: 'Galata Kulesi', category: 'Türkiye' },
      { word: 'Galata Kulesi', category: 'Türkiye' },
    ]);

    let state = game.createInitialState(makePlayers(3), {
      roundCount: 1,
      drawDurationSeconds: 100,
    });
    state = (
      game.handleAction(state, state.currentDrawerId!, {
        type: 'PICK_WORD',
        word: 'Galata Kulesi',
      }) as { ok: true; state: typeof state }
    ).state;

    // Çizen tahmin yazamaz
    const drawerGuess = game.handleAction(state, state.currentDrawerId!, {
      type: 'SUBMIT_GUESS',
      text: 'deneme',
    });
    expect(drawerGuess.ok).toBe(false);
    if (!drawerGuess.ok) {
      expect(drawerGuess.code).toBe(ERROR_CODES.INVALID_ACTION);
    }

    // 45 yanlış tahmin gönder -> akış son 40 kayıtla sınırlandırılır
    for (let i = 0; i < 45; i += 1) {
      state = (
        game.handleAction(state, 'p2', {
          type: 'SUBMIT_GUESS',
          text: `yanlış ${i}`,
        }) as { ok: true; state: typeof state }
      ).state;
    }
    expect(game.getPublicState(state).guesses).toHaveLength(DRAW_MAX_GUESS_FEED);

    // Tek harf farkı -> sadece p2'ye "Yaklaştın!"
    state = (
      game.handleAction(state, 'p2', {
        type: 'SUBMIT_GUESS',
        text: 'galatakulesx',
      }) as { ok: true; state: typeof state }
    ).state;
    expect(game.getPrivateState(state, 'p2')?.closeGuessMessage).toBe('Yaklaştın!');
    expect(game.getPrivateState(state, 'p3')?.closeGuessMessage).toBeNull();

    // 20 sn geçtikten sonra (%80 kalan süre) p2 "galatakulesi" ile bilir
    advanceTime(20_000);
    state = (
      game.handleAction(state, 'p2', {
        type: 'SUBMIT_GUESS',
        text: 'galatakulesi',
      }) as { ok: true; state: typeof state }
    ).state;
    expect(state.scores.p2).toBe(130); // 100 * 0.8 + 50
    // Doğru tahmin metni akışta gizli kalır
    const lastEntry = state.guesses[state.guesses.length - 1]!;
    expect(lastEntry.kind).toBe('correct');
    expect(lastEntry.text).toBe('');

    // Doğru bilen oyuncu aynı turda tekrar tahmin gönderemez
    const duplicateCorrectGuess = game.handleAction(state, 'p2', {
      type: 'SUBMIT_GUESS',
      text: 'şeker',
    });
    expect(duplicateCorrectGuess.ok).toBe(false);
    if (!duplicateCorrectGuess.ok) {
      expect(duplicateCorrectGuess.code).toBe(ERROR_CODES.INVALID_ACTION);
    }

    // p3 de bilir -> herkes bilince erken TURN_RESULT ve çizene 2*40 = 80 puan
    state = (
      game.handleAction(state, 'p3', {
        type: 'SUBMIT_GUESS',
        text: 'GALATA KULESİ!',
      }) as { ok: true; state: typeof state }
    ).state;
    expect(state.phase).toBe('TURN_RESULT');
    expect(state.scores.p1).toBe(80);
    expect(state.scores.p3).toBe(110); // 100 * 0.8 + 30

    // 4 oyunculu turda 3. doğru bilen sıra bonusu (+15) alır ve çizim süresi dolunca TURN_RESULT olur
    const fourPlayer = makeDeterministicDraw([
      { word: 'Vapur', category: 'Türkiye' },
      { word: 'Vapur', category: 'Türkiye' },
      { word: 'Vapur', category: 'Türkiye' },
    ]);
    let s4 = fourPlayer.game.createInitialState(makePlayers(4), {
      roundCount: 1,
      drawDurationSeconds: 100,
    });
    s4 = (
      fourPlayer.game.handleAction(s4, s4.currentDrawerId!, {
        type: 'PICK_WORD',
        word: 'Vapur',
      }) as { ok: true; state: typeof s4 }
    ).state;
    fourPlayer.advanceTime(20_000); // %80 kalan süre
    for (const pid of ['p2', 'p3', 'p4']) {
      s4 = (
        fourPlayer.game.handleAction(s4, pid, {
          type: 'SUBMIT_GUESS',
          text: 'vapur',
        }) as { ok: true; state: typeof s4 }
      ).state;
    }
    expect(s4.phase).toBe('TURN_RESULT');
    expect(s4.scores.p4).toBe(95); // 100 * 0.8 + 15

    // Çizim süresi dolunca onTick ile DRAWING -> TURN_RESULT geçişi
    const timeoutRun = makeDeterministicDraw([
      { word: 'Vapur', category: 'Türkiye' },
      { word: 'Vapur', category: 'Türkiye' },
      { word: 'Vapur', category: 'Türkiye' },
    ]);
    let sTimeout = timeoutRun.game.createInitialState(makePlayers(3), {
      roundCount: 1,
      drawDurationSeconds: 60,
    });
    sTimeout = (
      timeoutRun.game.handleAction(sTimeout, sTimeout.currentDrawerId!, {
        type: 'PICK_WORD',
        word: 'Vapur',
      }) as { ok: true; state: typeof sTimeout }
    ).state;
    timeoutRun.advanceTime(60_000);
    sTimeout = timeoutRun.game.onTick!(sTimeout, 60_000);
    expect(sTimeout.phase).toBe('TURN_RESULT');
  });

  it('çizen 15 sn dönmezse tur biter (0p), kalıcı çıkışta anında biter ve reconnect snapshot döner', () => {
    let clock = 1_000_000;
    const registry = new GameRegistry();
    registry.register(
      createDrawGame({
        words: [
          { word: 'Şeker', category: 'Yemek' },
          { word: 'Kedi', category: 'Hayvan' },
          { word: 'Vapur', category: 'Türkiye' },
        ],
        nextInt: (min) => min,
        now: () => clock,
      }),
    );

    const service = new RoomService(registry, loadConfig({ gameTickMs: 1_000 }));
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.joinRoom(p1.roomCode, 'Ayşe', 's3');

    service.selectGame('s1', DRAW_GAME_ID);
    service.setReady('s2', true);
    service.setReady('s3', true);
    service.startGame('s1', { roundCount: 1, drawDurationSeconds: 60 });

    const room = service.getRoom(p1.roomCode)!;
    const mod = registry.get(DRAW_GAME_ID)!;

    // Ali kelime seçer
    service.handleGameAction('s1', { type: 'PICK_WORD', word: 'Şeker' });

    // Ali çizim gönderir
    expect(
      service.handleGameStream('s1', {
        type: 'STROKE_START',
        turnId: 1,
        strokeId: 'st1',
        tool: 'pen',
        color: DRAW_PALETTE[0],
        size: 'md',
        points: [{ x: 10, y: 20 }],
      }),
    ).toBe(true);

    // Geçersiz stream sayısı takip edilir
    expect(service.handleGameStream('s2', { type: 'CLEAR', turnId: 1 })).toBe(false);
    expect(service.getDroppedStreamCount()).toBe(1);

    // Veli kopup geri dönünce snapshot alır
    service.handleDisconnect('s2');
    const reconnectVeli = service.reconnectPlayer(
      p1.roomCode,
      p2.playerId,
      p2.sessionToken,
      's2-new',
    );
    const snap = reconnectVeli.gameStreamSnapshot?.snapshot as DrawCanvasSnapshot;
    expect(snap.turnId).toBe(1);
    expect(snap.strokes).toHaveLength(1);

    // Veli doğru bilir, ardından Ali kopup 15 sn dönmezse tur biter ve Ali 0 puan alır
    service.handleGameAction('s2-new', { type: 'SUBMIT_GUESS', text: 'seker' });
    service.handleDisconnect('s1');

    clock += DRAW_DISCONNECT_GRACE_MS;
    room.gameState = mod.onTick!(room.gameState, DRAW_DISCONNECT_GRACE_MS);
    const pubAfterDrop = mod.getPublicState(room.gameState) as {
      phase: string;
      players: Array<{ id: string; score: number }>;
    };
    expect(pubAfterDrop.phase).toBe('TURN_RESULT');
    expect(pubAfterDrop.players.find((p) => p.id === p1.playerId)?.score).toBe(0);

    // Çizen kalıcı çıkınca tur anında TURN_RESULT olur ve çizen 0 puan alır
    const permRun = makeDeterministicDraw([
      { word: 'Vapur', category: 'Türkiye' },
      { word: 'Vapur', category: 'Türkiye' },
      { word: 'Vapur', category: 'Türkiye' },
    ]);
    let permState = permRun.game.createInitialState(makePlayers(3), {
      roundCount: 1,
      drawDurationSeconds: 60,
    });
    const permDrawerId = permState.currentDrawerId!;
    permState = (
      permRun.game.handleAction(permState, permDrawerId, {
        type: 'PICK_WORD',
        word: 'Vapur',
      }) as { ok: true; state: typeof permState }
    ).state;
    permState = permRun.game.onPlayerLeave!(permState, permDrawerId, true);
    expect(permState.phase).toBe('TURN_RESULT');
    expect(permState.scores[permDrawerId]).toBe(0);
  });

  it('genişletilmiş tur (4) ve çizim süresi (120 sn) ayarları uygulanır', () => {
    const { game, advanceTime } = makeDeterministicDraw();
    let state = game.createInitialState(makePlayers(2), {
      roundCount: 4,
      drawDurationSeconds: 120,
    });
    expect(state.totalRounds).toBe(4);

    advanceTime(DRAW_WORD_PICK_MS);
    state = game.onTick!(state, DRAW_WORD_PICK_MS);
    expect(state.phase).toBe('DRAWING');
    expect(state.phaseEndsAt).toBe(state.clockMs + 120_000);
  });
});
