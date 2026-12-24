import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  CLIENT_EVENTS,
  DEFAULT_PLAYER_AVATAR,
  ERROR_CODES,
  PLAYER_AVATARS,
  PLAYER_COLORS,
  ROOM_REACTION_EMOJIS,
  SERVER_EVENTS,
  buildTwoPlayerMatchSchedule,
  calculateTournamentRoundPoints,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type GameFinalStanding,
  type GameModule,
  type GamePlayerInfo,
  type LobbyRandomPickPayload,
  type ReconnectRoomAckData,
  type RoomNoticePayload,
  type RoomReactionPayload,
} from '@parti/shared';
import { z } from 'zod';
import { loadConfig } from '../config';
import { createDefaultGameRegistry, GameRegistry } from '../games/registry';
import { secretCounterGame } from '../games/secretCounter';
import { RoomService } from '../rooms/roomService';
import { createAppServer, type AppServer } from '../server';
import { ReactionRateLimiter } from '../socket/reactionRateLimiter';

function connectClient(url: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(url, {
      transports: ['websocket'],
      autoConnect: true,
      reconnection: false,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<AckResponse<T>> {
  return new Promise((resolve) => {
    if (payload === undefined) {
      socket.emit(event, (res: AckResponse<T>) => resolve(res));
      return;
    }
    socket.emit(event, payload, (res: AckResponse<T>) => resolve(res));
  });
}

function waitForEvent<T>(
  socket: Socket,
  event: string,
  predicate: (payload: T) => boolean = () => true,
  timeoutMs = 4_000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error(`Olay zaman aşımına uğradı: ${event}`));
    }, timeoutMs);

    const listener = (payload: T) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, listener);
        resolve(payload);
      }
    };

    socket.on(event, listener);
  });
}

interface FakeDuelState {
  players: GamePlayerInfo[];
  winnerId: string | null;
  isDraw: boolean;
  finished: boolean;
}

const fakeDuelActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('WIN') }),
  z.object({ type: z.literal('DRAW') }),
]);

type FakeDuelAction = z.infer<typeof fakeDuelActionSchema>;

function createFakeTwoPlayerDuelModule(): GameModule<
  FakeDuelState,
  { finished: boolean; playerIds: string[] },
  { isMine: boolean },
  FakeDuelAction
> {
  return {
    id: 'fake-duel',
    name: 'Sahte Düello',
    description: 'İki kişilik sahte test oyunu',
    minPlayers: 2,
    maxPlayers: 2,
    minPlayersToContinue: 2,
    matchFormat: 'two-player-match',
    actionSchema: fakeDuelActionSchema,
    createInitialState(players: readonly GamePlayerInfo[]): FakeDuelState {
      return {
        players: players.map((p) => ({ ...p })),
        winnerId: null,
        isDraw: false,
        finished: false,
      };
    },
    handleAction(state: FakeDuelState, playerId: string, action: FakeDuelAction) {
      if (state.finished) {
        return { ok: true as const, state };
      }
      if (!state.players.some((p) => p.id === playerId)) {
        return {
          ok: false as const,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Bu maçta değilsin.',
        };
      }
      if (action.type === 'WIN') {
        return {
          ok: true as const,
          state: { ...state, winnerId: playerId, isDraw: false, finished: true },
        };
      }
      if (action.type === 'DRAW') {
        return {
          ok: true as const,
          state: { ...state, winnerId: null, isDraw: true, finished: true },
        };
      }
      return { ok: true as const, state };
    },
    onPlayerLeave(state: FakeDuelState, playerId: string, permanent?: boolean): FakeDuelState {
      if (!permanent || state.finished) {
        return state;
      }
      const remaining = state.players.find((p) => p.id !== playerId);
      return {
        ...state,
        winnerId: remaining?.id ?? null,
        isDraw: false,
        finished: true,
      };
    },
    getPublicState(state: FakeDuelState) {
      return {
        finished: state.finished,
        playerIds: state.players.map((p) => p.id),
      };
    },
    getPrivateState() {
      return { isMine: true };
    },
    isFinished(state: FakeDuelState): boolean {
      return state.finished;
    },
    getFinalStandings(state: FakeDuelState): GameFinalStanding[] {
      if (state.isDraw || !state.winnerId) {
        return state.players.map((p) => ({ playerId: p.id, rank: 1 }));
      }
      return state.players.map((p) => ({
        playerId: p.id,
        rank: p.id === state.winnerId ? 1 : 2,
      }));
    },
  };
}

