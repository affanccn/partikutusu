import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  ONE_CLUE_GAME_ID,
  ONE_CLUE_REVEAL_DURATION_MS,
  ONE_CLUE_WORDS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createOneClueGame } from '../games/oneClueGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Tek İpucu (one-clue) birim testleri', () => {
  it('kelime bankasında en az 60 kelime bulunur', () => {
    expect(ONE_CLUE_WORDS.length).toBeGreaterThanOrEqual(60);
  });

  it('aynı ipuçları silinir, gizli kelime tahminciye/publicState e sızmaz ve +1 puanlama çalışır', () => {
    let clock = 2_000_000;
    const game = createOneClueGame({
      nextInt: (_min, max) => max,
      now: () => clock,
      words: ['Karpuz', 'Bisiklet', 'Teleskop', 'Volkan'],
    });
    const players = makePlayers(4);
    let state = game.createInitialState(players);

    const guesserId = state.guesserOrder[0]!;
    const givers = players.map((p) => p.id).filter((id) => id !== guesserId);
    const word0 = state.words[0]!;

    // Gizlilik: tahmincinin private state'inde ve public state'te gizli kelime YOK
    expect(game.getPrivateState(state, guesserId)?.secretWord).toBeNull();
    expect(game.getPrivateState(state, givers[0]!)?.secretWord).toBe(word0);
    expect(JSON.stringify(game.getPublicState(state))).not.toContain(word0);

    // İlk iki ipucu aynı (Türkçe/büyük harf normalize ile çakışır) -> ikisi de silinir!
    state = (
      game.handleAction(state, givers[0]!, { type: 'SUBMIT_CLUE', clue: 'Meyve' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, givers[1]!, { type: 'SUBMIT_CLUE', clue: 'meyve' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, givers[2]!, { type: 'SUBMIT_CLUE', clue: 'Kırmızı' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('GUESSING');
    const pubGuess = game.getPublicState(state);
    expect(pubGuess.eliminatedClueCount).toBe(2);
    expect(pubGuess.survivingClues.map((c) => c.clue)).toEqual(['Kırmızı']);
    expect(JSON.stringify(pubGuess)).not.toContain(word0);

    // Tahminci doğru tahmin eder -> tahminci +1, hayatta kalan ipucu sahibi (givers[2]) +1, silinenler 0
    state = (
      game.handleAction(state, guesserId, { type: 'SUBMIT_GUESS', text: word0 }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('REVEAL');
    expect(state.scores[guesserId]).toBe(1);
    expect(state.scores[givers[2]!]).toBe(1);
    expect(state.scores[givers[0]!]).toBe(0);
    expect(state.scores[givers[1]!]).toBe(0);

    // Kalan 3 turu PAS geçerek GAME_OVER'a ilerlet
    for (let r = 1; r < 4; r += 1) {
      clock += ONE_CLUE_REVEAL_DURATION_MS;
      state = game.onTick!(state, ONE_CLUE_REVEAL_DURATION_MS);
      const curGuesser = state.guesserOrder[r]!;
      const curGivers = players.map((p) => p.id).filter((id) => id !== curGuesser);
      for (const gid of curGivers) {
        state = (
          game.handleAction(state, gid, { type: 'SUBMIT_CLUE', clue: 'İpucu' }) as {
            ok: true;
            state: typeof state;
          }
        ).state;
      }
      state = (
        game.handleAction(state, curGuesser, { type: 'PASS_GUESS' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }

    clock += ONE_CLUE_REVEAL_DURATION_MS;
    state = game.onTick!(state, ONE_CLUE_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const p1 = service.createRoom('Ali', 's1');
    service.selectGame('s1', ONE_CLUE_GAME_ID);
    service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
