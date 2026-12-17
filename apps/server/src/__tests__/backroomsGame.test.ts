import { describe, expect, it } from 'vitest';
import { backroomsGame } from '../games/backrooms.js';

function createPlayers(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    nickname: `Oyuncu ${idx + 1}`,
    isHost: idx === 0,
    isConnected: true,
  }));
}

describe('backroomsGame monster chasing', () => {
  it('moves enemy continuously across ticks toward an active player instead of staying at spawn', () => {
    let state = backroomsGame.createInitialState(createPlayers(2));
    const initialEnemy = { ...state.enemy };

    for (let i = 0; i < 40; i++) {
      state = backroomsGame.onTick!(state, 100);
    }

    const movedDist = Math.hypot(state.enemy.x - initialEnemy.x, state.enemy.z - initialEnemy.z);
    expect(movedDist).toBeGreaterThan(3);
  });

  it('closes in within the same cell and catches a stationary player', () => {
    let state = backroomsGame.createInitialState(createPlayers(1));
    const player = state.players[0]!;
    // Find an adjacent open cell or place enemy right inside the player's cell offset
    state = {
      ...state,
      players: [{ ...player, x: 1.75, z: 1.85 }],
      enemy: { x: 1.15 - 0.5, z: 1.15 - 0.5 },
    };

    for (let i = 0; i < 20 && !state.finished; i++) {
      state = backroomsGame.onTick!(state, 100);
    }

    expect(state.players[0]?.status).toBe('spectator');
    expect(state.finished).toBe(true);
  });

  it('navigates maze corridors all the way from spawn to player without getting stuck', () => {
    let state = backroomsGame.createInitialState(createPlayers(1));
    const player = state.players[0]!;
    const startDist = Math.hypot(
      player.x - (state.enemy.x + 0.5),
      player.z - (state.enemy.z + 0.5),
    );
    expect(startDist).toBeGreaterThan(10);

    // Step up to 80 seconds (800 ticks * 100ms) across the 81x81 maze
    for (let i = 0; i < 800 && !state.finished; i++) {
      state = backroomsGame.onTick!(state, 100);
    }

    expect(state.finished).toBe(true);
    expect(state.players[0]?.status).toBe('spectator');
  });

  it('pauses chase when all players are paused and resumes when unpaused', () => {
    let state = backroomsGame.createInitialState(createPlayers(1));
    const p1 = state.players[0]!;

    const pauseRes = backroomsGame.handleStream!(state, p1.id, { type: 'PAUSE', paused: true });
    expect(pauseRes.ok).toBe(true);
    if (!pauseRes.ok) return;
    state = pauseRes.state;

    const pausedEnemy = { ...state.enemy };
    for (let i = 0; i < 15; i++) {
      state = backroomsGame.onTick!(state, 100);
    }
    expect(state.enemy).toEqual(pausedEnemy);

    const resumeRes = backroomsGame.handleStream!(state, p1.id, { type: 'PAUSE', paused: false });
    expect(resumeRes.ok).toBe(true);
    if (!resumeRes.ok) return;
    state = resumeRes.state;

    for (let i = 0; i < 20; i++) {
      state = backroomsGame.onTick!(state, 100);
    }
    expect(
      Math.hypot(state.enemy.x - pausedEnemy.x, state.enemy.z - pausedEnemy.z),
    ).toBeGreaterThan(1.5);
  });
});