describe('Sosyal Özellikler & Turnuva — Birim Testleri', () => {
  it('ReactionRateLimiter: 300ms minimum aralık ve 10 saniyede en fazla 8 tepki kuralını uygular', () => {
    let now = 10_000;
    const limiter = new ReactionRateLimiter({
      minIntervalMs: 300,
      windowMs: 10_000,
      maxPerWindow: 8,
    });

    // İlk tepki kabul
    expect(limiter.consume('p1', now)).toBe(true);
    // 299ms sonra reddedilmeli
    now += 299;
    expect(limiter.consume('p1', now)).toBe(false);
    // 300ms olunca kabul
    now += 1;
    expect(limiter.consume('p1', now)).toBe(true);

    // 6 tepki daha (toplam 8)
    for (let i = 0; i < 6; i += 1) {
      now += 350;
      expect(limiter.consume('p1', now)).toBe(true);
    }

    // 9. tepki 10 saniye penceresi dolmadan reddedilmeli
    now += 500;
    expect(limiter.consume('p1', now)).toBe(false);

    // İlk tepki pencereden çıkınca (10_000 + 10_001) tekrar izin verilmeli
    now = 20_001;
    expect(limiter.consume('p1', now)).toBe(true);
  });

  it('calculateTournamentRoundPoints: N - sıra + 1 ve eşitliklerde ortalama (.5 dahil) puan hesaplar', () => {
    // 4 oyuncu, net sıralama: 1 -> 4, 2 -> 3, 3 -> 2, 4 -> 1
    const exact = calculateTournamentRoundPoints(
      [
        { playerId: 'a', rank: 1 },
        { playerId: 'b', rank: 2 },
        { playerId: 'c', rank: 3 },
        { playerId: 'd', rank: 4 },
      ],
      4,
    );
    expect(Object.fromEntries(exact)).toEqual({ a: 4, b: 3, c: 2, d: 1 });

    // 4 oyuncu, 1. sıra iki kişi paylaşıyor -> (4 + 3) / 2 = 3.5; 3. sıra -> 2; 4. sıra -> 1
    const tieTop = calculateTournamentRoundPoints(
      [
        { playerId: 'a', rank: 1 },
        { playerId: 'b', rank: 1 },
        { playerId: 'c', rank: 3 },
        { playerId: 'd', rank: 4 },
      ],
      4,
    );
    expect(Object.fromEntries(tieTop)).toEqual({ a: 3.5, b: 3.5, c: 2, d: 1 });

    // 3 oyuncu herkes berabere -> (3 + 2 + 1) / 3 = 2
    const allTie = calculateTournamentRoundPoints(
      [
        { playerId: 'a', rank: 1 },
        { playerId: 'b', rank: 1 },
        { playerId: 'c', rank: 1 },
      ],
      3,
    );
    expect(Object.fromEntries(allTie)).toEqual({ a: 2, b: 2, c: 2 });
  });

  it('RoomService: turnuva eşitlik bozma (galibiyet -> son oyun sırası), BETWEEN_GAMES otomatik ilerleme ve lastPlayedGameId hariç tutma', async () => {
    const registry = createDefaultGameRegistry();
    const service = new RoomService(
      registry,
      loadConfig({
        reconnectGraceMs: 5_000,
        emptyRoomTtlMs: 30_000,
      }),
    );

    const c = service.createRoom('Host', 's1');
    const j2 = service.joinRoom(c.roomCode, 'Konuk', 's2');
    service.setReady('s1', true);
    service.setReady('s2', true);

    // 1. Oyun oynanır -> lastPlayedGameId set edilir
    service.selectGame('s1', 'secret-counter');
    service.startGame('s1');
    service.handleGameAction('s1', { type: 'END_GAME' });
    service.returnToLobby('s1');

    // Rastgele oyun seçimi son oynanan oyunu (secret-counter) hariç tutmalı
    for (let i = 0; i < 8; i += 1) {
      const pick = service.pickRandomGame('s1', { duration: 'any', tag: 'any' });
      expect(pick.pickedGameId).not.toBe('secret-counter');
    }

    // 2. Kısa süreli otomatik ilerleyen turnuva (intro: 40ms, between: 40ms)
    service.setReady('s1', true);
    service.setReady('s2', true);
    service.startTournament('s1', ['secret-counter', 'secret-counter', 'secret-counter'], {
      introDurationMs: 40,
      betweenDurationMs: 40,
    });
    expect(service.getPublicRoomState(c.roomCode)!.tournament?.phase).toBe('INTRO');

    // Intro otomatik olarak 1. oyuna geçmeli
    await new Promise((r) => setTimeout(r, 90));
    expect(service.getPublicRoomState(c.roomCode)!.tournament?.phase).toBe('PLAYING_GAME');

    // 1. oyunu bitir -> BETWEEN_GAMES -> 40ms sonra otomatik 2. oyuna geçmeli
    service.handleGameAction('s1', { type: 'END_GAME' });
    expect(service.getPublicRoomState(c.roomCode)!.tournament?.phase).toBe('BETWEEN_GAMES');

    await new Promise((r) => setTimeout(r, 90));
    const pub = service.getPublicRoomState(c.roomCode)!;
    expect(pub.tournament?.phase).toBe('PLAYING_GAME');
    expect(pub.tournament?.currentGameIndex).toBe(1);
    expect(j2.playerId).toBeTruthy();

    service.destroy();
  });

  it('buildTwoPlayerMatchSchedule: 2, 3 ve 4 oyuncu için doğru eşleşme listesini üretir', () => {
    expect(buildTwoPlayerMatchSchedule(['A', 'B'])).toEqual([['A', 'B']]);
    expect(buildTwoPlayerMatchSchedule(['A', 'B', 'C'])).toEqual([
      ['A', 'B'],
      ['A', 'C'],
      ['B', 'C'],
    ]);
    expect(buildTwoPlayerMatchSchedule(['A', 'B', 'C', 'D'])).toEqual([
      ['A', 'B'],
      ['C', 'D'],
      ['A', 'C'],
      ['B', 'D'],
    ]);
  });

  it('Kayıtlı 39 oyunun tamamı 2, 3, 4 (ve mafya için 5) oyuncuyla geçerli getFinalStandings döndürür', () => {
    const registry = createDefaultGameRegistry();
    const summaries = registry.listSummaries();
    expect(summaries.length).toBe(40);

    for (const summary of summaries) {
      const mod = registry.get(summary.id);
      expect(mod).toBeDefined();
      if (!mod) continue;

      const candidateCounts = [2, 3, 4, 5].filter(
        (n) => n >= mod.minPlayers && n <= mod.maxPlayers,
      );
      expect(candidateCounts.length).toBeGreaterThan(0);

      for (const count of candidateCounts) {
        const players: GamePlayerInfo[] = Array.from({ length: count }, (_, idx) => ({
          id: `p${idx + 1}`,
          nickname: `Oyuncu${idx + 1}`,
        }));

        const initialState = mod.createInitialState(players);
        const standings = mod.getFinalStandings(initialState);

        expect(standings.length).toBe(count);
        const ids = new Set(standings.map((s) => s.playerId));
        expect(ids.size).toBe(count);
        for (const p of players) {
          expect(ids.has(p.id)).toBe(true);
        }

        const ranks = standings.map((s) => s.rank).sort((a, b) => a - b);
        expect(ranks[0]).toBe(1);
        for (const r of ranks) {
          expect(Number.isInteger(r)).toBe(true);
          expect(r).toBeGreaterThanOrEqual(1);
          expect(r).toBeLessThanOrEqual(count);
        }
      }
    }
  });

  it('RoomService: sahte 2 kişilik (two-player-match) oyunla 2, 3 ve 4 oyunculu turnuva akışı, seyirci engeli ve ayrılma hükmen galibiyeti', () => {
    const duelModule = createFakeTwoPlayerDuelModule();

    for (const playerCount of [2, 3, 4] as const) {
      const registry = new GameRegistry();
      registry.register(duelModule);
      registry.register(secretCounterGame);

      const service = new RoomService(
        registry,
        loadConfig({
          reconnectGraceMs: 5_000,
          emptyRoomTtlMs: 30_000,
        }),
      );

      const created = service.createRoom('Oyuncu1', 's1');
      const roomCode = created.roomCode;
      const socketByPlayerId = new Map<string, string>([[created.playerId, 's1']]);
      const playerIds = [created.playerId];
      for (let i = 2; i <= playerCount; i += 1) {
        const sid = `s${i}`;
        const joined = service.joinRoom(roomCode, `Oyuncu${i}`, sid);
        playerIds.push(joined.playerId);
        socketByPlayerId.set(joined.playerId, sid);
        service.setReady(sid, true);
      }
      service.setReady('s1', true);

      // 3 oyunluk turnuva (2x fake-duel + 1x secret-counter)
      service.startTournament('s1', ['fake-duel', 'fake-duel', 'secret-counter']);
      let pub = service.getPublicRoomState(roomCode)!;
      expect(pub.tournament?.phase).toBe('INTRO');

      // INTRO -> 1. oyun (fake-duel)
      service.continueTournament('s1');
      pub = service.getPublicRoomState(roomCode)!;
      expect(pub.tournament?.phase).toBe('PLAYING_GAME');

      const expectedMatches = playerCount === 2 ? 1 : playerCount === 3 ? 3 : 4;
      expect(pub.tournament?.activeSubMatch?.totalMatches).toBe(expectedMatches);

      // Tüm alt maçları oynat: ilk maç beraberlik, sonraki maçlar 1. oyuncuya galibiyet
      for (let m = 0; m < expectedMatches; m += 1) {
        pub = service.getPublicRoomState(roomCode)!;
        const activePair = pub.tournament?.activeSubMatch?.playerIds;
        expect(activePair).toBeDefined();
        if (!activePair) break;

        // 3 ve 4 kişide maçta olmayan oyuncu seyirci olmalı ve aksiyon gönderememeli
        if (playerCount > 2) {
          const spectatorId = playerIds.find((id) => !activePair.includes(id))!;
          const spectatorSocket = socketByPlayerId.get(spectatorId)!;
          expect(() => service.handleGameAction(spectatorSocket, { type: 'WIN' })).toThrowError(
            /izleyici/i,
          );
        }

        const p0Socket = socketByPlayerId.get(activePair[0])!;
        if (m === 0) {
          service.handleGameAction(p0Socket, { type: 'DRAW' });
        } else {
          service.handleGameAction(p0Socket, { type: 'WIN' });
        }
      }

      // 1. oyun bitince BETWEEN_GAMES fazına geçilmiş olmalı
      pub = service.getPublicRoomState(roomCode)!;
      expect(pub.tournament?.phase).toBe('BETWEEN_GAMES');
      expect(pub.tournament?.games.filter((g) => g.status === 'completed').length).toBe(1);

      // 2. oyunda (fake-duel) bir alt maç oyuncusu kalıcı ayrılırsa hükmen galibiyet çalışsın (4 kişide test)
      if (playerCount === 4) {
        service.continueTournament('s1');
        const subBefore = service.getPublicRoomState(roomCode)!.tournament?.activeSubMatch;
        expect(subBefore).toBeDefined();
        if (subBefore) {
          const leavingSocket = socketByPlayerId.get(subBefore.playerIds[1])!;
          service.leaveRoom(leavingSocket);
          const afterLeave = service.getPublicRoomState(roomCode)!;
          // İlk alt maç anında bitip bir sonraki alt maça geçmiş olmalı
          expect(afterLeave.tournament?.activeSubMatch?.index).toBe(1);
        }
      }

      service.destroy();
    }
  });
});

