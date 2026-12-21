import {
  SKY_DROP_BOUNCE_VELOCITY,
  SKY_DROP_HEX_GRID,
  findSkyDropHexAt,
  skyDropLayerY,
  skyDropTileFlatIndex,
  type SkyDropStar,
  type SkyDropTileKind,
  type SkyDropTileStatus,
} from './skyDropGame';

/**
 * Gökyüzü Parkuru ortak fizik + bot motoru.
 * Hem web istemcisi (yerel tahmin + solo mod) hem de sunucu botları aynı kodu kullanır;
 * böylece botlar boşlukların üzerinde "süzülmez", gerçek oyuncu kurallarına uyar.
 */

export const SKY_DROP_GRAVITY = -26;
export const SKY_DROP_JUMP_VELOCITY = 10.8;
export const SKY_DROP_MOVE_SPEED = 6.8;
export const SKY_DROP_DASH_SPEED = 14.5;
export const SKY_DROP_DASH_DURATION = 0.18;
export const SKY_DROP_DASH_COOLDOWN = 2.8;
export const SKY_DROP_COYOTE_TIME = 0.12;
export const SKY_DROP_JUMP_BUFFER = 0.12;
export const SKY_DROP_ARENA_CLAMP = 24;

/** Atılırken rakibe çarpma (itme) ayarları */
export const SKY_DROP_BUMP_RADIUS = 1.1;
export const SKY_DROP_BUMP_VERTICAL_TOLERANCE = 1.3;
export const SKY_DROP_KNOCK_FORCE = 9.5;
export const SKY_DROP_KNOCK_POP_VELOCITY = 4.6;
export const SKY_DROP_KNOCK_DECAY = 4.2;
export const SKY_DROP_BUMP_PAIR_COOLDOWN_MS = 650;

/** Kaos (ani ölüm) modu: tur uzarsa karolar kendiliğinden çökmeye başlar */
export const SKY_DROP_CHAOS_START_MS = 45_000;
export const SKY_DROP_CHAOS_BASE_INTERVAL_MS = 1_300;
export const SKY_DROP_CHAOS_MIN_INTERVAL_MS = 300;

export function skyDropChaosIntervalMs(msSinceChaosStart: number): number {
  return Math.max(
    SKY_DROP_CHAOS_MIN_INTERVAL_MS,
    Math.round(SKY_DROP_CHAOS_BASE_INTERVAL_MS - Math.max(0, msSinceChaosStart) * 0.02),
  );
}

export interface LocalPhysicsBody {
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashing: boolean;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirZ: number;
  /** Çarpışmadan gelen yatay itme hızı (zamanla söner) */
  knockX: number;
  knockZ: number;
  /** Kaygan buz karoları için taşınan yatay hız bileşenleri */
  velX?: number;
  velZ?: number;
}

export interface LocalPhysicsInput {
  moveX: number;
  moveZ: number;
  cameraYaw: number;
  wantJump: boolean;
  wantDash: boolean;
}

export interface LocalPhysicsStepResult {
  body: LocalPhysicsBody;
  stoodTileFlatIndex: number | null;
  jumped: boolean;
  dashed: boolean;
  landed: boolean;
  bounced: boolean;
  onIce: boolean;
}

export const EMPTY_SKY_DROP_INPUT: LocalPhysicsInput = Object.freeze({
  moveX: 0,
  moveZ: 0,
  cameraYaw: 0,
  wantJump: false,
  wantDash: false,
});

export function createLocalPhysicsBody(spawn: {
  x: number;
  y: number;
  z: number;
  yaw: number;
}): LocalPhysicsBody {
  return {
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    vy: 0,
    yaw: spawn.yaw,
    grounded: true,
    coyoteTimer: SKY_DROP_COYOTE_TIME,
    jumpBufferTimer: 0,
    dashing: false,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: -Math.sin(spawn.yaw),
    dashDirZ: -Math.cos(spawn.yaw),
    knockX: 0,
    knockZ: 0,
    velX: 0,
    velZ: 0,
  };
}

