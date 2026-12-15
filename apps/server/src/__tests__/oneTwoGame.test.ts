import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  ONE_TWO_COLLISION_MS,
  ONE_TWO_COUNTDOWN_MS,
  ONE_TWO_GAME_ID,
  ONE_TWO_HAND_RESULT_MS,
  ONE_TWO_TOTAL_HANDS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createOneTwoGame } from '../games/oneTwoGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Bir İki (one-two) birim testleri', () => {
  it('çarpışma kuralı, elenme, puanlama ve 5 el sonunda GAME_OVER akışı çalışır', () => {
    let clock = 7_000_000;
    const game = createOneTwoGame({ now: () => clock });
    const players = makePlayers(3);
    let state = game.createInitialState(players);

    expect(state.phase).toBe('COUNTDOWN');

    // COUNTDOWN -> ACTIVE
    clock += ONE_TWO_COUNTDOWN_MS;
    state = game.onTick!(state, ONE_TWO_COUNTDOWN_MS);
    expect(state.phase).toBe('ACTIVE');

    // p1 basar, p2 100ms sonra basar (ONE_TWO_COLLISION_MS=300 içinde!) -> ikisi de çarpışıp elenir, p3 kalır!
    clock += 500;
    state = (
      game.handleAction(state, 'p1', { type: 'PRESS' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // ACTIVE sürerken lastSummary henüz gizli/null (p1'in bastığı anlık detay sızmaz)
    expect(game.getPublicState(state).lastSummary).toBeNull();
    expect(game.getPrivateState(state, 'p1')?.hasPressedThisWave).toBe(true);
    expect(game.getPrivateState(state, 'p2')?.hasPressedThisWave).toBe(false);

    clock += Math.min(100, ONE_TWO_COLLISION_MS - 50);
    state = (
      game.handleAction(state, 'p2', { type: 'PRESS' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // Tek kalan p3 eli kazanır -> HAND_RESULT ve p3 (+1 x 2 elenen + 2 el kazanan bonusu = 4 puan) alır!
    expect(state.phase).toBe('HAND_RESULT');
    expect(state.lastSummary?.reason).toBe('collision');
    expect(state.lastSummary?.handWinnerId).toBe('p3');
    expect(state.scores.p3).toBe(4);
    expect(state.scores.p1).toBe(0);
    expect(state.scores.p2).toBe(0);

    // Kalan 4 eli oynat: çarpışma olmadan en son basan elenir
    for (let h = 1; h < ONE_TWO_TOTAL_HANDS; h += 1) {
      clock += ONE_TWO_HAND_RESULT_MS;
      state = game.onTick!(state, ONE_TWO_HAND_RESULT_MS);
      expect(state.phase).toBe('COUNTDOWN');

      // Dalga 1: 3 oyuncudan en son basan elenir
      clock += ONE_TWO_COUNTDOWN_MS;
      state = game.onTick!(state, ONE_TWO_COUNTDOWN_MS);
      clock += 400;
      state = (
        game.handleAction(state, 'p1', { type: 'PRESS' }) as { ok: true; state: typeof state }
      ).state;
      clock += 400;
      state = (
        game.handleAction(state, 'p2', { type: 'PRESS' }) as { ok: true; state: typeof state }
      ).state;
      clock += 400;
      state = (
        game.handleAction(state, 'p3', { type: 'PRESS' }) as { ok: true; state: typeof state }
      ).state;
      expect(state.phase).toBe('WAVE_RESULT');
      expect(state.lastSummary?.reason).toBe('last_presser');
      expect(state.lastSummary?.eliminatedIds).toEqual(['p3']);

      // Dalga 2: kalan 2 oyuncudan biri elenir -> HAND_RESULT
      clock += 3_500;
      state = game.onTick!(state, 3_500);
      expect(state.phase).toBe('ACTIVE');
      clock += 400;
      state = (
        game.handleAction(state, 'p1', { type: 'PRESS' }) as { ok: true; state: typeof state }
      ).state;
      clock += 400;
      state = (
        game.handleAction(state, 'p2', { type: 'PRESS' }) as { ok: true; state: typeof state }
      ).state;
      expect(state.phase).toBe('HAND_RESULT');
    }

    clock += ONE_TWO_HAND_RESULT_MS;
    state = game.onTick!(state, ONE_TWO_HAND_RESULT_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
  });

  it('3 oyuncudan az iken başlatılmaz', () => {
    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const p1 = service.createRoom('Ali', 's1');
    service.selectGame('s1', ONE_TWO_GAME_ID);
    service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);

    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
