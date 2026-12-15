import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  WHO_SAID_GAME_ID,
  WHO_SAID_QUESTIONS,
  WHO_SAID_REVEAL_DURATION_MS,
  WHO_SAID_TOTAL_ROUNDS,
  WHO_SAID_WRITING_DURATION_MS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createWhoSaidGame } from '../games/whoSaidGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Kim Dedi? (who-said) birim testleri', () => {
  it('soru bankasında en az 30 soru bulunur', () => {
    expect(WHO_SAID_QUESTIONS.length).toBeGreaterThanOrEqual(30);
  });

  it('6 tur akışı, eşleştirme kuralları, +1/+1 puanlama ve gizlilik çalışır', () => {
    let clock = 1_000_000;
    const game = createWhoSaidGame({
      nextInt: (min) => min,
      now: () => clock,
    });
    const players = makePlayers(3);
    let state = game.createInitialState(players);

    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_ANSWER', text: 'Sabah çay içmek' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // WRITING aşamasında public state ve başka oyuncunun private state'inde cevap yok
    expect(JSON.stringify(game.getPublicState(state))).not.toContain('Sabah çay içmek');
    expect(game.getPrivateState(state, 'p2')?.myAnswer).toBeNull();

    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_ANSWER', text: 'Gece yürüyüşü' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p3', { type: 'SUBMIT_ANSWER', text: 'Kahveye tuz atmak' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('MATCHING');
    const pubMatch = game.getPublicState(state);
    expect(pubMatch.answers).toHaveLength(3);
    expect(JSON.stringify(pubMatch)).not.toContain('authorId');

    const p1OwnId = game.getPrivateState(state, 'p1')!.ownAnswerId!;
    const p1Others = state.shuffledAnswers.filter((a) => a.authorId !== 'p1');

    // Kendi cevabını eşleştirmeye çalışan hamle reddedilir
    expect(
      game.handleAction(state, 'p1', {
        type: 'SUBMIT_MATCHES',
        matches: {
          [p1OwnId]: 'p2',
          [p1Others[0]!.id]: 'p3',
        },
      }).ok,
    ).toBe(false);

    // Herkes doğru eşleştirir -> her doğru eşleştirme için eşleştiren +1 ve yazar +1
    for (const pid of ['p1', 'p2', 'p3']) {
      const matches: Record<string, string> = {};
      for (const ans of state.shuffledAnswers) {
        if (ans.authorId !== pid) {
          matches[ans.id] = ans.authorId;
        }
      }
      state = (
        game.handleAction(state, pid, { type: 'SUBMIT_MATCHES', matches }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }

    expect(state.phase).toBe('REVEAL');
    // 3 kişi x 2 doğru eşleştirme = her kişi +2 eşleştirmeden + +2 yazardan = 4 puan
    expect(state.scores.p1).toBe(4);
    expect(state.scores.p2).toBe(4);
    expect(state.scores.p3).toBe(4);

    // Kalan turları süre aşımıyla GAME_OVER'a ilerlet
    for (let r = 1; r < WHO_SAID_TOTAL_ROUNDS; r += 1) {
      clock += WHO_SAID_REVEAL_DURATION_MS;
      state = game.onTick!(state, WHO_SAID_REVEAL_DURATION_MS);
      expect(state.phase).toBe('WRITING');
      clock += WHO_SAID_WRITING_DURATION_MS;
      state = game.onTick!(state, WHO_SAID_WRITING_DURATION_MS);
      expect(state.phase).toBe('REVEAL');
    }

    clock += WHO_SAID_REVEAL_DURATION_MS;
    state = game.onTick!(state, WHO_SAID_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
  });

  it('bağlantısı kopan oyuncu kilitlemez ve RoomService yetersiz oyuncuyu reddeder', () => {
    const game = createWhoSaidGame();
    let state = game.createInitialState(makePlayers(3));
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_ANSWER', text: 'Bir' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_ANSWER', text: 'İki' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = game.onPlayerLeave!(state, 'p3', false);
    expect(state.phase).toBe('MATCHING');

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const p1 = service.createRoom('Ali', 's1');
    service.selectGame('s1', WHO_SAID_GAME_ID);
    service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);

    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
