import {
  SKY_DROP_FALL_OUT_Y,
  SKY_DROP_HEX_GRID,
  SKY_DROP_ROUND_RESULT_MS,
  SKY_DROP_STAR_BONUS,
  SKY_DROP_TILES_PER_LAYER,
  computeSkyDropSpawnPositions,
  findSkyDropHexAt,
  skyDropLayerY,
  skyDropTileFlatIndex,
  type PlayerColorId,
  type SkyDropPublicState,
  type SkyDropStar,
  type SkyDropTileStatus,
} from '@parti/shared';

export const SKY_DROP_GRAVITY = -26;
export const SKY_DROP_JUMP_VELOCITY = 10.8;
export const SKY_DROP_MOVE_SPEED = 6.8;
export const SKY_DROP_DASH_SPEED = 14.5;
export const SKY_DROP_DASH_DURATION = 0.18;
export const SKY_DROP_DASH_COOLDOWN = 2.8;
export const SKY_DROP_COYOTE_TIME = 0.12;
export const SKY_DROP_JUMP_BUFFER = 0.12;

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
}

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
  };
}

export function stepLocalPlayerPhysics(
  prev: LocalPhysicsBody,
  input: LocalPhysicsInput,
  tileStates: readonly SkyDropTileStatus[],
  layerCount: number,
  dt: number,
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

  const speed = dashing ? SKY_DROP_DASH_SPEED : SKY_DROP_MOVE_SPEED * moveScale;
  const vx = (dashing ? dashDirX : dirX) * speed;
  const vz = (dashing ? dashDirZ : dirZ) * speed;

  const prevY = y;
  x = Math.max(-24, Math.min(24, x + vx * safeDt));
  z = Math.max(-24, Math.min(24, z + vz * safeDt));
  if (!dashing) {
    vy = Math.max(-35, vy + SKY_DROP_GRAVITY * safeDt);
  }
  const nextY = y + vy * safeDt;
  y = nextY;

  let landed = false;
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
        landed = !prev.grounded;
        y = ly;
        vy = 0;
        nowGrounded = true;
        stoodTileFlatIndex = flatIdx;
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
    },
    stoodTileFlatIndex,
    jumped,
    dashed,
    landed,
  };
}

export interface SoloBotActor {
  id: string;
  body: LocalPhysicsBody;
  targetX: number;
  targetZ: number;
  retargetTimer: number;
  jumpPauseTimer: number;
}

export interface SoloSkyDropMatch {
  publicState: SkyDropPublicState;
  humanId: string;
  humanBody: LocalPhysicsBody;
  bots: SoloBotActor[];
  tileCrackedAt: Record<number, number>;
  elapsedMs: number;
  roundStartedAtMs: number;
  nextStarSpawnMs: number;
  starSeq: number;
  eliminationSeq: number;
  layerCount: number;
  tileDecayMs: number;
  roundCount: number;
}

const SOLO_BOT_PROFILES: ReadonlyArray<{ id: string; nickname: string; color: PlayerColorId }> = [
  { id: 'bot-1', nickname: 'Bot Kaan', color: 'amber' },
  { id: 'bot-2', nickname: 'Bot Defne', color: 'rose' },
  { id: 'bot-3', nickname: 'Bot Deniz', color: 'violet' },
];

function startSoloRound(
  roundNumber: number,
  roundCount: number,
  layerCount: number,
  tileDecayMs: number,
  prevScores: Record<string, number>,
): SoloSkyDropMatch {
  const entries: Array<{ id: string; nickname: string; color: PlayerColorId }> = [
    { id: 'human', nickname: 'Sen', color: 'cyan' },
    ...SOLO_BOT_PROFILES,
  ];
  const spawns = computeSkyDropSpawnPositions(entries.length, layerCount);
  const humanBody = createLocalPhysicsBody(spawns[0]!);
  const bots: SoloBotActor[] = SOLO_BOT_PROFILES.map((prof, idx) => ({
    id: prof.id,
    body: createLocalPhysicsBody(spawns[idx + 1]!),
    targetX: spawns[idx + 1]!.x,
    targetZ: spawns[idx + 1]!.z,
    retargetTimer: 0.1 + idx * 0.12,
    jumpPauseTimer: 0.4 + idx * 0.25,
  }));

  const players = entries.map((e, idx) => ({
    id: e.id,
    nickname: e.nickname,
    color: e.color,
    x: spawns[idx]!.x,
    y: spawns[idx]!.y,
    z: spawns[idx]!.z,
    yaw: spawns[idx]!.yaw,
    vy: 0,
    grounded: true,
    dashing: false,
    alive: true,
    isRemoved: false,
    roundScore: 0,
    totalScore: prevScores[e.id] ?? 0,
    starsCollected: 0,
    eliminatedOrder: null,
  }));

  const totalTiles = layerCount * SKY_DROP_TILES_PER_LAYER;
  return {
    publicState: {
      phase: 'COUNTDOWN',
      roundNumber,
      totalRounds: roundCount,
      layerCount,
      tileDecayMs,
      seed: 12345 + roundNumber * 97,
      phaseEndsAt: 3_200,
      serverNow: 0,
      tileStates: Array<SkyDropTileStatus>(totalTiles).fill(0),
      stars: [],
      players,
      lastRoundWinnerIds: [],
      winnerIds: [],
      statusMessage: `Tur ${roundNumber}/${roundCount} başlıyor — hazır ol!`,
    },
    humanId: 'human',
    humanBody,
    bots,
    tileCrackedAt: {},
    elapsedMs: 0,
    roundStartedAtMs: 3_200,
    nextStarSpawnMs: 6_400,
    starSeq: 0,
    eliminationSeq: 0,
    layerCount,
    tileDecayMs,
    roundCount,
  };
}

