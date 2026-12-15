import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  FAUCET_GAME_ID,
  FAUCET_REVEAL_DURATION_MS,
  FAUCET_TOTAL_ROUNDS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createFaucetGame } from '../games/faucetGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Musluk (faucet) birim testleri', () => {
  it('doldurma yüzdesi, taşma cezası, gizlilik ve 6 turluk oyun akışı doğru çalışır', () => {
    let clock = 6_000_000;
    const game = createFaucetGame({
      nextInt: (min, max) => (min === 5 ? 10 : max), // fillDurationMs = 10_000, curtainPercent = 62
      now: () => clock,
    });
    const players = makePlayers(3);
    let state = game.createInitialState(players);

    expect(state.phase).toBe('FILLING');
    expect(state.fillDurationMs).toBe(10_000);
    expect(state.curtainPercent).toBe(62);

    // Üç oyuncu da aynı anda musluğu açar
    for (const p of players) {
      state = (
        game.handleAction(state, p.id, { type: 'START_POUR' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }

    // Gizlilik: FILLING sırasında reveal null ve pourStartedAt sadece kendi private state'inde
    expect(game.getPublicState(state).reveal).toBeNull();
    expect(game.getPrivateState(state, 'p1')?.isPouring).toBe(true);
    expect(game.getPrivateState(state, 'p1')?.pourStartedAt).toBe(clock);

    // p3 %70 doldurur (7_000 ms)
    clock += 7_000;
    state = (
      game.handleAction(state, 'p3', { type: 'STOP_POUR' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // p1 %98 doldurur (9_800 ms) -> en yakın ve taşmamış (+3)
    clock += 2_800;
    state = (
      game.handleAction(state, 'p1', { type: 'STOP_POUR' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // p2 %105 doldurarak taşırır (10_500 ms -> overflowed = true -> 0 puan)
    clock += 700;
    state = (
      game.handleAction(state, 'p2', { type: 'STOP_POUR' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(3);
    expect(state.scores.p3).toBe(2);
    expect(state.scores.p2).toBe(0);
    const p2Entry = game.getPublicState(state).reveal?.find((r) => r.playerId === 'p2');
    expect(p2Entry?.overflowed).toBe(true);
    expect(p2Entry?.rank).toBeNull();

    // Kalan turları tamamla
    for (let r = 1; r < FAUCET_TOTAL_ROUNDS; r += 1) {
      clock += FAUCET_REVEAL_DURATION_MS;
      state = game.onTick!(state, FAUCET_REVEAL_DURATION_MS);
      expect(state.phase).toBe('FILLING');

      for (const p of players) {
        state = (
          game.handleAction(state, p.id, { type: 'START_POUR' }) as {
            ok: true;
            state: typeof state;
          }
        ).state;
      }
      clock += 8_000;
      for (const p of players) {
        state = (
          game.handleAction(state, p.id, { type: 'STOP_POUR' }) as {
            ok: true;
            state: typeof state;
          }
        ).state;
      }
      expect(state.phase).toBe('REVEAL');
    }

    clock += FAUCET_REVEAL_DURATION_MS;
    state = game.onTick!(state, FAUCET_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
  });

  it('yetersiz oyuncuda başlatmaz', () => {
    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', FAUCET_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
