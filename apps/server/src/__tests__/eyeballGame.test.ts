import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  EYEBALL_GAME_ID,
  EYEBALL_REVEAL_DURATION_MS,
  type EyeballPoint,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createEyeballGame } from '../games/eyeballGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

function buildCirclePoints(cx: number, cy: number, r: number, count = 24): EyeballPoint[] {
  return Array.from({ length: count }, (_, i) => {
    const theta = (i / count) * Math.PI * 2;
    return {
      x: Math.round(cx + Math.cos(theta) * r),
      y: Math.round(cy + Math.sin(theta) * r),
    };
  });
}

describe('Göz Kararı (eyeball) birim testleri', () => {
  it('5 görev türünün tamamı (açı, orta nokta, daire, sayım, düşüş) gizlilik ve puanlama ile çalışır', () => {
    let clock = 2_000_000;
    const game = createEyeballGame({
      nextInt: (min, max) => Math.floor((min + max) / 2),
      now: () => clock,
      forcedKinds: ['ANGLE', 'MIDPOINT', 'CIRCLE', 'COUNT_DOTS', 'BALL_LANDING'],
    });
    let state = game.createInitialState(makePlayers(2), {
      roundCount: 5,
      roundDurationSeconds: 15,
    });

    // onTick süre dolmadan aynı referans
    clock += 4_000;
    expect(game.onTick!(state, 4_000)).toBe(state);

    // 1. Tur: ANGLE
    const p1Angle = state.challenges[0]!.prompt;
    expect(p1Angle.kind).toBe('ANGLE');
    if (p1Angle.kind === 'ANGLE') {
      state = (
        game.handleAction(state, 'p1', {
          type: 'SUBMIT_ANGLE',
          angleDeg: p1Angle.targetAngleDeg,
        }) as { ok: true; state: typeof state }
      ).state;
      // Diğer oyuncunun tahminleri gizlidir
      expect(game.getPrivateState(state, 'p2')?.mySubmission).toBeNull();
      state = (
        game.handleAction(state, 'p2', { type: 'SUBMIT_ANGLE', angleDeg: 10 }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }
    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(1000);

    // 2. Tur: MIDPOINT
    clock += EYEBALL_REVEAL_DURATION_MS;
    state = game.onTick!(state, EYEBALL_REVEAL_DURATION_MS);
    const p2Mid = state.challenges[1]!.prompt;
    expect(p2Mid.kind).toBe('MIDPOINT');
    if (p2Mid.kind === 'MIDPOINT') {
      const mx = (p2Mid.ax + p2Mid.bx) / 2;
      const my = (p2Mid.ay + p2Mid.by) / 2;
      state = (
        game.handleAction(state, 'p1', { type: 'SUBMIT_MIDPOINT', x: mx, y: my }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      state = (
        game.handleAction(state, 'p2', { type: 'SUBMIT_MIDPOINT', x: 50, y: 50 }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }
    expect(state.scores.p1).toBe(2000);

    // 3. Tur: CIRCLE
    clock += EYEBALL_REVEAL_DURATION_MS;
    state = game.onTick!(state, EYEBALL_REVEAL_DURATION_MS);
    const p3Circle = state.challenges[2]!.prompt;
    expect(p3Circle.kind).toBe('CIRCLE');
    if (p3Circle.kind === 'CIRCLE') {
      const perfectCircle = buildCirclePoints(p3Circle.cx, p3Circle.cy, p3Circle.targetRadius);
      state = (
        game.handleAction(state, 'p1', { type: 'SUBMIT_CIRCLE', points: perfectCircle }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      state = (
        game.handleAction(state, 'p2', {
          type: 'SUBMIT_CIRCLE',
          points: buildCirclePoints(p3Circle.cx, p3Circle.cy, 25),
        }) as { ok: true; state: typeof state }
      ).state;
    }
    expect(state.scores.p1).toBeGreaterThan(2900);

    // 4. Tur: COUNT_DOTS
    clock += EYEBALL_REVEAL_DURATION_MS;
    state = game.onTick!(state, EYEBALL_REVEAL_DURATION_MS);
    const p4Dots = state.challenges[3]!.prompt;
    expect(p4Dots.kind).toBe('COUNT_DOTS');
    if (p4Dots.kind === 'COUNT_DOTS') {
      state = (
        game.handleAction(state, 'p1', { type: 'SUBMIT_COUNT', count: p4Dots.dots.length }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      state = (
        game.handleAction(state, 'p2', { type: 'SUBMIT_COUNT', count: 1 }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }

    // 5. Tur: BALL_LANDING -> PLAYING state içinde fullPoints/targetX sızmaz!
    clock += EYEBALL_REVEAL_DURATION_MS;
    state = game.onTick!(state, EYEBALL_REVEAL_DURATION_MS);
    const pubBall = game.getPublicState(state);
    expect(pubBall.prompt.kind).toBe('BALL_LANDING');
    expect(JSON.stringify(pubBall)).not.toContain('fullPoints');
    expect(JSON.stringify(pubBall)).not.toContain('targetX');

    clock += 15_000;
    state = game.onTick!(state, 15_000);
    expect(state.phase).toBe('REVEAL');

    clock += EYEBALL_REVEAL_DURATION_MS;
    state = game.onTick!(state, EYEBALL_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', EYEBALL_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
