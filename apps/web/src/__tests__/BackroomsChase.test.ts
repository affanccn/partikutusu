import { describe, expect, it } from 'vitest';
import { BACKROOMS_MAP_SIZE, createBackroomsLayout } from '@parti/shared';
import { stepSoloEnemyChase, type EnemyChaseState } from '../app/backrooms/backroomsChase';

describe('stepSoloEnemyChase', () => {
  it('moves continuously across the maze and reaches the player without freezing at spawn', () => {
    const layout = createBackroomsLayout(424242);
    const { maze } = layout;
    const enemyStart = Array.from({ length: BACKROOMS_MAP_SIZE * BACKROOMS_MAP_SIZE }, (_, n) => ({
      x: n % BACKROOMS_MAP_SIZE,
      z: Math.floor(n / BACKROOMS_MAP_SIZE),
    }))
      .filter(
        ({ x, z }) => maze[z]?.[x] && x > BACKROOMS_MAP_SIZE - 5 && z > BACKROOMS_MAP_SIZE - 5,
      )
      .sort((a, b) => b.x + b.z - (a.x + a.z))[0]!;

    let enemy: EnemyChaseState = {
      x: enemyStart.x + 0.5,
      z: enemyStart.z + 0.5,
      nextStep: null,
      targetCell: '',
      pathElapsed: 0,
      heading: 0,
    };

    const playerX = 1.5;
    const playerZ = 1.5;
    const initialDistance = Math.hypot(playerX - enemy.x, playerZ - enemy.z);
    let totalMoved = 0;

    // Simulate 70 seconds at 30fps (2100 steps) across the 81x81 maze
    let caught = false;
    for (let i = 0; i < 2100; i++) {
      const res = stepSoloEnemyChase({
        maze,
        enemy,
        playerX,
        playerZ,
        flashlightOn: true,
        dt: 1 / 30,
      });
      enemy = res.enemy;
      totalMoved += res.movedDistance;
      if (res.distanceToPlayer < 0.62) {
        caught = true;
        break;
      }
    }

    expect(initialDistance).toBeGreaterThan(15);
    expect(totalMoved).toBeGreaterThan(15);
    expect(caught).toBe(true);
  });

  it('closes in on an off-center player in the exact same grid cell', () => {
    const layout = createBackroomsLayout(99);
    const { maze } = layout;
    let enemy: EnemyChaseState = {
      x: 1.2,
      z: 1.2,
      nextStep: null,
      targetCell: '',
      pathElapsed: 0,
      heading: 0,
    };

    let dist = Infinity;
    for (let i = 0; i < 30; i++) {
      const res = stepSoloEnemyChase({
        maze,
        enemy,
        playerX: 1.85,
        playerZ: 1.85,
        flashlightOn: true,
        dt: 1 / 30,
      });
      enemy = res.enemy;
      dist = res.distanceToPlayer;
    }

    expect(dist).toBeLessThan(0.2);
  });
});
