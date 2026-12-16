import {
  CLIENT_EVENTS,
  FLAG_CAPITAL_GAME_ID,
  HIGHER_LOWER_GAME_ID,
  MANGALA_GAME_ID,
  OKEY101_GAME_ID,
  PISTI_GAME_ID,
  PLAYER_AVATARS,
  PLAYER_COLORS,
  ROOM_REACTION_EMOJIS,
  SECRET_COUNTER_GAME_ID,
  SERVER_EVENTS,
  TURKISH_CHECKERS_GAME_ID,
  type AckResponse,
  type CreateOrJoinRoomAckData,
  type FlagCapitalPublicState,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type LobbyRandomPickPayload,
  type MangalaPublicState,
  type Okey101PrivateState,
  type PistiPrivateState,
  type RoomReactionPayload,
  type SecretCounterPrivateState,
  type TurkishCheckersPublicState,
} from '@parti/shared';
import { io as createClient, type Socket } from 'socket.io-client';
import { createDefaultGameRegistry } from '../apps/server/src/games/registry';
import { createAppServer } from '../apps/server/src/server';

function connectClient(url: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(url, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: false,
      timeout: 15_000,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error(`Socket bağlantı zaman aşımı (${url})`));
    }, 16_000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<AckResponse<T>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Ack zaman aşımı: ${event}`));
    }, 10_000);

    const cb = (res: AckResponse<T>) => {
      clearTimeout(timer);
      resolve(res);
    };

    if (payload === undefined) {
      socket.emit(event, cb);
    } else {
      socket.emit(event, payload, cb);
    }
  });
}

function waitForPrivateState<T = unknown>(
  socket: Socket,
  predicate: (payload: GamePrivateStatePayload<T>) => boolean,
): Promise<GamePrivateStatePayload<T>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(SERVER_EVENTS.GAME_PRIVATE_STATE, listener);
      reject(new Error('GAME_PRIVATE_STATE zaman aşımına uğradı'));
    }, 10_000);

    const listener = (payload: GamePrivateStatePayload<T>) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(SERVER_EVENTS.GAME_PRIVATE_STATE, listener);
        resolve(payload);
      }
    };

    socket.on(SERVER_EVENTS.GAME_PRIVATE_STATE, listener);
  });
}

function waitForPublicState(
  socket: Socket,
  gameId: string,
): Promise<GamePublicStatePayload<unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(SERVER_EVENTS.GAME_PUBLIC_STATE, listener);
      reject(new Error(`${gameId}: GAME_PUBLIC_STATE zaman aşımına uğradı`));
    }, 10_000);

    const listener = (payload: GamePublicStatePayload<unknown>) => {
      if (payload.gameId === gameId) {
        clearTimeout(timer);
        socket.off(SERVER_EVENTS.GAME_PUBLIC_STATE, listener);
        resolve(payload);
      }
    };

    socket.on(SERVER_EVENTS.GAME_PUBLIC_STATE, listener);
  });
}

async function runRemoteSmoke(rawUrl: string): Promise<void> {
  const baseUrl = rawUrl.trim().replace(/\/+$/, '');
  console.log(`[smoke] Hedef sunucu: ${baseUrl}`);

  const healthRes = await fetch(`${baseUrl}/health`);
  if (!healthRes.ok) {
    throw new Error(`/health başarısız oldu: HTTP ${healthRes.status}`);
  }
  const health = (await healthRes.json()) as {
    status?: string;
    uptimeSec?: number;
    roomCount?: number;
    playerCount?: number;
    version?: string;
  };
  if (health.status !== 'ok') {
    throw new Error(`/health beklenen status="ok" dönmedi: ${JSON.stringify(health)}`);
  }
  console.log('[smoke] /health OK:', health);

  let c1: Socket | null = null;
  let c2: Socket | null = null;

  try {
    c1 = await connectClient(baseUrl);
    c2 = await connectClient(baseUrl);

    const createRes = await emitAck<CreateOrJoinRoomAckData>(c1, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'SmokeHost',
    });
    if (!createRes.ok) {
      throw new Error(`Oda kurulamadı: ${createRes.error.message}`);
    }
    const roomCode = createRes.data.roomCode;

    const joinRes = await emitAck<CreateOrJoinRoomAckData>(c2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode,
      nickname: 'SmokeGuest',
    });
    if (!joinRes.ok) {
      throw new Error(`Odaya katılınamadı: ${joinRes.error.message}`);
    }
    console.log(`[smoke] Oda kuruldu ve 2 oyuncu katıldı: ${roomCode}`);

    const selRes = await emitAck(c1, CLIENT_EVENTS.LOBBY_SELECT_GAME, {
      gameId: SECRET_COUNTER_GAME_ID,
    });
    if (!selRes.ok) throw new Error(`Oyun seçilemedi: ${selRes.error.message}`);

    const readyRes = await emitAck(c2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    if (!readyRes.ok) throw new Error(`Hazır işaretlenemedi: ${readyRes.error.message}`);

    const priv1Promise = waitForPrivateState<SecretCounterPrivateState>(
      c1,
      (p) => p.gameId === SECRET_COUNTER_GAME_ID && typeof p.state?.secretNumber === 'number',
    );
    const priv2Promise = waitForPrivateState<SecretCounterPrivateState>(
      c2,
      (p) => p.gameId === SECRET_COUNTER_GAME_ID && typeof p.state?.secretNumber === 'number',
    );

    const startRes = await emitAck(c1, CLIENT_EVENTS.GAME_START, {});
    if (!startRes.ok) throw new Error(`Oyun başlatılamadı: ${startRes.error.message}`);

    const [priv1, priv2] = await Promise.all([priv1Promise, priv2Promise]);
    if (
      typeof priv1.state.secretNumber !== 'number' ||
      typeof priv2.state.secretNumber !== 'number'
    ) {
      throw new Error('Gizli sayılar oyunculara iletilmedi.');
    }

    const rtts: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const t0 = performance.now();
      const actRes = await emitAck(c1, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: i % 2 === 0 ? 'INCREMENT' : 'DECREMENT' },
      });
      const dt = performance.now() - t0;
      if (!actRes.ok) {
        throw new Error(`Aksiyon #${i + 1} başarısız: ${actRes.error.message}`);
      }
      rtts.push(dt);
    }

    const sorted = [...rtts].sort((a, b) => a - b);
    const avg = rtts.reduce((acc, v) => acc + v, 0) / rtts.length;
    const max = sorted[sorted.length - 1] ?? 0;
    const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
    const p95 = sorted[p95Index] ?? 0;

    console.log(
      `[smoke] 20x Ack RTT (ms) -> ort: ${avg.toFixed(1)} ms | p95: ${p95.toFixed(1)} ms | maks: ${max.toFixed(1)} ms`,
    );

    await emitAck(c2, CLIENT_EVENTS.ROOM_LEAVE, {});
    await emitAck(c1, CLIENT_EVENTS.ROOM_LEAVE, {});
    console.log('[smoke] Uzak sunucu duman testi başarıyla tamamlandı.');
  } finally {
    c2?.disconnect();
    c1?.disconnect();
  }
}

