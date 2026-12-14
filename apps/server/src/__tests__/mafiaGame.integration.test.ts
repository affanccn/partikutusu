import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  CLIENT_EVENTS,
  MAFIA_DAY_RESULT_MS,
  MAFIA_GAME_ID,
  MAFIA_MORNING_MS,
  MAFIA_ROLE_REVEAL_MS,
  SERVER_EVENTS,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type MafiaGamePrivateState,
  type MafiaGamePublicState,
  type ReconnectRoomAckData,
} from '@parti/shared';
import { createMafiaGame } from '../games/mafiaGame';
import { GameRegistry } from '../games/registry';
import { secretCounterGame } from '../games/secretCounter';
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

function waitForEvent<T>(
  socket: Socket,
  event: string,
  predicate: (payload: T) => boolean = () => true,
  timeoutMs = 3_000,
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

describe('Mafya / Kasaba (mafia-game) entegrasyon testi (5 oyuncu)', () => {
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

  it('5 oyuncu rol dağıtımı alır, bir gece ve bir gündüz oynar, sonuç doğrulanır', async () => {
    let clockMs = 1_000_000;
    const registry = new GameRegistry();
    registry.register(secretCounterGame);
    registry.register(
      createMafiaGame({
        nextInt: (min) => min,
        now: () => clockMs,
      }),
    );

    app = createAppServer(
      {
        port: 0,
        gameTickMs: 40,
      },
      registry,
    );
    const port = await app.start();
    const url = `http://localhost:${port}`;

    const clients = await Promise.all([
      connectClient(url),
      connectClient(url),
      connectClient(url),
      connectClient(url),
      connectClient(url),
    ]);
    sockets.push(...clients);

    const hostRes = await emitAck<CreateOrJoinRoomAckData>(clients[0]!, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'Ali',
    });
    expect(hostRes.ok).toBe(true);
    if (!hostRes.ok) return;
    const roomCode = hostRes.data.roomCode;

    const joins = await Promise.all([
      emitAck<CreateOrJoinRoomAckData>(clients[1]!, CLIENT_EVENTS.ROOM_JOIN, {
        roomCode,
        nickname: 'Veli',
      }),
      emitAck<CreateOrJoinRoomAckData>(clients[2]!, CLIENT_EVENTS.ROOM_JOIN, {
        roomCode,
        nickname: 'Ayşe',
      }),
      emitAck<CreateOrJoinRoomAckData>(clients[3]!, CLIENT_EVENTS.ROOM_JOIN, {
        roomCode,
        nickname: 'Can',
      }),
      emitAck<CreateOrJoinRoomAckData>(clients[4]!, CLIENT_EVENTS.ROOM_JOIN, {
        roomCode,
        nickname: 'Ece',
      }),
    ]);
    const okJoins = joins.filter((j): j is { ok: true; data: CreateOrJoinRoomAckData } => j.ok);
    expect(okJoins).toHaveLength(4);
    if (okJoins.length !== 4) return;

    const players = [
      { socket: clients[0]!, data: hostRes.data },
      ...okJoins.map((j, idx) => ({ socket: clients[idx + 1]!, data: j.data })),
    ];

    await emitAck<undefined>(clients[0]!, CLIENT_EVENTS.LOBBY_SELECT_GAME, {
      gameId: MAFIA_GAME_ID,
    });
    await Promise.all(
      clients
        .slice(1)
        .map((c) => emitAck<undefined>(c, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true })),
    );

    const privPromises = players.map((p) =>
      waitForEvent<GamePrivateStatePayload<MafiaGamePrivateState>>(
        p.socket,
        SERVER_EVENTS.GAME_PRIVATE_STATE,
      ),
    );
    const pubPromise = waitForEvent<GamePublicStatePayload<MafiaGamePublicState>>(
      clients[0]!,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
    );

    const startRes = await emitAck<undefined>(clients[0]!, CLIENT_EVENTS.GAME_START, {});
    expect(startRes.ok).toBe(true);

    const [pubInitial, ...privStates] = await Promise.all([pubPromise, ...privPromises]);
    expect(pubInitial.state.allRolesByPlayerId).toBeNull();
    expect(privStates.filter((p) => p.state.role === 'mafia')).toHaveLength(1);
    expect(privStates.filter((p) => p.state.role === 'doctor')).toHaveLength(1);
    expect(privStates.filter((p) => p.state.role === 'detective')).toHaveLength(1);
    expect(privStates.filter((p) => p.state.role === 'villager')).toHaveLength(2);

    // ROLE_REVEAL -> NIGHT
    const nightPromise = waitForEvent<GamePublicStatePayload<MafiaGamePublicState>>(
      clients[0]!,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'NIGHT',
    );
    clockMs += MAFIA_ROLE_REVEAL_MS + 100;
    await nightPromise;

    const mafiaIdx = privStates.findIndex((p) => p.state.role === 'mafia');
    const doctorIdx = privStates.findIndex((p) => p.state.role === 'doctor');
    const detectiveIdx = privStates.findIndex((p) => p.state.role === 'detective');
    const villagerIdxs = privStates
      .map((p, idx) => (p.state.role === 'villager' ? idx : -1))
      .filter((idx) => idx !== -1);

    const victimIdx = villagerIdxs[0]!;
    const otherVillagerIdx = villagerIdxs[1]!;

    // Gece: mafya victim'i seçer, doktor kendini korur, dedektif mafyayı araştırır -> MORNING
    const morningPromise = waitForEvent<GamePublicStatePayload<MafiaGamePublicState>>(
      clients[0]!,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'MORNING',
    );

    await emitAck<undefined>(players[mafiaIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'NIGHT_KILL_VOTE', targetPlayerId: players[victimIdx]!.data.playerId },
    });
    await emitAck<undefined>(players[doctorIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'NIGHT_PROTECT', targetPlayerId: players[doctorIdx]!.data.playerId },
    });
    await emitAck<undefined>(players[detectiveIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'NIGHT_INVESTIGATE', targetPlayerId: players[mafiaIdx]!.data.playerId },
    });
    await emitAck<undefined>(players[victimIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'NIGHT_SLEEP', targetPlayerId: players[mafiaIdx]!.data.playerId },
    });
    await emitAck<undefined>(players[otherVillagerIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'NIGHT_SLEEP' },
    });

    const morningPub = await morningPromise;
    expect(morningPub.state.morningSummary?.killedPlayerId).toBe(players[victimIdx]!.data.playerId);

    // Dedektif reconnect olur -> araştırmasını korur
    players[detectiveIdx]!.socket.disconnect();
    const detectiveReconnect = await connectClient(url);
    sockets.push(detectiveReconnect);
    const recRes = await emitAck<ReconnectRoomAckData>(
      detectiveReconnect,
      CLIENT_EVENTS.ROOM_RECONNECT,
      {
        roomCode,
        playerId: players[detectiveIdx]!.data.playerId,
        sessionToken: players[detectiveIdx]!.data.sessionToken,
      },
    );
    expect(recRes.ok).toBe(true);
    if (!recRes.ok) return;
    expect(
      (recRes.data.gamePrivate?.state as MafiaGamePrivateState).investigations[0]?.result,
    ).toBe('mafia');
    players[detectiveIdx]!.socket = detectiveReconnect;

    // MORNING -> DISCUSSION
    const discussionPromise = waitForEvent<GamePublicStatePayload<MafiaGamePublicState>>(
      players[detectiveIdx]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'DISCUSSION',
    );
    clockMs += MAFIA_MORNING_MS + 100;
    await discussionPromise;

    // Çoğunluk (3/4 hayatta) SKIP_TO_VOTE ile oylamaya geçer
    const votingPromise = waitForEvent<GamePublicStatePayload<MafiaGamePublicState>>(
      players[detectiveIdx]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'VOTING',
    );
    await emitAck<undefined>(players[doctorIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SKIP_TO_VOTE' },
    });
    await emitAck<undefined>(players[detectiveIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SKIP_TO_VOTE' },
    });
    await emitAck<undefined>(players[otherVillagerIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'SKIP_TO_VOTE' },
    });
    await votingPromise;

    // Hayattaki kasabalılar mafyayı oylar -> GAME_OVER (Kasaba kazanır)
    const gameOverPromise = waitForEvent<GamePublicStatePayload<MafiaGamePublicState>>(
      players[detectiveIdx]!.socket,
      SERVER_EVENTS.GAME_PUBLIC_STATE,
      (p) => p.state.phase === 'GAME_OVER',
    );
    await emitAck<undefined>(players[doctorIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'CAST_VOTE', targetPlayerId: players[mafiaIdx]!.data.playerId },
    });
    await emitAck<undefined>(players[detectiveIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'CAST_VOTE', targetPlayerId: players[mafiaIdx]!.data.playerId },
    });
    await emitAck<undefined>(players[otherVillagerIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'CAST_VOTE', targetPlayerId: players[mafiaIdx]!.data.playerId },
    });
    await emitAck<undefined>(players[mafiaIdx]!.socket, CLIENT_EVENTS.GAME_ACTION, {
      action: { type: 'CAST_VOTE', targetPlayerId: players[doctorIdx]!.data.playerId },
    });

    const gameOver = await gameOverPromise;
    expect(gameOver.isFinished).toBe(true);
    expect(gameOver.state.winner).toBe('town');
    expect(gameOver.state.allRolesByPlayerId).toBeTruthy();
    expect(gameOver.state.eventLog.length).toBeGreaterThanOrEqual(2);
    void MAFIA_DAY_RESULT_MS;
  });
});
