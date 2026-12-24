import {
  PIRATE_ISLANDS_DURATION_MODES,
  PIRATE_ISLANDS_DURATION_SPECS,
  PIRATE_ISLANDS_GAME_ID,
  getPirateBuildingUpgradeCost,
  getPirateShipSlotCount,
  type GamePlayerInfo,
} from '@parti/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { parseServerEnv } from '../config';
import { createPirateIslandsGame } from '../games/pirateIslandsGame';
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

  it('ENABLE_PIRATE_ISLANDS production ortamında varsayılan olarak gizlidir, developmentta açıktır', () => {
    const devCfg = parseServerEnv({ NODE_ENV: 'development' });
    expect(devCfg.enablePirateIslands).toBe(true);

    const prodDefault = parseServerEnv({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://partikutusu.vercel.app',
    });
    expect(prodDefault.enablePirateIslands).toBe(false);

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
});