/** Gövdeye yatay itme uygular (zıplatarak savurur, varsa atılmayı keser). */
export function applySkyDropKnockback(
  body: LocalPhysicsBody,
  dirX: number,
  dirZ: number,
  strength = 1,
): LocalPhysicsBody {
  const len = Math.hypot(dirX, dirZ);
  const nx = len > 1e-4 ? dirX / len : 0;
  const nz = len > 1e-4 ? dirZ / len : 1;
  const force = SKY_DROP_KNOCK_FORCE * Math.max(0, strength);
  return {
    ...body,
    knockX: nx * force,
    knockZ: nz * force,
    vy: Math.max(body.vy, SKY_DROP_KNOCK_POP_VELOCITY * Math.min(1, Math.max(0, strength))),
    grounded: false,
    coyoteTimer: 0,
    dashing: false,
    dashTimer: 0,
  };
}

export function stepLocalPlayerPhysics(
  prev: LocalPhysicsBody,
  input: LocalPhysicsInput,
  tileStates: readonly SkyDropTileStatus[],
  layerCount: number,
  dt: number,
  tileKinds?: readonly SkyDropTileKind[],
): LocalPhysicsStepResult {
  const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
  let {
    x,
    y,
    z,
    vy,
    yaw,
    grounded,
    coyoteTimer,
    jumpBufferTimer,
    dashing,
    dashTimer,
    dashCooldown,
    dashDirX,
    dashDirZ,
  } = prev;
  let knockX = prev.knockX ?? 0;
  let knockZ = prev.knockZ ?? 0;
  let velX = prev.velX ?? 0;
  let velZ = prev.velZ ?? 0;

  // Önceki karede buz karosu üzerinde miydik kontrol et
  let wasOnIce = false;
  if (grounded && tileKinds) {
    const prevHex = findSkyDropHexAt(x, z);
    if (prevHex) {
      const prevLayer = resolveSkyDropLayerAtOrBelow(y, layerCount);
      const prevFlat = skyDropTileFlatIndex(prevLayer, prevHex.index);
      if (tileStates[prevFlat] !== 2 && tileKinds[prevFlat] === 'ice') {
        wasOnIce = true;
      }
    }
  }

  dashCooldown = Math.max(0, dashCooldown - safeDt);
  coyoteTimer = grounded ? SKY_DROP_COYOTE_TIME : Math.max(0, coyoteTimer - safeDt);
  jumpBufferTimer = input.wantJump ? SKY_DROP_JUMP_BUFFER : Math.max(0, jumpBufferTimer - safeDt);

  // Kamera yönüne göre dünya hareket vektörü (moveX: sağ+, moveZ: ileri+)
  const forwardX = -Math.sin(input.cameraYaw);
  const forwardZ = -Math.cos(input.cameraYaw);
  const rightX = Math.cos(input.cameraYaw);
  const rightZ = -Math.sin(input.cameraYaw);

  const rawWorldX = forwardX * input.moveZ + rightX * input.moveX;
  const rawWorldZ = forwardZ * input.moveZ + rightZ * input.moveX;
  const rawLen = Math.hypot(rawWorldX, rawWorldZ);
  const dirX = rawLen > 0.05 ? rawWorldX / rawLen : 0;
  const dirZ = rawLen > 0.05 ? rawWorldZ / rawLen : 0;
  const moveScale = rawLen > 0.05 ? Math.min(1, rawLen) : 0;

  if (moveScale > 0.05 && !dashing) {
    yaw = Math.atan2(-dirX, -dirZ);
  }

  let dashed = false;
  if (input.wantDash && !dashing && dashCooldown <= 0) {
    dashing = true;
    dashTimer = SKY_DROP_DASH_DURATION;
    dashCooldown = SKY_DROP_DASH_COOLDOWN;
    if (moveScale > 0.1) {
      dashDirX = dirX;
      dashDirZ = dirZ;
    } else {
      dashDirX = -Math.sin(yaw);
      dashDirZ = -Math.cos(yaw);
    }
    yaw = Math.atan2(-dashDirX, -dashDirZ);
    vy = Math.max(vy, 1.5);
    grounded = false;
    dashed = true;
  }

  if (dashing) {
    dashTimer -= safeDt;
    if (dashTimer <= 0) {
      dashing = false;
      dashTimer = 0;
    }
  }

  let jumped = false;
  if (jumpBufferTimer > 0 && coyoteTimer > 0) {
    vy = SKY_DROP_JUMP_VELOCITY;
    grounded = false;
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    jumped = true;
  }

  // İtilirken kontrol kısmen kaybolur; buz karosunda atalet korunur
  const knockMag = Math.hypot(knockX, knockZ);
  const controlScale = knockMag > 3 ? 0.35 : 1;
  const speedBoost = wasOnIce && !dashing ? 1.18 : 1;
  const speed =
    (dashing ? SKY_DROP_DASH_SPEED : SKY_DROP_MOVE_SPEED * moveScale * controlScale) * speedBoost;
  const targetVx = (dashing ? dashDirX : dirX) * speed;
  const targetVz = (dashing ? dashDirZ : dirZ) * speed;

  if (dashing) {
    velX = targetVx;
    velZ = targetVz;
  } else if (wasOnIce) {
    const iceBlend = Math.min(1, safeDt * 3.2);
    velX += (targetVx - velX) * iceBlend;
    velZ += (targetVz - velZ) * iceBlend;
  } else if (grounded) {
    velX = targetVx;
    velZ = targetVz;
  } else {
    const airBlend = Math.min(1, safeDt * 12);
    velX += (targetVx - velX) * airBlend;
    velZ += (targetVz - velZ) * airBlend;
  }

  const vx = velX + knockX;
  const vz = velZ + knockZ;

  const knockDecay = Math.exp(-SKY_DROP_KNOCK_DECAY * safeDt);
  knockX *= knockDecay;
  knockZ *= knockDecay;
  if (Math.hypot(knockX, knockZ) < 0.08) {
    knockX = 0;
    knockZ = 0;
  }

  const prevY = y;
  x = Math.max(-SKY_DROP_ARENA_CLAMP, Math.min(SKY_DROP_ARENA_CLAMP, x + vx * safeDt));
  z = Math.max(-SKY_DROP_ARENA_CLAMP, Math.min(SKY_DROP_ARENA_CLAMP, z + vz * safeDt));
  if (!dashing) {
    vy = Math.max(-35, vy + SKY_DROP_GRAVITY * safeDt);
  }
  const nextY = y + vy * safeDt;
  y = nextY;

  let landed = false;
  let bounced = false;
  let onIce = false;
  let stoodTileFlatIndex: number | null = null;
  let nowGrounded = false;

  const hex = findSkyDropHexAt(x, z);
  if (hex) {
    for (let layer = 0; layer < layerCount; layer += 1) {
      const ly = skyDropLayerY(layer, layerCount);
      const flatIdx = skyDropTileFlatIndex(layer, hex.index);
      const tileStatus = tileStates[flatIdx] ?? 2;
      if (tileStatus === 2) continue;

      if (vy <= 0 && prevY >= ly - 0.18 && nextY <= ly + 0.08) {
        stoodTileFlatIndex = flatIdx;
        const kind = tileKinds?.[flatIdx] ?? 'normal';
        if (kind === 'bounce') {
          y = ly + 0.05;
          vy = SKY_DROP_BOUNCE_VELOCITY;
          nowGrounded = false;
          coyoteTimer = 0;
          bounced = true;
          landed = false;
        } else {
          landed = !prev.grounded;
          y = ly;
          vy = 0;
          nowGrounded = true;
          onIce = kind === 'ice';
        }
        break;
      }
    }
  }

  return {
    body: {
      x,
      y,
      z,
      vy,
      yaw,
      grounded: nowGrounded,
      coyoteTimer: nowGrounded ? SKY_DROP_COYOTE_TIME : coyoteTimer,
      jumpBufferTimer,
      dashing,
      dashTimer,
      dashCooldown,
      dashDirX,
      dashDirZ,
      knockX,
      knockZ,
      velX,
      velZ,
    },
    stoodTileFlatIndex,
    jumped,
    dashed,
    landed,
    bounced,
    onIce,
  };
}

