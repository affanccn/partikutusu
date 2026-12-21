import { describe, expect, it } from 'vitest';
import {
  SKY_DROP_CHAOS_START_MS,
  SKY_DROP_COUNTDOWN_MS,
  SKY_DROP_TILES_PER_LAYER,
  findSkyDropHexAt,
  skyDropLayerY,
  skyDropTileFlatIndex,
  type SkyDropTileStatus,
} from '@parti/shared';
import {
  SKY_DROP_DASH_COOLDOWN,
  SKY_DROP_JUMP_VELOCITY,
  applySkyDropKnockback,
  createLocalPhysicsBody,
  createSoloSkyDropMatch,
  detectSkyDropDashBumps,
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

  it('applySkyDropKnockback yatay itme ve dikey sıçrama uygular, zamanla sönümlenir', () => {
    const tiles = Array<SkyDropTileStatus>(2 * SKY_DROP_TILES_PER_LAYER).fill(0);
    const layer0Y = skyDropLayerY(0, 2);
    const initial = createLocalPhysicsBody({ x: 0, y: layer0Y, z: 0, yaw: 0 });
    const knocked = applySkyDropKnockback(initial, 1, 0);

    expect(knocked.knockX).toBeGreaterThan(5);
    expect(knocked.vy).toBeGreaterThan(2);
    expect(knocked.grounded).toBe(false);

    let body = knocked;
    for (let i = 0; i < 20; i += 1) {
      body = stepLocalPlayerPhysics(
        body,
        { moveX: 0, moveZ: 0, cameraYaw: 0, wantJump: false, wantDash: false },
        tiles,
        2,
        0.05,
      ).body;
    }
    expect(body.x).toBeGreaterThan(0.5);
    expect(body.knockX).toBeLessThan(knocked.knockX * 0.25);
  });

  it('detectSkyDropDashBumps yarıçap ve dikey toleransa göre doğru hedefleri yakalar', () => {
    const hits = detectSkyDropDashBumps({ id: 'me', x: 0, y: 6.5, z: 0, yaw: 0 }, [
      { id: 'near', x: 0.3, y: 6.5, z: -0.6 },
      { id: 'far', x: 3.0, y: 6.5, z: 0 },
      { id: 'other-layer', x: 0.2, y: 0, z: 0.2 },
    ]);
    expect(hits.map((h) => h.targetId)).toEqual(['near']);
  });

  it('yapılandırılabilir solo maç 5 zor bot üretir ve Kaos zamanında karoları çatlatır', () => {
    let match = createSoloSkyDropMatch({
      botCount: 5,
      difficulty: 'hard',
      layerCount: 2,
      tileDecayMs: 500,
      roundCount: 1,
    });
    expect(match.publicState.players).toHaveLength(6);

    const idle = { moveX: 0, moveZ: 0, cameraYaw: 0, wantJump: false, wantDash: false };
    const countdownSteps = Math.ceil(SKY_DROP_COUNTDOWN_MS / 50) + 1;
    for (let i = 0; i < countdownSteps; i += 1) {
      match = stepSoloSkyDropMatch(match, idle, 0.05).match;
    }
    expect(match.publicState.phase).toBe('PLAYING');

    // Kaos zamanına kadar ilerlet (oyuncuları yukarıda tutup yalnızca kaos etkisini ölç)
    expect(match.chaosStartsAt - match.roundStartedAtMs).toBe(SKY_DROP_CHAOS_START_MS);
    match.publicState.tileStates.fill(0);
    match.tileCrackedAt = {};
    match.elapsedMs = match.chaosStartsAt - 20;
    match.nextChaosAt = match.chaosStartsAt;
    const chaosStep = stepSoloSkyDropMatch(match, idle, 0.05);
    expect(chaosStep.humanEvents.chaosStarted).toBe(true);
    expect(chaosStep.match.publicState.tileStates.some((st) => st === 1)).toBe(true);
  });
});
