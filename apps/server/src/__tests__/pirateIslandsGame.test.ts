import {
  PIRATE_ISLANDS_BATTLE_DURATION_MS,
  PIRATE_ISLANDS_DURATION_MODES,
  PIRATE_ISLANDS_DURATION_SPECS,
  PIRATE_ISLANDS_GAME_ID,
  PIRATE_MORTAR_FLIGHT_MS,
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

describe('Korsan Adaları — Aşama 1 (Ada Ekonomisi, Süre Ölçekleme, Env Gizliliği)', () => {
  const prevNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = prevNodeEnv;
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

  it('Ada fazında işçi alma, işçi dağıtma, bina yükseltme, sefer ve pazar takası çalışır', () => {
    let clock = 10_000;
    const game = createPirateIslandsGame({ now: () => clock });
    let state = game.createInitialState(makePlayers(2), { durationMode: 'm10' });

    const recRes = game.handleAction(state, 'p1', { type: 'RECRUIT_WORKER' });
    expect(recRes.ok).toBe(true);
    if (!recRes.ok) return;
    state = recRes.state;
    expect(game.getPrivateState(state, 'p1')?.workers.total).toBe(5);

    const assignRes = game.handleAction(state, 'p1', {
      type: 'ASSIGN_WORKERS',
      wood: 2,
      iron: 2,
      gold: 1,
    });
    expect(assignRes.ok).toBe(true);
    if (!assignRes.ok) return;
    state = assignRes.state;

    // 5 sn kaynak biriktir, ardından Korsan Konağı'nı yükselt
    for (let i = 0; i < 5; i += 1) {
      clock += 1000;
      state = game.onTick!(state, 1000);
    }

    const upgRes = game.handleAction(state, 'p1', {
      type: 'UPGRADE_BUILDING',
      buildingId: 'governor',
    });
    expect(upgRes.ok).toBe(true);
    if (!upgRes.ok) return;
    state = upgRes.state;

    // 25 sn sonra inşaat tamamlanmalı ve kaynak birikmeli
    for (let i = 0; i < 25; i += 1) {
      clock += 1000;
      state = game.onTick!(state, 1000);
    }
    const priv1 = game.getPrivateState(state, 'p1')!;
    expect(priv1.buildings.governor).toBe(2);
    expect(priv1.activeUpgrade).toBeNull();
    expect(priv1.resources.gold).toBeGreaterThan(0);

    // Sefer & Pazar takası
    const expRes = game.handleAction(state, 'p1', { type: 'START_EXPEDITION', tier: 'coastal' });
    expect(expRes.ok).toBe(true);
    if (!expRes.ok) return;
    state = expRes.state;

    const tradeRes = game.handleAction(state, 'p1', {
      type: 'TRADE_RESOURCE',
      give: 'wood',
      receive: 'gold',
      amount: 50,
    });
    expect(tradeRes.ok).toBe(true);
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

    // Ada fazında 60 sn kaynak biriktir, ardından Tersane fazına geç
    for (let i = 0; i < 60; i += 1) {
      clock += 1000;
      state = game.onTick!(state, 1000);
    }

    const r1 = game.handleAction(state, 'p1', { type: 'TOGGLE_READY' });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.state;
    const r2 = game.handleAction(state, 'p2', { type: 'TOGGLE_READY' });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.state;
    expect(game.getPublicState(state).phase).toBe('SHIPYARD');

    // Kaynak birikmiş gibi test etmek için Ağır Kalyon seç (+1 yuva: 3 -> 4)
    const heavyRes = game.handleAction(state, 'p1', { type: 'SELECT_HULL', hullId: 'heavy' });
    expect(heavyRes.ok).toBe(true);
    if (!heavyRes.ok) return;
    state = heavyRes.state;
    expect(game.getPrivateState(state, 'p1')?.hullId).toBe('heavy');
    expect(game.getPrivateState(state, 'p1')?.shipStats.maxSlots).toBe(4);

    // Gözetleme öncesi publicState p1'in heavy gövdesini sızdırmamalı
    const pubBeforeSpy = game.getPublicState(state);
    expect(pubBeforeSpy.players.find((p) => p.id === 'p1')?.hullId).toBe('fast');

    // 4 modül tak (4 yuva dolsun)
    for (const mod of ['cannon', 'mortar', 'armor', 'sail'] as const) {
      const mRes = game.handleAction(state, 'p1', { type: 'EQUIP_MODULE', moduleId: mod });
      expect(mRes.ok).toBe(true);
      if (!mRes.ok) return;
      state = mRes.state;
    }
    expect(game.getPrivateState(state, 'p1')?.modules).toHaveLength(4);

    // 5. modül yuva sınırından dolayı reddedilmeli
    const overRes = game.handleAction(state, 'p1', { type: 'EQUIP_MODULE', moduleId: 'crew' });
    expect(overRes.ok).toBe(false);

    // Tekrar Hızlı Sloop seçince 4. modül otomatik çıkarılıp iade edilmeli (3 yuva)
    const fastRes = game.handleAction(state, 'p1', { type: 'SELECT_HULL', hullId: 'fast' });
    expect(fastRes.ok).toBe(true);
    if (!fastRes.ok) return;
    state = fastRes.state;
    expect(game.getPrivateState(state, 'p1')?.modules).toHaveLength(3);

    // Sökme iadesi
    const unequipRes = game.handleAction(state, 'p1', { type: 'UNEQUIP_MODULE', slotIndex: 0 });
    expect(unequipRes.ok).toBe(true);
    if (!unequipRes.ok) return;
    state = unequipRes.state;
    expect(game.getPrivateState(state, 'p1')?.modules).toHaveLength(2);

    // p2, p1'i gözetler -> yalnızca p2'nin privateState'inde görünür
    const spyRes = game.handleAction(state, 'p2', { type: 'SPY_OPPONENT', targetPlayerId: 'p1' });
    expect(spyRes.ok).toBe(true);
    if (!spyRes.ok) return;
    state = spyRes.state;

    const p2Priv = game.getPrivateState(state, 'p2')!;
    expect(p2Priv.spyReports.p1).toBeDefined();
    expect(p2Priv.spyReports.p1?.modules).toEqual(['mortar', 'armor']);
    expect(game.getPrivateState(state, 'p1')?.spyReports.p1).toBeUndefined();
    void clock;
  });

  it('Deniz savaşında dokunarak yönlendirme, ada/kaya siperi, havan, arkadan x1.6 hasar, izleyici ve son gemi kazanması çalışır', () => {
    let clock = 50_000;
    const game = createPirateIslandsGame({ now: () => clock });
    let state = game.createInitialState(makePlayers(2), { durationMode: 'dev2m' });

    // Ada -> Tersane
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
    // p1'e havan tak
    state = (
      game.handleAction(state, 'p1', { type: 'EQUIP_MODULE', moduleId: 'mortar' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    // Tersane -> Savaş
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

    // STEER_SHIP ve STOP_SHIP
    const steerRes = game.handleAction(state, 'p1', { type: 'STEER_SHIP', x: 900, y: 750 });
    expect(steerRes.ok).toBe(true);
    if (!steerRes.ok) return;
    state = steerRes.state;
    expect(game.getPublicState(state).ships[0]?.waypointX).toBe(900);

    const stopRes = game.handleAction(state, 'p1', { type: 'STOP_SHIP' });
    expect(stopRes.ok).toBe(true);
    if (!stopRes.ok) return;
    state = stopRes.state;
    expect(game.getPublicState(state).ships[0]?.waypointX).toBeNull();

    // Ada siperi testi: Merkez ada (1200, 750, r=112) aradayken borda ateş etmemeli
    state.players[0]!.ship.x = 1020;
    state.players[0]!.ship.y = 750;
    state.players[0]!.ship.headingRad = Math.PI / 2; // Sancak/İskele X eksenine bakar
    state.players[1]!.ship.x = 1380;
    state.players[1]!.ship.y = 750;
    state.players[1]!.ship.headingRad = 0;

    clock += 200;
    state = game.onTick!(state, 200);
    expect(state.projectiles).toHaveLength(0);

    // Açık denizde arkadan vuruş testi: p1, p2'nin arkasına geçip havan ve borda ateşler
    state.players[0]!.ship.x = 900;
    state.players[0]!.ship.y = 300;
    state.players[0]!.ship.headingRad = Math.PI / 2;
    state.players[1]!.ship.x = 1100;
    state.players[1]!.ship.y = 300;
    state.players[1]!.ship.headingRad = 0; // +X yönüne bakıyor -> p1 tam arkasında!

    const mortarRes = game.handleAction(state, 'p1', { type: 'FIRE_MORTAR', x: 1100, y: 300 });
    expect(mortarRes.ok).toBe(true);
    if (!mortarRes.ok) return;
    state = mortarRes.state;

    const p2HpBefore = state.players[1]!.ship.hp;
    for (let t = 0; t < PIRATE_MORTAR_FLIGHT_MS + 300; t += 100) {
      clock += 100;
      state = game.onTick!(state, 100);
    }
    expect(state.players[1]!.ship.hp).toBeLessThan(p2HpBefore);
    expect(state.players[0]!.ship.rearHitsLanded).toBeGreaterThan(0);

    // p2'nin canını düşürüp batır -> izleyici modu + last_ship zaferi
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
    expect(state.players[1]!.ship.alive).toBe(false);

    // Elenen oyuncu aksiyon gönderememeli
    const deadAct = game.handleAction(state, 'p2', { type: 'STEER_SHIP', x: 500, y: 500 });
    expect(deadAct.ok).toBe(false);
  });

  it('3 dk süre dolunca can oranı (hp / maxHp) yüksek olan kazanır; kopma ve yeniden bağlanma korunur', () => {
    let clock = 100_000;
    const game = createPirateIslandsGame({ now: () => clock });
    let state = game.createInitialState(makePlayers(2), { durationMode: 'dev2m' });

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

    // Geçici kopma + geri dönüş
    state = game.onPlayerLeave!(state, 'p2', false);
    expect(state.players[1]!.isConnected).toBe(false);
    state = game.onPlayerReturn!(state, 'p2');
    expect(state.players[1]!.isConnected).toBe(true);

    // p1 mutlak canı yüksek ama oranı %40, p2 mutlak canı daha düşük ama oranı %80
    state.players[0]!.ship.maxHp = 1000;
    state.players[0]!.ship.hp = 400;
    state.players[1]!.ship.maxHp = 500;
    state.players[1]!.ship.hp = 400;
    // Birbirlerine ateş etmemeleri için uzaklaştır
    state.players[0]!.ship.x = 200;
    state.players[0]!.ship.y = 200;
    state.players[1]!.ship.x = 2200;
    state.players[1]!.ship.y = 1300;

    // 3 dakikayı tamamla
    for (let t = 0; t < PIRATE_ISLANDS_BATTLE_DURATION_MS + 1000; t += 1000) {
      clock += 1000;
      state = game.onTick!(state, 1000);
    }
    expect(state.phase).toBe('FINISHED');
    expect(state.winReason).toBe('hp_ratio');
    expect(state.winnerId).toBe('p2');
  });

  it('Botlar 3 faz boyunca (Ada -> Tersane -> Savaş) geçerli hamleler üretir', () => {
    const clock = 200_000;
    const game = createPirateIslandsGame({ now: () => clock });
    const players: GamePlayerInfo[] = [
      { id: 'human-1', nickname: 'Kaptan' },
      { id: 'bot-1', nickname: 'BotKorsan' },
    ];
    let state = game.createInitialState(players, { durationMode: 'dev2m' });
    const mem = new Map<string, unknown>();

    // Ada fazında bot hamlesi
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

    // İnsan hazır olunca bot da hazır olup Tersane'ye geçmeli
    state = (
      game.handleAction(state, 'human-1', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    const dReady1 = decideBotDecision({
      gameId: PIRATE_ISLANDS_GAME_ID,
      botId: 'bot-1',
      publicState: game.getPublicState(state),
      privateState: game.getPrivateState(state, 'bot-1'),
      now: clock,
      memory: mem,
      rng: () => 0.4,
      fastMode: true,
    });
    expect(dReady1).toEqual({ kind: 'action', action: { type: 'TOGGLE_READY' } });
    state = (
      game.handleAction(state, 'bot-1', { type: 'TOGGLE_READY' }) as {
        ok: true;
        state: PirateIslandsGameState;
      }
    ).state;
    expect(state.phase).toBe('SHIPYARD');

    // Tersane -> Savaş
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
    expect(state.phase).toBe('BATTLE');

    const dBattle = decideBotDecision({
      gameId: PIRATE_ISLANDS_GAME_ID,
      botId: 'bot-1',
      publicState: game.getPublicState(state),
      privateState: game.getPrivateState(state, 'bot-1'),
      now: clock,
      memory: mem,
      rng: () => 0.4,
      fastMode: true,
    });
    expect(dBattle?.kind).toBe('action');
  });
});
