import { afterEach, describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  MAFIA_DAY_RESULT_MS,
  MAFIA_MORNING_MS,
  MAFIA_ROLE_REVEAL_MS,
  type GamePlayerInfo,
  type MafiaGamePrivateState,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createMafiaGame } from '../games/mafiaGame';
import { GameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    nickname: `Oyuncu${idx + 1}`,
  }));
}

function makeDeterministicMafia(initialNow = 1_000_000) {
  let currentNow = initialNow;
  const game = createMafiaGame({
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

describe('mafiaGame birim testleri', () => {
  const servicesToDestroy: RoomService[] = [];

  afterEach(() => {
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
  });

  it('5-12 oyuncu için rol sayıları doğrudur ve public/yabancı private state rol sızdırmaz', () => {
    const { game } = makeDeterministicMafia();

    for (const [count, expectedMafia] of [
      [5, 1],
      [6, 1],
      [7, 2],
      [9, 2],
      [10, 3],
      [12, 3],
    ] as const) {
      const players = makePlayers(count);
      const state = game.createInitialState(players, {
        discussionDurationSeconds: 120,
        nightDurationSeconds: 45,
        votingDurationSeconds: 30,
        enableSpecialRoles: true,
        revealRoleOnDeath: true,
      });

      const roles = players.map((p) => game.getPrivateState(state, p.id)!.role);
      expect(roles.filter((r) => r === 'mafia')).toHaveLength(expectedMafia);
      expect(roles.filter((r) => r === 'doctor')).toHaveLength(1);
      expect(roles.filter((r) => r === 'detective')).toHaveLength(1);
      expect(roles.filter((r) => r === 'villager')).toHaveLength(count - expectedMafia - 2);

      const pub = game.getPublicState(state);
      expect(pub.allRolesByPlayerId).toBeNull();
      expect('rolesByPlayerId' in pub).toBe(false);
    }

    const noSpecialState = game.createInitialState(makePlayers(6), {
      discussionDurationSeconds: 60,
      nightDurationSeconds: 30,
      votingDurationSeconds: 30,
      enableSpecialRoles: false,
      revealRoleOnDeath: false,
    });
    const noSpecialRoles = Object.values(noSpecialState.rolesByPlayerId);
    expect(noSpecialRoles.filter((r) => r === 'mafia')).toHaveLength(1);
    expect(noSpecialRoles.filter((r) => r === 'villager')).toHaveLength(5);
  });

  it('gece eylemleri, sahte kasaba hedefinin etkisizliği, doktor koruması, dedektif ve mafya hazır sayacı çalışır', () => {
    const { game, advanceTime } = makeDeterministicMafia();
    const players = makePlayers(7); // 2 mafya, 1 doktor, 1 dedektif, 3 kasaba
    let state = game.createInitialState(players, {
      discussionDurationSeconds: 60,
      nightDurationSeconds: 30,
      votingDurationSeconds: 30,
      enableSpecialRoles: true,
      revealRoleOnDeath: true,
    });

    // onTick süre dolmadan aynı referans
    advanceTime(5_000);
    expect(game.onTick!(state, 5_000)).toBe(state);

    advanceTime(MAFIA_ROLE_REVEAL_MS - 5_000);
    state = game.onTick!(state, 5_000);
    expect(state.phase).toBe('NIGHT');
    const nightPub = game.getPublicState(state);
    expect(nightPub.dayResult).toBeNull();
    expect('mafiaVotesByPlayerId' in nightPub).toBe(false);
    expect('doctorProtectTargetId' in nightPub).toBe(false);
    expect('dayVotesByVoterId' in nightPub).toBe(false);

    const mafias = players.filter((p) => state.rolesByPlayerId[p.id] === 'mafia');
    const doctor = players.find((p) => state.rolesByPlayerId[p.id] === 'doctor')!;
    const detective = players.find((p) => state.rolesByPlayerId[p.id] === 'detective')!;
    const villagers = players.filter((p) => state.rolesByPlayerId[p.id] === 'villager');

    // Mafyalar birbirini görür, diğerleri görmez
    expect(game.getPrivateState(state, mafias[0]!.id)?.fellowMafiaIds).toEqual([mafias[1]!.id]);
    expect(game.getPrivateState(state, doctor.id)?.fellowMafiaIds).toEqual([]);
    expect(game.getPrivateState(state, villagers[0]!.id)?.fellowMafiaIds).toEqual([]);

    // Mafya 0 oy verir -> hazır sayacı 1 olur; oy değiştirince sayaç 1'de kalır!
    state = (
      game.handleAction(state, mafias[0]!.id, {
        type: 'NIGHT_KILL_VOTE',
        targetPlayerId: villagers[0]!.id,
      }) as { ok: true; state: typeof state }
    ).state;
    expect(game.getPublicState(state).nightReadyCount).toBe(1);
    expect(game.getPrivateState(state, mafias[1]!.id)?.mafiaVotesByPlayerId[mafias[0]!.id]).toBe(
      villagers[0]!.id,
    );
    expect(game.getPrivateState(state, doctor.id)?.mafiaVotesByPlayerId).toEqual({});

    state = (
      game.handleAction(state, mafias[0]!.id, {
        type: 'NIGHT_KILL_VOTE',
        targetPlayerId: villagers[1]!.id,
      }) as { ok: true; state: typeof state }
    ).state;
    expect(game.getPublicState(state).nightReadyCount).toBe(1);

    // Mafya 1 farklı hedef seçer (beraberlik -> rng min = index 0 -> villagers[1]!)
    state = (
      game.handleAction(state, mafias[1]!.id, {
        type: 'NIGHT_KILL_VOTE',
        targetPlayerId: villagers[2]!.id,
      }) as { ok: true; state: typeof state }
    ).state;
    expect(game.getPublicState(state).nightReadyCount).toBe(2);

    // Doktor villagers[1]'i korur -> kurban kurtulmalı!
    state = (
      game.handleAction(state, doctor.id, {
        type: 'NIGHT_PROTECT',
        targetPlayerId: villagers[1]!.id,
      }) as { ok: true; state: typeof state }
    ).state;

    // Dedektif mafias[0]'ı araştırır -> sonucu yalnızca kendi private state'inde görür
    state = (
      game.handleAction(state, detective.id, {
        type: 'NIGHT_INVESTIGATE',
        targetPlayerId: mafias[0]!.id,
      }) as { ok: true; state: typeof state }
    ).state;
    expect(game.getPrivateState(state, detective.id)?.investigations).toHaveLength(1);
    expect(game.getPrivateState(state, detective.id)?.investigations[0]?.result).toBe('mafia');
    expect(game.getPrivateState(state, villagers[0]!.id)?.investigations).toEqual([]);

    // Kasaba halkı sahte bir targetPlayerId gönderir -> yok sayılır, gece erken biter!
    for (const v of villagers) {
      state = (
        game.handleAction(state, v.id, {
          type: 'NIGHT_SLEEP',
          targetPlayerId: mafias[0]!.id,
        }) as { ok: true; state: typeof state }
      ).state;
    }

    expect(state.phase).toBe('MORNING');
    expect(state.morningSummary?.killedPlayerId).toBeNull();
    expect(state.morningSummary?.message).toBe('Gece kimse ölmedi.');
  });

  it('doktor art arda aynı kişiyi koruyamaz, gece ölümü sonrası ölen eylem/oy/skip yapamaz', () => {
    const { game, advanceTime } = makeDeterministicMafia();
    const players = makePlayers(5); // 1 mafya, 1 doktor, 1 dedektif, 2 kasaba
    let state = game.createInitialState(players);
    advanceTime(MAFIA_ROLE_REVEAL_MS);
    state = game.onTick!(state, MAFIA_ROLE_REVEAL_MS);

    const mafia = players.find((p) => state.rolesByPlayerId[p.id] === 'mafia')!;
    const doctor = players.find((p) => state.rolesByPlayerId[p.id] === 'doctor')!;
    const detective = players.find((p) => state.rolesByPlayerId[p.id] === 'detective')!;
    const villagers = players.filter((p) => state.rolesByPlayerId[p.id] === 'villager');

    // Gece 1: Mafya villagers[0]'ı vurur, doktor kendini korur -> villagers[0] ölür
    state = (
      game.handleAction(state, mafia.id, {
        type: 'NIGHT_KILL_VOTE',
        targetPlayerId: villagers[0]!.id,
      }) as { ok: true; state: typeof state }
    ).state;
    state = (
      game.handleAction(state, doctor.id, {
        type: 'NIGHT_PROTECT',
        targetPlayerId: doctor.id,
      }) as { ok: true; state: typeof state }
    ).state;
    state = (
      game.handleAction(state, detective.id, {
        type: 'NIGHT_INVESTIGATE',
        targetPlayerId: villagers[1]!.id,
      }) as { ok: true; state: typeof state }
    ).state;
    for (const v of villagers) {
      state = (
        game.handleAction(state, v.id, { type: 'NIGHT_SLEEP' }) as { ok: true; state: typeof state }
      ).state;
    }

    expect(state.phase).toBe('MORNING');
    expect(state.morningSummary?.killedPlayerId).toBe(villagers[0]!.id);
    // Ölen oyuncu başkalarının gizli rollerini görmez
    expect(game.getPrivateState(state, villagers[0]!.id)?.isAlive).toBe(false);
    expect(game.getPrivateState(state, villagers[0]!.id)?.fellowMafiaIds).toEqual([]);
    // Dedektif masum oyuncu için 'innocent' sonucu alır
    expect(game.getPrivateState(state, detective.id)?.investigations).toEqual([
      {
        nightNumber: 1,
        targetId: villagers[1]!.id,
        targetNickname: villagers[1]!.nickname,
        result: 'innocent',
      },
    ]);

    // MORNING -> DISCUSSION
    advanceTime(MAFIA_MORNING_MS);
    state = game.onTick!(state, MAFIA_MORNING_MS);
    expect(state.phase).toBe('DISCUSSION');

    // Ölen oyuncu SKIP_TO_VOTE yapamaz
    const deadSkip = game.handleAction(state, villagers[0]!.id, { type: 'SKIP_TO_VOTE' });
    expect(deadSkip.ok).toBe(false);

    // Hayattaki 4 kişiden 3'ü (>50%: floor(4/2)+1 = 3) host olmayanlar dahil SKIP_TO_VOTE basınca VOTING başlar
    state = (
      game.handleAction(state, doctor.id, { type: 'SKIP_TO_VOTE' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, detective.id, { type: 'SKIP_TO_VOTE' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('DISCUSSION');
    state = (
      game.handleAction(state, villagers[1]!.id, { type: 'SKIP_TO_VOTE' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('VOTING');
    const votingPub = game.getPublicState(state);
    expect(votingPub.dayResult).toBeNull();
    expect('dayVotesByVoterId' in votingPub).toBe(false);
    expect('mafiaVotesByPlayerId' in votingPub).toBe(false);
    expect('doctorProtectTargetId' in votingPub).toBe(false);

    // Ölen oyuncu oy kullanamaz
    const deadVote = game.handleAction(state, villagers[0]!.id, {
      type: 'CAST_VOTE',
      targetPlayerId: mafia.id,
    });
    expect(deadVote.ok).toBe(false);

    // Gündüz oylamasında 2-2 beraberlik -> kimse elenmez
    state = (
      game.handleAction(state, doctor.id, { type: 'CAST_VOTE', targetPlayerId: mafia.id }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, detective.id, { type: 'CAST_VOTE', targetPlayerId: mafia.id }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, mafia.id, { type: 'CAST_VOTE', targetPlayerId: doctor.id }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, villagers[1]!.id, {
        type: 'CAST_VOTE',
        targetPlayerId: doctor.id,
      }) as { ok: true; state: typeof state }
    ).state;

    expect(state.phase).toBe('DAY_RESULT');
    expect(state.dayResult?.eliminatedPlayerId).toBeNull();

    // DAY_RESULT -> NIGHT 2: Doktor art arda kendini koruyamaz!
    advanceTime(MAFIA_DAY_RESULT_MS);
    state = game.onTick!(state, MAFIA_DAY_RESULT_MS);
    expect(state.phase).toBe('NIGHT');

    const repeatProtect = game.handleAction(state, doctor.id, {
      type: 'NIGHT_PROTECT',
      targetPlayerId: doctor.id,
    });
    expect(repeatProtect.ok).toBe(false);
    if (!repeatProtect.ok) {
      expect(repeatProtect.code).toBe(ERROR_CODES.INVALID_ACTION);
    }

    // Ölen oyuncu 2. gecede gece eylemi yapamaz
    const deadNight = game.handleAction(state, villagers[0]!.id, { type: 'NIGHT_SLEEP' });
    expect(deadNight.ok).toBe(false);
    if (!deadNight.ok) {
      expect(deadNight.code).toBe(ERROR_CODES.INVALID_ACTION);
    }

    // Dedektif 2. gecede ikinci bir araştırma yapar -> liste 2 kayda ulaşır
    state = (
      game.handleAction(state, detective.id, {
        type: 'NIGHT_INVESTIGATE',
        targetPlayerId: mafia.id,
      }) as { ok: true; state: typeof state }
    ).state;
    expect(game.getPrivateState(state, detective.id)?.investigations).toHaveLength(2);
    expect(game.getPrivateState(state, detective.id)?.investigations[1]?.result).toBe('mafia');
  });

  it('kazanma koşulları (gece sonu mafya galibiyeti ve gündüz sonu kasaba galibiyeti) çalışır', () => {
    const { game, advanceTime } = makeDeterministicMafia();
    const players = makePlayers(5); // 1 mafya, 4 kasaba tarafı
    let state = game.createInitialState(players);
    advanceTime(MAFIA_ROLE_REVEAL_MS);
    state = game.onTick!(state, MAFIA_ROLE_REVEAL_MS);

    const mafia = players.find((p) => state.rolesByPlayerId[p.id] === 'mafia')!;
    const others = players.filter((p) => p.id !== mafia.id);

    // Gece 1 -> DISCUSSION -> VOTING'de mafyayı ele -> KASABA kazanır
    advanceTime(45_000);
    state = game.onTick!(state, 45_000);
    advanceTime(MAFIA_MORNING_MS);
    state = game.onTick!(state, MAFIA_MORNING_MS);
    advanceTime(120_000);
    state = game.onTick!(state, 120_000);
    expect(state.phase).toBe('VOTING');

    for (const p of others) {
      state = (
        game.handleAction(state, p.id, { type: 'CAST_VOTE', targetPlayerId: mafia.id }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }
    state = (
      game.handleAction(state, mafia.id, { type: 'CAST_VOTE', targetPlayerId: others[0]!.id }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('GAME_OVER');
    expect(state.winner).toBe('town');
    expect(game.getPublicState(state).allRolesByPlayerId).toEqual(state.rolesByPlayerId);

    // Gece sonu mafya kazanması (2 kişi kalınca: 1 mafya >= 1 kasaba)
    let state2 = game.createInitialState(players, {
      discussionDurationSeconds: 60,
      nightDurationSeconds: 30,
      votingDurationSeconds: 30,
      enableSpecialRoles: false,
      revealRoleOnDeath: true,
    });
    const m2 = players.find((p) => state2.rolesByPlayerId[p.id] === 'mafia')!;
    const o2 = players.filter((p) => p.id !== m2.id);
    // 2 kasabalıyı kalıcı çıkar -> 1 mafya vs 2 kasabalı kalır
    state2 = game.onPlayerLeave!(state2, o2[0]!.id, true);
    state2 = game.onPlayerLeave!(state2, o2[1]!.id, true);
    advanceTime(MAFIA_ROLE_REVEAL_MS);
    state2 = game.onTick!(state2, MAFIA_ROLE_REVEAL_MS);
    // Gece mafya o2[2]'yi vurur -> 1 mafya vs 1 kasaba -> MAFYA kazanır!
    state2 = (
      game.handleAction(state2, m2.id, { type: 'NIGHT_KILL_VOTE', targetPlayerId: o2[2]!.id }) as {
        ok: true;
        state: typeof state2;
      }
    ).state;
    state2 = (
      game.handleAction(state2, o2[2]!.id, { type: 'NIGHT_SLEEP' }) as {
        ok: true;
        state: typeof state2;
      }
    ).state;
    state2 = (
      game.handleAction(state2, o2[3]!.id, { type: 'NIGHT_SLEEP' }) as {
        ok: true;
        state: typeof state2;
      }
    ).state;
    expect(state2.phase).toBe('GAME_OVER');
    expect(state2.winner).toBe('mafia');
  });

  it('RoomService minPlayersToContinue (3) ve reconnect private state geri getirme çalışır', () => {
    const notices: string[] = [];
    const registry = new GameRegistry();
    registry.register(createMafiaGame({ nextInt: (min) => min }));

    const service = new RoomService(registry, loadConfig(), {
      onRoomNotice: (_code, msg) => notices.push(msg),
    });
    servicesToDestroy.push(service);

    const p1 = service.createRoom('A', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'B', 's2');
    service.joinRoom(p1.roomCode, 'C', 's3');
    service.joinRoom(p1.roomCode, 'D', 's4');
    service.joinRoom(p1.roomCode, 'E', 's5');

    for (const s of ['s2', 's3', 's4', 's5']) {
      service.setReady(s, true);
    }
    service.startGame('s1');

    // p2 kopup reconnect olunca rolü korunur
    service.handleDisconnect('s2');
    const rec = service.reconnectPlayer(p1.roomCode, p2.playerId, p2.sessionToken, 's2-new');
    expect((rec.gamePrivate?.state as MafiaGamePrivateState).role).toBeTruthy();

    // 5 -> 4 -> 3 kişiye inince oyun devam eder (1 mafya + 2 kasaba kaldığından GAME_OVER olmaz)
    const room = service.getRoom(p1.roomCode)!;
    const mod = registry.get('mafia-game')!;
    const playerSockets = [
      { id: p1.playerId, socket: 's1' },
      { id: p2.playerId, socket: 's2-new' },
      { id: room.players.get(Array.from(room.players.keys())[2]!)!.id, socket: 's3' },
      { id: room.players.get(Array.from(room.players.keys())[3]!)!.id, socket: 's4' },
      { id: room.players.get(Array.from(room.players.keys())[4]!)!.id, socket: 's5' },
    ];
    const nonMafiaSockets = playerSockets.filter((entry) => {
      const priv = mod.getPrivateState(room.gameState, entry.id) as MafiaGamePrivateState;
      return priv.role !== 'mafia';
    });

    service.leaveRoom(nonMafiaSockets[0]!.socket);
    expect(service.getRoom(p1.roomCode)?.phase).toBe('playing');

    service.leaveRoom(nonMafiaSockets[1]!.socket);
    expect(service.getRoom(p1.roomCode)?.phase).toBe('playing');
    expect(service.getRoom(p1.roomCode)?.players.size).toBe(3);

    // 3 -> 2 düşüşünde minPlayersToContinue (3) devreye girer ve oyun koşulsuz lobiye döner
    service.leaveRoom(nonMafiaSockets[2]!.socket);
    expect(service.getRoom(p1.roomCode)?.phase).toBe('lobby');
    expect(notices).toHaveLength(1);
  });

  it('özel oylama süresi (votingDurationSeconds) ayarı VOTING faz süresini belirler', () => {
    const { game, advanceTime } = makeDeterministicMafia();
    let state = game.createInitialState(makePlayers(5), {
      discussionDurationSeconds: 60,
      nightDurationSeconds: 30,
      votingDurationSeconds: 45,
      enableSpecialRoles: true,
      revealRoleOnDeath: true,
    });

    advanceTime(MAFIA_ROLE_REVEAL_MS);
    state = game.onTick!(state, MAFIA_ROLE_REVEAL_MS);
    advanceTime(30_000);
    state = game.onTick!(state, 30_000);
    advanceTime(MAFIA_MORNING_MS);
    state = game.onTick!(state, MAFIA_MORNING_MS);
    expect(state.phase).toBe('DISCUSSION');

    advanceTime(60_000);
    state = game.onTick!(state, 60_000);
    expect(state.phase).toBe('VOTING');
    expect(state.phaseEndsAt).toBe(state.clockMs + 45_000);
  });
});
