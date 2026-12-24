import {
  PIRATE_ISLAND_PLOT_COUNT,
  PIRATE_ISLANDS_BATTLE_DURATION_MS,
  PIRATE_ISLANDS_DURATION_MODES,
  PIRATE_ISLANDS_DURATION_SPECS,
  PIRATE_ISLANDS_GAME_ID,
  PIRATE_MORTAR_FLIGHT_MS,
  PIRATE_PLOT_BUILDING_IDS,
  PIRATE_SAFE_ZONE_MAX_RADIUS,
  computePiratePhaseEndsAt,
  getPirateBuildingUpgradeCost,
  getPirateShipSlotCount,
  type GamePlayerInfo,
} from '@parti/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { decideBotDecision } from '../bots/botAI';
import { parseServerEnv } from '../config';
import { createPirateIslandsGame, type PirateIslandsGameState } from '../games/pirateIslandsGame';
import { createDefaultGameRegistry } from '../games/registry';

function makePlayers(count = 3): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    nickname: `Korsan${idx + 1}`,
  }));
}

describe('Korsan Adaları — Uçtan Uca Oynanış, Sayaç, Arsalar, Pazar, Olaylar ve Savaş', () => {
  const prevNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = prevNodeEnv;
  });

  it('sayaç yardımcısı (computePiratePhaseEndsAt) 10/2/3 dk sürelerini doğru epoch bitişine çevirir', () => {
    const now = 1_700_000_000_000;
    expect(computePiratePhaseEndsAt(now, 600_000, 'ISLAND')).toBe(now + 600_000);
    expect(computePiratePhaseEndsAt(now, 120_000, 'ISLAND')).toBe(now + 120_000);
    expect(computePiratePhaseEndsAt(now, 180_000, 'BATTLE')).toBe(now + 180_000);
    expect(computePiratePhaseEndsAt(now, 10_000, 'FINISHED')).toBeNull();
  });

  it('10 / 20 / 30 dk modları 3 / 4 / 5 bina seviyesine ve artan maliyet/yuvalara ölçeklenir; 5 dk yoktur', () => {
    expect(PIRATE_ISLANDS_DURATION_MODES).not.toContain('m5');
    expect(PIRATE_ISLANDS_DURATION_SPECS.m10.islandDurationSeconds).toBe(600);
    expect(PIRATE_ISLANDS_DURATION_SPECS.m10.maxBuildingLevel).toBe(3);
    expect(PIRATE_ISLANDS_DURATION_SPECS.m20.islandDurationSeconds).toBe(1200);
    expect(PIRATE_ISLANDS_DURATION_SPECS.m20.maxBuildingLevel).toBe(4);
    expect(PIRATE_ISLANDS_DURATION_SPECS.m30.islandDurationSeconds).toBe(1800);
    expect(PIRATE_ISLANDS_DURATION_SPECS.m30.maxBuildingLevel).toBe(5);

    const cost10 = getPirateBuildingUpgradeCost('governor', 2, 'm10').gold;
    const cost20 = getPirateBuildingUpgradeCost('governor', 2, 'm20').gold;
    const cost30 = getPirateBuildingUpgradeCost('governor', 2, 'm30').gold;
    expect(cost20).toBeGreaterThan(cost10);
    expect(cost30).toBeGreaterThan(cost20);

    expect(getPirateShipSlotCount('fast', 3, 'm10')).toBe(5);
    expect(getPirateShipSlotCount('fast', 4, 'm20')).toBe(7);
    expect(getPirateShipSlotCount('fast', 5, 'm30')).toBe(9);
  });

  it('2 dakikalık test modu yalnızca localde kabul edilir, production ortamında reddedilir', () => {
    const game = createPirateIslandsGame();
    const players = makePlayers(2);

    process.env.NODE_ENV = 'development';
    expect(game.validateSettings?.(players, { durationMode: 'dev2m' })).toBeNull();

    process.env.NODE_ENV = 'production';
    expect(game.validateSettings?.(players, { durationMode: 'dev2m' })).toContain('yerel');
  });

  it('4 arsa 5 bina tipine yetmez; boş arsaya kurma, binaya işçi atama, sefer, dinamik pazar ve olaylar çalışır', () => {
    expect(PIRATE_ISLAND_PLOT_COUNT).toBe(4);
    expect(PIRATE_PLOT_BUILDING_IDS.length).toBe(5);

    let clock = 10_000;
    const game = createPirateIslandsGame({ now: () => clock, nextInt: () => 20 });
    let state = game.createInitialState(makePlayers(2), { durationMode: 'dev2m' });

    // 1. Boş arsa #0'a Ticaret İskelesi (market) kur
    const buildRes = game.handleAction(state, 'p1', {
      type: 'BUILD_ON_PLOT',
      plotIndex: 0,
      buildingId: 'market',
    });
    expect(buildRes.ok).toBe(true);
    if (!buildRes.ok) return;
    state = buildRes.state;

    for (let i = 0; i < 10; i += 1) {
      clock += 1000;
      state = game.onTick!(state, 1000);
    }
    expect(game.getPrivateState(state, 'p1')?.buildings.market).toBe(1);

    // 2. Doğrudan binaya işçi ata
    const wrkRes = game.handleAction(state, 'p1', {
      type: 'SET_BUILDING_WORKERS',
      buildingId: 'market',
      count: 3,
    });
    expect(wrkRes.ok).toBe(true);
    if (!wrkRes.ok) return;
    state = wrkRes.state;
    expect(game.getPrivateState(state, 'p1')?.workers.market).toBe(3);

    // 3. Dinamik Pazar: kereste alınca fiyat yükselir, satınca düşer
    const priceBefore = game.getPublicState(state).marketPrices.wood;
    const buyRes = game.handleAction(state, 'p1', {
      type: 'MARKET_TRADE',
      resource: 'wood',
      side: 'buy',
      amount: 50,
    });
    expect(buyRes.ok).toBe(true);
    if (!buyRes.ok) return;
    state = buyRes.state;
    const priceAfterBuy = game.getPublicState(state).marketPrices.wood;
    expect(priceAfterBuy).toBeGreaterThan(priceBefore);

    const sellRes = game.handleAction(state, 'p1', {
      type: 'MARKET_TRADE',
      resource: 'wood',
      side: 'sell',
      amount: 50,
    });
    expect(sellRes.ok).toBe(true);
    if (!sellRes.ok) return;
    state = sellRes.state;
    expect(game.getPublicState(state).marketPrices.wood).toBeLessThan(priceAfterBuy);

    // 4. Küçük tekneyle riskli sefer gönder (nextInt=20 <= 68 -> başarı)
    const expRes = game.handleAction(state, 'p1', { type: 'START_EXPEDITION', mode: 'risky' });
    expect(expRes.ok).toBe(true);
    if (!expRes.ok) return;
    state = expRes.state;

    // 35 sn ilerlet -> hem sefer tamamlansın hem ilk ada olayı (dev2m=32s) çıksın
    for (let i = 0; i < 35; i += 1) {
      clock += 1000;
      state = game.onTick!(state, 1000);
    }
    expect(game.getPrivateState(state, 'p1')?.lastExpeditionOutcome?.success).toBe(true);
    expect(game.getPublicState(state).activeEvent).not.toBeNull();
  });

  it('ENABLE_PIRATE_ISLANDS varsayılan olarak açıktır ve false verildiğinde gizlenir', () => {
    const devCfg = parseServerEnv({ NODE_ENV: 'development' });
    expect(devCfg.enablePirateIslands).toBe(true);

    const prodDefault = parseServerEnv({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://partikutusu.vercel.app',
    });
    expect(prodDefault.enablePirateIslands).toBe(true);

    const prodDisabled = parseServerEnv({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://partikutusu.vercel.app',
      ENABLE_PIRATE_ISLANDS: 'false',
    });
    expect(prodDisabled.enablePirateIslands).toBe(false);

    const hiddenReg = createDefaultGameRegistry({ enablePirateIslands: false });
    expect(hiddenReg.get(PIRATE_ISLANDS_GAME_ID)).toBeUndefined();
  });

  it('Tersane fazında gövde seçimi, modül tak/çıkar, yuva sınırı ve altınla gözetleme gizliliği çalışır', () => {
    let clock = 20_000;
    const game = createPirateIslandsGame({ now: () => clock });
    let state = game.createInitialState(makePlayers(2), { durationMode: 'dev2m' });

    for (let i = 0; i < 60; i += 1) {
      clock += 1000;
      state = game.onTick!(state, 1000);
    }

    state = (
      game.handleAction(state, 'p1', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    expect(game.getPublicState(state).phase).toBe('SHIPYARD');

    const heavyRes = game.handleAction(state, 'p1', { type: 'SELECT_HULL', hullId: 'heavy' });
    expect(heavyRes.ok).toBe(true);
    if (!heavyRes.ok) return;
    state = heavyRes.state;
    expect(game.getPrivateState(state, 'p1')?.hullId).toBe('heavy');
    expect(game.getPrivateState(state, 'p1')?.shipStats.maxSlots).toBe(4);
    expect(game.getPublicState(state).players.find((p) => p.id === 'p1')?.hullId).toBe('fast');

    for (const mod of ['cannon', 'mortar', 'armor', 'sail'] as const) {
      const mRes = game.handleAction(state, 'p1', { type: 'EQUIP_MODULE', moduleId: mod });
      expect(mRes.ok).toBe(true);
      if (!mRes.ok) return;
      state = mRes.state;
    }
    expect(game.handleAction(state, 'p1', { type: 'EQUIP_MODULE', moduleId: 'crew' }).ok).toBe(
      false,
    );

    const spyRes = game.handleAction(state, 'p2', { type: 'SPY_OPPONENT', targetPlayerId: 'p1' });
    expect(spyRes.ok).toBe(true);
    if (!spyRes.ok) return;
    state = spyRes.state;
    expect(game.getPrivateState(state, 'p2')?.spyReports.p1?.modules).toHaveLength(4);
  });

  it('Deniz savaşında daralan güvenli alan, ada siperi, havan, arkadan x1.6 hasar ve son gemi zaferi çalışır', () => {
    let clock = 50_000;
    const game = createPirateIslandsGame({ now: () => clock });
    let state = game.createInitialState(makePlayers(2), { durationMode: 'dev2m' });

    for (let i = 0; i < 40; i += 1) {
      clock += 1000;
      state = game.onTick!(state, 1000);
    }
    state = (
      game.handleAction(state, 'p1', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    state = (
      game.handleAction(state, 'p1', { type: 'EQUIP_MODULE', moduleId: 'mortar' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    state = (
      game.handleAction(state, 'p1', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    expect(game.getPublicState(state).phase).toBe('BATTLE');

    // Güvenli alan 30 sn sonra daralmış olmalı
    for (let i = 0; i < 30; i += 1) {
      clock += 1000;
      state = game.onTick!(state, 1000);
    }
    expect(game.getPublicState(state).safeZone.radius).toBeLessThan(PIRATE_SAFE_ZONE_MAX_RADIUS);

    // Arkadan havan + borda vuruşu
    state.players[0]!.ship.x = 900;
    state.players[0]!.ship.y = 300;
    state.players[0]!.ship.headingRad = Math.PI / 2;
    state.players[1]!.ship.x = 1100;
    state.players[1]!.ship.y = 300;
    state.players[1]!.ship.headingRad = 0;

    const mortarRes = game.handleAction(state, 'p1', { type: 'FIRE_MORTAR', x: 1100, y: 300 });
    expect(mortarRes.ok).toBe(true);
    if (!mortarRes.ok) return;
    state = mortarRes.state;

    for (let t = 0; t < PIRATE_MORTAR_FLIGHT_MS + 300; t += 100) {
      clock += 100;
      state = game.onTick!(state, 100);
    }
    expect(state.players[0]!.ship.rearHitsLanded).toBeGreaterThan(0);

    state.players[1]!.ship.hp = 10;
    state.players[0]!.ship.portCooldownMs = 0;
    state.players[0]!.ship.starboardCooldownMs = 0;
    for (let i = 0; i < 15 && state.phase === 'BATTLE'; i += 1) {
      clock += 100;
      state = game.onTick!(state, 100);
    }
    expect(state.phase).toBe('FINISHED');
    expect(state.winReason).toBe('last_ship');
    expect(state.winnerId).toBe('p1');
  });

  it('3 dk süre dolunca can oranı yüksek olan kazanır; botlar 3 faz boyunca geçerli hamle üretir', () => {
    let clock = 100_000;
    const game = createPirateIslandsGame({ now: () => clock });
    let state = game.createInitialState(
      [
        { id: 'human-1', nickname: 'Kaptan' },
        { id: 'bot-1', nickname: 'BotKorsan' },
      ],
      { durationMode: 'dev2m' },
    );
    const mem = new Map<string, unknown>();

    const d1 = decideBotDecision({
      gameId: PIRATE_ISLANDS_GAME_ID,
      botId: 'bot-1',
      publicState: game.getPublicState(state),
      privateState: game.getPrivateState(state, 'bot-1'),
      now: clock,
      memory: mem,
      rng: () => 0.4,
      fastMode: true,
    });
    expect(d1?.kind).toBe('action');

    state = (
      game.handleAction(state, 'human-1', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    state = (
      game.handleAction(state, 'bot-1', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    state = (
      game.handleAction(state, 'human-1', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    state = (
      game.handleAction(state, 'bot-1', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;

    // Merkeze yakın ama birbirinden uzak konumlar (fırtına hasarı almadan 3 dk dolsun)
    state.players[0]!.ship.x = 1020;
    state.players[0]!.ship.y = 750;
    state.players[1]!.ship.x = 1380;
    state.players[1]!.ship.y = 750;
    state.players[0]!.ship.maxHp = 1000;
    state.players[0]!.ship.hp = 400;
    state.players[1]!.ship.maxHp = 500;
    state.players[1]!.ship.hp = 400;

    for (let t = 0; t < PIRATE_ISLANDS_BATTLE_DURATION_MS + 1000; t += 1000) {
      clock += 1000;
      state = game.onTick!(state, 1000);
    }
    expect(state.phase).toBe('FINISHED');
    expect(state.winReason).toBe('hp_ratio');
    expect(state.winnerId).toBe('bot-1');
  });
});
