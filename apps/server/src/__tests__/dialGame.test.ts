import { describe, expect, it } from 'vitest';
import {
  DIAL_CLUE_DURATION_MS,
  DIAL_GAME_ID,
  DIAL_PAIRS,
  ERROR_CODES,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { computeDialPointsForDiff, createDialGame } from '../games/dialGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Ayar (dial) birim testleri', () => {
  it('zıt kavram bankasında en az 25 çift bulunur ve mesafe puanlaması doğrudur', () => {
    expect(DIAL_PAIRS.length).toBeGreaterThanOrEqual(25);
    expect(computeDialPointsForDiff(0)).toBe(4);
    expect(computeDialPointsForDiff(5)).toBe(4);
    expect(computeDialPointsForDiff(6)).toBe(3);
    expect(computeDialPointsForDiff(10)).toBe(3);
    expect(computeDialPointsForDiff(20)).toBe(2);
    expect(computeDialPointsForDiff(30)).toBe(1);
    expect(computeDialPointsForDiff(31)).toBe(0);
  });

  it('hedef gizliliği korunur, tüm turlar oynanır ve anlatıcı ortalama/2 puan alır', () => {
    const clock = 1_000_000;
    const game = createDialGame({
      nextInt: (min, max) => (min === 0 && max === 100 ? 50 : min),
      now: () => clock,
    });
    const players = makePlayers(3);
    let state = game.createInitialState(players);

    expect(state.phase).toBe('CLUE');
    const narrator1 = state.narratorOrder[0]!;
    const others1 = players.map((p) => p.id).filter((id) => id !== narrator1);

    // Gizlilik: CLUE aşamasında public state ve tahmincilerin private state'inde targetValue YOK
    const pubClue = game.getPublicState(state);
    expect(pubClue.reveal).toBeNull();
    expect(JSON.stringify(pubClue)).not.toContain('"targetValue":50');
    expect(game.getPrivateState(state, narrator1)?.targetValue).toBe(50);
    expect(game.getPrivateState(state, others1[0]!)?.targetValue).toBeNull();

    // Tahminci ipucu yazamaz
    expect(game.handleAction(state, others1[0]!, { type: 'SUBMIT_CLUE', clue: 'Kahve' }).ok).toBe(
      false,
    );

    // Anlatıcı tek kelime ipucu gönderir -> GUESSING
    state = (
      game.handleAction(state, narrator1, { type: 'SUBMIT_CLUE', clue: 'Ilık' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('GUESSING');
    expect(game.getPrivateState(state, others1[0]!)?.targetValue).toBeNull();
    expect(game.getPublicState(state).reveal).toBeNull();

    // Tahminciler 52 (±5 -> 4 puan) ve 65 (±20 -> 2 puan) kilitler -> ortalama 3 -> anlatıcı +1.5
    state = (
      game.handleAction(state, others1[0]!, { type: 'LOCK_GUESS', value: 52 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, others1[1]!, { type: 'LOCK_GUESS', value: 65 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('REVEAL');
    expect(state.reveal?.targetValue).toBe(50);
    expect(state.scores[others1[0]!]).toBe(4);
    expect(state.scores[others1[1]!]).toBe(2);
    expect(state.scores[narrator1]).toBe(1.5);

    // 2. ve 3. turları tamamla -> GAME_OVER
    for (let r = 1; r < 3; r += 1) {
      state = (
        game.handleAction(state, 'p1', { type: 'NEXT_ROUND' }, { hostPlayerId: 'p1' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      const nId = state.narratorOrder[r]!;
      const guessers = players.map((p) => p.id).filter((id) => id !== nId);
      state = (
        game.handleAction(state, nId, { type: 'SUBMIT_CLUE', clue: 'Deneme' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      for (const gid of guessers) {
        state = (
          game.handleAction(state, gid, { type: 'LOCK_GUESS', value: 50 }) as {
            ok: true;
            state: typeof state;
          }
        ).state;
      }
      expect(state.phase).toBe('REVEAL');
    }

    state = (
      game.handleAction(state, 'p1', { type: 'NEXT_ROUND' }, { hostPlayerId: 'p1' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
  });

  it('anlatıcı zaman aşımında/kalıcı çıkışta tur kilitlenmez ve RoomService min oyuncu kontrolü çalışır', () => {
    let clock = 1_000_000;
    const game = createDialGame({ now: () => clock });
    let state = game.createInitialState(makePlayers(3));

    expect(game.onTick!(state, 500)).toBe(state);
    clock += DIAL_CLUE_DURATION_MS;
    state = game.onTick!(state, DIAL_CLUE_DURATION_MS);
    expect(state.phase).toBe('REVEAL');
    expect(state.reveal?.narratorPoints).toBe(0);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const p1 = service.createRoom('Ali', 's1');
    service.selectGame('s1', DIAL_GAME_ID);
    service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);

    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