export function createSoloSkyDropMatch(
  layerCount = 3,
  tileDecayMs = 700,
  roundCount = 3,
): SoloSkyDropMatch {
  return startSoloRound(1, roundCount, layerCount, tileDecayMs, {});
}

function chooseBotSteerInput(
  bot: SoloBotActor,
  tileStates: readonly SkyDropTileStatus[],
  stars: readonly SkyDropStar[],
  layerCount: number,
  dt: number,
): LocalPhysicsInput {
  bot.retargetTimer -= dt;
  bot.jumpPauseTimer -= dt;

  let currentLayer = layerCount - 1;
  for (let layer = 0; layer < layerCount; layer += 1) {
    const ly = skyDropLayerY(layer, layerCount);
    if (bot.body.y >= ly - 1.2) {
      currentLayer = layer;
      break;
    }
  }

  const currentHex = findSkyDropHexAt(bot.body.x, bot.body.z);
  const currentHexStatus = currentHex
    ? (tileStates[skyDropTileFlatIndex(currentLayer, currentHex.index)] ?? 2)
    : 2;

  if (bot.retargetTimer <= 0 || currentHexStatus !== 0) {
    bot.retargetTimer = 0.28;
    let bestScore = -9999;
    let bestX = bot.body.x;
    let bestZ = bot.body.z;

    for (const cell of SKY_DROP_HEX_GRID) {
      const status = tileStates[skyDropTileFlatIndex(currentLayer, cell.index)] ?? 2;
      if (status === 2) continue;
      let score = status === 0 ? 45 : -25;
      const dist = Math.hypot(cell.x - bot.body.x, cell.z - bot.body.z);
      score -= dist * 4.2;
      for (const n of SKY_DROP_HEX_GRID) {
        if (n.index !== cell.index && Math.hypot(n.x - cell.x, n.z - cell.z) < 2.25) {
          if (tileStates[skyDropTileFlatIndex(currentLayer, n.index)] === 0) {
            score += 5;
          }
        }
      }
      for (const star of stars) {
        if (star.layer === currentLayer && star.tileIndex === cell.index) {
          score += 24;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestX = cell.x;
        bestZ = cell.z;
      }
    }

    if (bestScore < -50 && currentLayer < layerCount - 1) {
      const nextLayer = currentLayer + 1;
      for (const cell of SKY_DROP_HEX_GRID) {
        const status = tileStates[skyDropTileFlatIndex(nextLayer, cell.index)] ?? 2;
        if (status === 0) {
          bestX = cell.x;
          bestZ = cell.z;
          break;
        }
      }
    }

    bot.targetX = bestX;
    bot.targetZ = bestZ;
  }

  const dx = bot.targetX - bot.body.x;
  const dz = bot.targetZ - bot.body.z;
  const dist = Math.hypot(dx, dz);
  const moveX = dist > 0.15 ? dx / dist : 0;
  const moveZ = dist > 0.15 ? -dz / dist : 0;

  let wantJump = false;
  if (bot.body.grounded && bot.jumpPauseTimer <= 0 && (currentHexStatus !== 0 || dist > 1.7)) {
    wantJump = true;
    bot.jumpPauseTimer = 0.45;
  }

  return {
    moveX,
    moveZ,
    cameraYaw: 0,
    wantJump,
    wantDash: dist > 3.6 && bot.body.dashCooldown <= 0 && !bot.body.grounded,
  };
}

export function stepSoloSkyDropMatch(
  match: SoloSkyDropMatch,
  humanInput: LocalPhysicsInput,
  dtSec: number,
): {
  match: SoloSkyDropMatch;
  humanEvents: {
    jumped: boolean;
    dashed: boolean;
    cracked: boolean;
    collectedStar: boolean;
    fell: boolean;
  };
} {
  const safeDt = Math.min(Math.max(dtSec, 0.001), 0.05);
  match.elapsedMs += safeDt * 1000;
  match.publicState.serverNow = match.elapsedMs;

  const events = {
    jumped: false,
    dashed: false,
    cracked: false,
    collectedStar: false,
    fell: false,
  };

  if (match.publicState.phase === 'GAME_OVER') {
    return { match, humanEvents: events };
  }

  if (match.publicState.phase === 'COUNTDOWN') {
    if (match.elapsedMs >= (match.publicState.phaseEndsAt ?? 0)) {
      match.publicState = {
        ...match.publicState,
        phase: 'PLAYING',
        phaseEndsAt: match.elapsedMs + 150_000,
        statusMessage: 'Hayatta kal! Karolar bastığın anda çatlar!',
      };
    }
    return { match, humanEvents: events };
  }

  if (match.publicState.phase === 'ROUND_RESULT') {
    if (match.elapsedMs >= (match.publicState.phaseEndsAt ?? 0)) {
      const scores: Record<string, number> = {};
      for (const p of match.publicState.players) {
        scores[p.id] = p.totalScore;
      }
      const next = startSoloRound(
        match.publicState.roundNumber + 1,
        match.roundCount,
        match.layerCount,
        match.tileDecayMs,
        scores,
      );
      next.elapsedMs = match.elapsedMs;
      next.publicState.serverNow = match.elapsedMs;
      next.publicState.phaseEndsAt = match.elapsedMs + 3_200;
      next.roundStartedAtMs = match.elapsedMs + 3_200;
      next.nextStarSpawnMs = match.elapsedMs + 6_400;
      return { match: next, humanEvents: events };
    }
    return { match, humanEvents: events };
  }

  // PLAYING: çatlayan karoları düşür
  const nextTiles = match.publicState.tileStates;
  for (const [k, crackedAt] of Object.entries(match.tileCrackedAt)) {
    if (match.elapsedMs - crackedAt >= match.tileDecayMs) {
      nextTiles[Number(k)] = 2;
      delete match.tileCrackedAt[Number(k)];
    }
  }

  const crackTile = (flatIdx: number | null, isHuman: boolean) => {
    if (flatIdx === null) return;
    if (nextTiles[flatIdx] === 0) {
      nextTiles[flatIdx] = 1;
      match.tileCrackedAt[flatIdx] = match.elapsedMs;
      if (isHuman) events.cracked = true;
    }
  };

  // İnsan oyuncuyu ilerlet
  const humanPublic = match.publicState.players.find((p) => p.id === match.humanId)!;
  if (humanPublic.alive) {
    const res = stepLocalPlayerPhysics(
      match.humanBody,
      humanInput,
      nextTiles,
      match.layerCount,
      safeDt,
    );
    match.humanBody = res.body;
    events.jumped = res.jumped;
    events.dashed = res.dashed;
    crackTile(res.stoodTileFlatIndex, true);
    humanPublic.x = res.body.x;
    humanPublic.y = res.body.y;
    humanPublic.z = res.body.z;
    humanPublic.yaw = res.body.yaw;
    humanPublic.vy = res.body.vy;
    humanPublic.grounded = res.body.grounded;
    humanPublic.dashing = res.body.dashing;

    if (res.body.y < SKY_DROP_FALL_OUT_Y) {
      humanPublic.alive = false;
      match.eliminationSeq += 1;
      humanPublic.eliminatedOrder = match.eliminationSeq;
      events.fell = true;
    }
  }

  // Bot oyuncuları ilerlet
  for (const bot of match.bots) {
    const p = match.publicState.players.find((pl) => pl.id === bot.id)!;
    if (!p.alive) continue;
    const steer = chooseBotSteerInput(
      bot,
      nextTiles,
      match.publicState.stars,
      match.layerCount,
      safeDt,
    );
    const res = stepLocalPlayerPhysics(bot.body, steer, nextTiles, match.layerCount, safeDt);
    bot.body = res.body;
    crackTile(res.stoodTileFlatIndex, false);
    p.x = res.body.x;
    p.y = res.body.y;
    p.z = res.body.z;
    p.yaw = res.body.yaw;
    p.vy = res.body.vy;
    p.grounded = res.body.grounded;
    p.dashing = res.body.dashing;

    if (res.body.y < SKY_DROP_FALL_OUT_Y) {
      p.alive = false;
      match.eliminationSeq += 1;
      p.eliminatedOrder = match.eliminationSeq;
    }
  }

  // Yıldız toplama
  if (match.publicState.stars.length > 0) {
    const remaining: SkyDropStar[] = [];
    for (const star of match.publicState.stars) {
      let claimedBy: typeof humanPublic | null = null;
      for (const p of match.publicState.players) {
        if (!p.alive) continue;
        if (Math.hypot(p.x - star.x, p.y + 0.8 - star.y, p.z - star.z) < 1.85) {
          claimedBy = p;
          break;
        }
      }
      if (claimedBy) {
        claimedBy.roundScore += SKY_DROP_STAR_BONUS;
        claimedBy.totalScore += SKY_DROP_STAR_BONUS;
        claimedBy.starsCollected += 1;
        if (claimedBy.id === match.humanId) events.collectedStar = true;
      } else {
        remaining.push(star);
      }
    }
    match.publicState.stars = remaining;
  }

  // Yıldız doğurma
  if (match.publicState.stars.length < 4 && match.elapsedMs >= match.nextStarSpawnMs) {
    match.nextStarSpawnMs = match.elapsedMs + 4_800;
    const candidates: Array<{ layer: number; idx: number }> = [];
    for (let layer = 0; layer < match.layerCount; layer += 1) {
      for (let idx = 0; idx < SKY_DROP_TILES_PER_LAYER; idx += 1) {
        if (nextTiles[skyDropTileFlatIndex(layer, idx)] === 0) {
          candidates.push({ layer, idx });
        }
      }
    }
    if (candidates.length > 0) {
      const picked = candidates[Math.floor(Math.random() * candidates.length)]!;
      const cell = SKY_DROP_HEX_GRID[picked.idx]!;
      match.starSeq += 1;
      match.publicState.stars.push({
        id: `solo-star-${match.starSeq}`,
        layer: picked.layer,
        tileIndex: picked.idx,
        x: cell.x,
        y: skyDropLayerY(picked.layer, match.layerCount) + 1.05,
        z: cell.z,
      });
    }
  }

  // Tur bitişi kontrolü
  const alivePlayers = match.publicState.players.filter((p) => p.alive);
  if (alivePlayers.length <= 1) {
    const totalCount = match.publicState.players.length;
    for (const p of match.publicState.players) {
      const bonus = p.alive ? totalCount * 15 + 25 : (p.eliminatedOrder ?? 1) * 15;
      p.roundScore += bonus;
      p.totalScore += bonus;
    }
    const roundWinners =
      alivePlayers.length > 0
        ? alivePlayers.map((p) => p.id)
        : [[...match.publicState.players].sort((a, b) => b.roundScore - a.roundScore)[0]!.id];
    const isLast = match.publicState.roundNumber >= match.roundCount;
    const topTotal = Math.max(...match.publicState.players.map((p) => p.totalScore));
    const overallWinners = match.publicState.players
      .filter((p) => p.totalScore === topTotal)
      .map((p) => p.id);

    match.publicState = {
      ...match.publicState,
      phase: isLast ? 'GAME_OVER' : 'ROUND_RESULT',
      phaseEndsAt: isLast ? null : match.elapsedMs + SKY_DROP_ROUND_RESULT_MS,
      lastRoundWinnerIds: roundWinners,
      winnerIds: isLast ? overallWinners : [],
      statusMessage: isLast
        ? `Şampiyon: ${match.publicState.players.find((p) => p.id === overallWinners[0])?.nickname ?? ''}!`
        : `${match.publicState.roundNumber}. turu ${match.publicState.players.find((p) => p.id === roundWinners[0])?.nickname ?? ''} kazandı!`,
    };
  }

  return { match, humanEvents: events };
}

export function advanceSoloToNextRound(match: SoloSkyDropMatch): SoloSkyDropMatch {
  if (match.publicState.phase !== 'ROUND_RESULT') return match;
  match.publicState.phaseEndsAt = match.elapsedMs;
  return stepSoloSkyDropMatch(
    match,
    { moveX: 0, moveZ: 0, cameraYaw: 0, wantJump: false, wantDash: false },
    0.016,
  ).match;
}
