import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  SKY_DROP_BUMP_PAIR_COOLDOWN_MS,
  SKY_DROP_CHAOS_START_MS,
  SKY_DROP_COUNTDOWN_MS,
  SKY_DROP_GAME_ID,
  SKY_DROP_HEX_GRID,
  SKY_DROP_STAR_BONUS,
  SKY_DROP_TILES_PER_LAYER,
  findSkyDropHexAt,
  skyDropLayerY,
  skyDropTileFlatIndex,
  type GamePlayerInfo,
  type SkyDropPublicState,
  type SkyDropStreamBroadcast,
} from '@parti/shared';
import { decideBotDecision } from '../bots/botAI';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createSkyDropGame } from '../games/skyDropGame';
import { RoomService } from '../rooms/roomService';

const makePlayers = (count: number): GamePlayerInfo[] =>
  Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    nickname: `Oyuncu${idx + 1}`,
  }));

describe('Gökyüzü Parkuru (Sky Drop) Oyun Modülü', () => {
  it('altıgen ızgara tam 61 benzersiz hücre üretir ve koordinat arama çalışır', () => {
    expect(SKY_DROP_HEX_GRID).toHaveLength(SKY_DROP_TILES_PER_LAYER);
    const keys = new Set(SKY_DROP_HEX_GRID.map((c) => `${c.q},${c.r}`));
    expect(keys.size).toBe(61);

    const center = findSkyDropHexAt(0, 0);
    expect(center).not.toBeNull();
    expect(center!.q).toBe(0);
    expect(center!.r).toBe(0);
    expect(findSkyDropHexAt(25, 25)).toBeNull();
  });

  it('COUNTDOWN erken tickte aynı referansı döner, süre dolunca PLAYING fazına geçer', () => {
    let clock = 10_000;
    const game = createSkyDropGame({ nextInt: (min) => min, now: () => clock });
    const state = game.createInitialState(makePlayers(2));
    expect(state.phase).toBe('COUNTDOWN');

    clock += 1_000;
    const unchanged = game.onTick!(state, 1_000);
    expect(unchanged).toBe(state);

    clock += SKY_DROP_COUNTDOWN_MS;
    const playing = game.onTick!(state, SKY_DROP_COUNTDOWN_MS);
    expect(playing.phase).toBe('PLAYING');
  });

  it('SYNC akışı altındaki karoyu çatlatır, tileDecayMs sonra karo düşer (status=2) ve teleport reddedilir', () => {
    let clock = 10_000;
    const game = createSkyDropGame({ nextInt: (min) => min, now: () => clock });
    let state = game.createInitialState(makePlayers(2), {
      layerCount: 3,
      tileDecayMs: 500,
      roundCount: 1,
    });
    clock += SKY_DROP_COUNTDOWN_MS;
    state = game.onTick!(state, SKY_DROP_COUNTDOWN_MS);

    const p1 = state.players[0]!;
    const hex = findSkyDropHexAt(p1.x, p1.z)!;
    const flatIdx = skyDropTileFlatIndex(0, hex.index);

    // Teleport reddedilmeli
    const invalidRes = game.handleStream!(state, 'p1', {
      type: 'SYNC',
      x: p1.x + 15,
      y: p1.y,
      z: p1.z,
      yaw: 0,
      vy: 0,
      grounded: true,
      dashing: false,
    });
    expect(invalidRes.ok).toBe(false);

    // Geçerli hareket altındaki karoyu çatlatır
    const validRes = game.handleStream!(state, 'p1', {
      type: 'SYNC',
      x: p1.x + 0.1,
      y: p1.y,
      z: p1.z,
      yaw: 0,
      vy: 0,
      grounded: true,
      dashing: false,
    });
    expect(validRes.ok).toBe(true);
    if (!validRes.ok) return;
    state = validRes.state;
    expect(state.tileStates[flatIdx]).toBe(1);

    // Oyuncuyu başka bir yere zıplatarak (havada) bekle, 500ms sonra karo düşmeli
    const jumpRes = game.handleStream!(state, 'p1', {
      type: 'SYNC',
      x: p1.x + 0.1,
      y: p1.y + 1.4,
      z: p1.z,
      yaw: 0,
      vy: 4,
      grounded: false,
      dashing: false,
    });
    expect(jumpRes.ok).toBe(true);
    if (!jumpRes.ok) return;
    state = jumpRes.state;

    clock += 520;
    state = game.onTick!(state, 520);
    expect(state.tileStates[flatIdx]).toBe(2);
  });

  it('yıldız toplama +15 puan verir, düşme ile tur biter, host-only NEXT_ROUND ve GAME_OVER çalışır', () => {
    let clock = 10_000;
    const game = createSkyDropGame({ nextInt: (min) => min, now: () => clock });
    let state = game.createInitialState(makePlayers(2), {
      layerCount: 2,
      tileDecayMs: 700,
      roundCount: 3,
    });
    clock += SKY_DROP_COUNTDOWN_MS;
    state = game.onTick!(state, SKY_DROP_COUNTDOWN_MS);

    // Yıldız doğur (roundStartedAt + 3200ms sonrası)
    clock += 3_500;
    state = game.onTick!(state, 3_500);
    expect(state.stars.length).toBeGreaterThan(0);
    const star = state.stars[0]!;

    // p1'i yıldızın yakınına getir (kademeli stream)
    state = {
      ...state,
      players: state.players.map((p) =>
        p.id === 'p1' ? { ...p, x: star.x, y: skyDropLayerY(star.layer, 2), z: star.z } : p,
      ),
    };
    const pickupRes = game.handleStream!(state, 'p1', {
      type: 'SYNC',
      x: star.x,
      y: skyDropLayerY(star.layer, 2),
      z: star.z,
      yaw: 0,
      vy: 0,
      grounded: true,
      dashing: false,
    });
    expect(pickupRes.ok).toBe(true);
    if (!pickupRes.ok) return;
    state = pickupRes.state;
    expect(state.stars.some((s) => s.id === star.id)).toBe(false);
    expect(state.players.find((p) => p.id === 'p1')!.totalScore).toBe(SKY_DROP_STAR_BONUS);

    // p2 sınırın altına düşer -> ROUND_RESULT
    state = {
      ...state,
      players: state.players.map((p) => (p.id === 'p2' ? { ...p, y: -4 } : p)),
    };
    const fallRes = game.handleStream!(state, 'p2', {
      type: 'SYNC',
      x: 0,
      y: -8,
      z: 0,
      yaw: 0,
      vy: -20,
      grounded: false,
      dashing: false,
    });
    expect(fallRes.ok).toBe(true);
    if (!fallRes.ok) return;
    state = fallRes.state;
    expect(state.phase).toBe('ROUND_RESULT');
    expect(state.lastRoundWinnerIds).toEqual(['p1']);

    // Host olmayan NEXT_ROUND reddedilmeli
    const nonHostNext = game.handleAction(
      state,
      'p2',
      { type: 'NEXT_ROUND' },
      { hostPlayerId: 'p1' },
    );
    expect(nonHostNext.ok).toBe(false);
    if (!nonHostNext.ok) expect(nonHostNext.code).toBe(ERROR_CODES.NOT_HOST);

    // Host 2. tura geçer
    const hostNext = game.handleAction(state, 'p1', { type: 'NEXT_ROUND' }, { hostPlayerId: 'p1' });
    expect(hostNext.ok).toBe(true);
    if (!hostNext.ok) return;
    state = hostNext.state;
    expect(state.roundNumber).toBe(2);
    expect(state.phase).toBe('COUNTDOWN');

    // 2. tur -> PLAYING ve p2 düşer -> ROUND_RESULT -> Host 3. tura geçer -> p2 kalıcı ayrılır -> GAME_OVER
    clock += SKY_DROP_COUNTDOWN_MS;
    state = game.onTick!(state, SKY_DROP_COUNTDOWN_MS);
    state = {
      ...state,
      players: state.players.map((p) => (p.id === 'p2' ? { ...p, y: -4 } : p)),
    };
    const fallR2 = game.handleStream!(state, 'p2', {
      type: 'SYNC',
      x: 0,
      y: -8,
      z: 0,
      yaw: 0,
      vy: -20,
      grounded: false,
      dashing: false,
    });
    expect(fallR2.ok).toBe(true);
    if (!fallR2.ok) return;
    state = fallR2.state;
    expect(state.phase).toBe('ROUND_RESULT');

    const hostNext3 = game.handleAction(
      state,
      'p1',
      { type: 'NEXT_ROUND' },
      { hostPlayerId: 'p1' },
    );
    expect(hostNext3.ok).toBe(true);
    if (!hostNext3.ok) return;
    state = hostNext3.state;
    expect(state.roundNumber).toBe(3);

    clock += SKY_DROP_COUNTDOWN_MS;
    state = game.onTick!(state, SKY_DROP_COUNTDOWN_MS);
    state = game.onPlayerLeave!(state, 'p2', true);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
    expect(game.getFinalStandings(state)[0]!.playerId).toBe('p1');
  });

  it('botAI geçerli SYNC akışı üretir ve RoomService akışla oyunu bitirir', () => {
    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const host = service.createRoom('Host', 's-host');
    service.selectGame('s-host', SKY_DROP_GAME_ID);
    service.updateGameSettings('s-host', { layerCount: 2, tileDecayMs: 700, roundCount: 1 });
    service.addDevBot('s-host', 1);
    service.setReady('s-host', true);
    service.startGame('s-host');

    // Geri sayımı geç
    const internal = (service as unknown as { store: Map<string, { gameState: unknown }> }).store;
    const roomObj = internal.get(host.roomCode)!;
    const mod = registry.get(SKY_DROP_GAME_ID)!;
    roomObj.gameState = mod.onTick!(roomObj.gameState, SKY_DROP_COUNTDOWN_MS + 100);

    const pub = mod.getPublicState(roomObj.gameState) as SkyDropPublicState;
    const bot = pub.players.find((p) => p.id !== host.playerId)!;
    const decision = decideBotDecision({
      gameId: SKY_DROP_GAME_ID,
      botId: bot.id,
      publicState: pub,
      privateState: null,
      now: Date.now(),
      memory: new Map(),
      rng: () => 0.4,
      fastMode: true,
    });
    expect(decision?.kind).toBe('stream');
    if (decision?.kind === 'stream') {
      expect(decision.payloads[0]).toMatchObject({ type: 'SYNC' });
    }

    const moves = service.stepBotsNow(host.roomCode, { fastMode: true });
    expect(moves).toBeGreaterThan(0);

    service.destroy();
  });

  it('atılma ile çarpışma (dash-bump) rakibi iter, mesaj yazar ve bekleme süresinde tekrar tetiklenmez', () => {
    let clock = 10_000;
    const game = createSkyDropGame({ nextInt: (min) => min, now: () => clock });
    let state = game.createInitialState(makePlayers(2), {
      layerCount: 3,
      tileDecayMs: 700,
      roundCount: 1,
    });
    clock += SKY_DROP_COUNTDOWN_MS;
    state = game.onTick!(state, SKY_DROP_COUNTDOWN_MS);

    const layer0Y = skyDropLayerY(0, 3);
    state = {
      ...state,
      players: state.players.map((p) =>
        p.id === 'p1' ? { ...p, x: 0, y: layer0Y, z: 0 } : { ...p, x: 0.4, y: layer0Y, z: -0.4 },
      ),
    };

    const hitRes = game.handleStream!(state, 'p1', {
      type: 'SYNC',
      x: 0.1,
      y: layer0Y,
      z: -0.1,
      yaw: 0,
      vy: 1,
      grounded: false,
      dashing: true,
    });
    expect(hitRes.ok).toBe(true);
    if (!hitRes.ok) return;
    const broadcast = hitRes.broadcast as SkyDropStreamBroadcast;
    expect(broadcast.knockbacks).toHaveLength(1);
    expect(broadcast.knockbacks![0]!.targetId).toBe('p2');
    state = hitRes.state;
    const pushedP2 = state.players.find((p) => p.id === 'p2')!;
    expect(Math.hypot(pushedP2.x - 0.4, pushedP2.z + 0.4)).toBeGreaterThan(0.5);
    expect(state.statusMessage).toContain('itti');

    // Bekleme süresi dolmadan ikinci çarpışma üretilmemeli
    clock += Math.floor(SKY_DROP_BUMP_PAIR_COOLDOWN_MS / 2);
    const repeatRes = game.handleStream!(state, 'p1', {
      type: 'SYNC',
      x: pushedP2.x - 0.2,
      y: layer0Y,
      z: pushedP2.z,
      yaw: 0,
      vy: 1,
      grounded: false,
      dashing: true,
    });
    expect(repeatRes.ok).toBe(true);
    if (!repeatRes.ok) return;
    const repeatBroadcast = repeatRes.broadcast as SkyDropStreamBroadcast;
    expect(repeatBroadcast.knockbacks).toBeUndefined();
  });

  it('Kaos zamanı dolduğunda karolar kendiliğinden çatlar ve Kaos mesajı yayınlanır', () => {
    let clock = 10_000;
    const game = createSkyDropGame({ nextInt: (min) => min, now: () => clock });
    let state = game.createInitialState(makePlayers(2), {
      layerCount: 2,
      tileDecayMs: 700,
      roundCount: 1,
    });
    clock += SKY_DROP_COUNTDOWN_MS;
    state = game.onTick!(state, SKY_DROP_COUNTDOWN_MS);
    // Tüm oyuncuları havada tut ki AFK karo çatlatması karışmasın
    state = {
      ...state,
      players: state.players.map((p) => ({ ...p, grounded: false, y: p.y + 1.5 })),
    };

    clock += SKY_DROP_CHAOS_START_MS;
    state = game.onTick!(state, SKY_DROP_CHAOS_START_MS);
    expect(state.tileStates.some((st) => st === 1)).toBe(true);
    expect(state.statusMessage).toContain('KAOS');
  });

  it('ROUND_RESULT fazında dirtyPublic bayrağı ilk onTick ile yayınlanır, sonraki erken tickte referans korunur', () => {
    let clock = 10_000;
    const game = createSkyDropGame({ nextInt: (min) => min, now: () => clock });
    let state = game.createInitialState(makePlayers(2), {
      layerCount: 2,
      tileDecayMs: 700,
      roundCount: 3,
    });
    clock += SKY_DROP_COUNTDOWN_MS;
    state = game.onTick!(state, SKY_DROP_COUNTDOWN_MS);

    state = {
      ...state,
      players: state.players.map((p) => (p.id === 'p2' ? { ...p, y: -4 } : p)),
    };
    const fallRes = game.handleStream!(state, 'p2', {
      type: 'SYNC',
      x: 0,
      y: -8,
      z: 0,
      yaw: 0,
      vy: -20,
      grounded: false,
      dashing: false,
    });
    expect(fallRes.ok).toBe(true);
    if (!fallRes.ok) return;
    state = fallRes.state;
    expect(state.phase).toBe('ROUND_RESULT');
    expect(state.dirtyPublic).toBe(true);

    clock += 60;
    const published = game.onTick!(state, 60);
    expect(published).not.toBe(state);
    expect(published.dirtyPublic).toBe(false);

    clock += 60;
    const steady = game.onTick!(published, 60);
    expect(steady).toBe(published);
  });

  it('altındaki karoları düşmüş bot yerçekimiyle aşağı düşer (havada süzülmez)', () => {
    let clock = 10_000;
    const game = createSkyDropGame({ nextInt: (min) => min, now: () => clock });
    let state = game.createInitialState(makePlayers(2), {
      layerCount: 3,
      tileDecayMs: 700,
      roundCount: 1,
    });
    clock += SKY_DROP_COUNTDOWN_MS;
    state = game.onTick!(state, SKY_DROP_COUNTDOWN_MS);

    // 0. kattaki tüm karoları yok et
    state = {
      ...state,
      tileStates: state.tileStates.map((st, idx) => (idx < SKY_DROP_TILES_PER_LAYER ? 2 : st)),
    };
    const pub = game.getPublicState(state);
    const bot = pub.players[1]!;
    const startY = bot.y;
    const memory = new Map<string, unknown>();

    let currentY = startY;
    for (let step = 0; step < 5; step += 1) {
      clock += 150;
      const decision = decideBotDecision({
        gameId: SKY_DROP_GAME_ID,
        botId: bot.id,
        publicState: game.getPublicState(state),
        privateState: null,
        now: clock,
        memory,
        rng: () => 0.5,
      });
      expect(decision?.kind).toBe('stream');
      if (decision?.kind === 'stream') {
        for (const payload of decision.payloads) {
          const parsed = game.streamSchema!.parse(payload);
          const res = game.handleStream!(state, bot.id, parsed);
          expect(res.ok).toBe(true);
          if (res.ok) state = res.state;
        }
      }
      currentY = game.getPublicState(state).players[1]!.y;
    }

    expect(currentY).toBeLessThan(startY - 1.5);
  });
});
