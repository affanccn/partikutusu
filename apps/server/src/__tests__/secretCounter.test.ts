import { describe, expect, it } from 'vitest';
import { createSecretCounterGame } from '../games/secretCounter';

describe('secretCounterGame', () => {
  it('başlangıçta her oyuncuya gizli sayı verir ve public state içine sızdırmaz', () => {
    const sequence = [42, 77];
    let idx = 0;
    const game = createSecretCounterGame(() => {
      const value = sequence[idx] ?? 15;
      idx += 1;
      return value;
    });

    const state = game.createInitialState([
      { id: 'p1', nickname: 'Ali' },
      { id: 'p2', nickname: 'Veli' },
    ]);

    const pub = game.getPublicState(state);
    expect(pub).toEqual({
      sharedCounter: 0,
      targetCounter: 10,
      lastAction: null,
      playerCount: 2,
      finished: false,
    });
    expect(JSON.stringify(pub)).not.toContain('42');
    expect(JSON.stringify(pub)).not.toContain('77');
    expect('secretsByPlayerId' in pub).toBe(false);

    expect(game.getPrivateState(state, 'p1')).toEqual({ secretNumber: 42, rerollsUsed: 0 });
    expect(game.getPrivateState(state, 'p2')).toEqual({ secretNumber: 77, rerollsUsed: 0 });
    expect(game.getPrivateState(state, 'unknown')).toBeNull();
  });

  it('ortak sayacı günceller, gizli sayıyı yeniler ve hedefe ulaşınca oyunu bitirir', () => {
    let nextSecret = 10;
    const game = createSecretCounterGame(() => {
      nextSecret += 5;
      return nextSecret;
    });

    let state = game.createInitialState([
      { id: 'p1', nickname: 'Ali' },
      { id: 'p2', nickname: 'Veli' },
    ]);

    const decRes = game.handleAction(state, 'p1', { type: 'DECREMENT' });
    expect(decRes.ok).toBe(true);
    if (decRes.ok) {
      state = decRes.state;
    }
    expect(game.getPublicState(state).sharedCounter).toBe(-1);

    const rerollRes = game.handleAction(state, 'p2', { type: 'REROLL_SECRET' });
    expect(rerollRes.ok).toBe(true);
    if (rerollRes.ok) {
      state = rerollRes.state;
    }
    expect(game.getPrivateState(state, 'p2')).toEqual({ secretNumber: 25, rerollsUsed: 1 });
    expect(game.getPrivateState(state, 'p1')).toEqual({ secretNumber: 15, rerollsUsed: 0 });

    for (let i = 0; i < 11; i += 1) {
      const incRes = game.handleAction(state, 'p1', { type: 'INCREMENT' });
      expect(incRes.ok).toBe(true);
      if (incRes.ok) {
        state = incRes.state;
      }
    }

    expect(game.isFinished(state)).toBe(true);
    expect(game.getPublicState(state).sharedCounter).toBe(10);

    const afterFinish = game.handleAction(state, 'p1', { type: 'INCREMENT' });
    expect(afterFinish.ok).toBe(false);
  });

  it('özel hedef sayaç ayarını uygular', () => {
    const game = createSecretCounterGame(() => 12);
    const state = game.createInitialState(
      [
        { id: 'p1', nickname: 'Ali' },
        { id: 'p2', nickname: 'Veli' },
      ],
      { targetCounter: 20 },
    );
    expect(game.getPublicState(state).targetCounter).toBe(20);
  });
});
