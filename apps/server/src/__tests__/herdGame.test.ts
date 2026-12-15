import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  HERD_CHOOSE_DURATION_MS,
  HERD_GAME_ID,
  HERD_QUESTIONS,
  HERD_REVEAL_DURATION_MS,
  HERD_TOTAL_ROUNDS,
  PARTY_PACK_MAX_PLAYERS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createHerdGame } from '../games/herdGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Sürü (herd) birim testleri', () => {
  it('soru bankasında en az 30 soru bulunur', () => {
    expect(HERD_QUESTIONS.length).toBeGreaterThanOrEqual(30);
  });

  it('8 turluk oyun akışı, çoğunluk +1 / kara koyun 0 ve 2-2 beraberlik puanlaması çalışır', () => {
    let clock = 1_000_000;
    const game = createHerdGame({
      nextInt: (min) => min,
      now: () => clock,
    });
    const players = makePlayers(4);
    let state = game.createInitialState(players);

    // Tur 1: p1, p2, p3 -> şık 0 (+1 puan), p4 -> şık 1 (kara koyun, 0 puan)
    state = (
      game.handleAction(state, 'p1', { type: 'SELECT_OPTION', optionIndex: 0 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    // Gizlilik: seçim aşamasında public state ve diğer oyuncunun private state'i seçimi sızdırmaz
    const pubChoosing = game.getPublicState(state);
    expect(pubChoosing.reveal).toBeNull();
    expect(pubChoosing.submittedCount).toBe(1);
    expect(game.getPrivateState(state, 'p2')?.myOptionIndex).toBeNull();
    expect(game.getPrivateState(state, 'p1')?.myOptionIndex).toBe(0);

    // onTick erken çağrılırsa aynı referans döner
    expect(game.onTick!(state, 100)).toBe(state);

    state = (
      game.handleAction(state, 'p2', { type: 'SELECT_OPTION', optionIndex: 0 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p3', { type: 'SELECT_OPTION', optionIndex: 0 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p4', { type: 'SELECT_OPTION', optionIndex: 1 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(1);
    expect(state.scores.p2).toBe(1);
    expect(state.scores.p3).toBe(1);
    expect(state.scores.p4).toBe(0);
    expect(state.reveal?.selections.find((s) => s.playerId === 'p4')?.isBlackSheep).toBe(true);

    // Host dışı NEXT_ROUND reddedilir
    const nonHostNext = game.handleAction(
      state,
      'p2',
      { type: 'NEXT_ROUND' },
      { hostPlayerId: 'p1' },
    );
    expect(nonHostNext.ok).toBe(false);

    // Tur 2: 2-2 beraberlik -> herkes çoğunluk sayılır ve +1 alır
    state = (
      game.handleAction(state, 'p1', { type: 'NEXT_ROUND' }, { hostPlayerId: 'p1' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('CHOOSING');
    expect(state.roundIndex).toBe(1);

    for (const [pid, idx] of [
      ['p1', 0],
      ['p2', 0],
      ['p3', 1],
      ['p4', 1],
    ] as const) {
      state = (
        game.handleAction(state, pid, { type: 'SELECT_OPTION', optionIndex: idx }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }
    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(2);
    expect(state.scores.p4).toBe(1);

    // Kalan turları zaman aşımıyla GAME_OVER'a kadar ilerlet
    for (let r = 2; r < HERD_TOTAL_ROUNDS; r += 1) {
      clock += HERD_REVEAL_DURATION_MS;
      state = game.onTick!(state, HERD_REVEAL_DURATION_MS);
      expect(state.phase).toBe('CHOOSING');
      clock += HERD_CHOOSE_DURATION_MS;
      state = game.onTick!(state, HERD_CHOOSE_DURATION_MS);
      expect(state.phase).toBe('REVEAL');
    }

    clock += HERD_REVEAL_DURATION_MS;
    state = game.onTick!(state, HERD_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
  });

  it('kopan oyuncu oyunu kilitlemez ve RoomService oyuncu sayısı sınırlarını zorlar', () => {
    const clock = 1_000_000;
    const game = createHerdGame({ now: () => clock });
    let state = game.createInitialState(makePlayers(3));

    state = (
      game.handleAction(state, 'p1', { type: 'SELECT_OPTION', optionIndex: 0 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SELECT_OPTION', optionIndex: 0 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    // p3 düşer -> son aktif beklenen düştüğü için tur hemen REVEAL olur
    state = game.onPlayerLeave!(state, 'p3', false);
    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(1);
    expect(state.scores.p2).toBe(1);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const p1 = service.createRoom('Ali', 's1');
    service.selectGame('s1', HERD_GAME_ID);
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);

    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );

    const p3 = service.joinRoom(p1.roomCode, 'Ayşe', 's3');
    service.joinRoom(p1.roomCode, 'Can', 's4');
    service.joinRoom(p1.roomCode, 'Ece', 's5');
    service.setReady('s3', true);
    service.setReady('s4', true);
    service.setReady('s5', true);

    expect(PARTY_PACK_MAX_PLAYERS).toBe(4);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.TOO_MANY_PLAYERS }),
    );
    void p2;
    void p3;
    service.destroy();
  });
});
