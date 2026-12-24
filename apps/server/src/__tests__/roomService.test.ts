import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  DEFAULT_MAX_PLAYERS,
  ERROR_CODES,
  PLAYER_COLOR_IDS,
  MAFIA_GAME_ID,
  SECRET_COUNTER_GAME_ID,
  nicknameSchema,
  type GameModule,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { AppError, RoomService } from '../rooms/roomService';
import { RoomStore } from '../rooms/roomStore';
import type { RoomServiceHooks } from '../rooms/types';

function createTestService(hooks: RoomServiceHooks = {}, registry = createDefaultGameRegistry()) {
  const config = loadConfig({
    reconnectGraceMs: 60_000,
    emptyRoomTtlMs: 300_000,
    gameTickMs: 1_000,
  });
  return new RoomService(registry, config, hooks);
}

describe('RoomService', () => {
  const servicesToDestroy: RoomService[] = [];

  afterEach(() => {
    vi.useRealTimers();
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
  });

  it('4 haneli benzersiz oda kodu üretir ve 10.000 oda dolunca anlamlı hata döner', () => {
    const store = new RoomStore();
    for (let i = 0; i < 10_000; i += 1) {
      const code = i.toString().padStart(4, '0');
      store.set({
        code,
        phase: 'lobby',
        hostPlayerId: 'h',
        maxPlayers: DEFAULT_MAX_PLAYERS,
        selectedGameId: SECRET_COUNTER_GAME_ID,
        lastPlayedGameId: null,
        gameSettings: null,
        profanityFilterEnabled: true,
        players: new Map(),
        kickedPlayerIds: new Set(),
        kickedSocketIds: new Set(),
        kickedNormalizedNicknames: new Set(),
        gameState: null,
        lastEmittedSnapshotKey: null,
        tournament: null,
        createdAt: 0,
        emptyRoomTimer: null,
        gameTickTimer: null,
        botTimer: null,
        botMemory: new Map(),
        lastTickAt: null,
      });
    }

    const service = new RoomService(createDefaultGameRegistry(), loadConfig(), {}, store);
    servicesToDestroy.push(service);

    expect(() => service.createRoom('Ali', 's1')).toThrowError(AppError);
    try {
      service.createRoom('Ali', 's1');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe(ERROR_CODES.ROOM_CAPACITY_EXHAUSTED);
    }

    const freshService = createTestService();
    servicesToDestroy.push(freshService);
    const created = freshService.createRoom('Ali', 's1');
    expect(created.roomCode).toMatch(/^\d{4}$/);
    expect(created.room.players).toHaveLength(1);
    expect(created.room.players[0]?.isHost).toBe(true);
  });

  it('takma ad benzersizliğini Türkçe harflere göre korur ve oda limitini uygular', () => {
    const service = createTestService();
    servicesToDestroy.push(service);

    const host = service.createRoom('İrem', 's1');
    expect(() => service.joinRoom(host.roomCode, 'irem', 's2')).toThrowError(AppError);
    try {
      service.joinRoom(host.roomCode, 'irem', 's2');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.NICKNAME_TAKEN);
    }

    for (let i = 2; i <= DEFAULT_MAX_PLAYERS; i += 1) {
      service.joinRoom(host.roomCode, `Oyuncu${i}`, `s${i}`);
    }

    expect(service.getPublicRoomState(host.roomCode)?.players).toHaveLength(DEFAULT_MAX_PLAYERS);
    try {
      service.joinRoom(host.roomCode, 'Fazla', 's99');
      expect.unreachable('Oda dolu hatası bekleniyordu');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.ROOM_FULL);
    }
  });

  it('host odadan ayrılınca hostluk anında sıradaki oyuncuya devredilir', () => {
    const service = createTestService();
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.joinRoom(p1.roomCode, 'Ayşe', 's3');

    service.leaveRoom('s1');
    const state = service.getPublicRoomState(p1.roomCode);
    expect(state?.hostPlayerId).toBe(p2.playerId);
    expect(state?.players.find((p) => p.id === p2.playerId)?.isHost).toBe(true);
  });

  it('host bağlantısı koptuğunda 60 sn içinde dönerse host kalır, dönmezse host devredilir', () => {
    vi.useFakeTimers();
    const service = createTestService();
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');

    service.handleDisconnect('s1');
    let state = service.getPublicRoomState(p1.roomCode);
    expect(state?.hostPlayerId).toBe(p1.playerId);
    expect(state?.players.find((p) => p.id === p1.playerId)?.isConnected).toBe(false);

    // 30 sn sonra geri bağlanırsa hostluğunu korur
    vi.advanceTimersByTime(30_000);
    service.reconnectPlayer(p1.roomCode, p1.playerId, p1.sessionToken, 's1-new');
    state = service.getPublicRoomState(p1.roomCode);
    expect(state?.hostPlayerId).toBe(p1.playerId);
    expect(state?.players.find((p) => p.id === p1.playerId)?.isConnected).toBe(true);

    // Tekrar kopup 60 sn dönmezse düşer ve hostluk Veli'ye geçer
    service.handleDisconnect('s1-new');
    vi.advanceTimersByTime(60_000);
    state = service.getPublicRoomState(p1.roomCode);
    expect(state?.players).toHaveLength(1);
    expect(state?.hostPlayerId).toBe(p2.playerId);
  });

  it('geçersiz sessionToken ile reconnect reddedilir ve atılan oyuncu geri dönemez', () => {
    const kickedCalls: Array<{ socketId: string; reason: string }> = [];
    const service = createTestService({
      onPlayerKicked: (socketId, reason) => kickedCalls.push({ socketId, reason }),
    });
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');

    try {
      service.reconnectPlayer(p1.roomCode, p2.playerId, 'yanlis-token', 's2-new');
      expect.unreachable('Geçersiz oturum hatası bekleniyordu');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.INVALID_SESSION);
    }

    service.kickPlayer('s1', p2.playerId);
    expect(kickedCalls).toHaveLength(1);
    expect(kickedCalls[0]?.socketId).toBe('s2');

    try {
      service.reconnectPlayer(p1.roomCode, p2.playerId, p2.sessionToken, 's2-new');
      expect.unreachable('Atılan oyuncu dönememeli');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.KICKED_FROM_ROOM);
    }
  });

  it('boş kalan oda 5 dakika TTL sonrasında silinir', () => {
    vi.useFakeTimers();
    const deletedRooms: string[] = [];
    const service = createTestService({
      onRoomDeleted: (code) => deletedRooms.push(code),
    });
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    service.leaveRoom('s1');
    expect(service.getRoomCount()).toBe(1);

    vi.advanceTimersByTime(299_999);
    expect(service.getRoomCount()).toBe(1);

    vi.advanceTimersByTime(1);
    expect(service.getRoomCount()).toBe(0);
    expect(deletedRooms).toEqual([p1.roomCode]);
  });

  it('host dışı yetki kontrolleri ve oyun başlatma ön koşullarını denetler', () => {
    const service = createTestService();
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    expect(() => service.startGame('s1')).toThrowError(AppError);

    service.joinRoom(p1.roomCode, 'Veli', 's2');
    try {
      service.startGame('s2');
      expect.unreachable('Host olmayan oyuncu başlatamamalı');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.NOT_HOST);
    }

    try {
      service.startGame('s1');
      expect.unreachable('Hazır olmayan oyuncular varken başlamamalı');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.PLAYERS_NOT_READY);
    }

    service.setReady('s2', true);
    service.startGame('s1');
    expect(service.getPublicRoomState(p1.roomCode)?.phase).toBe('playing');
  });

  it('opsiyonel GameModule kancalarını (settingsSchema, onTick, onPlayerLeave, onPlayerReturn) doğru çalıştırır', () => {
    vi.useFakeTimers();

    const tickCalls: number[] = [];
    const leaveCalls: string[] = [];
    const returnCalls: string[] = [];

    interface TimedState {
      roundLimit: number;
      elapsedMs: number;
      ticks: number;
      awayPlayers: string[];
      finished: boolean;
    }

    const timedGame: GameModule<
      TimedState,
      TimedState,
      null,
      { type: 'FINISH' },
      { roundLimit: number }
    > = {
      id: 'timed-test',
      name: 'Zamanlı Test',
      description: 'Opsiyonel kancaları test eder',
      minPlayers: 2,
      maxPlayers: 8,
      actionSchema: z.object({ type: z.literal('FINISH') }),
      settingsSchema: z.object({
        roundLimit: z.number().int().min(1).max(10).default(3),
      }),
      createInitialState(_players, settings) {
        return {
          roundLimit: settings?.roundLimit ?? 3,
          elapsedMs: 0,
          ticks: 0,
          awayPlayers: [],
          finished: false,
        };
      },
      handleAction(state) {
        return { ok: true, state: { ...state, finished: true } };
      },
      getPublicState(state) {
        return state;
      },
      getPrivateState() {
        return null;
      },
      isFinished(state) {
        return state.finished;
      },
      getFinalStandings() {
        return [];
      },
      onTick(state, dtMs) {
        tickCalls.push(dtMs);
        return {
          ...state,
          elapsedMs: state.elapsedMs + dtMs,
          ticks: state.ticks + 1,
        };
      },
      onPlayerLeave(state, playerId) {
        leaveCalls.push(playerId);
        return {
          ...state,
          awayPlayers: [...state.awayPlayers, playerId],
        };
      },
      onPlayerReturn(state, playerId) {
        returnCalls.push(playerId);
        return {
          ...state,
          awayPlayers: state.awayPlayers.filter((id) => id !== playerId),
        };
      },
    };

    const registry = createDefaultGameRegistry();
    registry.register(timedGame);

    const service = createTestService({}, registry);
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.selectGame(p1.roomCode === '' ? '' : 's1', 'timed-test');
    service.setReady('s2', true);

    // Geçersiz ayar reddedilmeli
    try {
      service.startGame('s1', { roundLimit: 99 });
      expect.unreachable('Geçersiz settings reddedilmeli');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.VALIDATION_ERROR);
    }

    // Lobby fazındayken tick çalışmamalı
    vi.advanceTimersByTime(3_000);
    expect(tickCalls).toHaveLength(0);

    // Geçerli ayarla başlat
    service.startGame('s1', { roundLimit: 5 });
    const room = service.getRoom(p1.roomCode);
    expect((room?.gameState as TimedState).roundLimit).toBe(5);

    vi.advanceTimersByTime(2_500);
    expect(tickCalls).toHaveLength(2);
    expect((room?.gameState as TimedState).ticks).toBe(2);

    // Oyuncu kopunca onPlayerLeave, dönünce onPlayerReturn çağrılmalı
    service.handleDisconnect('s2');
    expect(leaveCalls).toEqual([p2.playerId]);
    service.reconnectPlayer(p1.roomCode, p2.playerId, p2.sessionToken, 's2-new');
    expect(returnCalls).toEqual([p2.playerId]);

    // Lobiye dönünce tick durmalı
    service.returnToLobby('s1');
    const ticksBeforeLobbyWait = tickCalls.length;
    vi.advanceTimersByTime(3_000);
    expect(tickCalls.length).toBe(ticksBeforeLobbyWait);
  });

  it('oyuncu rengi varsayılan olarak farklı atanır, değiştirilebilir ve reconnect sonrasında korunur', () => {
    const service = createTestService();
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');

    expect(PLAYER_COLOR_IDS).toContain(p1.room.players[0]?.color);
    const p2Color = p2.room.players.find((p) => p.id === p2.playerId)?.color;
    expect(p2Color).toBeDefined();
    expect(p2Color).not.toBe(p1.room.players[0]?.color);

    service.setPlayerColor('s2', 'fuchsia');
    const updatedState = service.getPublicRoomState(p1.roomCode);
    expect(updatedState?.players.find((p) => p.id === p2.playerId)?.color).toBe('fuchsia');

    // Kopup geri bağlanınca seçili rengi korumalı
    service.handleDisconnect('s2');
    const reconnected = service.reconnectPlayer(
      p1.roomCode,
      p2.playerId,
      p2.sessionToken,
      's2-reconn',
    );
    expect(reconnected.room.players.find((p) => p.id === p2.playerId)?.color).toBe('fuchsia');

    // Oyun başladıktan sonra renk değiştirilememeli
    service.setReady('s2-reconn', true);
    service.startGame('s1');
    try {
      service.setPlayerColor('s2-reconn', 'lime');
      expect.unreachable('Oyun başladıktan sonra renk değiştirilememeli');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.GAME_ALREADY_STARTED);
    }
  });

  it('hostluğu bağlı başka bir oyuncuya devredebilir ve kuralları uygular', () => {
    const notices: Array<{ roomCode: string; message: string }> = [];
    const service = createTestService({
      onRoomNotice: (roomCode, message) => notices.push({ roomCode, message }),
    });
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');
    const p3 = service.joinRoom(p1.roomCode, 'Ayşe', 's3');

    // Host olmayan devredemez
    try {
      service.transferHost('s2', p3.playerId);
      expect.unreachable('Host olmayan devredememeli');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.NOT_HOST);
    }

    // Host kendine devredemez
    try {
      service.transferHost('s1', p1.playerId);
      expect.unreachable('Host kendine devredememeli');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.INVALID_ACTION);
    }

    // Çevrimdışı oyuncuya devredilemez
    service.handleDisconnect('s3');
    try {
      service.transferHost('s1', p3.playerId);
      expect.unreachable('Çevrimdışı oyuncuya devredilememeli');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.INVALID_ACTION);
    }

    // Başarılı devir
    service.setReady('s2', true);
    service.transferHost('s1', p2.playerId);
    const afterTransfer = service.getPublicRoomState(p1.roomCode);
    expect(afterTransfer?.hostPlayerId).toBe(p2.playerId);
    expect(afterTransfer?.players.find((p) => p.id === p2.playerId)?.isHost).toBe(true);
    expect(afterTransfer?.players.find((p) => p.id === p1.playerId)?.isHost).toBe(false);
    expect(afterTransfer?.players.find((p) => p.id === p1.playerId)?.isReady).toBe(false);
    expect(notices.some((n) => n.message.includes('Veli'))).toBe(true);

    // Oyun sırasında devredilemez
    service.reconnectPlayer(p1.roomCode, p3.playerId, p3.sessionToken, 's3-new');
    service.setReady('s1', true);
    service.setReady('s3-new', true);
    service.startGame('s2');
    try {
      service.transferHost('s2', p1.playerId);
      expect.unreachable('Oyun sırasında host devredilememeli');
    } catch (error) {
      expect((error as AppError).code).toBe(ERROR_CODES.GAME_ALREADY_STARTED);
    }
  });

  it('20 parti oyununun ayarları RoomService üzerinden güncellenip başlatılabilir', () => {
    const registry = createDefaultGameRegistry();
    expect(registry.listSummaries()).toHaveLength(40);
    const service = new RoomService(registry, loadConfig());
    const p1 = service.createRoom('Ali', 's1');
    service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);

    const cases: Array<{ gameId: string; settings: Record<string, unknown> }> = [
      { gameId: 'secret-counter', settings: { targetCounter: 30 } },
      { gameId: 'kingdom-war', settings: { prepDurationSeconds: 180 } },
      { gameId: 'where-is', settings: { roundCount: 5, pinDurationSeconds: 20 } },
      { gameId: 'eyeball', settings: { roundCount: 8, roundDurationSeconds: 35 } },
      {
        gameId: 'who-am-i',
        settings: {
          category: 'Ünlü & Tarihi',
          turnDurationSeconds: 45,
          maxWrongGuesses: 5,
        },
      },
      { gameId: 'sort', settings: { roundCount: 3, sortDurationSeconds: 45 } },
      {
        gameId: 'emoji-guess',
        settings: { category: 'Yemek & Tatlı', roundCount: 6, guessDurationSeconds: 30 },
      },
      {
        gameId: 'spoonerism',
        settings: { difficulty: 'hard', roundCount: 6, solveDurationSeconds: 25 },
      },
      { gameId: 'bomb', settings: { initialLives: 5, fuseSpeed: 'fast' } },
      { gameId: 'water-fight', settings: { maxWet: 5, planDurationSeconds: 30 } },
      {
        gameId: 'higher-lower',
        settings: { categoryId: 'ulke-nufusu', lives: 2, turnDurationSeconds: 15, maxRounds: 15 },
      },
      { gameId: 'sky-drop', settings: { layerCount: 4, tileDecayMs: 500, roundCount: 5 } },
      { gameId: 'one-card', settings: { totalHands: 5, turnDurationSeconds: 20 } },
    ];

    for (const c of cases) {
      service.selectGame('s1', c.gameId);
      service.updateGameSettings('s1', c.settings);
      const room = service.getPublicRoomState(p1.roomCode);
      expect(room?.gameSettings).toMatchObject(c.settings);
    }

    // Son seçili oyun başlatılabilir ve lobiye dönülebilir
    service.startGame('s1');
    const started = service.getPublicRoomState(p1.roomCode);
    expect(started?.phase).toBe('playing');
    expect(started?.selectedGameId).toBe('one-card');

    service.destroy();
  });

  it('oyun içi hata odayı çökertmez lobiye döndürür, reconnect onRoomCreated çağırmaz ve bot/küfür filtresi çalışır', () => {
    const notices: string[] = [];
    let createdHooks = 0;

    const crashingGame: GameModule<{ step: number }, { step: number }, null, { type: 'BOOM' }> = {
      id: 'crashing-test',
      name: 'Hatalı Test',
      description: 'Hata izolasyonunu test eder',
      minPlayers: 2,
      maxPlayers: 8,
      actionSchema: z.object({ type: z.literal('BOOM') }),
      createInitialState: () => ({ step: 0 }),
      handleAction: () => {
        throw new Error('Beklenmeyen oyun içi çökme');
      },
      getPublicState: (s) => s,
      getPrivateState: () => null,
      isFinished: () => false,
      getFinalStandings: () => [],
    };

    const registry = createDefaultGameRegistry();
    registry.register(crashingGame);

    const devService = new RoomService(registry, loadConfig({ isProduction: false }), {
      onRoomCreated: () => {
        createdHooks += 1;
      },
      onRoomNotice: (_code, msg) => notices.push(msg),
    });
    servicesToDestroy.push(devService);

    // Görünmez karakterli takma ad reddedilir
    expect(nicknameSchema.safeParse('Ali\u200BVeli').success).toBe(false);

    // Küfür filtresi varsayılan açıkken küfürlü takma ad reddedilir
    expect(() => devService.createRoom('salak değil amk', 's1')).toThrowError(AppError);

    const p1 = devService.createRoom('Ali', 's1');
    expect(createdHooks).toBe(1);

    const p2 = devService.joinRoom(p1.roomCode, 'Veli', 's2');
    // Normal kopma ve reconnect onRoomCreated hook'unu yeniden tetiklememeli
    devService.handleDisconnect('s2');
    devService.reconnectPlayer(p1.roomCode, p2.playerId, p2.sessionToken, 's2-new');
    expect(createdHooks).toBe(1);

    // Hatalı oyun hamlesi sunucuyu düşürmez, odayı lobiye döndürür
    devService.selectGame('s1', 'crashing-test');
    devService.setReady('s2-new', true);
    devService.startGame('s1');
    devService.handleGameAction('s1', { type: 'BOOM' });
    expect(devService.getPublicRoomState(p1.roomCode)?.phase).toBe('lobby');
    expect(notices.some((n) => n.includes('lobiye dönüldü'))).toBe(true);

    // Küfür filtresi host tarafından kapatılıp açılabilir
    devService.setProfanityFilter('s1', false);
    expect(devService.getPublicRoomState(p1.roomCode)?.profanityFilterEnabled).toBe(false);

    // Geliştirme ortamında test botları eklenip 5+ oyunculu Mafya başlatılabilir
    devService.selectGame('s1', MAFIA_GAME_ID);
    devService.addDevBot('s1');
    devService.addDevBot('s1');
    devService.addDevBot('s1');
    expect(devService.getPublicRoomState(p1.roomCode)?.players).toHaveLength(5);
    devService.setReady('s2-new', true);
    devService.startGame('s1');
    expect(devService.getPublicRoomState(p1.roomCode)?.phase).toBe('playing');

    // Üretim ortamında da host bot ekleyebilir; host olmayan reddedilir ve insan çıkınca botlar temizlenir
    const prodService = new RoomService(
      registry,
      loadConfig({
        nodeEnv: 'production',
        isProduction: true,
        allowedOrigins: ['https://partikutusu.vercel.app'],
      }),
    );
    servicesToDestroy.push(prodService);
    const prodRoom = prodService.createRoom('Zeynep', 'p1');
    prodService.joinRoom(prodRoom.roomCode, 'Kemal', 'p2');
    expect(() => prodService.addDevBot('p2')).toThrowError(AppError);
    prodService.addDevBot('p1', 2);
    expect(prodService.getPublicRoomState(prodRoom.roomCode)?.players).toHaveLength(4);
    prodService.removeDevBots('p1');
    expect(prodService.getPublicRoomState(prodRoom.roomCode)?.players).toHaveLength(2);
  });
});