describe('Sosyal Özellikler & Turnuva — Socket.io Entegrasyon Testleri', () => {
  let app: AppServer | null = null;
  const sockets: Socket[] = [];

  afterEach(async () => {
    while (sockets.length > 0) {
      const s = sockets.pop();
      if (s?.connected) {
        s.disconnect();
      }
    }
    if (app) {
      await app.close();
      app = null;
    }
  });

  it('Avatar/renk seçimi, renk benzersizliği, bot ayrımı, tepkiler ve rastgele oyun seçimi eksiksiz çalışır', async () => {
    app = createAppServer({
      port: 0,
      reconnectGraceMs: 5_000,
      emptyRoomTtlMs: 30_000,
    });
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const host = await connectClient(url);
    const guest1 = await connectClient(url);
    const guest2 = await connectClient(url);
    sockets.push(host, guest1, guest2);

    // 1. Host belirli avatar + renk ile oda kurar
    const chosenAvatar = PLAYER_AVATARS[3];
    const chosenColor = PLAYER_COLORS[2]!.id;
    const createRes = await emitAck<CreateOrJoinRoomAckData>(host, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'Ece',
      avatar: chosenAvatar,
      color: chosenColor,
    });
    expect(createRes.ok).toBe(true);
    if (!createRes.ok) return;
    const { roomCode, playerId: hostId, sessionToken: hostToken } = createRes.data;
    expect(createRes.data.room.players[0]!.avatar).toBe(chosenAvatar);
    expect(createRes.data.room.players[0]!.color).toBe(chosenColor);

    // 2. Guest1 aynı rengi isterse sunucu kullanılmayan başka bir renk atar
    const g1Join = await emitAck<CreateOrJoinRoomAckData>(guest1, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Mert',
      avatar: PLAYER_AVATARS[5],
      color: chosenColor,
    });
    expect(g1Join.ok).toBe(true);
    if (!g1Join.ok) return;
    const g1Player = g1Join.data.room.players.find((p) => p.id === g1Join.data.playerId)!;
    expect(g1Player.color).not.toBe(chosenColor);
    expect(g1Player.avatar).toBe(PLAYER_AVATARS[5]);

    // 3. Guest2 avatar/renk göndermeden katılır -> geçerli varsayılan + benzersiz renk atanır
    const g2Join = await emitAck<CreateOrJoinRoomAckData>(guest2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Selin',
    });
    expect(g2Join.ok).toBe(true);
    if (!g2Join.ok) return;
    const allColors = new Set(g2Join.data.room.players.map((p) => p.color));
    expect(allColors.size).toBe(3);

    // 4. Guest1, Host'un kullandığı rengi LOBBY_SET_APPEARANCE ile seçmeye çalışınca COLOR_TAKEN döner
    const takenRes = await emitAck(guest1, CLIENT_EVENTS.LOBBY_SET_APPEARANCE, {
      color: chosenColor,
    });
    expect(takenRes.ok).toBe(false);
    if (!takenRes.ok) {
      expect(takenRes.error.code).toBe(ERROR_CODES.COLOR_TAKEN);
    }

    // 5. Guest1 geçersiz avatar gönderince VALIDATION_ERROR döner
    const invalidAvatarRes = await emitAck(guest1, CLIENT_EVENTS.LOBBY_SET_APPEARANCE, {
      avatar: '🚫',
    });
    expect(invalidAvatarRes.ok).toBe(false);
    if (!invalidAvatarRes.ok) {
      expect(invalidAvatarRes.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    }

    // 6. Guest1 boş bir renk + yeni avatar seçebilir
    const freeColor = PLAYER_COLORS.find((c) => !allColors.has(c.id))!.id;
    const okAppear = await emitAck(guest1, CLIENT_EVENTS.LOBBY_SET_APPEARANCE, {
      avatar: PLAYER_AVATARS[10],
      color: freeColor,
    });
    expect(okAppear.ok).toBe(true);

    // 7. Bot ekleme -> benzersiz renk + geçerli avatar alır
    const botRes = await emitAck(host, CLIENT_EVENTS.LOBBY_DEV_ADD_BOT, { count: 1 });
    expect(botRes.ok).toBe(true);
    const afterBot = app.roomService.getPublicRoomState(roomCode)!;
    const botPlayer = afterBot.players.find((p) => p.isBot)!;
    expect(botPlayer).toBeDefined();
    expect(PLAYER_AVATARS).toContain(botPlayer.avatar);
    const unique4 = new Set(afterBot.players.map((p) => p.color));
    expect(unique4.size).toBe(4);

    // 8. Emoji tepkisi: geçerli emoji yayınlanır, geçersiz emoji sessizce düşer
    const reactionPromise = waitForEvent<RoomReactionPayload>(
      host,
      SERVER_EVENTS.ROOM_REACTION,
      (r) => r.playerId === g1Join.data.playerId && r.emoji === ROOM_REACTION_EMOJIS[1],
    );
    guest1.emit(CLIENT_EVENTS.ROOM_REACTION_SEND, { emoji: ROOM_REACTION_EMOJIS[1] });
    const received = await reactionPromise;
    expect(received.emoji).toBe(ROOM_REACTION_EMOJIS[1]);
    expect(typeof received.ts).toBe('number');

    // Geçersiz emoji sessizce atılır (hiçbir hata / yayın yok)
    let gotInvalid = false;
    const invalidListener = () => {
      gotInvalid = true;
    };
    host.on(SERVER_EVENTS.ROOM_REACTION, invalidListener);
    guest1.emit(CLIENT_EVENTS.ROOM_REACTION_SEND, { emoji: '💣' });
    await new Promise((r) => setTimeout(r, 120));
    host.off(SERVER_EVENTS.ROOM_REACTION, invalidListener);
    expect(gotInvalid).toBe(false);

    // 9. Rastgele oyun seçimi: non-host reddedilir, host filtreyle çağırabilir
    const nonHostPick = await emitAck(guest1, CLIENT_EVENTS.LOBBY_RANDOM_PICK, {
      duration: 'any',
      tag: 'any',
    });
    expect(nonHostPick.ok).toBe(false);
    if (!nonHostPick.ok) {
      expect(nonHostPick.error.code).toBe(ERROR_CODES.NOT_HOST);
    }

    const wheelPromise = waitForEvent<LobbyRandomPickPayload>(
      guest1,
      SERVER_EVENTS.LOBBY_RANDOM_PICK,
    );
    const hostPick = await emitAck<LobbyRandomPickPayload>(host, CLIENT_EVENTS.LOBBY_RANDOM_PICK, {
      duration: 'short',
      tag: 'any',
    });
    expect(hostPick.ok).toBe(true);
    const wheelEvent = await wheelPromise;
    expect(wheelEvent.candidates).toContain(wheelEvent.pickedGameId);
    const pickedSummary = app.roomService
      .getPublicRoomState(roomCode)!
      .availableGames.find((g) => g.id === wheelEvent.pickedGameId)!;
    expect(pickedSummary).toBeDefined();
    expect(pickedSummary.estimatedMinutes).toBeLessThanOrEqual(5);
    expect(pickedSummary.minPlayers).toBeLessThanOrEqual(4);
    expect(pickedSummary.maxPlayers).toBeGreaterThanOrEqual(4);

    // 10. Oyun sırasında LOBBY_SET_APPEARANCE reddedilir
    await emitAck(host, CLIENT_EVENTS.LOBBY_SELECT_GAME, { gameId: 'secret-counter' });
    await emitAck(host, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    await emitAck(guest1, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    await emitAck(guest2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    const startRes = await emitAck(host, CLIENT_EVENTS.GAME_START);
    expect(startRes.ok).toBe(true);

    const duringGameAppear = await emitAck(host, CLIENT_EVENTS.LOBBY_SET_APPEARANCE, {
      avatar: DEFAULT_PLAYER_AVATAR,
    });
    expect(duringGameAppear.ok).toBe(false);
    if (!duringGameAppear.ok) {
      expect(duringGameAppear.error.code).toBe(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    // 11. Yeniden bağlanma avatar + rengi korur
    host.disconnect();
    const host2 = await connectClient(url);
    sockets.push(host2);
    const reconRes = await emitAck<ReconnectRoomAckData>(host2, CLIENT_EVENTS.ROOM_RECONNECT, {
      roomCode,
      playerId: hostId,
      sessionToken: hostToken,
    });
    expect(reconRes.ok).toBe(true);
    if (reconRes.ok) {
      const me = reconRes.data.room.players.find((p) => p.id === hostId)!;
      expect(me.avatar).toBe(chosenAvatar);
      expect(me.color).toBe(chosenColor);
    }
  });

  it('3 kişilik 3 oyunlu tam turnuva, yeniden bağlanma, erken bitirme, ayrılma ve atlanan oyun akışları', async () => {
    app = createAppServer({
      port: 0,
      reconnectGraceMs: 5_000,
      emptyRoomTtlMs: 30_000,
    });
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const host = await connectClient(url);
    const p2 = await connectClient(url);
    const p3 = await connectClient(url);
    const lateJoiner = await connectClient(url);
    sockets.push(host, p2, p3, lateJoiner);

    const c = await emitAck<CreateOrJoinRoomAckData>(host, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'Ada',
    });
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    const { roomCode } = c.data;

    const j2 = await emitAck<CreateOrJoinRoomAckData>(p2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Bora',
    });
    const j3 = await emitAck<CreateOrJoinRoomAckData>(p3, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Cem',
    });
    expect(j2.ok && j3.ok).toBe(true);
    if (!j2.ok || !j3.ok) return;

    await emitAck(host, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    await emitAck(p2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    await emitAck(p3, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });

    // 3 oyunlu turnuva başlat (secret-counter x3)
    const startT = await emitAck(host, CLIENT_EVENTS.TOURNAMENT_START, {
      gameIds: ['secret-counter', 'secret-counter', 'secret-counter'],
    });
    expect(startT.ok).toBe(true);

    // Turnuva sırasında dışarıdan yeni oyuncu katılamaz
    const joinDuring = await emitAck(lateJoiner, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'Deniz',
    });
    expect(joinDuring.ok).toBe(false);
    if (!joinDuring.ok) {
      expect(joinDuring.error.code).toBe(ERROR_CODES.GAME_ALREADY_STARTED);
    }

    // INTRO'da görünüm değiştirilebilir
    const introAppear = await emitAck(p2, CLIENT_EVENTS.LOBBY_SET_APPEARANCE, {
      avatar: PLAYER_AVATARS[12],
    });
    expect(introAppear.ok).toBe(true);

    // 1. Oyun
    const cont1 = await emitAck(host, CLIENT_EVENTS.TOURNAMENT_CONTINUE);
    expect(cont1.ok).toBe(true);
    await emitAck(host, CLIENT_EVENTS.GAME_ACTION, { action: { type: 'INCREMENT' } });
    await emitAck(host, CLIENT_EVENTS.GAME_ACTION, { action: { type: 'END_GAME' } });

    const between1 = app.roomService.getPublicRoomState(roomCode)!;
    expect(between1.tournament?.phase).toBe('BETWEEN_GAMES');
    expect(between1.tournament?.games.filter((g) => g.status === 'completed').length).toBe(1);

    // BETWEEN_GAMES sırasında görünüm değiştirilebilir
    const betweenAppear = await emitAck(p3, CLIENT_EVENTS.LOBBY_SET_APPEARANCE, {
      avatar: PLAYER_AVATARS[15],
    });
    expect(betweenAppear.ok).toBe(true);

    // 2. Oyun ortasında p2 bağlantısını koparıp yeniden bağlansın -> turnuva + gizli state geri gelsin
    await emitAck(host, CLIENT_EVENTS.TOURNAMENT_CONTINUE);
    p2.disconnect();
    const p2Back = await connectClient(url);
    sockets.push(p2Back);

    const rec2 = await emitAck<ReconnectRoomAckData>(p2Back, CLIENT_EVENTS.ROOM_RECONNECT, {
      roomCode,
      playerId: j2.data.playerId,
      sessionToken: j2.data.sessionToken,
    });
    expect(rec2.ok).toBe(true);
    if (rec2.ok) {
      expect(rec2.data.room.tournament?.phase).toBe('PLAYING_GAME');
      expect(rec2.data.room.tournament?.currentGameIndex).toBe(1);
      expect(rec2.data.gamePublic?.gameId).toBe('secret-counter');
      expect(rec2.data.gamePrivate?.gameId).toBe('secret-counter');
    }

    // 2. oyunu bitir -> BETWEEN_GAMES
    await emitAck(host, CLIENT_EVENTS.GAME_ACTION, { action: { type: 'END_GAME' } });
    expect(app.roomService.getPublicRoomState(roomCode)!.tournament?.phase).toBe('BETWEEN_GAMES');

    // 3. oyunu başlat ve bitir -> FINAL
    await emitAck(host, CLIENT_EVENTS.TOURNAMENT_CONTINUE);
    await emitAck(host, CLIENT_EVENTS.GAME_ACTION, { action: { type: 'END_GAME' } });
    const finalState = app.roomService.getPublicRoomState(roomCode)!;
    expect(finalState.tournament?.phase).toBe('FINAL');
    expect(finalState.tournament?.games.filter((g) => g.status === 'completed').length).toBe(3);
    expect(finalState.tournament?.winnerIds.length).toBeGreaterThanOrEqual(1);

    // Rövanş -> yeniden INTRO ve sıfır puan
    const rematchRes = await emitAck(host, CLIENT_EVENTS.TOURNAMENT_REMATCH);
    expect(rematchRes.ok).toBe(true);
    const rematchState = app.roomService.getPublicRoomState(roomCode)!;
    expect(rematchState.tournament?.phase).toBe('INTRO');
    expect(rematchState.tournament?.games.filter((g) => g.status === 'completed').length).toBe(0);

    // Erken bitirme -> doğrudan FINAL
    const endEarly = await emitAck(host, CLIENT_EVENTS.TOURNAMENT_END_EARLY);
    expect(endEarly.ok).toBe(true);
    expect(app.roomService.getPublicRoomState(roomCode)!.tournament?.phase).toBe('FINAL');

    // Lobiye dön ve 3 kişilik oyunun 2 kişi kalınca atlanmasını test et
    await emitAck(host, CLIENT_EVENTS.GAME_RETURN_TO_LOBBY);
    await emitAck(host, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    await emitAck(p2Back, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    await emitAck(p3, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });

    // [secret-counter (2+), herd (3+), secret-counter (2+)]
    const skipStart = await emitAck(host, CLIENT_EVENTS.TOURNAMENT_START, {
      gameIds: ['secret-counter', 'herd', 'secret-counter'],
    });
    expect(skipStart.ok).toBe(true);
    await emitAck(host, CLIENT_EVENTS.TOURNAMENT_CONTINUE);
    await emitAck(host, CLIENT_EVENTS.GAME_ACTION, { action: { type: 'END_GAME' } });

    // p3 kalıcı ayrılır -> 2 kişi kalır; sonraki oyun "herd" (3+ kişi) otomatik atlanıp notice gönderilir!
    const noticePromise = waitForEvent<RoomNoticePayload>(host, SERVER_EVENTS.ROOM_NOTICE, (n) =>
      n.message.includes('atlandı'),
    );
    await emitAck(p3, CLIENT_EVENTS.ROOM_LEAVE);
    await emitAck(host, CLIENT_EVENTS.TOURNAMENT_CONTINUE);
    const notice = await noticePromise;
    expect(notice.message).toContain('atlandı');

    const afterSkip = app.roomService.getPublicRoomState(roomCode)!;
    expect(afterSkip.tournament?.currentGameIndex).toBe(2);
    expect(afterSkip.tournament?.games[1]?.status).toBe('skipped');
    // Ayrılan p3 önceki puana sahip kalmalı, sonraki oyunlarda 0 almalı
    const departedParticipant = afterSkip.tournament?.participants.find(
      (p) => p.playerId === j3.data.playerId,
    );
    expect(departedParticipant?.hasLeft).toBe(true);
    expect(departedParticipant?.totalPoints).toBeGreaterThan(0);
  });
});