async function runFullLocalSmoke(): Promise<void> {
  const registry = createDefaultGameRegistry();
  const summaries = registry.listSummaries();
  const app = createAppServer(
    {
      nodeEnv: 'test',
      port: 0,
      host: '127.0.0.1',
      maxConnectionsPerIp: 50,
      ipRoomCreateMax: 100,
      rateLimitMaxEvents: 1_000,
      rateLimitBurst: 1_000,
      gameTickMs: 250,
    },
    registry,
  );

  const port = await app.start();
  const url = `http://127.0.0.1:${port}`;
  console.log(
    `[smoke] Yerel duman testi başlatıldı (${url}) — ${summaries.length} oyun sırayla test edilecek.`,
  );

  const clients: Socket[] = [];
  const failures: Array<{ gameId: string; reason: string }> = [];

  try {
    const healthRes = await fetch(`${url}/health`);
    if (!healthRes.ok) {
      throw new Error(`/health HTTP ${healthRes.status}`);
    }

    for (let i = 1; i <= 5; i += 1) {
      clients.push(await connectClient(url));
    }

    const host = clients[0]!;
    for (const summary of summaries) {
      const playerCount = Math.min(summary.maxPlayers, Math.max(summary.minPlayers, 3));
      const activeGuests = clients.slice(1, playerCount);

      try {
        const createRes = await emitAck<CreateOrJoinRoomAckData>(host, CLIENT_EVENTS.ROOM_CREATE, {
          nickname: 'SmokeHost',
        });
        if (!createRes.ok) {
          throw new Error(`Oda kurulamadı: ${createRes.error.message}`);
        }
        const code = createRes.data.roomCode;

        for (let idx = 0; idx < activeGuests.length; idx += 1) {
          const guest = activeGuests[idx]!;
          const joinRes = await emitAck<CreateOrJoinRoomAckData>(guest, CLIENT_EVENTS.ROOM_JOIN, {
            roomCode: code,
            nickname: `Oyuncu${idx + 2}`,
          });
          if (!joinRes.ok) {
            throw new Error(`Katılım hatası: ${joinRes.error.message}`);
          }
          const readyRes = await emitAck(guest, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
          if (!readyRes.ok) {
            throw new Error(`Hazır hatası: ${readyRes.error.message}`);
          }
        }

        const selRes = await emitAck(host, CLIENT_EVENTS.LOBBY_SELECT_GAME, {
          gameId: summary.id,
        });
        if (!selRes.ok) {
          throw new Error(`Oyun seçilemedi: ${selRes.error.message}`);
        }

        const pubPromise = waitForPublicState(host, summary.id);
        const privPromise = waitForPrivateState(host, (p) => p.gameId === summary.id);

        const startRes = await emitAck(host, CLIENT_EVENTS.GAME_START, {});
        if (!startRes.ok) {
          throw new Error(`Başlatılamadı: ${startRes.error.message}`);
        }

        const [pub, priv] = await Promise.all([pubPromise, privPromise]);
        if (!pub.state || priv.state === undefined) {
          throw new Error('Başlangıç public/private state boş.');
        }

        if (summary.id === SECRET_COUNTER_GAME_ID) {
          const act = await emitAck(host, CLIENT_EVENTS.GAME_ACTION, {
            action: { type: 'INCREMENT' },
          });
          if (!act.ok) {
            throw new Error(`SecretCounter aksiyon hatası: ${act.error.message}`);
          }
        } else if (summary.id === HIGHER_LOWER_GAME_ID) {
          const act = await emitAck(host, CLIENT_EVENTS.GAME_ACTION, {
            action: { type: 'SUBMIT_GUESS', choice: 'higher' },
          });
          if (!act.ok) {
            throw new Error(`HigherLower aksiyon hatası: ${act.error.message}`);
          }
        } else if (summary.id === FLAG_CAPITAL_GAME_ID) {
          const fcPub = pub.state as FlagCapitalPublicState;
          const firstOpt = fcPub.options[0];
          if (firstOpt) {
            const act = await emitAck(host, CLIENT_EVENTS.GAME_ACTION, {
              action: { type: 'SUBMIT_ANSWER', optionId: firstOpt.id },
            });
            if (!act.ok) {
              throw new Error(`FlagCapital aksiyon hatası: ${act.error.message}`);
            }
          }
        } else if (summary.id === PISTI_GAME_ID) {
          const pistiPriv = priv.state as PistiPrivateState;
          if (pistiPriv.isMyTurn && pistiPriv.hand[0]) {
            const act = await emitAck(host, CLIENT_EVENTS.GAME_ACTION, {
              action: { type: 'PLAY_CARD', cardId: pistiPriv.hand[0].id },
            });
            if (!act.ok) {
              throw new Error(`Pişti aksiyon hatası: ${act.error.message}`);
            }
          }
        } else if (summary.id === MANGALA_GAME_ID) {
          const mPub = pub.state as MangalaPublicState;
          if (mPub.legalLocalPits[0] !== undefined) {
            const act = await emitAck(host, CLIENT_EVENTS.GAME_ACTION, {
              action: { type: 'SOW', pitIndex: mPub.legalLocalPits[0] },
            });
            if (!act.ok) {
              throw new Error(`Mangala aksiyon hatası: ${act.error.message}`);
            }
          }
        } else if (summary.id === TURKISH_CHECKERS_GAME_ID) {
          const tcPub = pub.state as TurkishCheckersPublicState;
          const step = tcPub.legalSteps[0];
          if (step) {
            const act = await emitAck(host, CLIENT_EVENTS.GAME_ACTION, {
              action: { type: 'MOVE_STEP', from: step.from, to: step.to },
            });
            if (!act.ok) {
              throw new Error(`Türk Daması aksiyon hatası: ${act.error.message}`);
            }
          }
        } else if (summary.id === OKEY101_GAME_ID) {
          const oPriv = priv.state as Okey101PrivateState;
          if (oPriv.isMyTurn && oPriv.turnStage === 'DISCARD' && oPriv.hand[0]) {
            const act = await emitAck(host, CLIENT_EVENTS.GAME_ACTION, {
              action: { type: 'DISCARD', tileId: oPriv.hand[0].id },
            });
            if (!act.ok) {
              throw new Error(`101 Okey aksiyon hatası: ${act.error.message}`);
            }
          }
        }

        const retRes = await emitAck(host, CLIENT_EVENTS.GAME_RETURN_TO_LOBBY, {});
        if (!retRes.ok) {
          throw new Error(`Lobiye dönüş hatası: ${retRes.error.message}`);
        }

        for (const guest of activeGuests) {
          await emitAck(guest, CLIENT_EVENTS.ROOM_LEAVE, {});
        }
        await emitAck(host, CLIENT_EVENTS.ROOM_LEAVE, {});
        console.log(`[smoke] ✓ ${summary.id.padEnd(18)} (${playerCount} oyuncu) OK`);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        failures.push({ gameId: summary.id, reason });
        console.error(`[smoke] ✗ ${summary.id}: ${reason}`);
        for (const client of clients) {
          await emitAck(client, CLIENT_EVENTS.ROOM_LEAVE, {}).catch(() => undefined);
        }
      }
    }

    if (failures.length > 0) {
      throw new Error(
        `${failures.length} oyun başarısız oldu: ${failures.map((f) => `${f.gameId} (${f.reason})`).join('; ')}`,
      );
    }

    console.log(
      `[smoke] ${summaries.length}/${summaries.length} oyunun tamamı başlangıç, state ve lobiye dönüş testinden geçti.`,
    );

    // Sosyal özellikler & 3 oyunluk mini turnuva duman testi
    const g1 = clients[1]!;
    const g2 = clients[2]!;
    const socialCreate = await emitAck<CreateOrJoinRoomAckData>(host, CLIENT_EVENTS.ROOM_CREATE, {
      nickname: 'TurnuvaHost',
      avatar: PLAYER_AVATARS[2],
      color: PLAYER_COLORS[0].id,
    });
    if (!socialCreate.ok) {
      throw new Error(`Sosyal smoke oda kurulumu başarısız: ${socialCreate.error.message}`);
    }
    const socialRoomCode = socialCreate.data.roomCode;
    const g1Join = await emitAck<CreateOrJoinRoomAckData>(g1, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode: socialRoomCode,
      nickname: 'Turnuva2',
    });
    const g2Join = await emitAck<CreateOrJoinRoomAckData>(g2, CLIENT_EVENTS.ROOM_JOIN, {
      roomCode: socialRoomCode,
      nickname: 'Turnuva3',
    });
    if (!g1Join.ok || !g2Join.ok) {
      throw new Error('Sosyal smoke oyuncuları odaya katılamadı.');
    }

    // 1) Avatar & renk değişikliği + alınmış renk reddi
    const takenColorRes = await emitAck(g1, CLIENT_EVENTS.LOBBY_SET_APPEARANCE, {
      color: PLAYER_COLORS[0].id,
    });
    if (takenColorRes.ok) {
      throw new Error('Alınmış renk reddedilmeliydi.');
    }
    const okAppearRes = await emitAck(g1, CLIENT_EVENTS.LOBBY_SET_APPEARANCE, {
      avatar: PLAYER_AVATARS[8],
      color: PLAYER_COLORS[4].id,
    });
    if (!okAppearRes.ok) {
      throw new Error(`Görünüm güncellenemedi: ${okAppearRes.error.message}`);
    }

    // 2) Oda içi emoji tepkisi
    const reactionReceived = new Promise<RoomReactionPayload>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Tepki yayını zaman aşımı')), 3_000);
      host.once(SERVER_EVENTS.ROOM_REACTION, (payload: RoomReactionPayload) => {
        clearTimeout(t);
        resolve(payload);
      });
    });
    g1.emit(CLIENT_EVENTS.ROOM_REACTION_SEND, { emoji: ROOM_REACTION_EMOJIS[0] });
    const rx = await reactionReceived;
    if (rx.emoji !== ROOM_REACTION_EMOJIS[0]) {
      throw new Error('Beklenmeyen tepki emojisi alındı.');
    }

    // 3) Rastgele oyun seçimi
    const randomPickRes = await emitAck<LobbyRandomPickPayload>(
      host,
      CLIENT_EVENTS.LOBBY_RANDOM_PICK,
      { duration: 'short', tag: 'any' },
    );
    if (!randomPickRes.ok || !randomPickRes.data.pickedGameId) {
      throw new Error('Rastgele oyun seçimi başarısız oldu.');
    }

    // 4) 3 oyunluk mini turnuva (INTRO -> 3x PLAYING_GAME -> BETWEEN_GAMES -> FINAL -> Lobi)
    await emitAck(host, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    await emitAck(g1, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    await emitAck(g2, CLIENT_EVENTS.LOBBY_SET_READY, { isReady: true });
    const tStart = await emitAck(host, CLIENT_EVENTS.TOURNAMENT_START, {
      gameIds: [SECRET_COUNTER_GAME_ID, SECRET_COUNTER_GAME_ID, SECRET_COUNTER_GAME_ID],
    });
    if (!tStart.ok) {
      throw new Error(`Turnuva başlatılamadı: ${tStart.error.message}`);
    }

    for (let idx = 0; idx < 3; idx += 1) {
      const cont = await emitAck(host, CLIENT_EVENTS.TOURNAMENT_CONTINUE, {});
      if (!cont.ok) {
        throw new Error(`Turnuva oyun #${idx + 1} devam ettirilemedi: ${cont.error.message}`);
      }
      const inc = await emitAck(host, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'INCREMENT' },
      });
      const end = await emitAck(host, CLIENT_EVENTS.GAME_ACTION, {
        action: { type: 'END_GAME' },
      });
      if (!inc.ok || !end.ok) {
        throw new Error(`Turnuva oyun #${idx + 1} tamamlanamadı.`);
      }
    }

    const finalRoom = app.roomService.getPublicRoomState(socialRoomCode);
    if (finalRoom?.tournament?.phase !== 'FINAL') {
      throw new Error(`Turnuva FINAL fazına ulaşmadı: ${finalRoom?.tournament?.phase}`);
    }

    const backToLobby = await emitAck(host, CLIENT_EVENTS.GAME_RETURN_TO_LOBBY, {});
    if (!backToLobby.ok) {
      throw new Error(`Turnuva sonrası lobiye dönülemedi: ${backToLobby.error.message}`);
    }
    await emitAck(g2, CLIENT_EVENTS.ROOM_LEAVE, {});
    await emitAck(g1, CLIENT_EVENTS.ROOM_LEAVE, {});
    await emitAck(host, CLIENT_EVENTS.ROOM_LEAVE, {});
    console.log(
      '[smoke] ✓ Sosyal özellikler (avatar/renk, tepki, rastgele oyun) ve 3 oyunluk mini turnuva OK',
    );
  } finally {
    for (const c of clients) {
      c.disconnect();
    }
    await app.close({ notifyClients: false });
  }
}

const arg = process.argv[2];
if (arg && /^https?:\/\//i.test(arg.trim())) {
  runRemoteSmoke(arg).catch((error) => {
    console.error('[smoke] BAŞARISIZ:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
} else {
  runFullLocalSmoke().catch((error) => {
    console.error('[smoke] BAŞARISIZ:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
