import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SECRET_COUNTER_SETTINGS,
  DEFAULT_SPY_GAME_SETTINGS,
  ERROR_CODES,
  SECRET_COUNTER_GAME_ID,
  SPY_GAME_ID,
  SPY_GUESS_DURATION_MS,
  SPY_LOCATIONS,
  SPY_ROLE_REVEAL_MS,
  SPY_VOTE_DURATION_MS,
  SPY_VOTE_LOCK_MS,
  type GamePlayerInfo,
  type SpyGameSettings,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry, GameRegistry } from '../games/registry';
import { createSpyGame } from '../games/spyGame';
import { type AppError, RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    nickname: `Oyuncu${idx + 1}`,
  }));
}

function makeDeterministicGame(initialNow = 1_000_000) {
  let currentNow = initialNow;
  const game = createSpyGame({
    nextInt: (min) => min,
    now: () => currentNow,
  });
  return {
    game,
    advanceTime: (ms: number) => {
      currentNow += ms;
    },
    setNow: (ms: number) => {
      currentNow = ms;
    },
  };
}

describe('spyGame birim testleri', () => {
  const servicesToDestroy: RoomService[] = [];

  afterEach(() => {
    vi.useRealTimers();
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
  });

  it('rol dağılımını doğru yapar, gizli veriyi sızdırmaz ve 9+ oyuncuda 2 ajan destekler', () => {
    const { game } = makeDeterministicGame();
    const players4 = makePlayers(4);

    expect(
      game.validateSettings?.(players4, {
        ...DEFAULT_SPY_GAME_SETTINGS,
        spyCount: 2,
      }),
    ).toBeTruthy();

    const state1 = game.createInitialState(players4, {
      roundCount: 3,
      questionDurationMinutes: 5,
      spyCount: 1,
      voteDurationSeconds: 30,
    });

    const spies1 = players4.filter((p) => game.getPrivateState(state1, p.id)?.isSpy);
    const citizens1 = players4.filter((p) => !game.getPrivateState(state1, p.id)?.isSpy);
    expect(spies1).toHaveLength(1);
    expect(citizens1).toHaveLength(3);

    for (const spy of spies1) {
      const priv = game.getPrivateState(state1, spy.id);
      expect(priv?.location).toBeNull();
      expect(priv?.fellowSpyIds).toEqual([]);
    }
    for (const citizen of citizens1) {
      const priv = game.getPrivateState(state1, citizen.id);
      expect(priv?.location).toBe(state1.location);
      expect(SPY_LOCATIONS).toContain(priv?.location);
    }

    const pub = game.getPublicState(state1);
    expect(pub.roundResult).toBeNull();
    expect('spyIds' in pub).toBe(false);
    expect('location' in pub).toBe(false);
    expect('votes' in pub).toBe(false);
    expect('votesByVoterId' in pub).toBe(false);
    const { locations: _ignoredList, ...pubWithoutLocations } = pub;
    expect(JSON.stringify(pubWithoutLocations)).not.toContain(state1.location);

    const players9 = makePlayers(9);
    expect(
      game.validateSettings?.(players9, {
        ...DEFAULT_SPY_GAME_SETTINGS,
        spyCount: 2,
      }),
    ).toBeNull();

    const state2 = game.createInitialState(players9, {
      roundCount: 2,
      questionDurationMinutes: 3,
      spyCount: 2,
      voteDurationSeconds: 30,
    });
    const spies2 = players9.filter((p) => game.getPrivateState(state2, p.id)?.isSpy);
    expect(spies2).toHaveLength(2);
    expect(game.getPrivateState(state2, spies2[0]!.id)?.fellowSpyIds).toEqual([spies2[1]!.id]);
  });

  it('onTick süre dolmadan aynı state referansını döndürür, dolunca fazı ilerletir', () => {
    const { game, advanceTime } = makeDeterministicGame();
    let state = game.createInitialState(makePlayers(4), {
      roundCount: 2,
      questionDurationMinutes: 3,
      spyCount: 1,
      voteDurationSeconds: 30,
    });

    expect(state.phase).toBe('ROLE_REVEAL');
    advanceTime(3_000);
    const unchanged = game.onTick!(state, 3_000);
    expect(unchanged).toBe(state);

    advanceTime(SPY_ROLE_REVEAL_MS - 3_000);
    state = game.onTick!(state, 5_000);
    expect(state.phase).toBe('QUESTIONING');

    advanceTime(3 * 60_000);
    state = game.onTick!(state, 3 * 60_000);
    expect(state.phase).toBe('VOTING');

    advanceTime(SPY_VOTE_DURATION_MS);
    state = game.onTick!(state, SPY_VOTE_DURATION_MS);
    expect(state.phase).toBe('ROUND_RESULT');
    expect(state.roundResult?.winner).toBe('spies');
  });

  it('soru sırası, arka arkaya soru engeli, çevrimdışı atlama ve onPlayerReturn çalışır', () => {
    const { game, advanceTime } = makeDeterministicGame();
    const players = makePlayers(4);
    let state = game.createInitialState(players);
    advanceTime(SPY_ROLE_REVEAL_MS);
    state = game.onTick!(state, SPY_ROLE_REVEAL_MS);

    const firstAsker = state.currentQuestionerId!;
    const target = players.find((p) => p.id !== firstAsker)!;

    // A -> B sorar
    const askRes = game.handleAction(state, firstAsker, {
      type: 'ASK_QUESTION',
      targetPlayerId: target.id,
    });
    expect(askRes.ok).toBe(true);
    if (!askRes.ok) return;
    state = askRes.state;
    expect(state.currentQuestionerId).toBe(target.id);
    expect(state.currentAnswererId).toBe(target.id);

    // B hemen A'ya geri soramaz
    const pingPong = game.handleAction(state, target.id, {
      type: 'ASK_QUESTION',
      targetPlayerId: firstAsker,
    });
    expect(pingPong.ok).toBe(false);
    if (!pingPong.ok) {
      expect(pingPong.code).toBe(ERROR_CODES.INVALID_ACTION);
    }

    // Sıradaki Soran B geçici kopunca sıra bir sonrakine geçer, dönünce normal sıraya katılır
    state = game.onPlayerLeave!(state, target.id, false);
    expect(state.currentQuestionerId).not.toBe(target.id);
    expect(state.currentQuestionerId).not.toBeNull();

    const thirdAsker = state.currentQuestionerId!;
    // Çevrimdışı oyuncuya soru sorulamaz
    const askOffline = game.handleAction(state, thirdAsker, {
      type: 'ASK_QUESTION',
      targetPlayerId: target.id,
    });
    expect(askOffline.ok).toBe(false);

    // Geri dönünce tekrar soru sorulabilir olur
    state = game.onPlayerReturn!(state, target.id);
    const askReturned = game.handleAction(state, thirdAsker, {
      type: 'ASK_QUESTION',
      targetPlayerId: target.id,
    });
    expect(askReturned.ok).toBe(true);
  });

  it('ilk 30 saniye oylama başlatmayı engeller ve hak tur başına 1 kezdir', () => {
    const { game, advanceTime } = makeDeterministicGame();
    const players = makePlayers(4);
    let state = game.createInitialState(players, {
      roundCount: 2,
      questionDurationMinutes: 5,
      spyCount: 1,
      voteDurationSeconds: 30,
    });
    advanceTime(SPY_ROLE_REVEAL_MS);
    state = game.onTick!(state, SPY_ROLE_REVEAL_MS);

    const caller = players[0]!.id;
    const lockedVote = game.handleAction(state, caller, { type: 'START_VOTE' });
    expect(lockedVote.ok).toBe(false);

    advanceTime(SPY_VOTE_LOCK_MS);
    const openVote = game.handleAction(state, caller, { type: 'START_VOTE' });
    expect(openVote.ok).toBe(true);
    if (!openVote.ok) return;
    state = openVote.state;
    expect(state.phase).toBe('VOTING');
    expect(game.getPrivateState(state, caller)?.hasUsedVoteCall).toBe(true);

    // Oylamada beraberlik -> ajan +2 alır
    const spyId = state.spyIds[0]!;
    const p1 = players[0]!.id;
    const p2 = players[1]!.id;
    const p3 = players[2]!.id;
    const p4 = players[3]!.id;

    state = (
      game.handleAction(state, p1, { type: 'CAST_VOTE', targetPlayerId: p2 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, p2, { type: 'CAST_VOTE', targetPlayerId: p1 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, p3, { type: 'CAST_VOTE', targetPlayerId: p2 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    // Oy değiştirme kontrolü
    state = (
      game.handleAction(state, p3, { type: 'CAST_VOTE', targetPlayerId: p1 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, p4, { type: 'CAST_VOTE', targetPlayerId: p2 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('ROUND_RESULT');
    expect(state.roundResult?.winner).toBe('spies');
    expect(state.scores[spyId]).toBe(2);

    // 2. turda START_VOTE hakkı yenilenir
    const nextRes = game.handleAction(
      state,
      players[0]!.id,
      { type: 'NEXT_ROUND' },
      { hostPlayerId: players[0]!.id },
    );
    expect(nextRes.ok).toBe(true);
    if (!nextRes.ok) return;
    state = nextRes.state;
    expect(game.getPrivateState(state, caller)?.hasUsedVoteCall).toBe(false);
  });

  it('mekan tahmini doğru/yanlış, yakalanan ajanın son tahmini ve 2 ajan kuralını doğrular', () => {
    const { game, advanceTime } = makeDeterministicGame();
    const players = makePlayers(4);
    let state = game.createInitialState(players);
    advanceTime(SPY_ROLE_REVEAL_MS);
    state = game.onTick!(state, SPY_ROLE_REVEAL_MS);

    const spyId = state.spyIds[0]!;
    const correctGuess = game.handleAction(state, spyId, {
      type: 'SPY_GUESS_LOCATION',
      location: state.location,
    });
    expect(correctGuess.ok).toBe(true);
    if (correctGuess.ok) {
      expect(correctGuess.state.phase).toBe('ROUND_RESULT');
      expect(correctGuess.state.roundResult?.winner).toBe('spies');
      expect(correctGuess.state.scores[spyId]).toBe(3);
    }

    const wrongLocation = SPY_LOCATIONS.find((l) => l !== state.location)!;
    const wrongGuess = game.handleAction(state, spyId, {
      type: 'SPY_GUESS_LOCATION',
      location: wrongLocation,
    });
    expect(wrongGuess.ok).toBe(true);
    if (wrongGuess.ok) {
      expect(wrongGuess.state.roundResult?.winner).toBe('citizens');
      for (const p of players) {
        expect(wrongGuess.state.scores[p.id]).toBe(p.id === spyId ? 0 : 1);
      }
    }

    // 2 ajanlı oyunda tek ajan yakalanıp yanlış tahmin ederse diğer ajan oyunda kalır
    const players9 = makePlayers(9);
    let state9 = game.createInitialState(players9, {
      roundCount: 1,
      questionDurationMinutes: 5,
      spyCount: 2,
      voteDurationSeconds: 30,
    });
    advanceTime(SPY_ROLE_REVEAL_MS);
    state9 = game.onTick!(state9, SPY_ROLE_REVEAL_MS);
    advanceTime(SPY_VOTE_LOCK_MS);
    state9 = (
      game.handleAction(state9, players9[0]!.id, { type: 'START_VOTE' }) as {
        ok: true;
        state: typeof state9;
      }
    ).state;

    const firstSpy = state9.spyIds[0]!;
    const secondSpy = state9.spyIds[1]!;
    for (const p of players9) {
      const target = p.id === firstSpy ? secondSpy : firstSpy;
      state9 = (
        game.handleAction(state9, p.id, { type: 'CAST_VOTE', targetPlayerId: target }) as {
          ok: true;
          state: typeof state9;
        }
      ).state;
    }
    expect(state9.phase).toBe('GUESS');
    expect(state9.guessingSpyId).toBe(firstSpy);

    // Süre dolarsa ilk ajan elenir ama ikinci ajan hâlâ oyunda olduğu için QUESTIONING'e dönülür
    advanceTime(SPY_GUESS_DURATION_MS);
    state9 = game.onTick!(state9, SPY_GUESS_DURATION_MS);
    expect(state9.phase).toBe('QUESTIONING');
    expect(state9.caughtSpyIds).toContain(firstSpy);

    // İkinci ajan da yakalanıp yanlış tahmin ederse vatandaşlar kazanır
    const secondCaller = players9.find((p) => p.id !== firstSpy && p.id !== players9[0]!.id)!;
    state9 = (
      game.handleAction(state9, secondCaller.id, { type: 'START_VOTE' }) as {
        ok: true;
        state: typeof state9;
      }
    ).state;
    const remainingActive = players9.filter((p) => p.id !== firstSpy);
    const nonSpyFallback = remainingActive.find((p) => p.id !== secondSpy)!;
    for (const p of remainingActive) {
      const target = p.id === secondSpy ? nonSpyFallback.id : secondSpy;
      state9 = (
        game.handleAction(state9, p.id, { type: 'CAST_VOTE', targetPlayerId: target }) as {
          ok: true;
          state: typeof state9;
        }
      ).state;
    }
    expect(state9.phase).toBe('GUESS');
    const wrong2 = SPY_LOCATIONS.find((l) => l !== state9.location)!;
    state9 = (
      game.handleAction(state9, secondSpy, { type: 'SUBMIT_GUESS', location: wrong2 }) as {
        ok: true;
        state: typeof state9;
      }
    ).state;
    expect(state9.phase).toBe('ROUND_RESULT');
    expect(state9.roundResult?.winner).toBe('citizens');
  });

  it('ajan geçici kopunca tur sürer, kalıcı çıkınca tur iptal edilip vatandaşlar kazanır', () => {
    const { game, advanceTime } = makeDeterministicGame();
    const players = makePlayers(4);
    let state = game.createInitialState(players);
    advanceTime(SPY_ROLE_REVEAL_MS);
    state = game.onTick!(state, SPY_ROLE_REVEAL_MS);

    const spyId = state.spyIds[0]!;
    state = game.onPlayerLeave!(state, spyId, false);
    expect(state.phase).toBe('QUESTIONING');

    state = game.onPlayerReturn!(state, spyId);
    expect(state.phase).toBe('QUESTIONING');

    state = game.onPlayerLeave!(state, spyId, true);
    expect(state.phase).toBe('ROUND_RESULT');
    expect(state.roundResult?.winner).toBe('citizens');
  });

  it('RoomService üzerinden lobby:updateSettings, 9 kişi altı 2 ajan reddi ve <3 oyuncu lobiye dönüş çalışır', () => {
    const notices: Array<{ roomCode: string; message: string }> = [];
    const registry = new GameRegistry();
    registry.register(createSpyGame({ nextInt: (min) => min }));
    const defaultReg = createDefaultGameRegistry();
    registry.register(defaultReg.get(SECRET_COUNTER_GAME_ID)!);

    const service = new RoomService(registry, loadConfig({ gameTickMs: 1_000 }), {
      onRoomNotice: (roomCode, message) => notices.push({ roomCode, message }),
    });
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.joinRoom(p1.roomCode, 'Ayşe', 's3');

    service.selectGame('s1', SPY_GAME_ID);
    const settingsAfterSelect = service.getPublicRoomState(p1.roomCode)
      ?.gameSettings as SpyGameSettings;
    expect(settingsAfterSelect).toEqual(DEFAULT_SPY_GAME_SETTINGS);

    // Host olmayan ayar güncelleyemez
    try {
      service.updateGameSettings('s2', { roundCount: 2, questionDurationMinutes: 3, spyCount: 1 });
      expect.unreachable('Host olmayan güncelleyememeli');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.NOT_HOST);
    }

    // 9 oyuncunun altında spyCount: 2 ile başlatma reddedilmeli
    service.updateGameSettings('s1', { roundCount: 2, questionDurationMinutes: 3, spyCount: 2 });
    service.setReady('s2', true);
    service.setReady('s3', true);
    try {
      service.startGame('s1');
      expect.unreachable('9 kişi altında 2 ajan başlamamalı');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.VALIDATION_ERROR);
    }

    // Oyun değişince ayarlar varsayılana dönmeli
    service.selectGame('s1', SECRET_COUNTER_GAME_ID);
    expect(service.getPublicRoomState(p1.roomCode)?.gameSettings).toEqual(
      DEFAULT_SECRET_COUNTER_SETTINGS,
    );
    service.selectGame('s1', SPY_GAME_ID);
    expect(service.getPublicRoomState(p1.roomCode)?.gameSettings).toEqual(
      DEFAULT_SPY_GAME_SETTINGS,
    );

    // Başlat ve 1 oyuncu kalıcı ayrılınca (2 kişi kalır < 3) lobiye dön + bildirim gönder
    service.startGame('s1');
    expect(service.getPublicRoomState(p1.roomCode)?.phase).toBe('playing');

    service.leaveRoom('s3');
    expect(service.getPublicRoomState(p1.roomCode)?.phase).toBe('lobby');
    expect(notices).toHaveLength(1);
    expect(notices[0]?.message).toContain('3');
  });

  it('mekan bankası en az 48 mekan içerir ve özel oylama süresi uygulanır', () => {
    expect(SPY_LOCATIONS.length).toBeGreaterThanOrEqual(48);
    expect(new Set(SPY_LOCATIONS).size).toBe(SPY_LOCATIONS.length);

    const { game, advanceTime } = makeDeterministicGame();
    let state = game.createInitialState(makePlayers(4), {
      roundCount: 2,
      questionDurationMinutes: 3,
      spyCount: 1,
      voteDurationSeconds: 45,
    });

    advanceTime(SPY_ROLE_REVEAL_MS);
    state = game.onTick!(state, SPY_ROLE_REVEAL_MS);
    expect(state.phase).toBe('QUESTIONING');

    advanceTime(SPY_VOTE_LOCK_MS);
    state = game.onTick!(state, SPY_VOTE_LOCK_MS);
    state = (
      game.handleAction(state, 'p1', { type: 'START_VOTE' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('VOTING');
    expect(state.phaseEndsAt).toBe(state.clockMs + 45_000);
  });
});
