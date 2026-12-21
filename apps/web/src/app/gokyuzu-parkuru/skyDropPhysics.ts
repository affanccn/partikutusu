import {
  SKY_DROP_BUMP_PAIR_COOLDOWN_MS,
  SKY_DROP_CHAOS_START_MS,
  SKY_DROP_COYOTE_TIME,
  SKY_DROP_DASH_COOLDOWN,
  SKY_DROP_DASH_DURATION,
  SKY_DROP_DASH_SPEED,
  SKY_DROP_COUNTDOWN_MS,
  SKY_DROP_FALL_OUT_Y,
  SKY_DROP_GOLD_DECAY_MULTIPLIER,
  SKY_DROP_GRAVITY,
  SKY_DROP_HEX_GRID,
  SKY_DROP_JUMP_BUFFER,
  SKY_DROP_JUMP_VELOCITY,
  SKY_DROP_MAX_ROUND_MS,
  SKY_DROP_MOVE_SPEED,
  SKY_DROP_ROUND_RESULT_MS,
  SKY_DROP_STAR_BONUS,
  SKY_DROP_TILES_PER_LAYER,
  applySkyDropKnockback,
  chooseSkyDropBotInput,
  computeSkyDropSpawnPositions,
  createLocalPhysicsBody,
  createSkyDropBotBrain,
  detectSkyDropDashBumps,
  generateSkyDropTileKinds,
  getSkyDropHexNeighbors,
  resolveSkyDropLayerAtOrBelow,
  skyDropChaosIntervalMs,
  skyDropLayerY,
  skyDropTileFlatIndex,
  stepLocalPlayerPhysics,
  type LocalPhysicsBody,
  type LocalPhysicsInput,
  type LocalPhysicsStepResult,
  type PlayerColorId,
  type SkyDropBotBrain,
  type SkyDropBotDifficulty,
  type SkyDropPublicState,
  type SkyDropStar,
  type SkyDropTileKind,
  type SkyDropTileStatus,
} from '@parti/shared';

export {
  SKY_DROP_CHAOS_START_MS,
  SKY_DROP_COYOTE_TIME,
  SKY_DROP_DASH_COOLDOWN,
  SKY_DROP_DASH_DURATION,
  SKY_DROP_DASH_SPEED,
  SKY_DROP_GRAVITY,
  SKY_DROP_JUMP_BUFFER,
  SKY_DROP_JUMP_VELOCITY,
  SKY_DROP_MOVE_SPEED,
  applySkyDropKnockback,
  createLocalPhysicsBody,
  detectSkyDropDashBumps,
  resolveSkyDropLayerAtOrBelow,
  skyDropChaosIntervalMs,
  stepLocalPlayerPhysics,
  type LocalPhysicsBody,
  type LocalPhysicsInput,
  type LocalPhysicsStepResult,
  type SkyDropBotDifficulty,
};

export interface SoloSkyDropConfig {
  layerCount: 2 | 3 | 4;
  tileDecayMs: 500 | 700 | 950;
  roundCount: 1 | 3 | 5;
  botCount: 1 | 2 | 3 | 4 | 5;
  difficulty: SkyDropBotDifficulty;
}

export const DEFAULT_SOLO_SKY_DROP_CONFIG: SoloSkyDropConfig = {
  layerCount: 3,
  tileDecayMs: 700,
  roundCount: 3,
  botCount: 3,
  difficulty: 'normal',
};

export interface SoloBotActor {
  id: string;
  nickname: string;
  body: LocalPhysicsBody;
  brain: SkyDropBotBrain;
}

export interface SoloSkyDropMatch {
  publicState: SkyDropPublicState;
  humanId: string;
  humanBody: LocalPhysicsBody;
  bots: SoloBotActor[];
  tileKinds: SkyDropTileKind[];
  tileCrackedAt: Record<number, number>;
  elapsedMs: number;
  roundStartedAtMs: number;
  nextStarSpawnMs: number;
  chaosStartsAt: number;
  nextChaosAt: number;
  bumpCooldowns: Record<string, number>;
  starSeq: number;
  eliminationSeq: number;
  layerCount: number;
  tileDecayMs: number;
  roundCount: number;
  botCount: number;
  difficulty: SkyDropBotDifficulty;
}

