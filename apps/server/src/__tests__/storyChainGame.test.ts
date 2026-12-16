import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  STORY_CHAIN_GAME_ID,
  STORY_CHAIN_MAX_PLAYERS,
  STORY_CHAIN_REVEAL_DURATION_MS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createStoryChainGame } from '../games/storyChainGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Hikaye Zinciri (story-chain) birim testleri', () => {
  it('yazma adımlarında yalnızca son cümle görünür, tek tek açılır ve kalp oyu puanlanır', () => {
    let clock = 2_000_000;
    const game = createStoryChainGame({
      nextInt: (_min, max) => max,
      now: () => clock,
    });
    const players = makePlayers(3);
    let state = game.createInitialState(players);

    // Adım 0: açılış cümleleri
    for (const p of players) {
      state = (
        game.handleAction(state, p.id, {
          type: 'SUBMIT_SEGMENT',
          text: `Açılış ${p.id}`,
        }) as { ok: true; state: typeof state }
      ).state;
    }

    expect(state.stepIndex).toBe(1);
    // Gizlilik: public state hikayeleri içermez, private state yalnızca son cümleyi verir
    expect(JSON.stringify(game.getPublicState(state))).not.toContain('Açılış p1');
    const p1PrevStep1 = game.getPrivateState(state, 'p1')?.previousSentence;
    expect(p1PrevStep1).toMatch(/^Açılış p/);

    // Adım 1: devam cümleleri
    for (const p of players) {
      state = (
        game.handleAction(state, p.id, {
          type: 'SUBMIT_SEGMENT',
          text: `Orta ${p.id}`,
        }) as { ok: true; state: typeof state }
      ).state;
    }

    expect(state.stepIndex).toBe(2);
    // Adım 2: yalnızca Orta cümlesini görür, Açılış cümlesini göremez
    const p1PrevStep2 = game.getPrivateState(state, 'p1')?.previousSentence;
    expect(p1PrevStep2).toMatch(/^Orta p/);

    // Adım 2 tamamlanınca -> REVEAL (tek tek)
    for (const p of players) {
      state = (
        game.handleAction(state, p.id, {
          type: 'SUBMIT_SEGMENT',
          text: `Son ${p.id}`,
        }) as { ok: true; state: typeof state }
      ).state;
    }

    expect(state.phase).toBe('REVEAL');
    expect(game.getPublicState(state).currentRevealStory?.segments).toHaveLength(3);

    // 3 hikaye tek tek açılır -> VOTING
    clock += STORY_CHAIN_REVEAL_DURATION_MS;
    state = game.onTick!(state, STORY_CHAIN_REVEAL_DURATION_MS);
    expect(state.revealStoryIndex).toBe(1);
    clock += STORY_CHAIN_REVEAL_DURATION_MS;
    state = game.onTick!(state, STORY_CHAIN_REVEAL_DURATION_MS);
    expect(state.revealStoryIndex).toBe(2);
    clock += STORY_CHAIN_REVEAL_DURATION_MS;
    state = game.onTick!(state, STORY_CHAIN_REVEAL_DURATION_MS);
    expect(state.phase).toBe('VOTING');

    // Kendi hikayesine kalp veremez
    const p1OwnStoryId = game.getPrivateState(state, 'p1')!.ownStoryId!;
    expect(game.handleAction(state, 'p1', { type: 'VOTE_HEART', storyId: p1OwnStoryId }).ok).toBe(
      false,
    );

    const p2StoryId = game.getPrivateState(state, 'p2')!.ownStoryId!;
    state = (
      game.handleAction(state, 'p1', { type: 'VOTE_HEART', storyId: p2StoryId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'VOTE_HEART', storyId: p1OwnStoryId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p3', { type: 'VOTE_HEART', storyId: p2StoryId }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
    const pubOver = game.getPublicState(state);
    expect(pubOver.players.find((p) => p.id === 'p2')?.score).toBe(2);
    expect(pubOver.players.find((p) => p.id === 'p1')?.score).toBe(1);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const r1 = service.createRoom('Ali', 's1');
    service.selectGame('s1', STORY_CHAIN_GAME_ID);
    service.joinRoom(r1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    expect(STORY_CHAIN_MAX_PLAYERS).toBe(10);
    service.destroy();
  });
});
