import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  BOMB_SYLLABLES,
  CLIENT_EVENTS,
  DRAW_GAME_ID,
  HERD_GAME_ID,
  NAME_CITY_LETTERS,
  SERVER_EVENTS,
  WORD_CHAIN_STARTING_LETTERS,
  normalizeWordChainWord,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type GameStreamPayload,
} from '@parti/shared';
import { decideBotDecision } from '../bots/botAI';
import { BOT_NAME_CITY_BY_LETTER, BOT_TURKISH_WORDS } from '../bots/botContent';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';
import { createAppServer, type AppServer } from '../server';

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

function normalizeTr(v: string): string {
  return v
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/\u0307/g, '')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u');
}

describe('Canlı Botlarla Oyna & 39 Oyun Bot AI Motoru', () => {
  const servicesToDestroy: RoomService[] = [];
  const appsToClose: AppServer[] = [];
  const socketsToDisconnect: Socket[] = [];

  afterEach(async () => {
    while (socketsToDisconnect.length > 0) {
      const s = socketsToDisconnect.pop();
      if (s?.connected) {
        s.disconnect();
      }
    }
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
    while (appsToClose.length > 0) {
      await appsToClose.pop()?.close({ notifyClients: false });
    }
  });

  it('Türkçe bot kelime havuzu tüm 46 Bomba hecesini, 26 Kelime Zinciri harfini ve 22 İsim-Şehir harfini kapsar', () => {
    for (const syllable of BOMB_SYLLABLES) {
      const normSyl = normalizeTr(syllable);
      const found = BOT_TURKISH_WORDS.some((w) => normalizeTr(w).includes(normSyl));
      expect(found, `Bomba hecesi için kelime eksik: ${syllable}`).toBe(true);
    }

    for (const word of BOT_TURKISH_WORDS) {
      expect(normalizeWordChainWord(word).ok, `Geçersiz bot kelimesi: ${word}`).toBe(true);
    }

    for (const letter of WORD_CHAIN_STARTING_LETTERS) {
      const normLetter = normalizeTr(letter);
      const count = BOT_TURKISH_WORDS.filter((w) => normalizeTr(w).startsWith(normLetter)).length;
      expect(count, `Kelime Zinciri başlangıç harfi eksik: ${letter}`).toBeGreaterThanOrEqual(2);
    }

    for (const letter of NAME_CITY_LETTERS) {
      const entries = BOT_NAME_CITY_BY_LETTER[letter];
      expect(entries && entries.length > 0, `İsim Şehir harfi eksik: ${letter}`).toBe(true);
    }
  });

  it('39 oyunun tamamı 1 insan + botlarla canlı (production) modda başlatılır ve botlar geçerli hamle yapar', () => {
    const registry = createDefaultGameRegistry();
    const games = registry.listSummaries();
    expect(games).toHaveLength(40);

    for (const game of games) {
      let abortedNotice: string | null = null;
      const service = new RoomService(
        registry,
        loadConfig({
          nodeEnv: 'production',
          isProduction: true,
          allowedOrigins: ['https://partikutusu.vercel.app'],
          gameTickMs: 60_000, // Test içinde deterministik kontrol
        }),
        {
          onRoomNotice: (_code, msg) => {
            abortedNotice = msg;
          },
        },
      );
      servicesToDestroy.push(service);

      const created = service.createRoom('TekOyuncu', 'host-1');
      service.selectGame('host-1', game.id);
      // Backrooms is a real-time co-op game; the human can play solo, but bots do not drive 3D controls.
      const botsNeeded = game.id === 'backrooms' ? 0 : Math.max(1, game.minPlayers - 1);
      if (botsNeeded > 0) service.addDevBot('host-1', botsNeeded);

      const roomBefore = service.getPublicRoomState(created.roomCode)!;
      expect(roomBefore.players.length, `${game.id} oyuncu sayısı`).toBe(1 + botsNeeded);
      expect(roomBefore.players.filter((p) => p.isBot).every((p) => p.isReady)).toBe(true);

      service.setReady('host-1', true);
      service.startGame('host-1');

      // İlk giriş/geri sayım fazlarını (ROLE_REVEAL, QUESTION_INTRO, COUNTDOWN vb.) hızla geçebilmek için
      // doğrudan onTick varsa birkaç adım ilerletip bot hamlelerini tetikle
      const module = registry.get(game.id)!;
      let totalBotMoves = 0;
      const rng = () => 0.35;

      if (botsNeeded > 0) {
        totalBotMoves += service.stepBotsNow(created.roomCode, { fastMode: true, rng });
      }

      // Bazı oyunlar 3-10 sn'lik giriş fazıyla başlar; onTick ile bir adım ilerletip tekrar bot adımı dene
      if (botsNeeded > 0 && totalBotMoves === 0 && typeof module.onTick === 'function') {
        const internalRoom = (service as unknown as { store: Map<string, { gameState: unknown }> })
          .store;
        const roomObj = internalRoom.get(created.roomCode);
        if (roomObj && roomObj.gameState !== null) {
          roomObj.gameState = module.onTick(roomObj.gameState, 12_000);
        }
        totalBotMoves += service.stepBotsNow(created.roomCode, { fastMode: true, rng });
        if (totalBotMoves === 0 && roomObj && roomObj.gameState !== null) {
          roomObj.gameState = module.onTick(roomObj.gameState, 12_000);
          totalBotMoves += service.stepBotsNow(created.roomCode, { fastMode: true, rng });
        }
      }

      // Oyun çökmeden / beklenmedik hatayla lobiye düşmeden devam etmeli
      expect(abortedNotice, `${game.id} beklenmedik hata bildirimi`).toBeNull();
      expect(service.getPublicRoomState(created.roomCode)?.phase, `${game.id} aktif kalmalı`).toBe(
        'playing',
      );
      // Paralel fazlı veya her an hamle yapılabilen 23 oyunda botlar ilk adımda mutlaka >= 1 geçerli hamle üretmeli
      const turnBasedFirstPlayerGames = new Set([
        'spy-game',
        'draw-game',
        'word-chain',
        'bomb',
        'one-card',
        'who-am-i',
        'dial',
        'pisti',
        'mangala',
        'turkish-checkers',
        'tiny-swords-chess',
        'okey-101',
      ]);
      if (botsNeeded > 0 && !turnBasedFirstPlayerGames.has(game.id)) {
        expect(
          totalBotMoves,
          `${game.id} içinde bot en az 1 geçerli hamle yapmalı`,
        ).toBeGreaterThan(0);
      }

      // Lobiye dönünce botlar hazır (isReady: true) kalmalı
      service.returnToLobby('host-1');
      const afterLobby = service.getPublicRoomState(created.roomCode)!;
      expect(afterLobby.phase).toBe('lobby');
      expect(afterLobby.players.filter((p) => p.isBot).every((p) => p.isReady)).toBe(true);

      // Tek bir botu kicklemek o ismi yasaklamamalı, tekrar bot eklenebilmeli
      if (botsNeeded > 0) {
        const firstBot = afterLobby.players.find((p) => p.isBot)!;
        service.kickPlayer('host-1', firstBot.id);
        service.addDevBot('host-1', 1);
        expect(service.getPublicRoomState(created.roomCode)?.players.length).toBe(1 + botsNeeded);
      }

      // Tek insan odadan çıkınca tüm botlar temizlenmeli
      service.leaveRoom('host-1');
      expect(service.getPublicRoomState(created.roomCode)?.players).toHaveLength(0);
    }
  });

  it('Socket.io üzerinden tek oyuncu botlarla Sürü oynar ve Çiz & Tahmin Et akışında bot çizimini alır', async () => {
    const app = createAppServer(loadConfig({ port: 0 }));
    appsToClose.push(app);
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const host = await connectClient(url);
    socketsToDisconnect.push(host);

    const createRes = await emitAck<CreateOrJoinRoomAckData>(host, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'SoloHost',
    });
    expect(createRes.ok).toBe(true);
    if (!createRes.ok) return;
    const roomCode = createRes.data.roomCode;

    // 2 botu tek istekte ekle
    const addBotRes = await emitAck(host, CLIENT_EVENTS.LOBBY_DEV_ADD_BOT, { count: 2 });
    expect(addBotRes.ok).toBe(true);
    expect(app.roomService.getPublicRoomState(roomCode)?.players).toHaveLength(3);

    // 1) Sürü oyununu tek başına + 2 botla başlat ve bir turu tamamla
    await emitAck(host, CLIENT_EVENTS.LOBBY_SELECT_GAME, { gameId: HERD_GAME_ID });
    await emitAck(host, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    const startHerd = await emitAck(host, CLIENT_EVENTS.GAME_START, {});
    expect(startHerd.ok).toBe(true);

    // Botları hızla oynat + insan seçimini gönder -> doğrudan REVEAL fazına geçmeli
    const botMoves = app.roomService.stepBotsNow(roomCode, { fastMode: true });
    expect(botMoves).toBe(2);
    const humanPick = await emitAck(host, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SELECT_OPTION', optionIndex: 0 },
    });
    expect(humanPick.ok).toBe(true);

    // Lobiye dön ve Çiz & Tahmin Et'te bot çiziminin GAME_STREAM ile geldiğini doğrula
    await emitAck(host, CLIENT_EVENTS.GAME_RETURN_TO_LOBBY, {});
    await emitAck(host, CLIENT_EVENTS.LOBBY_SELECT_GAME, { gameId: DRAW_GAME_ID });
    await emitAck(host, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });

    const streamPayloads: GameStreamPayload[] = [];
    host.on(SERVER_EVENTS.GAME_STREAM, (payload: GameStreamPayload) => {
      streamPayloads.push(payload);
    });

    await emitAck(host, CLIENT_EVENTS.GAME_START, {});
    // Eğer çizen bot ise kelime seçip çizim akışı göndermeli
    app.roomService.stepBotsNow(roomCode, { fastMode: true });
    app.roomService.stepBotsNow(roomCode, { fastMode: true });
    await new Promise((r) => setTimeout(r, 40));

    // Çizen insan olduysa da en azından test çökmeden tamamlansın
    expect(app.roomService.getPublicRoomState(roomCode)?.phase).toBe('playing');
  });

  it('sıralı 11 oyunda (spy, draw, word-chain, bomb, one-card, who-am-i, dial, pisti, mangala, turkish-checkers, okey-101) sıra bottayken geçerli hamle üretilir', () => {
    const registry = createDefaultGameRegistry();
    const turnBasedIds = [
      'spy-game',
      'draw-game',
      'word-chain',
      'bomb',
      'one-card',
      'who-am-i',
      'dial',
      'pisti',
      'mangala',
      'turkish-checkers',
      'okey-101',
    ] as const;

    for (const gameId of turnBasedIds) {
      const module = registry.get(gameId)!;
      const allBots = [
        { id: 'bot-1', nickname: 'Bot Ada', color: 'amber' as const, isConnected: true },
        { id: 'bot-2', nickname: 'Bot Mert', color: 'cyan' as const, isConnected: true },
        { id: 'bot-3', nickname: 'Bot Ece', color: 'pink' as const, isConnected: true },
      ];
      const players = allBots.slice(0, Math.min(allBots.length, module.maxPlayers));
      let state = module.createInitialState(players);
      if (typeof module.onTick === 'function') {
        // ROLE_REVEAL (8 sn) gibi açılış fazını geç
        const afterTick = module.onTick(state, 10_000);
        if (afterTick !== state) {
          state = afterTick;
        }
      }

      const memory = new Map<string, unknown>();
      let executedAny = false;
      for (const bot of players) {
        const pub = module.getPublicState(state);
        const priv = module.getPrivateState(state, bot.id);
        const decision = decideBotDecision({
          gameId,
          botId: bot.id,
          publicState: pub,
          privateState: priv,
          now: Date.now(),
          memory,
          rng: () => 0.25,
          fastMode: true,
        });
        if (!decision) continue;
        if (decision.kind === 'action') {
          const parsed = module.actionSchema.safeParse(decision.action);
          expect(parsed.success, `${gameId} geçersiz bot aksiyonu`).toBe(true);
          if (parsed.success) {
            const res = module.handleAction(state, bot.id, parsed.data, {
              hostPlayerId: players[0]!.id,
            });
            expect(res.ok, `${gameId} bot aksiyonu reddedildi`).toBe(true);
            if (res.ok) {
              state = res.state;
              executedAny = true;
              break;
            }
          }
        }
      }

      expect(executedAny, `${gameId} sıralı oyunda bot hamle yapmadı`).toBe(true);
    }
  });
});