export interface SoloStepHumanEvents {
  jumped: boolean;
  dashed: boolean;
  landed: boolean;
  bounced: boolean;
  onIce: boolean;
  bombExploded: boolean;
  cracked: boolean;
  collectedStar: boolean;
  fell: boolean;
  bumpedOpponent: boolean;
  wasBumped: boolean;
  bumpImpacts: Array<{ x: number; y: number; z: number }>;
  chaosStarted: boolean;
  roundWon: boolean;
}

const SOLO_BOT_PROFILES: ReadonlyArray<{ id: string; nickname: string; color: PlayerColorId }> = [
  { id: 'bot-1', nickname: 'Bot Kaan', color: 'amber' },
  { id: 'bot-2', nickname: 'Bot Defne', color: 'rose' },
  { id: 'bot-3', nickname: 'Bot Deniz', color: 'violet' },
  { id: 'bot-4', nickname: 'Bot Arda', color: 'emerald' },
  { id: 'bot-5', nickname: 'Bot Selin', color: 'orange' },
];

function normalizeSoloConfig(raw?: Partial<SoloSkyDropConfig>): SoloSkyDropConfig {
  const layerCount = raw?.layerCount === 2 || raw?.layerCount === 4 ? raw.layerCount : 3;
  const tileDecayMs = raw?.tileDecayMs === 500 || raw?.tileDecayMs === 950 ? raw.tileDecayMs : 700;
  const roundCount = raw?.roundCount === 1 || raw?.roundCount === 5 ? raw.roundCount : 3;
  const botCountRaw = raw?.botCount ?? DEFAULT_SOLO_SKY_DROP_CONFIG.botCount;
  const botCount = Math.min(
    5,
    Math.max(1, Math.round(botCountRaw)),
  ) as SoloSkyDropConfig['botCount'];
  const difficulty: SkyDropBotDifficulty =
    raw?.difficulty === 'easy' || raw?.difficulty === 'hard' ? raw.difficulty : 'normal';
  return { layerCount, tileDecayMs, roundCount, botCount, difficulty };
}

