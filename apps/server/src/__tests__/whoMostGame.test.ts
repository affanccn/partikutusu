import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  WHO_MOST_GAME_ID,
  WHO_MOST_QUESTIONS,
  WHO_MOST_REVEAL_DURATION_MS,
  WHO_MOST_TOTAL_ROUNDS,
  WHO_MOST_VOTE_DURATION_MS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createWhoMostGame } from '../games/whoMostGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Kim Daha? (who-most) birim testleri', () => {
  it('soru bankasında en az 30 soru bulunur', () => {
    expect(WHO_MOST_QUESTIONS.length).toBeGreaterThanOrEqual(30);
  });

  it('çoğunluk tahmini +1, unvan kaydı ve oyların gizliliği korunur', () => {
    let clock = 2_000_000;
    const game = createWhoMostGame({
      nextInt: (_min, max) => max,
      now: () => clock,
    });
    let state = game.createInitialState(makePlayers(3));

    // p1 ve p2 -> p3'e oy verir; sadece p1 doğru tahmin eder (predictedWinnerId: p3)
    state = (
      game.handleAction(state, 'p1', {
        type: 'SUBMIT_VOTE',
        voteTargetId: 'p3',
        predictedWinnerId: 'p3',
      }) as { ok: true; state: typeof state }
    ).state;

    // Gizlilik: VOTING sırasında public state veya diğer oyuncunun private state'i oyu sızdırmaz
    expect(JSON.stringify(game.getPublicState(state))).not.toContain('voteTargetId');
    expect(game.getPrivateState(state, 'p2')?.myVoteTargetId).toBeNull();

    state = (
      game.handleAction(state, 'p2', {
        type: 'SUBMIT_VOTE',
        voteTargetId: 'p3',
        predictedWinnerId: 'p1',
      }) as { ok: true; state: typeof state }
    ).state;
    state = (
      game.handleAction(state, 'p3', {
        type: 'SUBMIT_VOTE',
        voteTargetId: 'p1',
        predictedWinnerId: 'p2',
      }) as { ok: true; state: typeof state }
    ).state;

    expect(state.phase).toBe('REVEAL');
    const pubReveal = game.getPublicState(state);
    // Kimin kime oy verdiği REVEAL'da da ASLA yer almaz
    expect(JSON.stringify(pubReveal.reveal)).not.toContain('voteTargetId');
    expect(pubReveal.reveal?.winnerIds).toEqual(['p3']);
    expect(pubReveal.awards).toHaveLength(1);
    expect(state.scores.p1).toBe(1);
    expect(state.scores.p2).toBe(0);
    expect(state.scores.p3).toBe(0);

    for (let r = 1; r < WHO_MOST_TOTAL_ROUNDS; r += 1) {
      clock += WHO_MOST_REVEAL_DURATION_MS;
      state = game.onTick!(state, WHO_MOST_REVEAL_DURATION_MS);
      clock += WHO_MOST_VOTE_DURATION_MS;
      state = game.onTick!(state, WHO_MOST_VOTE_DURATION_MS);
    }

    clock += WHO_MOST_REVEAL_DURATION_MS;
    state = game.onTick!(state, WHO_MOST_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const p1 = service.createRoom('Ali', 's1');
    service.selectGame('s1', WHO_MOST_GAME_ID);
    service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
