import crypto from 'node:crypto';
import {
  SKY_DROP_BUMP_PAIR_COOLDOWN_MS,
  SKY_DROP_CHAOS_START_MS,
  SKY_DROP_COUNTDOWN_MS,
  SKY_DROP_FALL_OUT_Y,
  SKY_DROP_GAME_ID,
  SKY_DROP_GOLD_DECAY_MULTIPLIER,
  SKY_DROP_HEX_GRID,
  SKY_DROP_LAYER_SPACING,
  SKY_DROP_MAX_PLAYERS,
  SKY_DROP_MAX_ROUND_MS,
  SKY_DROP_MIN_PLAYERS,
  SKY_DROP_MIN_PLAYERS_TO_CONTINUE,
  SKY_DROP_ROUND_RESULT_MS,
  SKY_DROP_STAR_BONUS,
  SKY_DROP_TILES_PER_LAYER,
  ERROR_CODES,
  buildStandingsFromScores,
  computeSkyDropSpawnPositions,
  detectSkyDropDashBumps,
  findSkyDropHexAt,
  generateSkyDropTileKinds,
  getSkyDropHexNeighbors,
  resolveSkyDropLayerAtOrBelow,
  skyDropActionSchema,
  skyDropChaosIntervalMs,
  skyDropLayerY,
  skyDropSettingsSchema,
  skyDropStreamSchema,
  skyDropTileFlatIndex,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type SkyDropAction,
  type SkyDropKnockbackEvent,
  type SkyDropPhase,
  type SkyDropPlayerPublic,
  type SkyDropPublicState,
  type SkyDropSettings,
  type SkyDropStar,
  type SkyDropStream,
  type SkyDropStreamBroadcast,
  type SkyDropTileKind,
  type SkyDropTileStatus,
} from '@parti/shared';
import { resolveNextInt, resolveNow, type PartyPackDeps } from './partyPackHelpers';

export interface SkyDropGameState {
  settings: SkyDropSettings;
  phase: SkyDropPhase;
  roundNumber: number;
  seed: number;
  clockMs: number;
  roundStartedAt: number;
  phaseEndsAt: number | null;
  hostPlayerId: string;
  tileStates: SkyDropTileStatus[];
  tileKinds: SkyDropTileKind[];
  tileCrackedAt: Record<number, number>;
  stars: SkyDropStar[];
  nextStarSpawnAt: number;
  starSeq: number;
  players: SkyDropPlayerPublic[];
  /** Turun başındaki aktif oyuncu sayısı (1 ise solo kuralları geçerli) */
  roundPlayerCount: number;
  chaosStartsAt: number | null;
  nextChaosAt: number;
  /** `saldırgan>hedef` çifti için bir sonraki itme izni zamanı */
  bumpCooldowns: Record<string, number>;
  eliminationSeq: number;
  lastRoundWinnerIds: string[];
  winnerIds: string[];
  statusMessage: string | null;
  dirtyPublic: boolean;
}

const STAR_SPAWN_INTERVAL_MS = 4_800;
const MAX_ACTIVE_STARS = 4;
/** Sunucu, itilen oyuncunun kayıtlı konumunu bu kadar kaydırır (botlar için kritik) */
const KNOCK_SERVER_SHIFT = 1.1;