export interface SkyDropBumpCandidate {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface SkyDropBumpHit {
  targetId: string;
  dirX: number;
  dirZ: number;
}

/**
 * Atılan bir oyuncunun çarptığı rakipleri bulur. İtme yönü, aradaki konum farkı ile
 * saldırganın baktığı yönün karışımıdır (kafa kafaya çarpışmada bile anlamlı yön verir).
 */
export function detectSkyDropDashBumps(
  attacker: { id: string; x: number; y: number; z: number; yaw: number },
  others: readonly SkyDropBumpCandidate[],
): SkyDropBumpHit[] {
  const facingX = -Math.sin(attacker.yaw);
  const facingZ = -Math.cos(attacker.yaw);
  const hits: SkyDropBumpHit[] = [];
  for (const other of others) {
    if (other.id === attacker.id) continue;
    if (Math.abs(other.y - attacker.y) > SKY_DROP_BUMP_VERTICAL_TOLERANCE) continue;
    const relX = other.x - attacker.x;
    const relZ = other.z - attacker.z;
    const dist = Math.hypot(relX, relZ);
    if (dist > SKY_DROP_BUMP_RADIUS) continue;
    const baseX = dist > 1e-3 ? relX / dist : 0;
    const baseZ = dist > 1e-3 ? relZ / dist : 0;
    const mixX = baseX + facingX * 0.7;
    const mixZ = baseZ + facingZ * 0.7;
    const mixLen = Math.hypot(mixX, mixZ);
    hits.push({
      targetId: other.id,
      dirX: mixLen > 1e-3 ? mixX / mixLen : facingX,
      dirZ: mixLen > 1e-3 ? mixZ / mixLen : facingZ,
    });
  }
  return hits;
}

/** Oyuncunun yüksekliğine göre bulunduğu (veya hemen altındaki) kat */
export function resolveSkyDropLayerAtOrBelow(y: number, layerCount: number): number {
  for (let layer = 0; layer < layerCount; layer += 1) {
    if (y >= skyDropLayerY(layer, layerCount) - 1.2) {
      return layer;
    }
  }
  return layerCount - 1;
}

// ─── Bot yapay zekâsı ──────────────────────────────────────────────────────────

export type SkyDropBotDifficulty = 'easy' | 'normal' | 'hard';

interface SkyDropBotProfile {
  /** Hedef yeniden seçme aralığı (sn) — tepki süresi */
  retargetSec: number;
  /** Hedef karo çatlayınca tepki verme gecikmesi (sn) */
  reactionSec: number;
  /** En iyi yerine rastgele yakın bir karo seçme olasılığı */
  mistakeChance: number;
  /** Yakındaki rakibe atılıp itmeye çalışma olasılığı */
  aggression: number;
  jumpPauseSec: number;
  starWeight: number;
}

export const SKY_DROP_BOT_PROFILES: Record<SkyDropBotDifficulty, SkyDropBotProfile> = {
  easy: {
    retargetSec: 0.6,
    reactionSec: 0.32,
    mistakeChance: 0.22,
    aggression: 0,
    jumpPauseSec: 0.62,
    starWeight: 10,
  },
  normal: {
    retargetSec: 0.32,
    reactionSec: 0.12,
    mistakeChance: 0.07,
    aggression: 0.18,
    jumpPauseSec: 0.45,
    starWeight: 24,
  },
  hard: {
    retargetSec: 0.2,
    reactionSec: 0.03,
    mistakeChance: 0,
    aggression: 0.42,
    jumpPauseSec: 0.36,
    starWeight: 30,
  },
};

export interface SkyDropBotBrain {
  targetX: number;
  targetZ: number;
  targetLayer: number;
  retargetTimer: number;
  reactionTimer: number;
  jumpPauseTimer: number;
  chargeTargetId: string | null;
  chargeTimer: number;
}

export function createSkyDropBotBrain(
  spawn: { x: number; z: number },
  seedIndex = 0,
): SkyDropBotBrain {
  return {
    targetX: spawn.x,
    targetZ: spawn.z,
    targetLayer: 0,
    retargetTimer: 0.1 + seedIndex * 0.12,
    reactionTimer: 0,
    jumpPauseTimer: 0.4 + seedIndex * 0.25,
    chargeTargetId: null,
    chargeTimer: 0,
  };
}

export interface SkyDropBotContext {
  tileStates: readonly SkyDropTileStatus[];
  tileKinds?: readonly SkyDropTileKind[];
  stars: readonly SkyDropStar[];
  layerCount: number;
  opponents: readonly SkyDropBumpCandidate[];
  difficulty: SkyDropBotDifficulty;
  rng: () => number;
}

function scoreBotCell(
  layer: number,
  cellIndex: number,
  cellX: number,
  cellZ: number,
  body: LocalPhysicsBody,
  ctx: SkyDropBotContext,
  profile: SkyDropBotProfile,
): number {
  const flatIdx = skyDropTileFlatIndex(layer, cellIndex);
  const status = ctx.tileStates[flatIdx] ?? 2;
  if (status === 2) return -9999;
  let score = status === 0 ? 45 : -25;
  const kind = ctx.tileKinds?.[flatIdx];
  if (kind === 'gold') score += 10;
  else if (kind === 'bomb') score -= 8;
  else if (kind === 'ice') score -= 3;
  else if (kind === 'bounce') score += status === 0 ? 3 : 8;
  score -= Math.hypot(cellX - body.x, cellZ - body.z) * 4.2;
  for (const n of SKY_DROP_HEX_GRID) {
    if (n.index !== cellIndex && Math.hypot(n.x - cellX, n.z - cellZ) < 2.25) {
      if (ctx.tileStates[skyDropTileFlatIndex(layer, n.index)] === 0) {
        score += 5;
      }
    }
  }
  for (const star of ctx.stars) {
    if (star.layer === layer && star.tileIndex === cellIndex) {
      score += profile.starWeight;
    }
  }
  return score;
}

/**
 * Botun bu karedeki girdisini seçer. `brain` yerinde güncellenir (zamanlayıcılar, hedef).
 * Çıktı kamera yönü 0 kabul edilerek hesaplanır (moveZ+ = dünya -Z).
 */
export function chooseSkyDropBotInput(
  brain: SkyDropBotBrain,
  body: LocalPhysicsBody,
  ctx: SkyDropBotContext,
  dt: number,
): LocalPhysicsInput {
  const profile = SKY_DROP_BOT_PROFILES[ctx.difficulty] ?? SKY_DROP_BOT_PROFILES.normal;
  brain.retargetTimer -= dt;
  brain.jumpPauseTimer -= dt;
  brain.chargeTimer -= dt;

  const currentLayer = resolveSkyDropLayerAtOrBelow(body.y, ctx.layerCount);
  const currentHex = findSkyDropHexAt(body.x, body.z);
  const currentHexStatus = currentHex
    ? (ctx.tileStates[skyDropTileFlatIndex(currentLayer, currentHex.index)] ?? 2)
    : 2;

  // Hedef karo çatladıysa / düştüyse (tepki süresi kadar gecikmeyle) yeniden hedefle
  const targetHex = findSkyDropHexAt(brain.targetX, brain.targetZ);
  const targetStatus = targetHex
    ? (ctx.tileStates[skyDropTileFlatIndex(currentLayer, targetHex.index)] ?? 2)
    : 2;
  if (targetStatus !== 0 || brain.targetLayer !== currentLayer) {
    brain.reactionTimer += dt;
  } else {
    brain.reactionTimer = 0;
  }

  // Saldırı (itme) hedefi takip
  let chargeTarget: SkyDropBumpCandidate | null = null;
  if (brain.chargeTargetId && brain.chargeTimer > 0) {
    chargeTarget = ctx.opponents.find((o) => o.id === brain.chargeTargetId) ?? null;
    if (
      !chargeTarget ||
      Math.abs(chargeTarget.y - body.y) > 1 ||
      Math.hypot(chargeTarget.x - body.x, chargeTarget.z - body.z) > 4.2
    ) {
      chargeTarget = null;
    }
  }
  if (!chargeTarget) {
    brain.chargeTargetId = null;
  }

  const needsRetarget = brain.retargetTimer <= 0 || brain.reactionTimer >= profile.reactionSec;

  if (!chargeTarget && needsRetarget) {
    brain.retargetTimer = profile.retargetSec;
    brain.reactionTimer = 0;

    // Agresif botlar yakındaki rakibe atılmayı dener
    if (
      profile.aggression > 0 &&
      body.dashCooldown <= 0 &&
      currentHexStatus !== 2 &&
      ctx.rng() < profile.aggression
    ) {
      let nearest: SkyDropBumpCandidate | null = null;
      let nearestDist = 3.4;
      for (const o of ctx.opponents) {
        if (Math.abs(o.y - body.y) > 0.8) continue;
        const d = Math.hypot(o.x - body.x, o.z - body.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = o;
        }
      }
      if (nearest) {
        brain.chargeTargetId = nearest.id;
        brain.chargeTimer = 1.1;
        chargeTarget = nearest;
      }
    }

    if (!chargeTarget) {
      let bestScore = -9999;
      let bestX = body.x;
      let bestZ = body.z;
      let bestLayer = currentLayer;

      if (ctx.rng() < profile.mistakeChance) {
        // Hata: yakınlardaki rastgele (düşmemiş) bir karoyu seç
        const nearby = SKY_DROP_HEX_GRID.filter((cell) => {
          const st = ctx.tileStates[skyDropTileFlatIndex(currentLayer, cell.index)] ?? 2;
          return st !== 2 && Math.hypot(cell.x - body.x, cell.z - body.z) < 3.6;
        });
        if (nearby.length > 0) {
          const pick = nearby[Math.floor(ctx.rng() * nearby.length) % nearby.length]!;
          bestX = pick.x;
          bestZ = pick.z;
          bestScore = 0;
        }
      }

      if (bestScore === -9999) {
        for (const cell of SKY_DROP_HEX_GRID) {
          const score = scoreBotCell(currentLayer, cell.index, cell.x, cell.z, body, ctx, profile);
          if (score > bestScore) {
            bestScore = score;
            bestX = cell.x;
            bestZ = cell.z;
          }
        }

        // Bu katta umut kalmadıysa bilerek alt kattaki en iyi karonun üstüne in
        if (bestScore < -50 && currentLayer < ctx.layerCount - 1) {
          const nextLayer = currentLayer + 1;
          let lowerBest = -9999;
          for (const cell of SKY_DROP_HEX_GRID) {
            const score = scoreBotCell(nextLayer, cell.index, cell.x, cell.z, body, ctx, profile);
            if (score > lowerBest) {
              lowerBest = score;
              bestX = cell.x;
              bestZ = cell.z;
              bestLayer = nextLayer;
            }
          }
        }
      }

      brain.targetX = bestX;
      brain.targetZ = bestZ;
      brain.targetLayer = bestLayer === currentLayer ? currentLayer : bestLayer;
    }
  }

  if (chargeTarget) {
    brain.targetX = chargeTarget.x;
    brain.targetZ = chargeTarget.z;
    brain.targetLayer = currentLayer;
  }

  const dx = brain.targetX - body.x;
  const dz = brain.targetZ - body.z;
  const dist = Math.hypot(dx, dz);
  const moveX = dist > 0.15 ? dx / dist : 0;
  const moveZ = dist > 0.15 ? -dz / dist : 0;

  let wantJump = false;
  if (
    body.grounded &&
    brain.jumpPauseTimer <= 0 &&
    !chargeTarget &&
    (currentHexStatus !== 0 || dist > 1.7)
  ) {
    wantJump = true;
    brain.jumpPauseTimer = profile.jumpPauseSec;
  }

  let wantDash = dist > 3.6 && body.dashCooldown <= 0 && !body.grounded;
  if (chargeTarget && dist < 2.6 && body.dashCooldown <= 0) {
    wantDash = true;
    brain.chargeTargetId = null;
    brain.chargeTimer = 0;
  }

  return {
    moveX,
    moveZ,
    cameraYaw: 0,
    wantJump,
    wantDash,
  };
}
