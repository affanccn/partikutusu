import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  TIMING_COUNTDOWN_MS,
  TIMING_GAME_ID,
  TIMING_REVEAL_DURATION_MS,
  TIMING_TOTAL_ROUNDS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createTimingGame } from '../games/timingGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Dakik (timing) birim testleri', () => {
  it('sunucu saatine göre zamanlama, tolerans, gizlilik ve 6 turluk oyun akışı çalışır', () => {
    let clock = 5_000_000;
    const game = createTimingGame({
      nextInt: () => 20, // targetMs = 20 * 500 = 10_000 ms
      now: () => clock,
    });
    const players = makePlayers(3);
    let state = game.createInitialState(players);

    expect(state.phase).toBe('COUNTDOWN');
    expect(state.targetMs).toBe(10_000);
    const firstHideAfterMs = state.hideAfterMs;

    // COUNTDOWN sırasında DUR basılamaz
    const earlyStop = game.handleAction(state, 'p1', { type: 'STOP' });
    expect(earlyStop.ok).toBe(false);

    // COUNTDOWN -> RUNNING
    clock += TIMING_COUNTDOWN_MS;
    state = game.onTick!(state, TIMING_COUNTDOWN_MS);
    expect(state.phase).toBe('RUNNING');
    expect(state.startedAt).toBe(clock);

    // p1 hedefe 20ms uzaklıkta (<=50ms tolerans -> effectiveDiff=0 -> 1. sıra +3)
    clock += 10_020;
    state = (
      game.handleAction(state, 'p1', { type: 'STOP' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // Gizlilik: RUNNING sürerken diğerlerinin süreleri publicState ve başkasının privateState'ine sızmaz
    const pubMid = game.getPublicState(state);
    expect(pubMid.reveal).toBeNull();
    expect(pubMid.stoppedCount).toBe(1);
    expect(game.getPrivateState(state, 'p1')?.myElapsedMs).toBe(10_020);
    expect(game.getPrivateState(state, 'p2')?.myElapsedMs).toBeNull();

    // p2 hedeften 200ms şaşar (2. sıra +2)
    clock += 180; // elapsed = 10_200
    state = (
      game.handleAction(state, 'p2', { type: 'STOP' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // p3 hedeften 1000ms şaşar (3. sıra +1), herkes durunca erken REVEAL'a geçer
    clock += 800; // elapsed = 11_000
    state = (
      game.handleAction(state, 'p3', { type: 'STOP' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(3);
    expect(state.scores.p2).toBe(2);
    expect(state.scores.p3).toBe(1);
    expect(game.getPublicState(state).reveal?.find((r) => r.playerId === 'p1')?.rank).toBe(1);

    // Sonraki turlarda sayaç daha erken gizlenir ve 6. tur sonunda GAME_OVER olur
    for (let r = 1; r < TIMING_TOTAL_ROUNDS; r += 1) {
      clock += TIMING_REVEAL_DURATION_MS;
      state = game.onTick!(state, TIMING_REVEAL_DURATION_MS);
      expect(state.phase).toBe('COUNTDOWN');
      if (r === TIMING_TOTAL_ROUNDS - 1) {
        expect(state.hideAfterMs).toBeLessThan(firstHideAfterMs);
      }

      clock += TIMING_COUNTDOWN_MS;
      state = game.onTick!(state, TIMING_COUNTDOWN_MS);
      expect(state.phase).toBe('RUNNING');

      clock += 10_000;
      for (const p of players) {
        state = (
          game.handleAction(state, p.id, { type: 'STOP' }) as {
            ok: true;
            state: typeof state;
          }
        ).state;
      }
      expect(state.phase).toBe('REVEAL');
    }

    clock += TIMING_REVEAL_DURATION_MS;
    state = game.onTick!(state, TIMING_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
  });

  it('yetersiz oyuncuda başlatmaz ve maksimum 4 oyuncu sınırı uygular', () => {
    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const p1 = service.createRoom('Ali', 's1');
    service.selectGame('s1', TIMING_GAME_ID);

    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );

    service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);
    service.joinRoom(p1.roomCode, 'Can', 's3');
    service.setReady('s3', true);
    service.joinRoom(p1.roomCode, 'Ece', 's4');
    service.setReady('s4', true);
    service.joinRoom(p1.roomCode, 'Deniz', 's5');
    service.setReady('s5', true);

    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.TOO_MANY_PLAYERS }),
    );
    service.destroy();
  });
});