export function createSkyDropGame(
  deps: PartyPackDeps = {},
): GameModule<
  SkyDropGameState,
  SkyDropPublicState,
  null,
  SkyDropAction,
  SkyDropSettings,
  SkyDropStream
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);

  const buildRoundState = (
    playersInput: ReadonlyArray<{
      id: string;
      nickname: string;
      color?: SkyDropPlayerPublic['color'];
      avatar?: SkyDropPlayerPublic['avatar'];
      totalScore?: number;
      isRemoved?: boolean;
    }>,
    settings: SkyDropSettings,
    roundNumber: number,
    hostPlayerId: string,
    baseClock: number,
  ): SkyDropGameState => {
    const activeEntries = playersInput.filter((p) => !p.isRemoved);
    const spawnList = computeSkyDropSpawnPositions(activeEntries.length, settings.layerCount);
    const spawnMap = new Map<string, (typeof spawnList)[number]>();
    activeEntries.forEach((p, idx) => {
      spawnMap.set(p.id, spawnList[idx] ?? spawnList[0]!);
    });

    const players: SkyDropPlayerPublic[] = playersInput.map((p) => {
      const sp = spawnMap.get(p.id) ?? {
        x: 0,
        y: skyDropLayerY(0, settings.layerCount),
        z: 0,
        yaw: 0,
      };
      return {
        id: p.id,
        nickname: p.nickname,
        color: p.color,
        avatar: p.avatar,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        yaw: sp.yaw,
        vy: 0,
        grounded: true,
        dashing: false,
        alive: !p.isRemoved,
        isRemoved: Boolean(p.isRemoved),
        roundScore: 0,
        totalScore: p.totalScore ?? 0,
        starsCollected: 0,
        eliminatedOrder: null,
      };
    });

    const seed = nextInt(1, 0xffffff);
    const totalTiles = settings.layerCount * SKY_DROP_TILES_PER_LAYER;
    return {
      settings,
      phase: 'COUNTDOWN',
      roundNumber,
      seed,
      clockMs: baseClock,
      roundStartedAt: baseClock + SKY_DROP_COUNTDOWN_MS,
      phaseEndsAt: baseClock + SKY_DROP_COUNTDOWN_MS,
      hostPlayerId,
      tileStates: Array<SkyDropTileStatus>(totalTiles).fill(0),
      tileKinds: generateSkyDropTileKinds(seed, settings.layerCount),
      tileCrackedAt: {},
      stars: [],
      nextStarSpawnAt: baseClock + SKY_DROP_COUNTDOWN_MS + 3_200,
      starSeq: 0,
      players,
      roundPlayerCount: activeEntries.length,
      chaosStartsAt: null,
      nextChaosAt: Number.POSITIVE_INFINITY,
      bumpCooldowns: {},
      eliminationSeq: 0,
      lastRoundWinnerIds: [],
      winnerIds: [],
      statusMessage: `Tur ${roundNumber}/${settings.roundCount} başlıyor — hazır ol!`,
      dirtyPublic: false,
    };
  };

  const resolveLayerUnderFeet = (y: number, layerCount: number): number | null => {
    for (let layer = 0; layer < layerCount; layer += 1) {
      const ly = skyDropLayerY(layer, layerCount);
      if (y >= ly - 0.35 && y <= ly + 0.65) {
        return layer;
      }
    }
    return null;
  };

  const computeWinnerIds = (players: readonly SkyDropPlayerPublic[]): string[] => {
    const active = players.filter((p) => !p.isRemoved);
    const pool = active.length > 0 ? active : players;
    if (pool.length === 0) return [];
    const top = Math.max(...pool.map((p) => p.totalScore));
    return pool.filter((p) => p.totalScore === top).map((p) => p.id);
  };

  const finalizeRound = (
    state: SkyDropGameState,
    currentClock: number,
    markDirty = false,
  ): SkyDropGameState => {
    const active = state.players.filter((p) => !p.isRemoved);
    const alive = active.filter((p) => p.alive);
    const isSoloMode = state.roundPlayerCount <= 1;

    const survivalSeconds = Math.max(0, Math.floor((currentClock - state.roundStartedAt) / 1000));
    const bonusByPlayerId = new Map<string, number>();

    if (isSoloMode) {
      for (const p of active) {
        bonusByPlayerId.set(p.id, survivalSeconds * 2);
      }
    } else {
      const maxElim = Math.max(active.length, state.roundPlayerCount);
      for (const p of active) {
        if (p.alive) {
          bonusByPlayerId.set(p.id, maxElim * 15 + 25);
        } else {
          const order = p.eliminatedOrder ?? 1;
          bonusByPlayerId.set(p.id, order * 15);
        }
      }
    }

    const updatedPlayers = state.players.map((p) => {
      const placementBonus = bonusByPlayerId.get(p.id) ?? 0;
      const roundScore = p.roundScore + placementBonus;
      return {
        ...p,
        roundScore,
        totalScore: p.totalScore + placementBonus,
      };
    });

    let lastRoundWinnerIds: string[] = [];
    if (alive.length > 0) {
      lastRoundWinnerIds = alive.map((p) => p.id);
    } else if (active.length > 0) {
      const topRound = Math.max(
        ...active.map((p) => updatedPlayers.find((u) => u.id === p.id)!.roundScore),
      );
      lastRoundWinnerIds = updatedPlayers
        .filter((p) => !p.isRemoved && p.roundScore === topRound)
        .map((p) => p.id);
    }

    const winnerNames = updatedPlayers
      .filter((p) => lastRoundWinnerIds.includes(p.id))
      .map((p) => p.nickname)
      .join(', ');

    const isLastRound = state.roundNumber >= state.settings.roundCount;
    if (isLastRound) {
      const winnerIds = computeWinnerIds(updatedPlayers);
      const overallNames = updatedPlayers
        .filter((p) => winnerIds.includes(p.id))
        .map((p) => p.nickname)
        .join(', ');
      return {
        ...state,
        clockMs: currentClock,
        phase: 'GAME_OVER',
        phaseEndsAt: null,
        players: updatedPlayers,
        lastRoundWinnerIds,
        winnerIds,
        statusMessage: overallNames ? `Şampiyon: ${overallNames}!` : 'Parkur sona erdi!',
        dirtyPublic: false,
      };
    }

    return {
      ...state,
      clockMs: currentClock,
      phase: 'ROUND_RESULT',
      phaseEndsAt: currentClock + SKY_DROP_ROUND_RESULT_MS,
      players: updatedPlayers,
      lastRoundWinnerIds,
      statusMessage: winnerNames
        ? `${state.roundNumber}. turu ${winnerNames} kazandı!`
        : `${state.roundNumber}. tur tamamlandı!`,
      dirtyPublic: markDirty,
    };
  };

  const shouldRoundEnd = (state: SkyDropGameState, currentClock: number): boolean => {
    if (state.phase !== 'PLAYING') return false;
    const active = state.players.filter((p) => !p.isRemoved);
    if (active.length === 0) return true;
    const alive = active.filter((p) => p.alive);
    if (state.roundPlayerCount <= 1) {
      return (
        alive.length === 0 || (state.phaseEndsAt !== null && currentClock >= state.phaseEndsAt)
      );
    }
    // Çok oyunculu başlayan turda son ayakta kalan (veya kimse kalmazsa) turu bitirir
    if (alive.length <= 1) return true;
    return state.phaseEndsAt !== null && currentClock >= state.phaseEndsAt;
  };

  const spawnStar = (
    tileStates: readonly SkyDropTileStatus[],
    existingStars: readonly SkyDropStar[],
    layerCount: number,
    starSeq: number,
  ): SkyDropStar | null => {
    const occupied = new Set(existingStars.map((s) => `${s.layer}:${s.tileIndex}`));
    const candidates: Array<{ layer: number; cellIdx: number; flatIdx: number }> = [];
    for (let layer = 0; layer < layerCount; layer += 1) {
      for (let cellIdx = 0; cellIdx < SKY_DROP_TILES_PER_LAYER; cellIdx += 1) {
        const flatIdx = skyDropTileFlatIndex(layer, cellIdx);
        if (tileStates[flatIdx] === 0 && !occupied.has(`${layer}:${cellIdx}`)) {
          candidates.push({ layer, cellIdx, flatIdx });
        }
      }
    }
    if (candidates.length === 0) return null;
    const picked = candidates[nextInt(0, candidates.length - 1)]!;
    const cell = SKY_DROP_HEX_GRID[picked.cellIdx]!;
    return {
      id: `star-${starSeq + 1}-${crypto.randomBytes(2).toString('hex')}`,
      layer: picked.layer,
      tileIndex: picked.cellIdx,
      x: cell.x,
      y: skyDropLayerY(picked.layer, layerCount) + 1.05,
      z: cell.z,
    };
  };

  /** Kaos için çatlatılacak karo: önce oyuncuların bulunduğu katlar, yoksa herhangi bir sağlam karo */
  const pickChaosTile = (
    tileStates: readonly SkyDropTileStatus[],
    players: readonly SkyDropPlayerPublic[],
    layerCount: number,
  ): number | null => {
    const occupiedLayers = new Set<number>();
    for (const p of players) {
      if (p.alive && !p.isRemoved) {
        occupiedLayers.add(resolveSkyDropLayerAtOrBelow(p.y, layerCount));
      }
    }
    const collect = (onlyOccupied: boolean): number[] => {
      const result: number[] = [];
      for (let layer = 0; layer < layerCount; layer += 1) {
        if (onlyOccupied && !occupiedLayers.has(layer)) continue;
        for (let cellIdx = 0; cellIdx < SKY_DROP_TILES_PER_LAYER; cellIdx += 1) {
          const flatIdx = skyDropTileFlatIndex(layer, cellIdx);
          if (tileStates[flatIdx] === 0) result.push(flatIdx);
        }
      }
      return result;
    };
    let candidates = collect(true);
    if (candidates.length === 0) candidates = collect(false);
    if (candidates.length === 0) return null;
    return candidates[nextInt(0, candidates.length - 1)] ?? null;
  };

  const toPublicState = (state: SkyDropGameState): SkyDropPublicState => ({
    phase: state.phase,
    roundNumber: state.roundNumber,
    totalRounds: state.settings.roundCount,
    layerCount: state.settings.layerCount,
    tileDecayMs: state.settings.tileDecayMs,
    seed: state.seed,
    phaseEndsAt: state.phaseEndsAt,
    serverNow: Math.max(state.clockMs, now()),
    tileStates: state.tileStates,
    stars: state.stars,
    players: state.players,
    roundStartedAt: state.roundStartedAt,
    chaosStartsAt: state.chaosStartsAt,
    lastRoundWinnerIds: state.lastRoundWinnerIds,
    winnerIds: state.winnerIds,
    statusMessage: state.statusMessage,
  });

  return {
    id: SKY_DROP_GAME_ID,
    name: 'Gökyüzü Parkuru',
    description:
      '1–6 kişi kat kat dizili düşen altıgen karolarda zıpla, atıl ve en son ayakta kalan ol!',
    minPlayers: SKY_DROP_MIN_PLAYERS,
    maxPlayers: SKY_DROP_MAX_PLAYERS,
    minPlayersToContinue: SKY_DROP_MIN_PLAYERS_TO_CONTINUE,
    tickIntervalMs: 60,
    actionSchema: skyDropActionSchema,
    settingsSchema: skyDropSettingsSchema,
    streamSchema: skyDropStreamSchema,

    createInitialState(players: GamePlayerInfo[], rawSettings?: unknown): SkyDropGameState {
      const parsed = skyDropSettingsSchema.safeParse(rawSettings ?? {});
      const settings: SkyDropSettings = parsed.success
        ? parsed.data
        : skyDropSettingsSchema.parse({});
      const baseClock = now();
      return buildRoundState(players, settings, 1, players[0]?.id ?? '', baseClock);
    },

    handleAction(
      state: SkyDropGameState,
      playerId: string,
      action: SkyDropAction,
      context?: GameActionContext,
    ): GameActionResult<SkyDropGameState> {
      const syncedHostId = context?.hostPlayerId ?? state.hostPlayerId;
      const withHost =
        syncedHostId !== state.hostPlayerId ? { ...state, hostPlayerId: syncedHostId } : state;

      if (!withHost.players.some((p) => p.id === playerId && !p.isRemoved)) {
        return {
          ok: false,
          code: ERROR_CODES.PLAYER_NOT_FOUND,
          message: 'Bu oyunda kayıtlı değilsin.',
        };
      }

      if (action.type === 'NOOP') {
        return { ok: true, state: withHost };
      }

      if (action.type === 'NEXT_ROUND') {
        if (withHost.phase !== 'ROUND_RESULT') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sonraki tura yalnızca tur sonucu ekranında geçilebilir.',
          };
        }
        if (withHost.hostPlayerId && playerId !== withHost.hostPlayerId) {
          return {
            ok: false,
            code: ERROR_CODES.NOT_HOST,
            message: 'Sonraki turu yalnızca oda kurucusu başlatabilir.',
          };
        }
        const currentClock = Math.max(withHost.clockMs, now());
        const nextRoundNum = withHost.roundNumber + 1;
        return {
          ok: true,
          state: buildRoundState(
            withHost.players,
            withHost.settings,
            nextRoundNum,
            withHost.hostPlayerId,
            currentClock,
          ),
        };
      }

      return {
        ok: false,
        code: ERROR_CODES.INVALID_ACTION,
        message: 'Geçersiz oyun hamlesi.',
      };
    },

    handleStream(state: SkyDropGameState, playerId: string, stream: SkyDropStream) {
      if (state.phase !== 'PLAYING') return { ok: false };
      const playerIdx = state.players.findIndex((p) => p.id === playerId);
      if (playerIdx < 0) return { ok: false };
      const player = state.players[playerIdx]!;
      if (!player.alive || player.isRemoved) return { ok: false };

      // Sunucu tarafı anti-teleport kontrolü (atılma + ağ gecikmesi toleranslı)
      const horizDelta = Math.hypot(stream.x - player.x, stream.z - player.z);
      const vertDelta = Math.abs(stream.y - player.y);
      if (horizDelta > 5.0 || vertDelta > SKY_DROP_LAYER_SPACING + 4.5) {
        return { ok: false };
      }

      const currentClock = Math.max(state.clockMs, now());
      let nextTileStates = state.tileStates;
      let nextCrackedAt = state.tileCrackedAt;
      let crackedTileKey: number | undefined;

      // Karo kırma kontrolü
      const layer = stream.grounded
        ? resolveLayerUnderFeet(stream.y, state.settings.layerCount)
        : null;
      if (layer !== null) {
        const hex = findSkyDropHexAt(stream.x, stream.z);
        if (hex) {
          const flatIdx = skyDropTileFlatIndex(layer, hex.index);
          if (state.tileStates[flatIdx] === 0) {
            nextTileStates = [...state.tileStates];
            nextTileStates[flatIdx] = 1;
            nextCrackedAt = { ...state.tileCrackedAt, [flatIdx]: currentClock };
            crackedTileKey = flatIdx;
          }
        }
      }

      // Yıldız toplama kontrolü
      let nextStars = state.stars;
      let gainedStars = 0;
      if (state.stars.length > 0) {
        const remainingStars: SkyDropStar[] = [];
        for (const star of state.stars) {
          const d = Math.hypot(stream.x - star.x, stream.y + 0.8 - star.y, stream.z - star.z);
          if (d < 1.85) {
            gainedStars += 1;
          } else {
            remainingStars.push(star);
          }
        }
        if (gainedStars > 0) {
          nextStars = remainingStars;
        }
      }

      // Düşme kontrolü
      const fellOut = stream.y < SKY_DROP_FALL_OUT_Y;
      let nextElimSeq = state.eliminationSeq;
      let eliminatedOrder = player.eliminatedOrder;
      let alive: boolean = player.alive;
      if (fellOut) {
        alive = false;
        nextElimSeq += 1;
        eliminatedOrder = nextElimSeq;
      }

      const bonusPoints = gainedStars * SKY_DROP_STAR_BONUS;
      const updatedPlayer: SkyDropPlayerPublic = {
        ...player,
        x: stream.x,
        y: stream.y,
        z: stream.z,
        yaw: stream.yaw,
        vy: stream.vy,
        grounded: fellOut ? false : stream.grounded,
        dashing: fellOut ? false : stream.dashing,
        alive,
        roundScore: player.roundScore + bonusPoints,
        totalScore: player.totalScore + bonusPoints,
        starsCollected: player.starsCollected + gainedStars,
        eliminatedOrder,
      };

      const nextPlayers = [...state.players];
      nextPlayers[playerIdx] = updatedPlayer;

      // Atılırken rakibe çarpma → itme (her saldırgan-hedef çifti için kısa bekleme süresi)
      let knockbacks: SkyDropKnockbackEvent[] | undefined;
      let nextBumpCooldowns = state.bumpCooldowns;
      let bumpMessage: string | null = null;
      if (!fellOut && stream.dashing) {
        const candidates = state.players.filter(
          (p) => p.id !== playerId && p.alive && !p.isRemoved,
        );
        const hits = detectSkyDropDashBumps(
          { id: playerId, x: stream.x, y: stream.y, z: stream.z, yaw: stream.yaw },
          candidates,
        );
        for (const hit of hits) {
          const key = `${playerId}>${hit.targetId}`;
          if ((nextBumpCooldowns[key] ?? 0) > currentClock) continue;
          if (nextBumpCooldowns === state.bumpCooldowns) {
            nextBumpCooldowns = { ...state.bumpCooldowns };
          }
          nextBumpCooldowns[key] = currentClock + SKY_DROP_BUMP_PAIR_COOLDOWN_MS;
          const targetIdx = nextPlayers.findIndex((p) => p.id === hit.targetId);
          if (targetIdx < 0) continue;
          const target = nextPlayers[targetIdx]!;
          nextPlayers[targetIdx] = {
            ...target,
            x: Math.max(-28, Math.min(28, target.x + hit.dirX * KNOCK_SERVER_SHIFT)),
            z: Math.max(-28, Math.min(28, target.z + hit.dirZ * KNOCK_SERVER_SHIFT)),
            grounded: false,
          };
          (knockbacks ??= []).push(hit);
          bumpMessage = `${player.nickname}, ${target.nickname} oyuncusunu itti!`;
        }
      }

      let nextState: SkyDropGameState = {
        ...state,
        tileStates: nextTileStates,
        tileCrackedAt: nextCrackedAt,
        stars: nextStars,
        players: nextPlayers,
        bumpCooldowns: nextBumpCooldowns,
        eliminationSeq: nextElimSeq,
        statusMessage: fellOut
          ? `${player.nickname} aşağı düştü!`
          : (bumpMessage ?? state.statusMessage),
        dirtyPublic: true,
      };

      if (shouldRoundEnd(nextState, currentClock)) {
        nextState = finalizeRound(nextState, currentClock, true);
      }

      const broadcast: SkyDropStreamBroadcast = {
        kind: 'PLAYER_MOVE',
        playerId,
        x: updatedPlayer.x,
        y: updatedPlayer.y,
        z: updatedPlayer.z,
        yaw: updatedPlayer.yaw,
        vy: updatedPlayer.vy,
        grounded: updatedPlayer.grounded,
        dashing: updatedPlayer.dashing,
        ...(crackedTileKey !== undefined ? { crackedTileKey } : {}),
        ...(knockbacks ? { knockbacks } : {}),
      };

      return { ok: true, state: nextState, broadcast };
    },

    onTick(state: SkyDropGameState, dtMs: number): SkyDropGameState {
      if (state.phase === 'GAME_OVER') return state;

      const stepMs = Math.min(Math.max(0, dtMs), 60_000);
      const nextClock = Math.max(state.clockMs + stepMs, now());

      if (state.phase === 'COUNTDOWN') {
        if (state.phaseEndsAt !== null && nextClock < state.phaseEndsAt) {
          return state;
        }
        return {
          ...state,
          clockMs: nextClock,
          phase: 'PLAYING',
          roundStartedAt: nextClock,
          phaseEndsAt: nextClock + SKY_DROP_MAX_ROUND_MS,
          nextStarSpawnAt: nextClock + 3_200,
          chaosStartsAt: nextClock + SKY_DROP_CHAOS_START_MS,
          nextChaosAt: nextClock + SKY_DROP_CHAOS_START_MS,
          bumpCooldowns: {},
          statusMessage: 'Hayatta kal! Karolar bastığın anda çatlar!',
          dirtyPublic: false,
        };
      }

      if (state.phase === 'ROUND_RESULT') {
        if (state.phaseEndsAt !== null && nextClock < state.phaseEndsAt) {
          if (state.dirtyPublic) {
            return { ...state, clockMs: nextClock, dirtyPublic: false };
          }
          return state;
        }
        const nextRoundNum = state.roundNumber + 1;
        return buildRoundState(
          state.players,
          state.settings,
          nextRoundNum,
          state.hostPlayerId,
          nextClock,
        );
      }

      // PLAYING fazı: çatlayan karoları düşür, sabit kalan karoları çatlat, yıldız üret, bitişi kontrol et
      let nextTileStates = state.tileStates;
      let nextCrackedAt = state.tileCrackedAt;
      let tilesChanged = false;
      let bombMessage: string | null = null;

      const crackEntries = Object.entries(state.tileCrackedAt);
      for (const [keyStr, crackedAt] of crackEntries) {
        const flatIdx = Number(keyStr);
        const kind = state.tileKinds[flatIdx] ?? 'normal';
        const effectiveDecayMs =
          kind === 'gold'
            ? state.settings.tileDecayMs * SKY_DROP_GOLD_DECAY_MULTIPLIER
            : state.settings.tileDecayMs;
        if (nextClock - crackedAt >= effectiveDecayMs) {
          if (!tilesChanged) {
            nextTileStates = [...state.tileStates];
            nextCrackedAt = { ...state.tileCrackedAt };
            tilesChanged = true;
          }
          nextTileStates[flatIdx] = 2;
          delete nextCrackedAt[flatIdx];

          if (kind === 'bomb') {
            const layer = Math.floor(flatIdx / SKY_DROP_TILES_PER_LAYER);
            const tileIdx = flatIdx % SKY_DROP_TILES_PER_LAYER;
            for (const neighborIdx of getSkyDropHexNeighbors(tileIdx)) {
              const neighborFlat = skyDropTileFlatIndex(layer, neighborIdx);
              if (nextTileStates[neighborFlat] === 0) {
                nextTileStates[neighborFlat] = 1;
                nextCrackedAt[neighborFlat] = nextClock;
              }
            }
            bombMessage = '💥 Şok karosu patladı!';
          }
        }
      }

      // Sabit (AFK) kalan oyuncunun altındaki sağlam karoyu da çatlat
      for (const player of state.players) {
        if (!player.alive || player.isRemoved || !player.grounded) continue;
        const layer = resolveLayerUnderFeet(player.y, state.settings.layerCount);
        if (layer === null) continue;
        const hex = findSkyDropHexAt(player.x, player.z);
        if (!hex) continue;
        const flatIdx = skyDropTileFlatIndex(layer, hex.index);
        if (nextTileStates[flatIdx] === 0) {
          if (!tilesChanged) {
            nextTileStates = [...state.tileStates];
            nextCrackedAt = { ...state.tileCrackedAt };
            tilesChanged = true;
          }
          nextTileStates[flatIdx] = 1;
          nextCrackedAt[flatIdx] = nextClock;
        }
      }

      // Kaos: tur uzadıkça sağlam karolar kendiliğinden çatlamaya başlar (giderek hızlanır)
      let nextChaosAt = state.nextChaosAt;
      let chaosChanged = false;
      let chaosMessage: string | null = null;
      if (state.chaosStartsAt !== null && nextClock >= state.nextChaosAt) {
        const chaosTile = pickChaosTile(nextTileStates, state.players, state.settings.layerCount);
        if (chaosTile !== null) {
          if (!tilesChanged) {
            nextTileStates = [...state.tileStates];
            nextCrackedAt = { ...state.tileCrackedAt };
            tilesChanged = true;
          }
          nextTileStates[chaosTile] = 1;
          nextCrackedAt[chaosTile] = nextClock;
        }
        if (state.nextChaosAt === state.chaosStartsAt) {
          chaosMessage = 'KAOS! Karolar kendiliğinden çökmeye başladı!';
        }
        nextChaosAt = nextClock + skyDropChaosIntervalMs(nextClock - state.chaosStartsAt);
        chaosChanged = true;
      }

      // Altın yıldız doğurma
      let nextStars = state.stars;
      let nextStarSpawnAt = state.nextStarSpawnAt;
      let nextStarSeq = state.starSeq;
      let starsChanged = false;
      if (state.stars.length < MAX_ACTIVE_STARS && nextClock >= state.nextStarSpawnAt) {
        const spawned = spawnStar(
          nextTileStates,
          state.stars,
          state.settings.layerCount,
          state.starSeq,
        );
        nextStarSpawnAt = nextClock + STAR_SPAWN_INTERVAL_MS;
        starsChanged = true;
        if (spawned) {
          nextStars = [...state.stars, spawned];
          nextStarSeq += 1;
        }
      }

      const roundShouldEnd = shouldRoundEnd(state, nextClock);

      if (
        !tilesChanged &&
        !starsChanged &&
        !chaosChanged &&
        !state.dirtyPublic &&
        !roundShouldEnd
      ) {
        return state;
      }

      const updated: SkyDropGameState = {
        ...state,
        clockMs: nextClock,
        tileStates: nextTileStates,
        tileCrackedAt: nextCrackedAt,
        stars: nextStars,
        nextStarSpawnAt,
        starSeq: nextStarSeq,
        nextChaosAt,
        statusMessage: chaosMessage ?? bombMessage ?? state.statusMessage,
        dirtyPublic: false,
      };

      if (roundShouldEnd) {
        return finalizeRound(updated, nextClock);
      }
      return updated;
    },

    onPlayerLeave(state: SkyDropGameState, playerId: string, permanent = false): SkyDropGameState {
      if (!permanent || state.phase === 'GAME_OVER') return state;
      const idx = state.players.findIndex((p) => p.id === playerId);
      if (idx < 0) return state;
      const target = state.players[idx]!;
      if (target.isRemoved) return state;

      let nextElimSeq = state.eliminationSeq;
      let elimOrder = target.eliminatedOrder;
      if (target.alive && elimOrder === null) {
        nextElimSeq += 1;
        elimOrder = nextElimSeq;
      }

      const nextPlayers = [...state.players];
      nextPlayers[idx] = {
        ...target,
        alive: false,
        isRemoved: true,
        eliminatedOrder: elimOrder,
      };

      const currentClock = Math.max(state.clockMs, now());
      const nextState: SkyDropGameState = {
        ...state,
        clockMs: currentClock,
        players: nextPlayers,
        eliminationSeq: nextElimSeq,
        statusMessage: `${target.nickname} oyundan ayrıldı.`,
        dirtyPublic: false,
      };

      if (nextState.phase === 'PLAYING' && shouldRoundEnd(nextState, currentClock)) {
        return finalizeRound(nextState, currentClock);
      }
      return nextState;
    },

    getPublicState: toPublicState,
    getPrivateState: () => null,
    isFinished: (state: SkyDropGameState) => state.phase === 'GAME_OVER',
    getFinalStandings: (state: SkyDropGameState) =>
      buildStandingsFromScores(
        state.players.map((p) => ({
          playerId: p.id,
          score: p.totalScore,
        })),
      ),
  };
}

export const skyDropGame = createSkyDropGame();
