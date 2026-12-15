import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  THIS_OR_THAT_DILEMMAS,
  THIS_OR_THAT_GAME_ID,
  THIS_OR_THAT_TOTAL_ROUNDS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createThisOrThatGame } from '../games/thisOrThatGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Bu mu O mu? (this-or-that) birim testleri', () => {
  it('ikilem bankasında en az 40 soru bulunur', () => {
    expect(THIS_OR_THAT_DILEMMAS.length).toBeGreaterThanOrEqual(40);
  });

  it('10 tur oynanır, gizlilik korunur ve zevk ikizi doğru hesaplanır', () => {
    const game = createThisOrThatGame({
      nextInt: (_min, max) => max,
      now: () => 2_000_000,
    });
    let state = game.createInitialState(makePlayers(3));

    for (let r = 0; r < THIS_OR_THAT_TOTAL_ROUNDS; r += 1) {
      // p1 ve p2 her tur A seçer (%100 zevk ikizi), p3 hep B seçer
      state = (
        game.handleAction(state, 'p1', { type: 'SELECT_SIDE', side: 'A' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      // CHOOSING aşamasında taraf seçimleri sızmaz
      expect(game.getPublicState(state).reveal).toBeNull();
      expect(game.getPrivateState(state, 'p2')?.mySide).toBeNull();

      state = (
        game.handleAction(state, 'p2', { type: 'SELECT_SIDE', side: 'A' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      state = (
        game.handleAction(state, 'p3', { type: 'SELECT_SIDE', side: 'B' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;

      expect(state.phase).toBe('REVEAL');
      expect(state.reveal?.sideAPlayers).toHaveLength(2);
      expect(state.reveal?.sideBPlayers).toHaveLength(1);

      state = (
        game.handleAction(state, 'p1', { type: 'NEXT_ROUND' }, { hostPlayerId: 'p1' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
    expect(state.tasteTwins).toHaveLength(1);
    expect(state.tasteTwins[0]?.playerAId).toBe('p1');
    expect(state.tasteTwins[0]?.playerBId).toBe('p2');
    expect(state.tasteTwins[0]?.percent).toBe(100);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', THIS_OR_THAT_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
