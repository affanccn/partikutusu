import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  TWO_TRUTHS_GAME_ID,
  TWO_TRUTHS_WRITING_DURATION_MS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createTwoTruthsGame } from '../games/twoTruthsGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Bir Yalan (two-truths) birim testleri', () => {
  it('yazma, oylama, puanlama (+2 bulan, +1 kandırılan başına yazar) ve gizlilik doğru çalışır', () => {
    const clock = 1_000_000;
    const game = createTwoTruthsGame({
      nextInt: (min) => min,
      now: () => clock,
    });
    const players = makePlayers(3);
    let state = game.createInitialState(players);

    state = (
      game.handleAction(state, 'p1', {
        type: 'SUBMIT_TRIO',
        statements: ['Kedi besliyorum', 'Üç dil biliyorum', 'İzmir doğumluyum'],
        lieIndex: 1,
      }) as { ok: true; state: typeof state }
    ).state;

    // Gizlilik: WRITING aşamasında public state ifadeleri içermez
    const pubWriting = game.getPublicState(state);
    expect(JSON.stringify(pubWriting)).not.toContain('Üç dil biliyorum');
    expect(game.getPrivateState(state, 'p2')?.myStatements).toBeNull();

    state = (
      game.handleAction(state, 'p2', {
        type: 'SUBMIT_TRIO',
        statements: ['Kahve sevmem', 'Maraton koştum', 'Piyano çalarım'],
        lieIndex: 0,
      }) as { ok: true; state: typeof state }
    ).state;
    state = (
      game.handleAction(state, 'p3', {
        type: 'SUBMIT_TRIO',
        statements: ['Kardeşim var', 'Denizden korkarım', 'Japonya’ya gittim'],
        lieIndex: 2,
      }) as { ok: true; state: typeof state }
    ).state;

    expect(state.phase).toBe('VOTING');
    const turn1 = state.turns[0]!;
    const voters1 = players.map((p) => p.id).filter((id) => id !== turn1.authorId);

    // Gizlilik: VOTING public state yalan id'sini ve oyları içermez
    const pubVoting = game.getPublicState(state);
    expect(pubVoting.reveal).toBeNull();
    expect(JSON.stringify(pubVoting)).not.toContain('lieStatementId');

    // Yazar kendi üçlüsüne oy veremez
    expect(
      game.handleAction(state, turn1.authorId, {
        type: 'VOTE_LIE',
        statementId: turn1.statements[0]!.id,
      }).ok,
    ).toBe(false);

    const lieId = turn1.lieStatementId;
    const truthId = turn1.statements.find((s) => !s.isLie)!.id;

    // 1 seçmen yalanı bulur (+2), 1 seçmen doğruya düşer (yazar +1)
    state = (
      game.handleAction(state, voters1[0]!, { type: 'VOTE_LIE', statementId: lieId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, voters1[1]!, { type: 'VOTE_LIE', statementId: truthId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('REVEAL');
    expect(state.scores[voters1[0]!]).toBe(2);
    expect(state.scores[voters1[1]!]).toBe(0);
    expect(state.scores[turn1.authorId]).toBe(1);

    // Kalan 2 sırayı tamamla -> GAME_OVER
    for (let t = 1; t < 3; t += 1) {
      state = (
        game.handleAction(state, 'p1', { type: 'NEXT_TURN' }, { hostPlayerId: 'p1' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      const curTurn = state.turns[t]!;
      const voters = players.map((p) => p.id).filter((id) => id !== curTurn.authorId);
      for (const vid of voters) {
        state = (
          game.handleAction(state, vid, {
            type: 'VOTE_LIE',
            statementId: curTurn.lieStatementId,
          }) as { ok: true; state: typeof state }
        ).state;
      }
    }

    state = (
      game.handleAction(state, 'p1', { type: 'NEXT_TURN' }, { hostPlayerId: 'p1' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
  });

  it('kimse yazmazsa süre sonunda kilitlenmez ve RoomService yetersiz oyuncuyu reddeder', () => {
    let clock = 1_000_000;
    const game = createTwoTruthsGame({ now: () => clock });
    let state = game.createInitialState(makePlayers(3));

    expect(game.onTick!(state, 500)).toBe(state);
    clock += TWO_TRUTHS_WRITING_DURATION_MS;
    state = game.onTick!(state, TWO_TRUTHS_WRITING_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const p1 = service.createRoom('Ali', 's1');
    service.selectGame('s1', TWO_TRUTHS_GAME_ID);
    service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);

    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