function startSoloRound(
  roundNumber: number,
  config: SoloSkyDropConfig,
  prevScores: Record<string, number>,
  baseElapsedMs = 0,
): SoloSkyDropMatch {
  const activeBots = SOLO_BOT_PROFILES.slice(0, config.botCount);
  const entries: Array<{ id: string; nickname: string; color: PlayerColorId }> = [
    { id: 'human', nickname: 'Sen', color: 'cyan' },
    ...activeBots,
  ];
  const spawns = computeSkyDropSpawnPositions(entries.length, config.layerCount);
  const humanBody = createLocalPhysicsBody(spawns[0]!);
  const bots: SoloBotActor[] = activeBots.map((prof, idx) => ({
    id: prof.id,
    nickname: prof.nickname,
    body: createLocalPhysicsBody(spawns[idx + 1]!),
    brain: createSkyDropBotBrain(spawns[idx + 1]!, idx),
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

  const seed = 12345 + roundNumber * 97;
  const roundStartedAtMs = baseElapsedMs + SKY_DROP_COUNTDOWN_MS;
  const totalTiles = config.layerCount * SKY_DROP_TILES_PER_LAYER;
  return {
    publicState: {
      phase: 'COUNTDOWN',
      roundNumber,
      totalRounds: config.roundCount,
      layerCount: config.layerCount,
      tileDecayMs: config.tileDecayMs,
      seed,
      phaseEndsAt: roundStartedAtMs,
      serverNow: baseElapsedMs,
      tileStates: Array<SkyDropTileStatus>(totalTiles).fill(0),
      stars: [],
      players,
      roundStartedAt: roundStartedAtMs,
      chaosStartsAt: null,
      lastRoundWinnerIds: [],
      winnerIds: [],
      statusMessage: `Tur ${roundNumber}/${config.roundCount} başlıyor — hazır ol!`,
    },
    humanId: 'human',
    humanBody,
    bots,
    tileKinds: generateSkyDropTileKinds(seed, config.layerCount),
    tileCrackedAt: {},
    elapsedMs: baseElapsedMs,
    roundStartedAtMs,
    nextStarSpawnMs: roundStartedAtMs + 3_200,
    chaosStartsAt: roundStartedAtMs + SKY_DROP_CHAOS_START_MS,
    nextChaosAt: roundStartedAtMs + SKY_DROP_CHAOS_START_MS,
    bumpCooldowns: {},
    starSeq: 0,
    eliminationSeq: 0,
    layerCount: config.layerCount,
    tileDecayMs: config.tileDecayMs,
    roundCount: config.roundCount,
    botCount: config.botCount,
    difficulty: config.difficulty,
  };
}

export function createSoloSkyDropMatch(config?: Partial<SoloSkyDropConfig>): SoloSkyDropMatch;
export function createSoloSkyDropMatch(
  layerCount?: number,
  tileDecayMs?: number,
  roundCount?: number,
): SoloSkyDropMatch;
export function createSoloSkyDropMatch(
  configOrLayer?: Partial<SoloSkyDropConfig> | number,
  tileDecayMsArg?: number,
  roundCountArg?: number,
): SoloSkyDropMatch {
  const rawConfig: Partial<SoloSkyDropConfig> =
    typeof configOrLayer === 'object' && configOrLayer !== null
      ? configOrLayer
      : {
          ...(typeof configOrLayer === 'number'
            ? { layerCount: configOrLayer as SoloSkyDropConfig['layerCount'] }
            : {}),
          ...(typeof tileDecayMsArg === 'number'
            ? { tileDecayMs: tileDecayMsArg as SoloSkyDropConfig['tileDecayMs'] }
            : {}),
          ...(typeof roundCountArg === 'number'
            ? { roundCount: roundCountArg as SoloSkyDropConfig['roundCount'] }
            : {}),
        };
  return startSoloRound(1, normalizeSoloConfig(rawConfig), {});
}

export function stepSoloSkyDropMatch(
  match: SoloSkyDropMatch,
  humanInput: LocalPhysicsInput,
  dtSec: number,
): {
  match: SoloSkyDropMatch;
  humanEvents: SoloStepHumanEvents;
} {
  const safeDt = Math.min(Math.max(dtSec, 0.001), 0.05);
  match.elapsedMs += safeDt * 1000;
  match.publicState.serverNow = match.elapsedMs;

  const events: SoloStepHumanEvents = {
    jumped: false,
    dashed: false,
    landed: false,
    bounced: false,
    onIce: false,
    bombExploded: false,
    cracked: false,
    collectedStar: false,
    fell: false,
    bumpedOpponent: false,
    wasBumped: false,
    bumpImpacts: [],
    chaosStarted: false,
    roundWon: false,
  };

  if (match.publicState.phase === 'GAME_OVER') {
    return { match, humanEvents: events };
  }

  if (match.publicState.phase === 'COUNTDOWN') {
    if (match.elapsedMs >= (match.publicState.phaseEndsAt ?? 0)) {
      const chaosStartsAt = match.elapsedMs + SKY_DROP_CHAOS_START_MS;
      match.roundStartedAtMs = match.elapsedMs;
      match.chaosStartsAt = chaosStartsAt;
      match.nextChaosAt = chaosStartsAt;
      match.nextStarSpawnMs = match.elapsedMs + 3_200;
      match.bumpCooldowns = {};
      match.publicState = {
        ...match.publicState,
        phase: 'PLAYING',
        phaseEndsAt: match.elapsedMs + SKY_DROP_MAX_ROUND_MS,
        roundStartedAt: match.elapsedMs,
        chaosStartsAt,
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
        normalizeSoloConfig({
          layerCount: match.layerCount as SoloSkyDropConfig['layerCount'],
          tileDecayMs: match.tileDecayMs as SoloSkyDropConfig['tileDecayMs'],
          roundCount: match.roundCount as SoloSkyDropConfig['roundCount'],
          botCount: match.botCount as SoloSkyDropConfig['botCount'],
          difficulty: match.difficulty,
        }),
        scores,
        match.elapsedMs,
      );
      return { match: next, humanEvents: events };
    }
    return { match, humanEvents: events };
  }

  // PLAYING: çatlayan karoları düşür (altın karolar 2x dayanır; şok karoları çevresini çatlatır)
  const nextTiles = match.publicState.tileStates;
  for (const [k, crackedAt] of Object.entries(match.tileCrackedAt)) {
    const flatIdx = Number(k);
    const kind = match.tileKinds[flatIdx] ?? 'normal';
    const effectiveDecay =
      kind === 'gold' ? match.tileDecayMs * SKY_DROP_GOLD_DECAY_MULTIPLIER : match.tileDecayMs;
    if (match.elapsedMs - crackedAt >= effectiveDecay) {
      nextTiles[flatIdx] = 2;
      delete match.tileCrackedAt[flatIdx];
      if (kind === 'bomb') {
        const layer = Math.floor(flatIdx / SKY_DROP_TILES_PER_LAYER);
        const tileIdx = flatIdx % SKY_DROP_TILES_PER_LAYER;
        for (const neighborIdx of getSkyDropHexNeighbors(tileIdx)) {
          const neighborFlat = skyDropTileFlatIndex(layer, neighborIdx);
          if (nextTiles[neighborFlat] === 0) {
            nextTiles[neighborFlat] = 1;
            match.tileCrackedAt[neighborFlat] = match.elapsedMs;
          }
        }
        events.bombExploded = true;
      }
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
      match.tileKinds,
    );
    match.humanBody = res.body;
    events.jumped = res.jumped;
    events.dashed = res.dashed;
    events.landed = res.landed;
    events.bounced = res.bounced;
    events.onIce = res.onIce;
    crackTile(res.stoodTileFlatIndex, true);
    humanPublic.x = res.body.x;
    humanPublic.y = res.body.y;
    humanPublic.z = res.body.z;
    humanPublic.yaw = res.body.yaw;
    humanPublic.vy = res.body.vy;
    humanPublic.grounded = res.body.grounded;
    humanPublic.dashing = res.body.dashing;
  }

  // Bot oyuncuları ilerlet (ortak fizik + zorluk profili ile)
  const allAlivePositions = match.publicState.players
    .filter((p) => p.alive)
    .map((p) => ({ id: p.id, x: p.x, y: p.y, z: p.z }));

  for (const bot of match.bots) {
    const p = match.publicState.players.find((pl) => pl.id === bot.id)!;
    if (!p.alive) continue;
    const opponents = allAlivePositions.filter((o) => o.id !== bot.id);
    const steer = chooseSkyDropBotInput(
      bot.brain,
      bot.body,
      {
        tileStates: nextTiles,
        tileKinds: match.tileKinds,
        stars: match.publicState.stars,
        layerCount: match.layerCount,
        opponents,
        difficulty: match.difficulty,
        rng: Math.random,
      },
      safeDt,
    );
    const res = stepLocalPlayerPhysics(
      bot.body,
      steer,
      nextTiles,
      match.layerCount,
      safeDt,
      match.tileKinds,
    );
    bot.body = res.body;
    crackTile(res.stoodTileFlatIndex, false);
    p.x = res.body.x;
    p.y = res.body.y;
    p.z = res.body.z;
    p.yaw = res.body.yaw;
    p.vy = res.body.vy;
    p.grounded = res.body.grounded;
    p.dashing = res.body.dashing;
  }

  // Atılırken çarpma (itme) kontrolü
  interface AliveActorRef {
    id: string;
    nickname: string;
    isHuman: boolean;
    body: LocalPhysicsBody;
    pub: (typeof match.publicState.players)[number];
    setBody: (next: LocalPhysicsBody) => void;
  }
  const aliveActors: AliveActorRef[] = [];
  if (humanPublic.alive) {
    aliveActors.push({
      id: match.humanId,
      nickname: humanPublic.nickname,
      isHuman: true,
      body: match.humanBody,
      pub: humanPublic,
      setBody: (next) => {
        match.humanBody = next;
      },
    });
  }
  for (const bot of match.bots) {
    const bp = match.publicState.players.find((pl) => pl.id === bot.id)!;
    if (!bp.alive) continue;
    aliveActors.push({
      id: bot.id,
      nickname: bot.nickname,
      isHuman: false,
      body: bot.body,
      pub: bp,
      setBody: (next) => {
        bot.body = next;
      },
    });
  }

  const bumpCandidates = aliveActors.map((a) => ({
    id: a.id,
    x: a.body.x,
    y: a.body.y,
    z: a.body.z,
  }));
  for (const attacker of aliveActors) {
    if (!attacker.body.dashing) continue;
    const hits = detectSkyDropDashBumps(
      {
        id: attacker.id,
        x: attacker.body.x,
        y: attacker.body.y,
        z: attacker.body.z,
        yaw: attacker.body.yaw,
      },
      bumpCandidates,
    );
    for (const hit of hits) {
      const pairKey = `${attacker.id}>${hit.targetId}`;
      if ((match.bumpCooldowns[pairKey] ?? 0) > match.elapsedMs) continue;
      match.bumpCooldowns[pairKey] = match.elapsedMs + SKY_DROP_BUMP_PAIR_COOLDOWN_MS;
      const target = aliveActors.find((a) => a.id === hit.targetId);
      if (!target) continue;
      const knocked = applySkyDropKnockback(target.body, hit.dirX, hit.dirZ);
      target.body = knocked;
      target.setBody(knocked);
      target.pub.vy = knocked.vy;
      target.pub.grounded = knocked.grounded;
      target.pub.dashing = knocked.dashing;
      events.bumpImpacts.push({
        x: (attacker.body.x + target.body.x) * 0.5,
        y: target.body.y + 0.7,
        z: (attacker.body.z + target.body.z) * 0.5,
      });
      if (target.isHuman) {
        events.wasBumped = true;
        match.publicState.statusMessage = `${attacker.nickname} seni itti!`;
      } else if (attacker.isHuman) {
        events.bumpedOpponent = true;
        match.publicState.statusMessage = `Sen, ${target.nickname} oyuncusunu ittin!`;
      } else {
        match.publicState.statusMessage = `${attacker.nickname}, ${target.nickname} oyuncusunu itti!`;
      }
    }
  }

  // Düşme kontrolü
  if (humanPublic.alive && match.humanBody.y < SKY_DROP_FALL_OUT_Y) {
    humanPublic.alive = false;
    match.eliminationSeq += 1;
    humanPublic.eliminatedOrder = match.eliminationSeq;
    events.fell = true;
    match.publicState.statusMessage = 'Aşağı düştün!';
  }
  for (const bot of match.bots) {
    const p = match.publicState.players.find((pl) => pl.id === bot.id)!;
    if (p.alive && bot.body.y < SKY_DROP_FALL_OUT_Y) {
      p.alive = false;
      match.eliminationSeq += 1;
      p.eliminatedOrder = match.eliminationSeq;
      match.publicState.statusMessage = `${p.nickname} aşağı düştü!`;
    }
  }

  // Kaos (ani ölüm): süre doldukça sağlam karolar kendiliğinden çatlar
  if (match.elapsedMs >= match.nextChaosAt) {
    const firstChaos = match.nextChaosAt === match.chaosStartsAt;
    const occupiedLayers = new Set<number>();
    for (const p of match.publicState.players) {
      if (p.alive && !p.isRemoved) {
        occupiedLayers.add(resolveSkyDropLayerAtOrBelow(p.y, match.layerCount));
      }
    }
    const collectChaos = (onlyOccupied: boolean): number[] => {
      const res: number[] = [];
      for (let layer = 0; layer < match.layerCount; layer += 1) {
        if (onlyOccupied && !occupiedLayers.has(layer)) continue;
        for (let idx = 0; idx < SKY_DROP_TILES_PER_LAYER; idx += 1) {
          const flatIdx = skyDropTileFlatIndex(layer, idx);
          if (nextTiles[flatIdx] === 0) res.push(flatIdx);
        }
      }
      return res;
    };
    let chaosCandidates = collectChaos(true);
    if (chaosCandidates.length === 0) chaosCandidates = collectChaos(false);
    if (chaosCandidates.length > 0) {
      const picked = chaosCandidates[Math.floor(Math.random() * chaosCandidates.length)]!;
      nextTiles[picked] = 1;
      match.tileCrackedAt[picked] = match.elapsedMs;
    }
    if (firstChaos) {
      match.publicState.statusMessage = 'KAOS! Karolar kendiliğinden çökmeye başladı!';
      events.chaosStarted = true;
    }
    match.nextChaosAt =
      match.elapsedMs + skyDropChaosIntervalMs(match.elapsedMs - match.chaosStartsAt);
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
        if (claimedBy.id === match.humanId) {
          events.collectedStar = true;
          match.humanBody.dashCooldown = 0;
        }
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
  const timedOut =
    match.publicState.phaseEndsAt !== null && match.elapsedMs >= match.publicState.phaseEndsAt;
  if (alivePlayers.length <= 1 || timedOut) {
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

    events.roundWon = roundWinners.includes(match.humanId);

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
