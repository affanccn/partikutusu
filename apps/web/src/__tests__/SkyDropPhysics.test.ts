import { describe, expect, it } from 'vitest';
import {
  SKY_DROP_TILES_PER_LAYER,
  findSkyDropHexAt,
  skyDropLayerY,
  skyDropTileFlatIndex,
  type SkyDropTileStatus,
} from '@parti/shared';
import {
  SKY_DROP_DASH_COOLDOWN,
  SKY_DROP_JUMP_VELOCITY,
  createLocalPhysicsBody,
  createSoloSkyDropMatch,
  stepLocalPlayerPhysics,
  stepSoloSkyDropMatch,
} from '../app/gokyuzu-parkuru/skyDropPhysics';

describe('Gökyüzü Parkuru 3D Fizik & Solo Bot Simülasyonu', () => {
  it('sağlam karoda durur, düştükten sonra (status=2) içinden geçip düşer', () => {
    const tiles = Array<SkyDropTileStatus>(2 * SKY_DROP_TILES_PER_LAYER).fill(0);
    const layer0Y = skyDropLayerY(0, 2);
    let body = createLocalPhysicsBody({ x: 0, y: layer0Y, z: 0, yaw: 0 });

    const step1 = stepLocalPlayerPhysics(
      body,
      { moveX: 0, moveZ: 0, cameraYaw: 0, wantJump: false, wantDash: false },
      tiles,
      2,
      0.016,
    );
    expect(step1.body.grounded).toBe(true);
    expect(step1.body.y).toBe(layer0Y);
    expect(step1.stoodTileFlatIndex).not.toBeNull();

    // Altımızdaki karoyu yok et -> düşmeli
    const centerHex = findSkyDropHexAt(0, 0)!;
    tiles[skyDropTileFlatIndex(0, centerHex.index)] = 2;
    body = { ...step1.body, y: layer0Y + 0.01 };
    const step2 = stepLocalPlayerPhysics(
      body,
      { moveX: 0, moveZ: 0, cameraYaw: 0, wantJump: false, wantDash: false },
      tiles,
      2,
      0.05,
    );
    expect(step2.body.grounded).toBe(false);
    expect(step2.body.y).toBeLessThan(layer0Y);
  });

  it('zıplama, coyote-time ve atılma (dash) bekleme süresi doğru çalışır', () => {
    const tiles = Array<SkyDropTileStatus>(2 * SKY_DROP_TILES_PER_LAYER).fill(0);
    const layer0Y = skyDropLayerY(0, 2);
    const body = createLocalPhysicsBody({ x: 0, y: layer0Y, z: 0, yaw: 0 });

    const jumped = stepLocalPlayerPhysics(
      body,
      { moveX: 0, moveZ: 0, cameraYaw: 0, wantJump: true, wantDash: false },
      tiles,
      2,
      0.016,
    );
    expect(jumped.jumped).toBe(true);
    expect(jumped.body.vy).toBeGreaterThan(SKY_DROP_JUMP_VELOCITY * 0.9);
    expect(jumped.body.grounded).toBe(false);

    // Atılma başlat
    const dashed = stepLocalPlayerPhysics(
      jumped.body,
      { moveX: 0, moveZ: 1, cameraYaw: 0, wantJump: false, wantDash: true },
      tiles,
      2,
      0.016,
    );
    expect(dashed.dashed).toBe(true);
    expect(dashed.body.dashing).toBe(true);
    expect(dashed.body.dashCooldown).toBeGreaterThan(SKY_DROP_DASH_COOLDOWN * 0.9);

    // Bekleme süresindeyken ikinci atılma tetiklenmemeli
    const blockedDash = stepLocalPlayerPhysics(
      dashed.body,
      { moveX: 0, moveZ: 1, cameraYaw: 0, wantJump: false, wantDash: true },
      tiles,
      2,
      0.05,
    );
    expect(blockedDash.dashed).toBe(false);
  });

  it('solo maç motoru geri sayımı geçer, botlar NaN üretmeden ilerler', () => {
    let match = createSoloSkyDropMatch(3, 700, 3);
    expect(match.publicState.players).toHaveLength(4);
    expect(match.publicState.phase).toBe('COUNTDOWN');

    // 3.3 saniyelik tick ile PLAYING fazına geç
    for (let i = 0; i < 68; i += 1) {
      match = stepSoloSkyDropMatch(
        match,
        { moveX: 0.4, moveZ: 0.8, cameraYaw: 0, wantJump: false, wantDash: false },
        0.05,
      ).match;
    }
    expect(match.publicState.phase).toBe('PLAYING');

    for (const p of match.publicState.players) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
    }
  });
});
