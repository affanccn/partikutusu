import {
  ERROR_CODES,
  KINGDOM_WAR_ARENA_FORESTS,
  KINGDOM_WAR_ARENA_HEIGHT,
  KINGDOM_WAR_ARENA_HILLS,
  KINGDOM_WAR_ARENA_WIDTH,
  KINGDOM_WAR_BARRACKS_LEVELS,
  KINGDOM_WAR_BATTLE_DURATION_MS,
  KINGDOM_WAR_COUNTER_MULTIPLIER,
  KINGDOM_WAR_FLANK_DAMAGE_MULTIPLIER,
  KINGDOM_WAR_FORMATION_DURATION_MS,
  KINGDOM_WAR_GAME_ID,
  KINGDOM_WAR_INITIAL_FOOD,
  KINGDOM_WAR_INITIAL_GOLD,
  KINGDOM_WAR_INITIAL_VILLAGERS,
  KINGDOM_WAR_INITIAL_WOOD,
  KINGDOM_WAR_KINGDOM_SPECS,
  KINGDOM_WAR_MATCH_MODE_SPECS,
  KINGDOM_WAR_MAX_BARRACKS_QUEUE,
  KINGDOM_WAR_MAX_POPULATION,
  KINGDOM_WAR_MAX_TRAIN_QUEUE,
  KINGDOM_WAR_RATES_PER_MIN,
  KINGDOM_WAR_REAR_DAMAGE_MULTIPLIER,
  KINGDOM_WAR_TOWN_HALL_LEVELS,
  KINGDOM_WAR_UNIT_SPECS,
  KINGDOM_WAR_VILLAGER_COST_FOOD,
  KINGDOM_WAR_VILLAGER_TRAIN_MS,
  buildArenaZonesForPlayers,
  computeDirectionalDamageMultiplier,
  getKingdomWarDamageMultiplier,
  getKingdomWarMaxAllianceSize,
  isPointInArenaZone,
  kingdomWarActionSchema,
  type GamePlayerInfo,
  type KingdomWarPrivateState,
} from '@parti/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { decideBotDecision } from '../bots/botAI';
import { loadConfig, parseServerEnv } from '../config';
import { createKingdomWarGame } from '../games/kingdomWarGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

const PLAYERS: GamePlayerInfo[] = [
  { id: 'p1', nickname: 'Fatih', kingdomId: 'iron' },
  { id: 'p2', nickname: 'Süleyman', kingdomId: 'guardian' },
  { id: 'p3', nickname: 'Kürşad', kingdomId: 'forest' },
];

describe('Krallıkların Savaşı (kingdom-war) — Ekonomi & Kışla Asker Üretimi', () => {
  const servicesToDestroy: RoomService[] = [];

  afterEach(() => {
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
  });

  it('başlangıç krallığını doğru kurar: 1 yönetim binası, 1 kışla, 5 boş köylü, 300 odun, 200 altın, 300 yiyecek, 5/30 nüfus', () => {
    const clock = 1_000_000;
    const game = createKingdomWarGame({ now: () => clock });
    const state = game.createInitialState(PLAYERS);

    const pub = game.getPublicState(state);
    expect(pub.phase).toBe('PREPARATION');
    expect(pub.prepDurationSeconds).toBe(600);
    expect(pub.phaseEndsAt).toBe(clock + 600_000);
    expect(pub.players).toHaveLength(3);
    expect(new Set(pub.players.map((p) => p.factionColor)).size).toBe(3);

    const p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.resources).toEqual({
      wood: KINGDOM_WAR_INITIAL_WOOD,
      gold: KINGDOM_WAR_INITIAL_GOLD,
      food: KINGDOM_WAR_INITIAL_FOOD,
    });
    expect(p1.buildings.map((b) => b.kind)).toEqual([
      'town_hall',
      'barracks',
      'farm',
      'warehouse',
      'blacksmith',
      'watchtower',
    ]);
    expect(p1.villagers).toHaveLength(KINGDOM_WAR_INITIAL_VILLAGERS);
    expect(p1.soldiers).toHaveLength(0);
    expect(p1.taskCounts).toEqual({ idle: 5, wood: 0, gold: 0, food: 0 });
    expect(p1.unitCounts).toEqual({
      infantry: 0,
      archer: 0,
      lancer: 0,
      shieldbearer: 0,
      monk: 0,
    });
    expect(p1.population).toEqual({
      used: 5,
      max: KINGDOM_WAR_MAX_POPULATION,
      villagers: 5,
      soldiers: 0,
      queued: 0,
    });
    expect(p1.ratesPerMin).toEqual({ wood: 0, gold: 0, food: 0 });
    expect(p1.trainingQueue).toHaveLength(0);
    expect(p1.barracksQueue).toHaveLength(0);
    expect(game.isFinished(state)).toBe(false);
  });

  it('"İnşaat" görevi kaldırılmıştır; şema task="build" komutlarını reddeder', () => {
    expect(
      kingdomWarActionSchema.safeParse({ type: 'ADJUST_TASK', task: 'build', delta: 1 }).success,
    ).toBe(false);
    expect(
      kingdomWarActionSchema.safeParse({
        type: 'ASSIGN_VILLAGER',
        villagerId: 'v-1',
        task: 'build',
      }).success,
    ).toBe(false);
  });

  it('köylü ataması sonrası kişi başı dakikalık üretim oranlarını tam hesaplar (odun 30, altın 24, yiyecek 36)', () => {
    let clock = 500_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2));

    for (const task of ['wood', 'gold', 'food'] as const) {
      const res = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task, delta: 1 });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }

    const before = game.getPrivateState(state, 'p1')!;
    expect(before.taskCounts).toEqual({ idle: 2, wood: 1, gold: 1, food: 1 });
    expect(before.ratesPerMin).toEqual({
      wood: KINGDOM_WAR_RATES_PER_MIN.wood,
      gold: KINGDOM_WAR_RATES_PER_MIN.gold,
      food: KINGDOM_WAR_RATES_PER_MIN.food,
    });

    // 120 adet 500ms tick = tam 60 saniye
    for (let i = 0; i < 120; i += 1) {
      clock += 500;
      state = game.onTick!(state, 500);
    }

    const after = game.getPrivateState(state, 'p1')!;
    expect(after.resources.wood).toBe(KINGDOM_WAR_INITIAL_WOOD + 30);
    expect(after.resources.gold).toBe(KINGDOM_WAR_INITIAL_GOLD + 24);
    expect(after.resources.food).toBe(KINGDOM_WAR_INITIAL_FOOD + 36);

    const p2After = game.getPrivateState(state, 'p2')!;
    expect(p2After.resources).toEqual({
      wood: KINGDOM_WAR_INITIAL_WOOD,
      gold: KINGDOM_WAR_INITIAL_GOLD,
      food: KINGDOM_WAR_INITIAL_FOOD,
    });
  });

  it('yeni köylü eğitimi 50 yiyecek harcar, 10 sn sonra tamamlanır; yetersiz yiyecek ve iptal iadesi çalışır', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2));

    const train1 = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(train1.ok).toBe(true);
    if (train1.ok) state = train1.state;

    let p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.resources.food).toBe(KINGDOM_WAR_INITIAL_FOOD - KINGDOM_WAR_VILLAGER_COST_FOOD);
    expect(p1.trainingQueue).toHaveLength(1);
    expect(p1.trainingQueue[0]!.remainingMs).toBe(KINGDOM_WAR_VILLAGER_TRAIN_MS);

    clock += 5_000;
    state = game.onTick!(state, 5_000);
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.villagers).toHaveLength(5);
    expect(p1.trainingQueue[0]!.remainingMs).toBe(5_000);

    clock += 5_000;
    state = game.onTick!(state, 5_000);
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.villagers).toHaveLength(6);
    expect(p1.trainingQueue).toHaveLength(0);

    for (let i = 0; i < KINGDOM_WAR_MAX_TRAIN_QUEUE; i += 1) {
      const r = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
      expect(r.ok).toBe(true);
      if (r.ok) state = r.state;
    }

    const overflow = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) {
      expect(overflow.code).toBe(ERROR_CODES.INVALID_ACTION);
    }

    const canceled = game.handleAction(state, 'p1', { type: 'CANCEL_TRAIN' });
    expect(canceled.ok).toBe(true);
    if (canceled.ok) state = canceled.state;
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.trainingQueue).toHaveLength(KINGDOM_WAR_MAX_TRAIN_QUEUE - 1);
    expect(p1.resources.food).toBe(50);

    const trainAgain = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(trainAgain.ok).toBe(true);
    if (trainAgain.ok) state = trainAgain.state;

    clock += 10_000;
    state = game.onTick!(state, 10_000);
    const noFood = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(noFood.ok).toBe(false);
    if (!noFood.ok) {
      expect(noFood.message).toContain('50');
    }
  });

  it('kışlada piyade (60y+20a, 15sn), okçu (45y+35o, 20sn) ve mızraklı (55y+20o, 18sn) üretir ve kışla önüne çakışmadan dizer', () => {
    let clock = 50_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2));

    // Piyade + Okçu + Mızraklı sıraya al
    for (const unitType of ['infantry', 'archer', 'lancer'] as const) {
      const r = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType });
      expect(r.ok).toBe(true);
      if (r.ok) state = r.state;
    }

    const afterQueue = game.getPrivateState(state, 'p1')!;
    expect(afterQueue.resources).toEqual({
      wood:
        KINGDOM_WAR_INITIAL_WOOD -
        KINGDOM_WAR_UNIT_SPECS.infantry.wood -
        KINGDOM_WAR_UNIT_SPECS.archer.wood -
        KINGDOM_WAR_UNIT_SPECS.lancer.wood,
      gold: KINGDOM_WAR_INITIAL_GOLD - KINGDOM_WAR_UNIT_SPECS.infantry.gold, // 200 - 20 = 180
      food:
        KINGDOM_WAR_INITIAL_FOOD -
        KINGDOM_WAR_UNIT_SPECS.infantry.food -
        KINGDOM_WAR_UNIT_SPECS.archer.food -
        KINGDOM_WAR_UNIT_SPECS.lancer.food, // 300 - 60 - 45 - 55 = 140
    });
    expect(afterQueue.barracksQueue).toHaveLength(3);
    expect(afterQueue.population).toEqual({
      used: 8,
      max: KINGDOM_WAR_MAX_POPULATION,
      villagers: 5,
      soldiers: 0,
      queued: 3,
    });

    const infMs = KINGDOM_WAR_UNIT_SPECS.infantry.trainMs;
    const archMs = KINGDOM_WAR_UNIT_SPECS.archer.trainMs;
    const lancMs = KINGDOM_WAR_UNIT_SPECS.lancer.trainMs;

    // Piyade bitmeden 500 ms önce -> henüz kimse doğmadı
    clock += infMs - 500;
    state = game.onTick!(state, infMs - 500);
    expect(game.getPrivateState(state, 'p1')!.soldiers).toHaveLength(0);

    // +500 ms -> Piyade doğmalı
    clock += 500;
    state = game.onTick!(state, 500);
    let p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.unitCounts).toEqual({
      infantry: 1,
      archer: 0,
      lancer: 0,
      shieldbearer: 0,
      monk: 0,
    });
    expect(p1.barracksQueue).toHaveLength(2);
    expect(p1.barracksQueue[0]!.unitType).toBe('archer');
    expect(p1.barracksQueue[0]!.remainingMs).toBe(archMs);

    // +archMs -> Okçu doğmalı
    clock += archMs;
    state = game.onTick!(state, archMs);
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.unitCounts).toEqual({
      infantry: 1,
      archer: 1,
      lancer: 0,
      shieldbearer: 0,
      monk: 0,
    });
    expect(p1.barracksQueue).toHaveLength(1);
    expect(p1.barracksQueue[0]!.unitType).toBe('lancer');

    // +lancMs -> Mızraklı doğmalı, sonra yürüyüp kışla önünde saf tutmalı
    clock += lancMs;
    state = game.onTick!(state, lancMs);
    clock += 4_000;
    state = game.onTick!(state, 4_000);

    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.unitCounts).toEqual({
      infantry: 1,
      archer: 1,
      lancer: 1,
      shieldbearer: 0,
      monk: 0,
    });
    expect(p1.barracksQueue).toHaveLength(0);
    expect(p1.soldiers.every((s) => s.activity === 'idle')).toBe(true);
    expect(p1.soldiers.every((s) => s.y >= 620 && s.x >= 930)).toBe(true);
    const coords = new Set(p1.soldiers.map((s) => `${s.x},${s.y}`));
    expect(coords.size).toBe(3);
  });

  it('kışla kuyruk iptalinde tam kaynak iadesi (yiyecek + odun/altın) yapar ve yetersiz kaynağı reddeder', () => {
    const clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2));

    // Piyade ve Okçu sıraya al
    let r = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    r = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'archer' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;

    const firstId = game.getPrivateState(state, 'p1')!.barracksQueue[0]!.id;

    // İlk sıradaki Piyade'yi itemId ile iptal et -> 60 yiyecek + 20 altın iade edilmeli
    const cancelFirst = game.handleAction(state, 'p1', {
      type: 'CANCEL_UNIT_TRAIN',
      itemId: firstId,
    });
    expect(cancelFirst.ok).toBe(true);
    if (cancelFirst.ok) state = cancelFirst.state;

    let p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.barracksQueue).toHaveLength(1);
    expect(p1.barracksQueue[0]!.unitType).toBe('archer');
    expect(p1.resources.gold).toBe(KINGDOM_WAR_INITIAL_GOLD); // 20 altın iade
    expect(p1.resources.food).toBe(KINGDOM_WAR_INITIAL_FOOD - 45);

    // Kalan Okçu'yu varsayılan son öğe iptaliyle iptal et -> 45 yiyecek + 35 odun iade
    const cancelLast = game.handleAction(state, 'p1', { type: 'CANCEL_UNIT_TRAIN' });
    expect(cancelLast.ok).toBe(true);
    if (cancelLast.ok) state = cancelLast.state;

    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.barracksQueue).toHaveLength(0);
    expect(p1.resources).toEqual({
      wood: KINGDOM_WAR_INITIAL_WOOD,
      gold: KINGDOM_WAR_INITIAL_GOLD,
      food: KINGDOM_WAR_INITIAL_FOOD,
    });

    // Kuyruk üst sınırı (5) ve kaynak yetersizliği testi
    for (let i = 0; i < KINGDOM_WAR_MAX_BARRACKS_QUEUE; i += 1) {
      const qRes = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'archer' });
      expect(qRes.ok).toBe(true);
      if (qRes.ok) state = qRes.state;
    }
    const queueFull = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'archer' });
    expect(queueFull.ok).toBe(false);

    // Altın yetersizliği testi
    state.kingdomsByPlayerId['p1']!.goldUnits = 10 * 6_000_000;
    state.kingdomsByPlayerId['p1']!.barracksQueue = [];
    const noGold = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    expect(noGold.ok).toBe(false);
    if (!noGold.ok) {
      expect(noGold.message).toContain('altın');
    }

    // Odun yetersizliği testi
    state.kingdomsByPlayerId['p1']!.woodUnits = 10 * 6_000_000;
    const noWood = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'lancer' });
    expect(noWood.ok).toBe(false);
    if (!noWood.ok) {
      expect(noWood.message).toContain('odun');
    }
  });

  it('ortak 50 baz nüfus sınırını (köylü + asker + kuyruklar) hem köylü hem asker üretiminde uygular', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2), {
      matchMode: 'dev2m',
      prepDurationSeconds: 600,
    });

    // Bol kaynak ver ve 45 birim daha üreterek 5 + 45 = 50 nüfusa ulaş
    const k = state.kingdomsByPlayerId['p1']!;
    k.foodUnits = 10_000 * 6_000_000;
    k.woodUnits = 10_000 * 6_000_000;
    k.goldUnits = 10_000 * 6_000_000;

    // 4 tur x (5 köylü + 5 piyade) = 40 birim -> 5 + 40 = 45 nüfus
    for (let batch = 0; batch < 4; batch += 1) {
      for (let i = 0; i < 5; i += 1) {
        const rv = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
        expect(rv.ok).toBe(true);
        if (rv.ok) state = rv.state;
        const ru = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
        expect(ru.ok).toBe(true);
        if (ru.ok) state = ru.state;
      }
      const batchTickMs = 5 * KINGDOM_WAR_UNIT_SPECS.infantry.trainMs;
      clock += batchTickMs;
      state = game.onTick!(state, batchTickMs);
    }

    // Şu an 25 köylü + 20 asker = 45 nüfus
    let p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.population).toEqual({ used: 45, max: 50, villagers: 25, soldiers: 20, queued: 0 });

    // 3 köylü + 2 okçu kuyruğa al -> 45 + 5 = 50 nüfus
    for (let i = 0; i < 3; i += 1) {
      const rv = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
      expect(rv.ok).toBe(true);
      if (rv.ok) state = rv.state;
    }
    for (let i = 0; i < 2; i += 1) {
      const ru = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'archer' });
      expect(ru.ok).toBe(true);
      if (ru.ok) state = ru.state;
    }

    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.population.used).toBe(50);

    // 51. köylü ve 51. asker reddedilmeli
    const overVillager = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(overVillager.ok).toBe(false);
    if (!overVillager.ok) expect(overVillager.message).toContain('50');

    const overSoldier = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'lancer' });
    expect(overSoldier.ok).toBe(false);
    if (!overSoldier.ok) expect(overSoldier.message).toContain('50');

    // Kışladan 1 okçu iptal edilince nüfus 49'a düşer ve yeni bir mızraklı alınabilir
    const canceled = game.handleAction(state, 'p1', { type: 'CANCEL_UNIT_TRAIN' });
    expect(canceled.ok).toBe(true);
    if (canceled.ok) state = canceled.state;

    const addLancer = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'lancer' });
    expect(addLancer.ok).toBe(true);
    if (addLancer.ok) state = addLancer.state;
    expect(game.getPrivateState(state, 'p1')!.population.used).toBe(50);
  });

  it('gizlilik sızıntısı yok: her oyuncu yalnızca kendi krallığını görür, public state rakip asker/kuyruk/ekonomisini sızdırmaz', () => {
    let clock = 20_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS);

    const a1 = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task: 'gold', delta: 1 });
    expect(a1.ok).toBe(true);
    if (a1.ok) state = a1.state;
    const a2 = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(a2.ok).toBe(true);
    if (a2.ok) state = a2.state;
    const a3 = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    expect(a3.ok).toBe(true);
    if (a3.ok) state = a3.state;

    const trainTick = KINGDOM_WAR_UNIT_SPECS.infantry.trainMs;
    clock += trainTick;
    state = game.onTick!(state, trainTick);

    const pub = game.getPublicState(state);
    expect(pub.finalSummary).toBeNull();
    const pubJson = JSON.stringify(pub);
    expect(pubJson).not.toContain('woodUnits');
    expect(pubJson).not.toContain('goldUnits');
    expect(pubJson).not.toContain('foodUnits');
    expect(pubJson).not.toContain('trainingQueue');
    expect(pubJson).not.toContain('barracksQueue');
    expect(pubJson).not.toContain('villagers');
    expect(pubJson).not.toContain('soldiers');
    expect(pubJson).not.toContain('ratesPerMin');
    expect(pubJson).not.toContain('population');

    const p1Priv = game.getPrivateState(state, 'p1')!;
    const p2Priv = game.getPrivateState(state, 'p2')!;
    expect(p1Priv.soldiers).toHaveLength(1);
    expect(p2Priv.soldiers).toHaveLength(0);
    expect(p1Priv.taskCounts.gold).toBe(1);
    expect(p2Priv.taskCounts.gold).toBe(0);
    expect(game.getPrivateState(state, 'unknown-player')).toBeNull();
  });

  it('bağlantı kopunca köylü ve kışla eğitimi korunur; RoomService ile yeniden bağlanınca askerler geri yüklenir', () => {
    const registry = createDefaultGameRegistry({ enableKingdomWar: true });
    const service = new RoomService(registry, loadConfig({ maxRooms: 20 }));
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Fatih', 'sock-1');
    const p2 = service.joinRoom(p1.roomCode, 'Süleyman', 'sock-2');
    service.setReady('sock-2', true);
    service.selectGame('sock-1', KINGDOM_WAR_GAME_ID);
    service.startGame('sock-1');

    service.handleGameAction('sock-2', { type: 'ADJUST_TASK', task: 'food', delta: 1 });
    service.handleGameAction('sock-2', { type: 'TRAIN_VILLAGER' });
    service.handleGameAction('sock-2', { type: 'TRAIN_UNIT', unitType: 'infantry' });

    const roomBefore = service.getRoom(p1.roomCode)!;
    const token2 = roomBefore.players.get(p2.playerId)!.sessionToken;

    service.handleDisconnect('sock-2');

    // Piyade süresi kadar ilerlet -> hem köylü (10 sn) hem piyade kopma sırasında tamamlansın
    const mod = registry.get(KINGDOM_WAR_GAME_ID)!;
    roomBefore.gameState = mod.onTick!(
      roomBefore.gameState,
      KINGDOM_WAR_UNIT_SPECS.infantry.trainMs,
    );

    const reconnected = service.reconnectPlayer(
      p1.roomCode,
      p2.playerId,
      token2,
      'sock-2-reconnected',
    );
    expect(reconnected.room.phase).toBe('playing');

    const restoredPriv = mod.getPrivateState(
      roomBefore.gameState,
      p2.playerId,
    ) as KingdomWarPrivateState;
    expect(restoredPriv.villagers).toHaveLength(6);
    expect(restoredPriv.soldiers).toHaveLength(1);
    expect(restoredPriv.soldiers[0]!.unitType).toBe('infantry');
    expect(restoredPriv.taskCounts.food).toBe(1);
  });

  it('hazırlık süresi dolunca asker varsa FORMATION fazına geçer, herkes hazır olunca GAME_OVER olur ve finalSummary doğru döner', () => {
    let clock = 100_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2), {
      matchMode: 'normal',
      prepDurationSeconds: 180,
    });

    for (let i = 0; i < 2; i += 1) {
      const r = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task: 'gold', delta: 1 });
      if (r.ok) state = r.state;
    }
    const u = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    if (u.ok) state = u.state;

    clock += 180_000;
    state = game.onTick!(state, 180_000);

    // 3. aşama: p1 askeri olduğu için FORMATION fazına geçer, p2 askersiz olduğu için izleyici olur
    expect(game.isFinished(state)).toBe(false);
    const formPub = game.getPublicState(state);
    expect(formPub.phase).toBe('FORMATION');
    expect(formPub.phaseEndsAt).toBe(clock + KINGDOM_WAR_FORMATION_DURATION_MS);
    expect(formPub.formationActiveCount).toBe(1);
    expect(formPub.formationReadyCount).toBe(0);
    expect(formPub.finalSummary).toBeNull();

    // Süre dolmadan gelen tick aynı state referansını dönmeli (gereksiz yayın yok)
    clock += 500;
    expect(game.onTick!(state, 500)).toBe(state);

    // Tek aktif oyuncu (p1) Hazırım deyince izleyici p2'yi beklemeden GAME_OVER olur
    const readyRes = game.handleAction(state, 'p1', { type: 'SET_FORMATION_READY', ready: true });
    expect(readyRes.ok).toBe(true);
    if (readyRes.ok) state = readyRes.state;

    expect(game.isFinished(state)).toBe(true);
    const pub = game.getPublicState(state);
    expect(pub.phase).toBe('GAME_OVER');
    expect(pub.winnerIds).toEqual(['p1']);
    expect(pub.finalSummary).toHaveLength(2);
    expect(pub.finalSummary![0]!.playerId).toBe('p1');
    expect(pub.finalSummary![0]!.soldierCount).toBe(1);
    expect(pub.finalSummary![0]!.unitCounts).toEqual({
      infantry: 1,
      archer: 0,
      lancer: 0,
      shieldbearer: 0,
      monk: 0,
    });
    // 200 başlangıç - 20 piyade + 144 üretim = 324 altın
    expect(pub.finalSummary![0]!.gold).toBe(324);

    const standings = game.getFinalStandings(state);
    expect(standings[0]).toMatchObject({ playerId: 'p1', rank: 1 });
    expect(standings[1]).toMatchObject({ playerId: 'p2', rank: 2 });

    const afterEndAction = game.handleAction(state, 'p1', {
      type: 'TRAIN_UNIT',
      unitType: 'archer',
    });
    expect(afterEndAction.ok).toBe(false);
    expect(game.onTick!(state, 500)).toBe(state);
  });

  it('hiçbir oyuncu asker üretmediyse hazırlık sonunda FORMATION atlanır ve doğrudan GAME_OVER olur', () => {
    let clock = 50_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2), {
      matchMode: 'dev2m',
      prepDurationSeconds: 180,
    });

    clock += 180_000;
    state = game.onTick!(state, 180_000);

    expect(game.isFinished(state)).toBe(true);
    expect(game.getPublicState(state).phase).toBe('GAME_OVER');
  });

  it('2, 3 ve 4 oyuncu için arena bölgeleri (buildArenaZonesForPlayers) harita içinde kalır ve birbirleriyle çakışmaz', () => {
    const fourPlayers = [
      { playerId: 'p1', nickname: 'A', factionColor: 'blue' as const },
      { playerId: 'p2', nickname: 'B', factionColor: 'red' as const },
      { playerId: 'p3', nickname: 'C', factionColor: 'yellow' as const },
      { playerId: 'p4', nickname: 'D', factionColor: 'purple' as const },
    ];

    for (const count of [2, 3, 4]) {
      const zones = buildArenaZonesForPlayers(fourPlayers.slice(0, count));
      expect(zones).toHaveLength(count);
      for (const z of zones) {
        expect(z.minX).toBeGreaterThanOrEqual(0);
        expect(z.minY).toBeGreaterThanOrEqual(0);
        expect(z.maxX).toBeLessThanOrEqual(KINGDOM_WAR_ARENA_WIDTH);
        expect(z.maxY).toBeLessThanOrEqual(KINGDOM_WAR_ARENA_HEIGHT);
        expect(z.maxX - z.minX).toBeGreaterThan(200);
        expect(z.maxY - z.minY).toBeGreaterThan(200);
      }
      for (let i = 0; i < zones.length; i += 1) {
        for (let j = i + 1; j < zones.length; j += 1) {
          const a = zones[i]!;
          const b = zones[j]!;
          const overlaps = a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
          expect(overlaps).toBe(false);
        }
      }
    }
  });

  it('FORMATION fazı: grup yerleşimi, bölge dışı reddi, hazır dizilimler (balanced/defense/offense) ve 4. aşama asker verisi doğru çalışır', () => {
    let clock = 200_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS, { matchMode: 'dev2m', prepDurationSeconds: 180 });

    // p1: piyade + okçu + mızraklı; p2: piyade; p3: 0 asker (izleyici olacak)
    for (const unitType of ['infantry', 'archer', 'lancer'] as const) {
      const r = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType });
      expect(r.ok).toBe(true);
      if (r.ok) state = r.state;
    }
    const p2Unit = game.handleAction(state, 'p2', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    expect(p2Unit.ok).toBe(true);
    if (p2Unit.ok) state = p2Unit.state;

    // Hazırlığı tamamla -> FORMATION
    clock += 180_000;
    state = game.onTick!(state, 180_000);

    const p1Priv = game.getPrivateState(state, 'p1')!;
    const p2Priv = game.getPrivateState(state, 'p2')!;
    const p3Priv = game.getPrivateState(state, 'p3')!;

    expect(p1Priv.isSpectator).toBe(false);
    expect(p1Priv.activePreset).toBe('balanced');
    expect(p1Priv.myZone).not.toBeNull();
    expect(p1Priv.arenaUnits).toHaveLength(3);
    // 4. aşama savaş hazırlığı alanları mevcut ve tüm birimler kendi bölgesi içinde
    for (const u of p1Priv.arenaUnits) {
      expect(u.ownerId).toBe('p1');
      const expectedHp =
        u.unitType === 'infantry'
          ? Math.round(KINGDOM_WAR_UNIT_SPECS.infantry.maxHp * 1.2) // Demir krallığı +%20 piyade canı
          : KINGDOM_WAR_UNIT_SPECS[u.unitType].maxHp;
      expect(u.hp).toBe(expectedHp);
      expect(u.maxHp).toBe(expectedHp);
      expect(isPointInArenaZone(p1Priv.myZone!, u.x, u.y)).toBe(true);
    }

    expect(p2Priv.isSpectator).toBe(false);
    expect(p2Priv.arenaUnits).toHaveLength(1);
    expect(p3Priv.isSpectator).toBe(true);
    expect(p3Priv.formationReady).toBe(true);
    expect(p3Priv.arenaUnits).toHaveLength(0);

    // İzleyici dizilim veya hazır komutu gönderemez
    const specPlace = game.handleAction(state, 'p3', {
      type: 'APPLY_FORMATION_PRESET',
      preset: 'offense',
    });
    expect(specPlace.ok).toBe(false);

    // FORMATION sırasında ekonomi komutu reddedilir
    const econInForm = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(econInForm.ok).toBe(false);

    // p1 kendi bölgesi dışına (p2'nin bölgesine) yerleştirmeye çalışırsa reddedilir
    const p2Zone = p2Priv.myZone!;
    const outOfZone = game.handleAction(state, 'p1', {
      type: 'PLACE_FORMATION_GROUP',
      unitType: 'infantry',
      x: Math.round((p2Zone.minX + p2Zone.maxX) / 2),
      y: Math.round((p2Zone.minY + p2Zone.maxY) / 2),
    });
    expect(outOfZone.ok).toBe(false);
    if (!outOfZone.ok) {
      expect(outOfZone.message).toContain('Kendi bölgene yerleştir');
    }

    // p1 önce Hazırım der, sonra kendi bölgesi içine piyadeyi yerleştirince Hazırım sıfırlanır
    const readyP1 = game.handleAction(state, 'p1', { type: 'SET_FORMATION_READY', ready: true });
    expect(readyP1.ok).toBe(true);
    if (readyP1.ok) state = readyP1.state;
    expect(game.getPrivateState(state, 'p1')!.formationReady).toBe(true);

    const p1Zone = p1Priv.myZone!;
    const targetX = Math.round(p1Zone.minX + 120);
    const targetY = Math.round(p1Zone.minY + 120);
    const placed = game.handleAction(state, 'p1', {
      type: 'PLACE_FORMATION_GROUP',
      unitType: 'infantry',
      x: targetX,
      y: targetY,
    });
    expect(placed.ok).toBe(true);
    if (placed.ok) state = placed.state;

    const afterPlace = game.getPrivateState(state, 'p1')!;
    expect(afterPlace.activePreset).toBeNull();
    expect(afterPlace.formationReady).toBe(false);
    const movedInfantry = afterPlace.arenaUnits.find((u) => u.unitType === 'infantry')!;
    expect(isPointInArenaZone(p1Zone, movedInfantry.x, movedInfantry.y)).toBe(true);

    // Hazır dizilimler (defense / offense) birimleri bölge içinde farklı düzenlere taşır
    const defRes = game.handleAction(state, 'p1', {
      type: 'APPLY_FORMATION_PRESET',
      preset: 'defense',
    });
    expect(defRes.ok).toBe(true);
    if (defRes.ok) state = defRes.state;
    const defCoords = game
      .getPrivateState(state, 'p1')!
      .arenaUnits.map((u) => `${u.unitType}:${u.x},${u.y}`);

    const offRes = game.handleAction(state, 'p1', {
      type: 'APPLY_FORMATION_PRESET',
      preset: 'offense',
    });
    expect(offRes.ok).toBe(true);
    if (offRes.ok) state = offRes.state;
    const afterOff = game.getPrivateState(state, 'p1')!;
    expect(afterOff.activePreset).toBe('offense');
    const offCoords = afterOff.arenaUnits.map((u) => `${u.unitType}:${u.x},${u.y}`);
    expect(offCoords).not.toEqual(defCoords);
    for (const u of afterOff.arenaUnits) {
      expect(isPointInArenaZone(p1Zone, u.x, u.y)).toBe(true);
    }

    // Gizlilik: FORMATION sırasında rakip dizilimi/birimleri publicState veya başka oyuncunun privateState'ine sızmaz
    const pub = game.getPublicState(state);
    const pubJson = JSON.stringify(pub);
    expect(pubJson).not.toContain('arenaUnits');
    expect(pubJson).not.toContain('activePreset');
    expect(pubJson).not.toContain('infantry');
    expect(pubJson).not.toContain('archer');
    expect(pubJson).not.toContain('lancer');

    const p2Inspect = game.getPrivateState(state, 'p2')!;
    expect(p2Inspect.arenaUnits.every((u) => u.ownerId === 'p2')).toBe(true);
    expect(JSON.stringify(p2Inspect.arenaUnits)).not.toContain('"ownerId":"p1"');
  });

  it('FORMATION fazı 120 sn zaman aşımı ile biter ve bağlantı kopma/dönüşte dizilim korunur', () => {
    let clock = 500_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2), {
      matchMode: 'normal',
      prepDurationSeconds: 180,
    });

    for (const pid of ['p1', 'p2']) {
      const r = game.handleAction(state, pid, { type: 'TRAIN_UNIT', unitType: 'infantry' });
      if (r.ok) state = r.state;
    }

    clock += 180_000;
    state = game.onTick!(state, 180_000);
    expect(game.getPublicState(state).phase).toBe('FORMATION');

    const offRes = game.handleAction(state, 'p2', {
      type: 'APPLY_FORMATION_PRESET',
      preset: 'offense',
    });
    if (offRes.ok) state = offRes.state;
    const readyP2 = game.handleAction(state, 'p2', { type: 'SET_FORMATION_READY', ready: true });
    if (readyP2.ok) state = readyP2.state;

    // p2 geçici olarak kopup geri dönse bile dizilimi ve hazır durumu korunur
    state = game.onPlayerLeave!(state, 'p2', false);
    state = game.onPlayerReturn!(state, 'p2');
    const p2After = game.getPrivateState(state, 'p2')!;
    expect(p2After.activePreset).toBe('offense');
    expect(p2After.formationReady).toBe(true);
    expect(p2After.arenaUnits).toHaveLength(1);

    // 119 sn geçince hâlâ FORMATION
    clock += 119_000;
    state = game.onTick!(state, 119_000);
    expect(game.getPublicState(state).phase).toBe('FORMATION');

    // +1 sn (toplam 120 sn) -> iki ordusu da olduğu için otomatik BATTLE fazına geçer
    clock += 1_000;
    state = game.onTick!(state, 1_000);
    expect(game.isFinished(state)).toBe(false);
    const battlePub = game.getPublicState(state);
    expect(battlePub.phase).toBe('BATTLE');
    expect(battlePub.phaseEndsAt).toBe(clock + KINGDOM_WAR_BATTLE_DURATION_MS);
    expect(battlePub.battle?.units).toHaveLength(2);
  });

  it('botlar FORMATION fazında önce hazır dizilim seçer sonra SET_FORMATION_READY(true) gönderir; izleyici bot beklemez', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2), {
      matchMode: 'dev2m',
      prepDurationSeconds: 180,
    });

    const u1 = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    if (u1.ok) state = u1.state;
    const u2 = game.handleAction(state, 'p2', { type: 'TRAIN_UNIT', unitType: 'archer' });
    if (u2.ok) state = u2.state;

    clock += 180_000;
    state = game.onTick!(state, 180_000);
    expect(game.getPublicState(state).phase).toBe('FORMATION');

    const botMemory = new Map<string, unknown>();
    const first = decideBotDecision({
      gameId: KINGDOM_WAR_GAME_ID,
      botId: 'p2',
      publicState: game.getPublicState(state),
      privateState: game.getPrivateState(state, 'p2'),
      now: clock + 5_000,
      rng: () => 0.4,
      memory: botMemory,
      fastMode: true,
    });
    expect(first?.kind).toBe('action');
    if (first?.kind === 'action') {
      expect((first.action as { type: string }).type).toBe('APPLY_FORMATION_PRESET');
      const applied = game.handleAction(state, 'p2', first.action as never);
      expect(applied.ok).toBe(true);
      if (applied.ok) state = applied.state;
    }

    const second = decideBotDecision({
      gameId: KINGDOM_WAR_GAME_ID,
      botId: 'p2',
      publicState: game.getPublicState(state),
      privateState: game.getPrivateState(state, 'p2'),
      now: clock + 10_000,
      rng: () => 0.4,
      memory: botMemory,
      fastMode: true,
    });
    expect(second).toEqual({
      kind: 'action',
      action: { type: 'SET_FORMATION_READY', ready: true },
    });
  });

  it('kalıcı ayrılma ile 2 oyuncunun altına düşülürse oyun kalan oyuncu lehine biter', () => {
    const clock = 50_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2));

    state = game.onPlayerLeave!(state, 'p2', true);
    expect(game.isFinished(state)).toBe(true);
    const pub = game.getPublicState(state);
    expect(pub.phase).toBe('GAME_OVER');
    expect(pub.winnerIds).toEqual(['p1']);
  });

  it('özellik bayrağı (ENABLE_KINGDOM_WAR): varsayılan olarak açık ve env ile kapatılabilir', () => {
    const devCfg = parseServerEnv({ NODE_ENV: 'development' });
    expect(devCfg.enableKingdomWar).toBe(true);

    const prodDefaultCfg = parseServerEnv({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://partikutusu.vercel.app',
    });
    expect(prodDefaultCfg.enableKingdomWar).toBe(true);

    const prodDisabledCfg = parseServerEnv({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://partikutusu.vercel.app',
      ENABLE_KINGDOM_WAR: 'false',
    });
    expect(prodDisabledCfg.enableKingdomWar).toBe(false);

    const hiddenRegistry = createDefaultGameRegistry({ enableKingdomWar: false });
    expect(hiddenRegistry.get(KINGDOM_WAR_GAME_ID)).toBeUndefined();
    expect(hiddenRegistry.listSummaries()).toHaveLength(38);

    const visibleRegistry = createDefaultGameRegistry({ enableKingdomWar: true });
    expect(visibleRegistry.get(KINGDOM_WAR_GAME_ID)).toBeDefined();
    expect(visibleRegistry.listSummaries()).toHaveLength(39);
  });

  it('Yönetim Binası Sv.2 (200o+150a, 20sn -> 40 nüfus, +%10) ve Sv.3 (350o+300a, 30sn -> 50 nüfus, +%20) yükseltmesi ve iptal iadesi çalışır', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2), {
      matchMode: 'dev2m',
      prepDurationSeconds: 420,
    });

    // Başlangıç: 300 odun, 200 altın -> Sv.2 başlatılabilir (200 odun + 150 altın, 20 sn)
    const up2 = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    expect(up2.ok).toBe(true);
    if (up2.ok) state = up2.state;

    let p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.townHallLevel).toBe(1);
    expect(p1.resources.wood).toBe(100);
    expect(p1.resources.gold).toBe(50);
    expect(p1.townHallUpgrade).toMatchObject({
      targetLevel: 2,
      remainingMs: KINGDOM_WAR_TOWN_HALL_LEVELS[2].upgradeMs,
      totalMs: 20_000,
    });

    // Yükseltme sürerken ikinci yükseltme reddedilmeli
    const dupUp = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    expect(dupUp.ok).toBe(false);

    // İptal -> 200 odun ve 150 altın eksiksiz iade edilmeli
    const cancelUp = game.handleAction(state, 'p1', { type: 'CANCEL_TOWN_HALL_UPGRADE' });
    expect(cancelUp.ok).toBe(true);
    if (cancelUp.ok) state = cancelUp.state;
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.townHallUpgrade).toBeNull();
    expect(p1.resources.wood).toBe(300);
    expect(p1.resources.gold).toBe(200);

    // Tekrar Sv.2 başlat ve 20 sn ilerlet -> Sv.2 tamamlanmalı (40 nüfus, +%10)
    const up2Again = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    expect(up2Again.ok).toBe(true);
    if (up2Again.ok) state = up2Again.state;
    clock += 20_000;
    state = game.onTick!(state, 20_000);

    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.townHallLevel).toBe(2);
    expect(p1.townHallUpgrade).toBeNull();
    expect(p1.population.max).toBe(60);
    expect(p1.gatherBonusPct).toBe(10);

    // Sv.2 (+%10) toplama hızı: 1 odun işçisi 1 dk'da tam 33 odun üretmeli
    const assignWood = game.handleAction(state, 'p1', {
      type: 'ADJUST_TASK',
      task: 'wood',
      delta: 1,
    });
    expect(assignWood.ok).toBe(true);
    if (assignWood.ok) state = assignWood.state;
    const woodBeforeLv2 = game.getPrivateState(state, 'p1')!.resources.wood;
    for (let i = 0; i < 120; i += 1) {
      clock += 500;
      state = game.onTick!(state, 500);
    }
    expect(game.getPrivateState(state, 'p1')!.resources.wood).toBe(woodBeforeLv2 + 33);

    // Sv.3 için yetersiz kaynak reddi -> sonra yeterli kaynakla Sv.3 (350 odun + 300 altın, 30 sn)
    const noResLv3 = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    expect(noResLv3.ok).toBe(false);

    state.kingdomsByPlayerId['p1']!.woodUnits = 400 * 6_000_000;
    state.kingdomsByPlayerId['p1']!.goldUnits = 350 * 6_000_000;
    const up3 = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    expect(up3.ok).toBe(true);
    if (up3.ok) state = up3.state;

    // 30 sn ilerlet -> Sv.3 (50 nüfus, +%20 toplam)
    clock += 30_000;
    state = game.onTick!(state, 30_000);
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.townHallLevel).toBe(3);
    expect(p1.population.max).toBe(70);
    expect(p1.gatherBonusPct).toBe(20);

    // Sv.3 (+%20) toplama hızı: 1 odun işçisi 1 dk'da tam 36 odun üretmeli
    const woodBeforeLv3 = p1.resources.wood;
    for (let i = 0; i < 120; i += 1) {
      clock += 500;
      state = game.onTick!(state, 500);
    }
    expect(game.getPrivateState(state, 'p1')!.resources.wood).toBe(woodBeforeLv3 + 36);

    // Sv.3 -> Sv.4 yükseltmesi (550 odun + 450 altın, 40 sn) -> nüfus +30 (80), toplama +%30, hız +%45
    state.kingdomsByPlayerId['p1']!.woodUnits = 600 * 6_000_000;
    state.kingdomsByPlayerId['p1']!.goldUnits = 500 * 6_000_000;
    const up4 = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    expect(up4.ok).toBe(true);
    if (up4.ok) state = up4.state;
    clock += 40_000;
    state = game.onTick!(state, 40_000);
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.townHallLevel).toBe(4);
    expect(p1.population.max).toBe(80);
    expect(p1.gatherBonusPct).toBe(30);
    expect(p1.trainSpeedBonusPct).toBe(45);

    // Sv.4 üstüne yükseltme reddedilmeli
    const overMax = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    expect(overMax.ok).toBe(false);

    // Gizlilik: townHallUpgrade ve townHallLevel hazırlık fazında publicState'e sızmamalı
    const pubJson = JSON.stringify(game.getPublicState(state));
    expect(pubJson).not.toContain('townHallUpgrade');
    expect(pubJson).not.toContain('gatherBonusPct');
    expect(pubJson).not.toContain('researchedTechs');
    expect(pubJson).not.toContain('farmLevel');
  });

  it('botlar yeterli kaynağı olunca Yönetim Binasını yükseltme komutu (UPGRADE_TOWN_HALL) üretir', () => {
    const game = createKingdomWarGame({ now: () => 10_000 });
    let state = game.createInitialState(PLAYERS.slice(0, 2));
    // Tüm 5 köylüyü görevlendir (boşta köylü kalmasın), kaynaklar 300 odun / 200 altın
    for (let i = 0; i < 5; i += 1) {
      const r = game.handleAction(state, 'p2', { type: 'ADJUST_TASK', task: 'wood', delta: 1 });
      if (r.ok) state = r.state;
    }
    // Köylü basmak için yiyeceği 0 yap ki bot doğrudan Yönetim Binası yükseltmeyi seçsin
    state.kingdomsByPlayerId['p2']!.foodUnits = 0;

    const decision = decideBotDecision({
      gameId: KINGDOM_WAR_GAME_ID,
      botId: 'p2',
      publicState: game.getPublicState(state),
      privateState: game.getPrivateState(state, 'p2'),
      now: 20_000,
      rng: () => 0.5,
      memory: new Map(),
      fastMode: true,
    });
    expect(decision).toEqual({ kind: 'action', action: { type: 'UPGRADE_TOWN_HALL' } });
  });

  it('5 dakikalık (300 sn / 600 tick) tam maç simülasyonu: kesintisiz köylü+asker üretimi, Sv.2/Sv.3 yükseltme ve FORMATION->GAME_OVER kilitlenmeden biter', () => {
    let clock = 1_000_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2), {
      matchMode: 'dev2m',
      prepDurationSeconds: 300,
    });
    const botMemory = new Map<string, unknown>();

    // Başlangıçta p1'in 5 köylüsünü dengeli dağıt (2 yiyecek, 2 odun, 1 altın)
    for (const task of ['food', 'food', 'wood', 'wood', 'gold'] as const) {
      const r = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task, delta: 1 });
      expect(r.ok).toBe(true);
      if (r.ok) state = r.state;
    }

    let trainedUnitsCount = 0;
    const unitCycle = ['infantry', 'archer', 'lancer'] as const;

    // 600 x 500ms = tam 300 saniye (5 dakika)
    for (let tick = 1; tick <= 600; tick += 1) {
      clock += 500;
      state = game.onTick!(state, 500);

      const pub = game.getPublicState(state);
      if (pub.phase !== 'PREPARATION') {
        expect(tick).toBe(600);
        break;
      }

      const p1 = game.getPrivateState(state, 'p1')!;

      // Boşta doğan köylüyü hemen en az çalışan kaynağa ata
      if (p1.taskCounts.idle > 0) {
        const task =
          p1.taskCounts.food <= p1.taskCounts.wood && p1.taskCounts.food <= p1.taskCounts.gold
            ? 'food'
            : p1.taskCounts.wood <= p1.taskCounts.gold
              ? 'wood'
              : 'gold';
        const a = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task, delta: 1 });
        expect(a.ok).toBe(true);
        if (a.ok) state = a.state;
      }

      // 14 köylüye kadar sürekli köylü eğit
      const p1Mid = game.getPrivateState(state, 'p1')!;
      if (
        p1Mid.villagers.length + p1Mid.trainingQueue.length < 14 &&
        p1Mid.population.used < p1Mid.population.max &&
        p1Mid.resources.food >= KINGDOM_WAR_VILLAGER_COST_FOOD &&
        p1Mid.trainingQueue.length < 2
      ) {
        const tv = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
        expect(tv.ok).toBe(true);
        if (tv.ok) state = tv.state;
      }

      // Kaynak yettiğinde Yönetim Binasını Sv.2 ve Sv.3'e yükselt
      const p1Up = game.getPrivateState(state, 'p1')!;
      if (p1Up.townHallLevel < 3 && p1Up.townHallUpgrade === null) {
        const nextSpec = KINGDOM_WAR_TOWN_HALL_LEVELS[(p1Up.townHallLevel + 1) as 2 | 3];
        if (
          p1Up.resources.wood >= nextSpec.upgradeWoodCost &&
          p1Up.resources.gold >= nextSpec.upgradeGoldCost
        ) {
          const up = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
          expect(up.ok).toBe(true);
          if (up.ok) state = up.state;
        }
      }

      // Kışlada sürekli 3 tip asker üret (5 dakikanın sonuna kadar hiç kilitlenmemeli)
      const p1Bar = game.getPrivateState(state, 'p1')!;
      if (p1Bar.population.used < p1Bar.population.max && p1Bar.barracksQueue.length < 2) {
        const candidate = unitCycle[trainedUnitsCount % unitCycle.length]!;
        const spec = KINGDOM_WAR_UNIT_SPECS[candidate];
        if (
          p1Bar.resources.food >= spec.food &&
          p1Bar.resources.wood >= spec.wood &&
          p1Bar.resources.gold >= spec.gold
        ) {
          const tu = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: candidate });
          expect(tu.ok).toBe(true);
          if (tu.ok) {
            state = tu.state;
            trainedUnitsCount += 1;
          }
        }
      }

      // Bot (p2) da 5 dakika boyunca oynasın
      if (tick % 4 === 0) {
        const decision = decideBotDecision({
          gameId: KINGDOM_WAR_GAME_ID,
          botId: 'p2',
          publicState: game.getPublicState(state),
          privateState: game.getPrivateState(state, 'p2'),
          now: clock,
          rng: () => (tick % 7) / 7,
          memory: botMemory,
          fastMode: true,
        });
        if (decision?.kind === 'action') {
          const br = game.handleAction(state, 'p2', decision.action as never);
          if (br.ok) state = br.state;
        }
      }
    }

    // 5 dakika sonunda FORMATION fazına geçilmiş olmalı, p1 en az Sv.2 ve 3 birim tipinden asker üretmiş olmalı
    expect(game.getPublicState(state).phase).toBe('FORMATION');
    const p1Form = game.getPrivateState(state, 'p1')!;
    const p2Form = game.getPrivateState(state, 'p2')!;
    expect(p1Form.townHallLevel).toBeGreaterThanOrEqual(2);
    expect(p1Form.unitCounts.infantry).toBeGreaterThanOrEqual(3);
    expect(p1Form.unitCounts.archer).toBeGreaterThanOrEqual(3);
    expect(p1Form.unitCounts.lancer).toBeGreaterThanOrEqual(3);
    expect(p1Form.arenaUnits.length).toBe(p1Form.soldiers.length);
    expect(p2Form.arenaUnits.length).toBeGreaterThanOrEqual(1);

    // İkisi de dizilim yapıp Hazırım deyince oyun BATTLE fazına geçer, savaşarak GAME_OVER'a ulaşır
    const r1 = game.handleAction(state, 'p1', { type: 'SET_FORMATION_READY', ready: true });
    expect(r1.ok).toBe(true);
    if (r1.ok) state = r1.state;
    const r2 = game.handleAction(state, 'p2', { type: 'SET_FORMATION_READY', ready: true });
    expect(r2.ok).toBe(true);
    if (r2.ok) state = r2.state;
    expect(game.getPublicState(state).phase).toBe('BATTLE');

    // En fazla 5 dakikalık (1200 x 250ms) savaş simülasyonu kesintisiz GAME_OVER'a ulaşmalı
    for (let bt = 0; bt < 1_200 && !game.isFinished(state); bt += 1) {
      clock += 250;
      state = game.onTick!(state, 250);
    }
    expect(game.isFinished(state)).toBe(true);
    expect(game.getPublicState(state).phase).toBe('GAME_OVER');
    expect(game.getPublicState(state).winnerIds.length).toBeGreaterThanOrEqual(1);
  });

  it('büyütülmüş hazırlık haritasında Yönetim Binası, Kışla, kaynaklar, köylüler ve asker safları üst üste binmez', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2), {
      matchMode: 'dev2m',
      prepDurationSeconds: 420,
    });
    const k = state.kingdomsByPlayerId['p1']!;
    k.foodUnits = 10_000 * 6_000_000;
    k.woodUnits = 10_000 * 6_000_000;
    k.goldUnits = 10_000 * 6_000_000;

    // 18 asker (6 piyade, 6 okçu, 6 mızraklı) üretip düzenli saflara yerleştir
    for (let batch = 0; batch < 6; batch += 1) {
      for (const unitType of ['infantry', 'archer', 'lancer'] as const) {
        const res = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType });
        expect(res.ok).toBe(true);
        if (res.ok) state = res.state;
      }
      clock += 60_000;
      state = game.onTick!(state, 60_000);
    }

    const priv = game.getPrivateState(state, 'p1')!;
    const townHall = priv.buildings.find((b) => b.kind === 'town_hall')!;
    const barracks = priv.buildings.find((b) => b.kind === 'barracks')!;

    // Yönetim Binası ile Kışla arasında geniş boşluk olmalı (>= 480px)
    expect(Math.hypot(barracks.x - townHall.x, barracks.y - townHall.y)).toBeGreaterThanOrEqual(
      480,
    );

    // Hiçbir kaynak düğümü binaların üstüne binmemeli (>= 240px mesafe)
    for (const node of priv.resourceNodes) {
      expect(Math.hypot(node.x - townHall.x, node.y - townHall.y)).toBeGreaterThanOrEqual(240);
      expect(Math.hypot(node.x - barracks.x, node.y - barracks.y)).toBeGreaterThanOrEqual(240);
    }

    // 18 askerin hiçbiri bina, kaynak veya diğer bir askerle çakışmamalı
    expect(priv.soldiers).toHaveLength(18);
    for (let i = 0; i < priv.soldiers.length; i += 1) {
      const s = priv.soldiers[i]!;
      expect(Math.hypot(s.targetX - townHall.x, s.targetY - townHall.y)).toBeGreaterThanOrEqual(
        260,
      );
      expect(Math.hypot(s.targetX - barracks.x, s.targetY - barracks.y)).toBeGreaterThanOrEqual(
        140,
      );
      for (const node of priv.resourceNodes) {
        expect(Math.hypot(s.targetX - node.x, s.targetY - node.y)).toBeGreaterThanOrEqual(160);
      }
      for (let j = i + 1; j < priv.soldiers.length; j += 1) {
        const other = priv.soldiers[j]!;
        expect(
          Math.hypot(s.targetX - other.targetX, s.targetY - other.targetY),
        ).toBeGreaterThanOrEqual(44);
      }
    }
  });

  // ==================== 4. AŞAMA: SAVAŞ (BATTLE) TESTLERİ ====================

  function createBattleMatch(
    armies: Array<{
      playerId: string;
      nickname: string;
      infantry?: number;
      archer?: number;
      lancer?: number;
      shieldbearer?: number;
      monk?: number;
    }>,
    startClock = 100_000,
  ) {
    let clock = startClock;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(
      armies.map((a) => ({ id: a.playerId, nickname: a.nickname, kingdomId: 'merchant' as const })),
      { matchMode: 'dev2m', prepDurationSeconds: 180 },
    );
    for (const a of armies) {
      const k = state.kingdomsByPlayerId[a.playerId]!;
      k.soldiers = [];
      let seq = 0;
      const addType = (
        unitType: 'infantry' | 'archer' | 'lancer' | 'shieldbearer' | 'monk',
        count: number,
      ) => {
        for (let i = 0; i < count; i += 1) {
          seq += 1;
          k.soldiers.push({
            id: `s-${seq}`,
            unitType,
            activity: 'idle',
            x: 1000,
            y: 700,
            targetX: 1000,
            targetY: 700,
            facingLeft: false,
          });
        }
      };
      addType('infantry', a.infantry ?? 0);
      addType('archer', a.archer ?? 0);
      addType('lancer', a.lancer ?? 0);
      addType('shieldbearer', a.shieldbearer ?? 0);
      addType('monk', a.monk ?? 0);
    }

    // Hazırlığı bitir -> FORMATION
    clock += 180_000;
    state = game.onTick!(state, 180_000);

    // Tüm ordusu olanları hazırla -> BATTLE
    for (const a of armies) {
      const total =
        (a.infantry ?? 0) +
        (a.archer ?? 0) +
        (a.lancer ?? 0) +
        (a.shieldbearer ?? 0) +
        (a.monk ?? 0);
      if (total > 0) {
        const r = game.handleAction(state, a.playerId, {
          type: 'SET_FORMATION_READY',
          ready: true,
        });
        if (r.ok) state = r.state;
      }
    }

    return {
      game,
      getState: () => state,
      setState: (next: typeof state) => {
        state = next;
      },
      step: (ms = 250) => {
        clock += ms;
        state = game.onTick!(state, ms);
        return state;
      },
      getClock: () => clock,
    };
  }

  it('birim istatistikleri ve ×1.5 karşıt üçgeni (mızraklı > piyade > okçu > mızraklı) birebir eşleşir', () => {
    expect(KINGDOM_WAR_UNIT_SPECS.infantry).toMatchObject({
      maxHp: 360,
      attackDamage: 6,
      attackCooldownMs: 1_500,
      isRanged: false,
    });
    expect(KINGDOM_WAR_UNIT_SPECS.archer).toMatchObject({
      maxHp: 195,
      attackDamage: 10,
      attackCooldownMs: 2_000,
      isRanged: true,
    });
    expect(KINGDOM_WAR_UNIT_SPECS.lancer).toMatchObject({
      maxHp: 330,
      attackDamage: 6,
      attackCooldownMs: 1_400,
      isRanged: false,
    });

    expect(getKingdomWarDamageMultiplier('lancer', 'infantry')).toBe(
      KINGDOM_WAR_COUNTER_MULTIPLIER,
    );
    expect(getKingdomWarDamageMultiplier('infantry', 'archer')).toBe(
      KINGDOM_WAR_COUNTER_MULTIPLIER,
    );
    expect(getKingdomWarDamageMultiplier('archer', 'lancer')).toBe(KINGDOM_WAR_COUNTER_MULTIPLIER);
    expect(getKingdomWarDamageMultiplier('infantry', 'lancer')).toBe(1);
    expect(getKingdomWarDamageMultiplier('archer', 'infantry')).toBe(1);
    expect(getKingdomWarDamageMultiplier('lancer', 'archer')).toBe(1);

    // Gerçek arena savaşında 5v5 üçgen denge testi:
    const matchups: Array<{
      strong: 'infantry' | 'archer' | 'lancer';
      weak: 'infantry' | 'archer' | 'lancer';
    }> = [
      { strong: 'lancer', weak: 'infantry' },
      { strong: 'infantry', weak: 'archer' },
      { strong: 'archer', weak: 'lancer' },
    ];

    for (const { strong, weak } of matchups) {
      const m = createBattleMatch([
        { playerId: 'p1', nickname: 'Güçlü', [strong]: 5 },
        { playerId: 'p2', nickname: 'Zayıf', [weak]: 5 },
      ]);
      expect(m.game.getPublicState(m.getState()).phase).toBe('BATTLE');
      for (let t = 0; t < 1_200 && !m.game.isFinished(m.getState()); t += 1) {
        m.step(250);
      }
      const pub = m.game.getPublicState(m.getState());
      expect(pub.phase).toBe('GAME_OVER');
      expect(pub.winnerIds).toEqual(['p1']);
    }
  });

  it('Saldır / Savun / Geri Çekil / Hedef Seç emirleri birim tipine veya tüm orduya uygulanır, okçular ok fırlatır ve ölüm olayı oluşur', () => {
    const m = createBattleMatch([
      { playerId: 'p1', nickname: 'Mavi', infantry: 3, archer: 3 },
      { playerId: 'p2', nickname: 'Kızıl', lancer: 4 },
      { playerId: 'p3', nickname: 'Altın', infantry: 4 },
    ]);

    // p1: sadece okçulara Geri Çekil + piyadeye p3 hedefi ver
    let r = m.game.handleAction(m.getState(), 'p1', {
      type: 'SET_BATTLE_ORDER',
      scope: 'archer',
      order: 'retreat',
    });
    expect(r.ok).toBe(true);
    if (r.ok) m.setState(r.state);

    r = m.game.handleAction(m.getState(), 'p1', {
      type: 'SET_BATTLE_ORDER',
      scope: 'infantry',
      order: 'attack',
      targetPlayerId: 'p3',
    });
    expect(r.ok).toBe(true);
    if (r.ok) m.setState(r.state);

    // Kendi kendini hedef seçmek reddedilmeli
    const selfTarget = m.game.handleAction(m.getState(), 'p1', {
      type: 'SET_BATTLE_ORDER',
      scope: 'all',
      order: 'attack',
      targetPlayerId: 'p1',
    });
    expect(selfTarget.ok).toBe(false);

    const p1Priv = m.game.getPrivateState(m.getState(), 'p1')!;
    expect(p1Priv.battleOrders.archer.order).toBe('retreat');
    expect(p1Priv.battleOrders.infantry).toEqual({ order: 'attack', targetPlayerId: 'p3' });
    expect(p1Priv.battleOrders.lancer.order).toBe('attack');

    // Okçulara tekrar Saldır verip ok fırlatma + ölüm olaylarını gözlemle
    r = m.game.handleAction(m.getState(), 'p1', {
      type: 'SET_BATTLE_ORDER',
      scope: 'archer',
      order: 'attack',
      targetPlayerId: 'p2',
    });
    if (r.ok) m.setState(r.state);

    let sawProjectile = false;
    let sawDeath = false;
    for (let t = 0; t < 240 && !m.game.isFinished(m.getState()); t += 1) {
      m.step(250);
      const pub = m.game.getPublicState(m.getState());
      if ((pub.battle?.projectiles.length ?? 0) > 0) sawProjectile = true;
      if ((pub.battle?.recentDeaths.length ?? 0) > 0) sawDeath = true;
    }

    expect(sawProjectile).toBe(true);
    expect(sawDeath).toBe(true);
  });

  it('askeri biten oyuncu elenip izleyici olur ve artık savaş emri veremez; 3 dk dolunca kalan cana göre kazanan seçilir', () => {
    // 1) Elenme -> izleyici kontrolü (3 oyuncu: p3 zayıf, önce elenir; p1 ve p2 devam eder)
    const m1 = createBattleMatch([
      { playerId: 'p1', nickname: 'Mavi', infantry: 6 },
      { playerId: 'p2', nickname: 'Kızıl', infantry: 6 },
      { playerId: 'p3', nickname: 'Altın', archer: 1 },
    ]);

    let p3EliminatedDuringBattle = false;
    for (let t = 0; t < 200 && !m1.game.isFinished(m1.getState()); t += 1) {
      m1.step(250);
      const p3 = m1.game.getPrivateState(m1.getState(), 'p3')!;
      if (p3.isEliminated) {
        p3EliminatedDuringBattle = true;
        expect(p3.isSpectator).toBe(true);
        const blocked = m1.game.handleAction(m1.getState(), 'p3', {
          type: 'SET_BATTLE_ORDER',
          scope: 'all',
          order: 'attack',
        });
        expect(blocked.ok).toBe(false);
        break;
      }
    }
    expect(p3EliminatedDuringBattle).toBe(true);

    // 2) 3 dakika (180 sn) zaman aşımında iki ordu da geri çekilirse kalan canı yüksek olan kazanır
    const m2 = createBattleMatch([
      { playerId: 'p1', nickname: 'Güçlü', infantry: 4 }, // 480 HP
      { playerId: 'p2', nickname: 'Zayıf', infantry: 2 }, // 240 HP
    ]);
    for (const pid of ['p1', 'p2']) {
      const r = m2.game.handleAction(m2.getState(), pid, {
        type: 'SET_BATTLE_ORDER',
        scope: 'all',
        order: 'retreat',
      });
      expect(r.ok).toBe(true);
      if (r.ok) m2.setState(r.state);
    }

    // 300 sn (5 dk üst sınır) ilerlet (1200 x 250ms)
    for (let t = 0; t < 1_200 && !m2.game.isFinished(m2.getState()); t += 1) {
      m2.step(250);
    }
    const pub2 = m2.game.getPublicState(m2.getState());
    expect(pub2.phase).toBe('GAME_OVER');
    expect(pub2.winnerIds).toEqual(['p1']);
    expect(pub2.finalSummary![0]!.playerId).toBe('p1');
    expect(pub2.finalSummary![0]!.remainingHp).toBeGreaterThan(pub2.finalSummary![1]!.remainingHp);
  });

  it('botlar BATTLE fazında yaşayan rakibe karşı SET_BATTLE_ORDER komutu üretir ve bağlantı kopma/dönüş savaşı kilitlemez', () => {
    const m = createBattleMatch([
      { playerId: 'p1', nickname: 'Mavi', infantry: 3 },
      { playerId: 'p2', nickname: 'Bot', lancer: 3 },
    ]);

    const botDecision = decideBotDecision({
      gameId: KINGDOM_WAR_GAME_ID,
      botId: 'p2',
      publicState: m.game.getPublicState(m.getState()),
      privateState: m.game.getPrivateState(m.getState(), 'p2'),
      now: m.getClock() + 5_000,
      rng: () => 0.3,
      memory: new Map(),
      fastMode: true,
    });
    expect(botDecision?.kind).toBe('action');
    if (botDecision?.kind === 'action') {
      expect((botDecision.action as { type: string }).type).toBe('SET_BATTLE_ORDER');
      const applied = m.game.handleAction(m.getState(), 'p2', botDecision.action as never);
      expect(applied.ok).toBe(true);
      if (applied.ok) m.setState(applied.state);
    }

    // p1 geçici kopup geri dönse bile birimleri savaşmaya devam eder
    m.setState(m.game.onPlayerLeave!(m.getState(), 'p1', false));
    m.step(250);
    m.setState(m.game.onPlayerReturn!(m.getState(), 'p1'));
    expect(m.game.getPublicState(m.getState()).phase).toBe('BATTLE');
    expect(m.game.getPublicState(m.getState()).battle!.units.length).toBeGreaterThan(0);
  });

  // ==================== C AŞAMASI: İTTİFAK (3+ OYUNCU) TESTLERİ ====================

  it('ittifak kuralları: 2 oyuncuda kapalı, 3-4 oyuncuda en fazla yarı sınırını uygular; teklif/ret/kabul/bozma çalışır', () => {
    expect(getKingdomWarMaxAllianceSize(2)).toBe(1);
    expect(getKingdomWarMaxAllianceSize(3)).toBe(2);
    expect(getKingdomWarMaxAllianceSize(4)).toBe(2);

    // 2 oyunculu maçta ittifak reddedilmeli
    const m2 = createBattleMatch([
      { playerId: 'p1', nickname: 'Mavi', infantry: 2 },
      { playerId: 'p2', nickname: 'Kızıl', infantry: 2 },
    ]);
    const twoPlayerAlly = m2.game.handleAction(m2.getState(), 'p1', {
      type: 'PROPOSE_ALLIANCE',
      targetPlayerId: 'p2',
    });
    expect(twoPlayerAlly.ok).toBe(false);

    // 4 oyunculu maçta 2v2 ittifak kurulabilir ama 3'lü ittifak (3v1) reddedilir
    const m4 = createBattleMatch([
      { playerId: 'p1', nickname: 'Mavi', infantry: 3 },
      { playerId: 'p2', nickname: 'Kızıl', infantry: 3 },
      { playerId: 'p3', nickname: 'Altın', infantry: 3 },
      { playerId: 'p4', nickname: 'Mor', infantry: 3 },
    ]);

    // p1 -> p2 teklif, p2 önce reddeder
    let r = m4.game.handleAction(m4.getState(), 'p1', {
      type: 'PROPOSE_ALLIANCE',
      targetPlayerId: 'p2',
    });
    expect(r.ok).toBe(true);
    if (r.ok) m4.setState(r.state);
    expect(m4.game.getPrivateState(m4.getState(), 'p2')!.incomingAllianceProposals).toHaveLength(1);
    // Gizlilik: p3, p1->p2 bekleyen teklifini görmemeli
    expect(m4.game.getPrivateState(m4.getState(), 'p3')!.incomingAllianceProposals).toHaveLength(0);

    r = m4.game.handleAction(m4.getState(), 'p2', {
      type: 'RESPOND_ALLIANCE',
      fromPlayerId: 'p1',
      accept: false,
    });
    expect(r.ok).toBe(true);
    if (r.ok) m4.setState(r.state);
    expect(m4.game.getPublicState(m4.getState()).alliances).toHaveLength(0);

    // Tekrar teklif + kabul
    r = m4.game.handleAction(m4.getState(), 'p1', {
      type: 'PROPOSE_ALLIANCE',
      targetPlayerId: 'p2',
    });
    if (r.ok) m4.setState(r.state);
    r = m4.game.handleAction(m4.getState(), 'p2', {
      type: 'RESPOND_ALLIANCE',
      fromPlayerId: 'p1',
      accept: true,
    });
    expect(r.ok).toBe(true);
    if (r.ok) m4.setState(r.state);
    expect(m4.game.getPublicState(m4.getState()).alliances).toEqual([['p1', 'p2']]);
    expect(m4.game.getPrivateState(m4.getState(), 'p1')!.alliedPlayerIds).toEqual(['p2']);

    // Müttefik hedef seçilemez
    const targetAlly = m4.game.handleAction(m4.getState(), 'p1', {
      type: 'SET_BATTLE_ORDER',
      scope: 'all',
      order: 'attack',
      targetPlayerId: 'p2',
    });
    expect(targetAlly.ok).toBe(false);

    // 3. kişi (p3) mevcut 2'li ittifaka katılamaz (maks 2 = oyuncu sayısının yarısı)
    const thirdJoin = m4.game.handleAction(m4.getState(), 'p1', {
      type: 'PROPOSE_ALLIANCE',
      targetPlayerId: 'p3',
    });
    expect(thirdJoin.ok).toBe(false);

    // Ama p3 ve p4 kendi ayrı 2'li ittifaklarını kurabilir (2v2)
    r = m4.game.handleAction(m4.getState(), 'p3', {
      type: 'PROPOSE_ALLIANCE',
      targetPlayerId: 'p4',
    });
    expect(r.ok).toBe(true);
    if (r.ok) m4.setState(r.state);
    r = m4.game.handleAction(m4.getState(), 'p4', {
      type: 'RESPOND_ALLIANCE',
      fromPlayerId: 'p3',
      accept: true,
    });
    expect(r.ok).toBe(true);
    if (r.ok) m4.setState(r.state);
    expect(m4.game.getPublicState(m4.getState()).alliances).toHaveLength(2);

    // İttifak bozma
    r = m4.game.handleAction(m4.getState(), 'p1', {
      type: 'BREAK_ALLIANCE',
      targetPlayerId: 'p2',
    });
    expect(r.ok).toBe(true);
    if (r.ok) m4.setState(r.state);
    expect(m4.game.getPrivateState(m4.getState(), 'p1')!.alliedPlayerIds).toEqual([]);
  });

  it('3 oyunculu FORMATION & BATTLE ittifakı: müttefikler birbirine vurmaz ve düşman elenince ortak kazanırlar', () => {
    let clock = 200_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS, { matchMode: 'dev2m', prepDurationSeconds: 180 });
    for (const [pid, count] of [
      ['p1', 4],
      ['p2', 4],
      ['p3', 2],
    ] as const) {
      state.kingdomsByPlayerId[pid]!.soldiers = Array.from({ length: count }, (_, i) => ({
        id: `s-${i}`,
        unitType: 'infantry' as const,
        activity: 'idle' as const,
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: false,
      }));
    }

    // Hazırlık -> FORMATION
    clock += 180_000;
    state = game.onTick!(state, 180_000);
    expect(game.getPublicState(state).phase).toBe('FORMATION');

    // FORMATION aşamasında p1 ve p2 ittifak kurar
    let r = game.handleAction(state, 'p1', { type: 'PROPOSE_ALLIANCE', targetPlayerId: 'p2' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    r = game.handleAction(state, 'p2', {
      type: 'RESPOND_ALLIANCE',
      fromPlayerId: 'p1',
      accept: true,
    });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;

    // Herkes Hazırım -> BATTLE
    for (const pid of ['p1', 'p2', 'p3']) {
      r = game.handleAction(state, pid, { type: 'SET_FORMATION_READY', ready: true });
      if (r.ok) state = r.state;
    }
    expect(game.getPublicState(state).phase).toBe('BATTLE');

    // Savaş p3 elenene kadar sürer; p1 ve p2 birbirine vurmadığı için ikisi de ayakta ve ORTAK kazanır!
    for (let t = 0; t < 240 && !game.isFinished(state); t += 1) {
      clock += 250;
      state = game.onTick!(state, 250);
    }

    const pub = game.getPublicState(state);
    expect(pub.phase).toBe('GAME_OVER');
    expect(pub.winnerIds.sort()).toEqual(['p1', 'p2']);
    const p3Summary = pub.finalSummary!.find((s) => s.playerId === 'p3')!;
    expect(p3Summary.isEliminated).toBe(true);
    // p1 ve p2 toplamda yalnızca p3'ün 2 askerini öldürmüş olmalı (dost ateşi yok!)
    const p1Sum = pub.finalSummary!.find((s) => s.playerId === 'p1')!;
    const p2Sum = pub.finalSummary!.find((s) => s.playerId === 'p2')!;
    expect(p1Sum.kills + p2Sum.kills).toBe(2);
    expect(p1Sum.losses + p2Sum.losses).toBeLessThanOrEqual(2);

    // İttifak kazananları getFinalStandings'te 1. sırayı paylaşmalı
    const standings = game.getFinalStandings(state);
    expect(standings.find((s) => s.playerId === 'p1')!.rank).toBe(1);
    expect(standings.find((s) => s.playerId === 'p2')!.rank).toBe(1);
  });

  it('botlar 3+ oyunculu maçta gelen ittifak teklifini yanıtlar ve müttefikini hedeflemez', () => {
    const m = createBattleMatch([
      { playerId: 'p1', nickname: 'İnsan', infantry: 3 },
      { playerId: 'p2', nickname: 'Bot1', infantry: 3 },
      { playerId: 'p3', nickname: 'Bot2', infantry: 3 },
    ]);

    const prop = m.game.handleAction(m.getState(), 'p1', {
      type: 'PROPOSE_ALLIANCE',
      targetPlayerId: 'p2',
    });
    expect(prop.ok).toBe(true);
    if (prop.ok) m.setState(prop.state);

    const botResp = decideBotDecision({
      gameId: KINGDOM_WAR_GAME_ID,
      botId: 'p2',
      publicState: m.game.getPublicState(m.getState()),
      privateState: m.game.getPrivateState(m.getState(), 'p2'),
      now: m.getClock() + 5_000,
      rng: () => 0.2,
      memory: new Map(),
      fastMode: true,
    });
    expect(botResp).toEqual({
      kind: 'action',
      action: { type: 'RESPOND_ALLIANCE', fromPlayerId: 'p1', accept: true },
    });
    if (botResp?.kind === 'action') {
      const accepted = m.game.handleAction(m.getState(), 'p2', botResp.action as never);
      expect(accepted.ok).toBe(true);
      if (accepted.ok) m.setState(accepted.state);
    }

    // Kabul ettikten sonra bot BATTLE emrinde p1'i değil yalnızca düşman p3'ü hedef almalı
    const botBattle = decideBotDecision({
      gameId: KINGDOM_WAR_GAME_ID,
      botId: 'p2',
      publicState: m.game.getPublicState(m.getState()),
      privateState: m.game.getPrivateState(m.getState(), 'p2'),
      now: m.getClock() + 10_000,
      rng: () => 0.5,
      memory: new Map(),
      fastMode: true,
    });
    expect(botBattle?.kind).toBe('action');
    if (botBattle?.kind === 'action') {
      expect((botBattle.action as { targetPlayerId?: string }).targetPlayerId).toBe('p3');
    }
  });

  // ==================== D AŞAMASI: BİLDİRİM & 4x50 PERFORMANS TESTİ ====================

  it('canlı bildirimler ("Saldırı altındasın" + "Krallık elendi") üretilir ve 4 oyuncu x 50 asker (200 birim) savaşı düşük gecikmeyle çözülür', () => {
    const m = createBattleMatch([
      { playerId: 'p1', nickname: 'Mavi', infantry: 17, archer: 17, lancer: 16 },
      { playerId: 'p2', nickname: 'Kızıl', infantry: 17, archer: 17, lancer: 16 },
      { playerId: 'p3', nickname: 'Altın', infantry: 17, archer: 17, lancer: 16 },
      { playerId: 'p4', nickname: 'Mor', infantry: 17, archer: 17, lancer: 16 },
    ]);

    const startPub = m.game.getPublicState(m.getState());
    expect(startPub.battle?.units).toHaveLength(200);
    expect(startPub.recentAlerts.some((a) => a.kind === 'battle_start')).toBe(true);

    let sawUnderAttack = false;
    let sawEliminationAlert = false;
    const tickDurationsMs: number[] = [];

    for (let t = 0; t < 1_200 && !m.game.isFinished(m.getState()); t += 1) {
      const t0 = performance.now();
      m.step(250);
      tickDurationsMs.push(performance.now() - t0);

      const pub = m.game.getPublicState(m.getState());
      const p1Priv = m.game.getPrivateState(m.getState(), 'p1')!;
      if (p1Priv.underAttackAt !== null) sawUnderAttack = true;
      if (pub.recentAlerts.some((a) => a.kind === 'eliminated')) sawEliminationAlert = true;
    }

    const endPub = m.game.getPublicState(m.getState());
    expect(endPub.phase).toBe('GAME_OVER');
    expect(endPub.winnerIds.length).toBeGreaterThanOrEqual(1);
    expect(sawUnderAttack).toBe(true);
    expect(sawEliminationAlert).toBe(true);

    const avgTickMs =
      tickDurationsMs.reduce((sum, v) => sum + v, 0) / Math.max(1, tickDurationsMs.length);
    // 200 birimlik savaş tick'i ortalama 25 ms altında çalışmalı (250ms bütçesinin %10'u)
    expect(avgTickMs).toBeLessThan(25);
    const totalKills = endPub.finalSummary!.reduce((s, r) => s + r.kills, 0);
    const totalLosses = endPub.finalSummary!.reduce((s, r) => s + r.losses, 0);
    expect(totalKills).toBe(totalLosses);
    expect(totalKills).toBeGreaterThan(100);
  });

  // ==================== DERİNLİK 1 & 2: KRALLIK SEÇİMİ + MAÇ MODLARI ====================

  it('lobide aynı krallığı birden çok oyuncu seçebilir, takım renkleri ayrı kalır ve 5 krallık bonusu eksiksiz işler', () => {
    const registry = createDefaultGameRegistry({ enableKingdomWar: true });
    const service = new RoomService(registry, loadConfig({ maxRooms: 20 }));
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Fatih', 'sock-k1');
    const p2 = service.joinRoom(p1.roomCode, 'Süleyman', 'sock-k2');
    service.selectGame('sock-k1', KINGDOM_WAR_GAME_ID);

    // İki oyuncu da aynı krallığı ("swarm") seçebilmeli
    service.setPlayerKingdom('sock-k1', 'swarm');
    service.setPlayerKingdom('sock-k2', 'swarm');
    service.setReady('sock-k2', true);
    service.startGame('sock-k1');

    const room = service.getRoom(p1.roomCode)!;
    const mod = registry.get(KINGDOM_WAR_GAME_ID)!;
    const pub = mod.getPublicState(room.gameState) as {
      players: Array<{ id: string; factionColor: string; kingdomId: string }>;
    };
    expect(pub.players.map((p) => p.kingdomId)).toEqual(['swarm', 'swarm']);
    // Takım renkleri ayrı kalmalı
    expect(new Set(pub.players.map((p) => p.factionColor)).size).toBe(2);

    // Kalabalık (+10 nüfus, hızlı ve indirimli asker eğitimi) doğrulama
    const p1Priv = mod.getPrivateState(room.gameState, p1.playerId) as KingdomWarPrivateState;
    expect(p1Priv.population.max).toBe(
      KINGDOM_WAR_MATCH_MODE_SPECS.normal.basePopulation +
        KINGDOM_WAR_KINGDOM_SPECS.swarm.populationBonus,
    );
    service.handleGameAction('sock-k1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    const afterTrain = mod.getPrivateState(room.gameState, p1.playerId) as KingdomWarPrivateState;
    const expectedSwarmFactor =
      (100 - KINGDOM_WAR_KINGDOM_SPECS.swarm.unitTrainSpeedBonusPct) / 100;
    expect(afterTrain.barracksQueue[0]!.totalMs).toBe(
      Math.round(KINGDOM_WAR_UNIT_SPECS.infantry.trainMs * expectedSwarmFactor),
    );
    expect(p2.playerId).toBeTruthy();

    // Tüccar (tüm kaynaklar bonus) ve Orman (odun bonusu) toplama bonusları
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let st = game.createInitialState([
      { id: 'm', nickname: 'Tüccar', kingdomId: 'merchant' },
      { id: 'f', nickname: 'Orman', kingdomId: 'forest' },
    ]);
    for (const pid of ['m', 'f']) {
      for (const task of ['wood', 'gold', 'food'] as const) {
        const res = game.handleAction(st, pid, { type: 'ADJUST_TASK', task, delta: 1 });
        if (res.ok) st = res.state;
      }
    }
    clock += 60_000;
    st = game.onTick!(st, 60_000);
    const mAfter = game.getPrivateState(st, 'm')!;
    const fAfter = game.getPrivateState(st, 'f')!;
    const mFactor = (100 + KINGDOM_WAR_KINGDOM_SPECS.merchant.gatherBonusPct) / 100;
    const fWoodFactor = (100 + KINGDOM_WAR_KINGDOM_SPECS.forest.woodBonusPct) / 100;
    expect(mAfter.resources.wood).toBe(
      KINGDOM_WAR_INITIAL_WOOD + Math.floor(KINGDOM_WAR_RATES_PER_MIN.wood * mFactor),
    );
    expect(mAfter.resources.food).toBe(
      KINGDOM_WAR_INITIAL_FOOD + Math.floor(KINGDOM_WAR_RATES_PER_MIN.food * mFactor),
    );
    expect(fAfter.resources.wood).toBe(
      KINGDOM_WAR_INITIAL_WOOD + Math.floor(KINGDOM_WAR_RATES_PER_MIN.wood * fWoodFactor),
    );
    expect(fAfter.resources.food).toBe(KINGDOM_WAR_INITIAL_FOOD + KINGDOM_WAR_RATES_PER_MIN.food);
  });

  it('maç modları (Normal 10 dk/65, Uzun 20 dk/80, Destansı 30 dk/100 ve yalnızca local Test 2 dk/50) kaynak ve teknoloji sınırlarını doğru ölçekler', () => {
    const clock = 50_000;
    const game = createKingdomWarGame({ now: () => clock });

    for (const mode of ['normal', 'long', 'epic', 'dev2m'] as const) {
      const spec = KINGDOM_WAR_MATCH_MODE_SPECS[mode];
      const st = game.createInitialState(
        [
          { id: 'p1', nickname: 'Kalabalık', kingdomId: 'swarm' },
          { id: 'p2', nickname: 'Demir', kingdomId: 'iron' },
        ],
        { matchMode: mode },
      );
      const pub = game.getPublicState(st);
      expect(pub.matchMode).toBe(mode);
      expect(pub.prepDurationSeconds).toBe(spec.prepDurationSeconds);
      expect(pub.formationDurationSeconds).toBe(spec.formationDurationSeconds);
      const p1Priv = game.getPrivateState(st, 'p1')!;
      const p2Priv = game.getPrivateState(st, 'p2')!;
      expect(p1Priv.population.max).toBe(spec.basePopulation + 10);
      expect(p2Priv.population.max).toBe(spec.basePopulation);
      expect(p2Priv.maxTechPicks).toBe(spec.maxTechPicks);
    }

    // Üretim ortamında 2 dakikalık test modu reddedilmeli
    const prevNodeEnv = process.env.NODE_ENV;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      const err = game.validateSettings!(PLAYERS.slice(0, 2), { matchMode: 'dev2m' });
      expect(err).toContain('yerel geliştirme');
      const okNormal = game.validateSettings!(PLAYERS.slice(0, 2), { matchMode: 'normal' });
      expect(okNormal).toBeNull();
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
    }
  });

  // ==================== DERİNLİK 3: EKONOMİ KARARLARI ====================

  it('Yönetim Binası Sv.1-4 her seviyede köylü ve asker üretimini %15 hızlandırır', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(
      [
        { id: 'p1', nickname: 'Demir', kingdomId: 'iron' },
        { id: 'p2', nickname: 'Tüccar', kingdomId: 'merchant' },
      ],
      { matchMode: 'normal' },
    );

    const k1 = state.kingdomsByPlayerId['p1']!;
    k1.woodUnits = 5_000 * 6_000_000;
    k1.goldUnits = 5_000 * 6_000_000;
    k1.foodUnits = 5_000 * 6_000_000;

    const baseInfMs = KINGDOM_WAR_UNIT_SPECS.infantry.trainMs;

    // Sv.1: köylü 10.000ms, piyade baz süre
    expect(game.getPrivateState(state, 'p1')!.villagerTrainMs).toBe(10_000);
    let r = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    expect(game.getPrivateState(state, 'p1')!.barracksQueue[0]!.totalMs).toBe(baseInfMs);
    r = game.handleAction(state, 'p1', { type: 'CANCEL_UNIT_TRAIN' });
    if (r.ok) state = r.state;

    // Sv.2 (%15 hızlı): köylü 8.500ms, piyade %85 süre
    r = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    if (r.ok) state = r.state;
    clock += 20_000;
    state = game.onTick!(state, 20_000);
    expect(game.getPrivateState(state, 'p1')!.villagerTrainMs).toBe(8_500);
    r = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    if (r.ok) state = r.state;
    expect(game.getPrivateState(state, 'p1')!.trainingQueue[0]!.totalMs).toBe(8_500);
    r = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    if (r.ok) state = r.state;
    expect(game.getPrivateState(state, 'p1')!.barracksQueue[0]!.totalMs).toBe(
      Math.round(baseInfMs * 0.85),
    );

    // Sv.3 (%30 hızlı) -> Sv.4 (%45 hızlı): köylü 5.500ms, piyade %55 süre
    r = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    if (r.ok) state = r.state;
    clock += 30_000;
    state = game.onTick!(state, 30_000);
    expect(game.getPrivateState(state, 'p1')!.villagerTrainMs).toBe(7_000);

    r = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    if (r.ok) state = r.state;
    clock += 40_000;
    state = game.onTick!(state, 40_000);
    expect(game.getPrivateState(state, 'p1')!.villagerTrainMs).toBe(5_500);
    r = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    if (r.ok) state = r.state;
    const queue = game.getPrivateState(state, 'p1')!.barracksQueue;
    expect(queue[queue.length - 1]!.totalMs).toBe(Math.round(baseInfMs * 0.55));
  });

  it('kaynak düğümleri tükenir, köylü boş düğüme geçer ve yeni alan açmak kaynak tüketip yeni düğüm ekler', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(
      [
        { id: 'p1', nickname: 'Demir', kingdomId: 'iron' },
        { id: 'p2', nickname: 'Tüccar', kingdomId: 'merchant' },
      ],
      { matchMode: 'dev2m', prepDurationSeconds: 600 },
    );

    // İlk odun düğümünü hızla tükenme sınırına getir (10 odun kalsın), diğer 5 odun düğümünü de 5 oduna çek
    const k1 = state.kingdomsByPlayerId['p1']!;
    for (const n of k1.resourceNodes) {
      if (n.kind === 'wood') {
        n.remainingUnits = 10 * 6_000_000;
      }
    }
    const a1 = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task: 'wood', delta: 1 });
    expect(a1.ok).toBe(true);
    if (a1.ok) state = a1.state;

    const firstNodeId = game.getPrivateState(state, 'p1')!.villagers[0]!.assignedNodeId;
    // 25 saniyede 12.5 odun toplar -> ilk ağaç tükenip ikinci ağaca geçmeli
    clock += 25_000;
    state = game.onTick!(state, 25_000);
    let priv = game.getPrivateState(state, 'p1')!;
    expect(priv.resourceNodes.find((n) => n.id === firstNodeId)!.depleted).toBe(true);
    expect(priv.villagers[0]!.assignedNodeId).not.toBe(firstNodeId);
    expect(priv.villagers[0]!.task).toBe('wood');

    // Tüm 6 çekirdek odun düğümünü tüketecek kadar ilerlet (60 odun -> 140 sn)
    for (let i = 0; i < 28; i += 1) {
      clock += 5_000;
      state = game.onTick!(state, 5_000);
    }
    priv = game.getPrivateState(state, 'p1')!;
    expect(priv.resourceNodes.filter((n) => n.kind === 'wood').every((n) => n.depleted)).toBe(true);
    // Tümü tükenince köylü otomatik boşa çıkmalı ve yeni odun ataması reddedilmeli
    expect(priv.taskCounts.wood).toBe(0);
    const assignEmpty = game.handleAction(state, 'p1', {
      type: 'ADJUST_TASK',
      task: 'wood',
      delta: 1,
    });
    expect(assignEmpty.ok).toBe(false);

    // Kuzey Ormanı aç (120 altın + 80 yiyecek) -> 4 taze odun düğümü, +%25 toplama ve +18/dk pasif odun eklenir
    const goldBefore = priv.resources.gold;
    const foodBefore = priv.resources.food;
    const unlock = game.handleAction(state, 'p1', {
      type: 'UNLOCK_RESOURCE_ZONE',
      zoneId: 'north_forest',
    });
    expect(unlock.ok).toBe(true);
    if (unlock.ok) state = unlock.state;
    priv = game.getPrivateState(state, 'p1')!;
    expect(priv.resources.gold).toBe(goldBefore - 120);
    expect(priv.resources.food).toBe(foodBefore - 80);
    expect(priv.resourceNodes.filter((n) => n.kind === 'wood' && !n.depleted)).toHaveLength(4);
    // Boşta bekleyen 1 köylü otomatik yeni ormana atanır + %25 toplama + 18/dk pasif gelir
    expect(priv.taskCounts.wood).toBe(1);
    expect(priv.ratesPerMin.wood).toBeGreaterThanOrEqual(55);
    const reassign = game.handleAction(state, 'p1', {
      type: 'ADJUST_TASK',
      task: 'wood',
      delta: 1,
    });
    expect(reassign.ok).toBe(true);
  });

  it('Çiftlik pasif yiyecek + nüfus, Depo toplama bonusu verir; Demirci maç teknoloji sınırını uygular ve savaş hasarını artırır', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(
      [
        { id: 'p1', nickname: 'Demir', kingdomId: 'iron' },
        { id: 'p2', nickname: 'Tüccar', kingdomId: 'merchant' },
      ],
      { matchMode: 'dev2m', prepDurationSeconds: 600 },
    );

    const k1 = state.kingdomsByPlayerId['p1']!;
    k1.woodUnits = 4_000 * 6_000_000;
    k1.goldUnits = 4_000 * 6_000_000;
    k1.foodUnits = 2_000 * 6_000_000;

    // Çiftlik Sv.1 inşa et + iptal iade testi + tekrar inşa et
    let r = game.handleAction(state, 'p1', { type: 'BUILD_ECONOMY_BUILDING', kind: 'farm' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    expect(game.getPrivateState(state, 'p1')!.resources.wood).toBe(4_000 - 130);
    r = game.handleAction(state, 'p1', { type: 'CANCEL_ECONOMY_BUILDING' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    expect(game.getPrivateState(state, 'p1')!.resources.wood).toBe(4_000);

    r = game.handleAction(state, 'p1', { type: 'BUILD_ECONOMY_BUILDING', kind: 'farm' });
    if (r.ok) state = r.state;
    clock += 12_000;
    state = game.onTick!(state, 12_000);
    let priv = game.getPrivateState(state, 'p1')!;
    expect(priv.farmLevel).toBe(1);
    expect(priv.population.max).toBe(55); // 50 + 5
    expect(priv.ratesPerMin.food).toBe(45); // 0 köylü + 45 pasif çiftlik

    // 1 dakikada hiç köylü atamadan pasif +45 yiyecek gelmeli
    const foodBeforeFarmTick = priv.resources.food;
    clock += 60_000;
    state = game.onTick!(state, 60_000);
    expect(game.getPrivateState(state, 'p1')!.resources.food).toBe(foodBeforeFarmTick + 45);

    // Depo Sv.1 inşa et -> +%12 toplama bonusu
    r = game.handleAction(state, 'p1', { type: 'BUILD_ECONOMY_BUILDING', kind: 'warehouse' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    clock += 12_000;
    state = game.onTick!(state, 12_000);
    expect(game.getPrivateState(state, 'p1')!.warehouseLevel).toBe(1);
    expect(game.getPrivateState(state, 'p1')!.gatherBonusPct).toBe(12);

    // Demirci: Hızlı modda maxTechPicks = 3 -> 4. teknoloji RED edilmeli
    // Sv.2 ve Sv.3'e çık ki tüm kademeler açılsın
    r = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    if (r.ok) state = r.state;
    clock += 20_000;
    state = game.onTick!(state, 20_000);
    r = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    if (r.ok) state = r.state;
    clock += 30_000;
    state = game.onTick!(state, 30_000);

    // Ön koşul olmadan attack_2 reddedilmeli
    const noPrereq = game.handleAction(state, 'p1', { type: 'RESEARCH_TECH', techId: 'attack_2' });
    expect(noPrereq.ok).toBe(false);

    // 3 teknoloji araştır: attack_1, attack_2, armor_1
    for (const [techId, ms] of [
      ['attack_1', 15_000],
      ['attack_2', 22_000],
      ['armor_1', 15_000],
    ] as const) {
      const tr = game.handleAction(state, 'p1', { type: 'RESEARCH_TECH', techId });
      expect(tr.ok).toBe(true);
      if (tr.ok) state = tr.state;
      clock += ms;
      state = game.onTick!(state, ms);
    }

    priv = game.getPrivateState(state, 'p1')!;
    expect(priv.researchedTechs).toEqual(['attack_1', 'attack_2', 'armor_1']);

    // 4. teknoloji (range_1) maç sınırı (3) nedeniyle reddedilmeli!
    const fourthTech = game.handleAction(state, 'p1', { type: 'RESEARCH_TECH', techId: 'range_1' });
    expect(fourthTech.ok).toBe(false);
  });

  // ==================== DERİNLİK 4 & 5: KALKANLI, KEŞİŞ, ELİT VE KEŞİF ====================

  it('Sv.2 Kalkanlı, Sv.3 Keşiş ve Sv.3 Elit birimler doğru kilit/maliyetle eğitilir; Kalkanlı oklara dayanıklı, Keşiş dostu iyileştirir', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(
      [
        { id: 'p1', nickname: 'KalkanVeKesis', kingdomId: 'iron' },
        { id: 'p2', nickname: 'OkcuOrdusu', kingdomId: 'forest' },
      ],
      { matchMode: 'normal', prepDurationSeconds: 600 },
    );

    const k1 = state.kingdomsByPlayerId['p1']!;
    k1.woodUnits = 4_000 * 6_000_000;
    k1.goldUnits = 4_000 * 6_000_000;
    k1.foodUnits = 4_000 * 6_000_000;

    // Sv.1'de Kalkanlı, Keşiş ve Elit Piyade RED edilmeli
    expect(
      game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'shieldbearer' }).ok,
    ).toBe(false);
    expect(game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'monk' }).ok).toBe(false);
    expect(
      game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry', isElite: true })
        .ok,
    ).toBe(false);

    // Sv.2'ye yükselt (Yönetim Binası Sv.2 ama Kışla hâlâ Sv.1) -> Kalkanlı Kışla Sv.2 istediği için kilitli kalmalı
    let r = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    if (r.ok) state = r.state;
    clock += 20_000;
    state = game.onTick!(state, 20_000);

    const sbLockedByBarracks = game.handleAction(state, 'p1', {
      type: 'TRAIN_UNIT',
      unitType: 'shieldbearer',
    });
    expect(sbLockedByBarracks.ok).toBe(false);
    if (!sbLockedByBarracks.ok) {
      expect(sbLockedByBarracks.message).toContain('Kışla Sv.2 gerekli');
    }

    // Kışla Sv.2'ye yükselt -> Kalkanlı açılır, Keşiş ve Elit hâlâ kilitli
    r = game.handleAction(state, 'p1', { type: 'UPGRADE_BARRACKS' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    clock += KINGDOM_WAR_BARRACKS_LEVELS[2].upgradeMs;
    state = game.onTick!(state, KINGDOM_WAR_BARRACKS_LEVELS[2].upgradeMs);

    r = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'shieldbearer' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    expect(game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'monk' }).ok).toBe(false);
    expect(
      game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry', isElite: true })
        .ok,
    ).toBe(false);

    // Yönetim Binası Sv.3'e yükselt (Kışla hâlâ Sv.2 -> Keşiş & Elit Kışla Sv.3 gerekli demeli)
    r = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    if (r.ok) state = r.state;
    clock += 30_000;
    state = game.onTick!(state, 30_000);

    const monkLockedByBarracks = game.handleAction(state, 'p1', {
      type: 'TRAIN_UNIT',
      unitType: 'monk',
    });
    expect(monkLockedByBarracks.ok).toBe(false);
    if (!monkLockedByBarracks.ok) {
      expect(monkLockedByBarracks.message).toContain('Kışla Sv.3 gerekli');
    }

    // Kışla Sv.3'e yükselt -> Keşiş ve Elit Piyade/Okçu/Mızraklı açılır
    r = game.handleAction(state, 'p1', { type: 'UPGRADE_BARRACKS' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    clock += KINGDOM_WAR_BARRACKS_LEVELS[3].upgradeMs;
    state = game.onTick!(state, KINGDOM_WAR_BARRACKS_LEVELS[3].upgradeMs);

    r = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'monk' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;

    const foodBeforeElite = game.getPrivateState(state, 'p1')!.resources.food;
    r = game.handleAction(state, 'p1', {
      type: 'TRAIN_UNIT',
      unitType: 'infantry',
      isElite: true,
    });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    // Elit maliyet iptalde tam iade edilmeli
    const foodAfterElite = game.getPrivateState(state, 'p1')!.resources.food;
    expect(foodAfterElite).toBeLessThan(foodBeforeElite - KINGDOM_WAR_UNIT_SPECS.infantry.food);
    r = game.handleAction(state, 'p1', { type: 'CANCEL_UNIT_TRAIN' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    expect(game.getPrivateState(state, 'p1')!.resources.food).toBe(foodBeforeElite);

    // Tekrar elit piyade ekle ve eğitimi tamamla
    r = game.handleAction(state, 'p1', {
      type: 'TRAIN_UNIT',
      unitType: 'infantry',
      isElite: true,
    });
    if (r.ok) state = r.state;
    clock += 60_000;
    state = game.onTick!(state, 60_000);

    const p1Priv = game.getPrivateState(state, 'p1')!;
    expect(p1Priv.unitCounts.shieldbearer).toBe(1);
    expect(p1Priv.unitCounts.monk).toBe(1);
    expect(p1Priv.unitCounts.infantry).toBe(1);
    expect(p1Priv.eliteCount).toBe(1);

    // Kalkanlı ok direnci çarpanı doğrulama
    expect(getKingdomWarDamageMultiplier('archer', 'shieldbearer')).toBe(0.45);

    // Savaş testi: 3 Kalkanlı + 2 Keşiş vs 5 Okçu -> Kalkanlı + Keşiş iyileştirmesiyle kazanmalı ve heal olayı üretilmeli
    const k2 = state.kingdomsByPlayerId['p2']!;
    k1.soldiers = [
      {
        id: 's1',
        unitType: 'shieldbearer',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: false,
      },
      {
        id: 's2',
        unitType: 'shieldbearer',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: false,
      },
      {
        id: 's3',
        unitType: 'shieldbearer',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: false,
      },
      {
        id: 's4',
        unitType: 'monk',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: false,
      },
      {
        id: 's5',
        unitType: 'monk',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: false,
      },
    ];
    k2.soldiers = [
      {
        id: 'e1',
        unitType: 'archer',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: true,
      },
      {
        id: 'e2',
        unitType: 'archer',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: true,
      },
      {
        id: 'e3',
        unitType: 'archer',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: true,
      },
      {
        id: 'e4',
        unitType: 'archer',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: true,
      },
      {
        id: 'e5',
        unitType: 'archer',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: true,
      },
    ];

    // Hazırlığı bitir -> FORMATION -> BATTLE
    clock += 500_000;
    state = game.onTick!(state, 500_000);
    r = game.handleAction(state, 'p1', { type: 'SET_FORMATION_READY', ready: true });
    if (r.ok) state = r.state;
    r = game.handleAction(state, 'p2', { type: 'SET_FORMATION_READY', ready: true });
    if (r.ok) state = r.state;

    let sawHealEvent = false;
    for (let t = 0; t < 1_200 && !game.isFinished(state); t += 1) {
      clock += 250;
      state = game.onTick!(state, 250);
      const b = game.getPublicState(state).battle;
      if (b?.recentHeals && b.recentHeals.length > 0) {
        sawHealEvent = true;
      }
    }
    expect(sawHealEvent).toBe(true);
    expect(game.getPublicState(state).winnerIds).toEqual(['p1']);
  });

  it('Keşif (SCOUT_PLAYER) 75 altın harcar, bekleme süresi uygular, doğru ordu bileşimini yalnızca gönderene gösterir', () => {
    const clock = 20_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(
      [
        { id: 'p1', nickname: 'Gözcü', kingdomId: 'merchant' },
        { id: 'p2', nickname: 'Hedef', kingdomId: 'iron' },
      ],
      { matchMode: 'dev2m' },
    );

    // p2'ye 2 piyade + 1 elit okçu ekle
    const k2 = state.kingdomsByPlayerId['p2']!;
    k2.townHallLevel = 3;
    k2.soldiers = [
      {
        id: 's1',
        unitType: 'infantry',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: false,
      },
      {
        id: 's2',
        unitType: 'infantry',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: false,
      },
      {
        id: 's3',
        unitType: 'archer',
        isElite: true,
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: false,
      },
    ];

    const goldBefore = game.getPrivateState(state, 'p1')!.resources.gold;
    const scout = game.handleAction(state, 'p1', { type: 'SCOUT_PLAYER', targetPlayerId: 'p2' });
    expect(scout.ok).toBe(true);
    if (scout.ok) state = scout.state;

    const p1Priv = game.getPrivateState(state, 'p1')!;
    const p2Priv = game.getPrivateState(state, 'p2')!;
    expect(p1Priv.resources.gold).toBe(goldBefore - 75);
    expect(p1Priv.scoutReports).toHaveLength(1);
    expect(p1Priv.scoutReports[0]).toMatchObject({
      targetPlayerId: 'p2',
      townHallLevel: 3,
      totalSoldiers: 3,
      eliteCount: 1,
      unitCounts: { infantry: 2, archer: 1, lancer: 0, shieldbearer: 0, monk: 0 },
    });

    // Bekleme süresinde (25 sn dolmadan) ikinci keşif reddedilmeli
    const tooSoon = game.handleAction(state, 'p1', { type: 'SCOUT_PLAYER', targetPlayerId: 'p2' });
    expect(tooSoon.ok).toBe(false);

    // Gizlilik: p2'nin privateState'inde veya publicState'te rapor sızmamalı
    expect(p2Priv.scoutReports).toHaveLength(0);
    expect(JSON.stringify(game.getPublicState(state))).not.toContain('scoutReports');
  });

  // ==================== DERİNLİK 6: 3x CAN, YAN/ARKA HASAR, ÇOKLU GRUP VE ARAZİ ====================

  it('3x can ve 5 dk üst sınır ile yandan (+%25) ve arkadan (+%50) vuruş hasarı doğru çalışır', () => {
    expect(KINGDOM_WAR_BATTLE_DURATION_MS).toBe(300_000);

    // Saf açısal hasar doğrulaması: savunan doğuya (0 rad) bakıyor
    expect(computeDirectionalDamageMultiplier(0, 500, 500, 600, 500)).toEqual({
      multiplier: 1,
      zone: 'front',
    });
    expect(computeDirectionalDamageMultiplier(0, 500, 500, 500, 400)).toEqual({
      multiplier: KINGDOM_WAR_FLANK_DAMAGE_MULTIPLIER,
      zone: 'flank',
    });
    expect(computeDirectionalDamageMultiplier(0, 500, 500, 400, 500)).toEqual({
      multiplier: KINGDOM_WAR_REAR_DAMAGE_MULTIPLIER,
      zone: 'rear',
    });

    // Canlı savaş doğrulaması: doğuya bakan piyade arkadan (batıdan) vurulunca %50 fazla (27) hasar almalı
    const m = createBattleMatch([
      { playerId: 'p1', nickname: 'Saldiran', infantry: 1 },
      { playerId: 'p2', nickname: 'Hedef', infantry: 1 },
    ]);
    const st = m.getState();
    const attacker = st.battleUnits.find((u) => u.ownerId === 'p1')!;
    const defender = st.battleUnits.find((u) => u.ownerId === 'p2')!;
    // Savunan doğuya (facingRad = 0) bakarken geri çekiliyor, saldıran tam arkasından (batıdan) vuruyor
    defender.x = 1000;
    defender.y = 700;
    defender.facingRad = 0;
    defender.attackCooldownMs = 5_000;
    attacker.x = 965;
    attacker.y = 700;
    attacker.attackCooldownMs = 0;
    // Savunanı doğuya yürütecek bir hedef ver ki dönmesin
    const defOrder = m.game.handleAction(st, 'p2', {
      type: 'SET_BATTLE_ORDER',
      scope: 'all',
      order: 'retreat',
      moveTarget: { x: 1400, y: 700 },
    });
    expect(defOrder.ok).toBe(true);
    if (defOrder.ok) m.setState(defOrder.state);

    const hpBefore = m.getState().battleUnits.find((u) => u.ownerId === 'p2')!.hp;
    m.step(250);
    const hpAfter = m.getState().battleUnits.find((u) => u.ownerId === 'p2')!.hp;
    // Piyade taban 6 × arkadan 1.50 = 9 hasar
    expect(hpBefore - hpAfter).toBe(9);
  });

  it('arenada Okçu Tepesi menzil+hasar avantajı verir, Orman hareketi yavaşlatır; çoklu grup böl/birleştir/cephe ve grup emri çalışır', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(
      [
        { id: 'p1', nickname: 'Taktikci', kingdomId: 'iron' },
        { id: 'p2', nickname: 'Rakip', kingdomId: 'merchant' },
      ],
      { matchMode: 'dev2m', prepDurationSeconds: 180 },
    );

    const k1 = state.kingdomsByPlayerId['p1']!;
    const k2 = state.kingdomsByPlayerId['p2']!;
    k1.soldiers = Array.from({ length: 6 }, (_, i) => ({
      id: `p1-inf-${i}`,
      unitType: 'infantry' as const,
      activity: 'idle' as const,
      x: 1000,
      y: 700,
      targetX: 1000,
      targetY: 700,
      facingLeft: false,
    }));
    k2.soldiers = [
      {
        id: 'p2-inf-1',
        unitType: 'infantry',
        activity: 'idle',
        x: 1000,
        y: 700,
        targetX: 1000,
        targetY: 700,
        facingLeft: true,
      },
    ];

    clock += 180_000;
    state = game.onTick!(state, 180_000);
    expect(game.getPublicState(state).phase).toBe('FORMATION');

    // Başta 1 piyade grubu (6 asker) -> bölerek 2 ayrı grup (3 + 3) yap
    let priv = game.getPrivateState(state, 'p1')!;
    expect(priv.formationGroups).toHaveLength(1);
    const firstGroupId = priv.formationGroups[0]!.id;

    let r = game.handleAction(state, 'p1', {
      type: 'SPLIT_FORMATION_GROUP',
      groupId: firstGroupId,
    });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    priv = game.getPrivateState(state, 'p1')!;
    expect(priv.formationGroups).toHaveLength(2);
    expect(priv.formationGroups.map((g) => g.unitCount)).toEqual([3, 3]);

    // 2. grubun cephe yönünü kuzeye çevir
    const secondGroupId = priv.formationGroups[1]!.id;
    r = game.handleAction(state, 'p1', {
      type: 'SET_GROUP_FACING',
      groupId: secondGroupId,
      facing: 'north',
    });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    expect(
      game.getPrivateState(state, 'p1')!.formationGroups.find((g) => g.id === secondGroupId)!
        .facing,
    ).toBe('north');

    // BATTLE'a geç ve iki gruba FARKLI emirler ver (1. grup Savun, 2. grup Saldır)
    r = game.handleAction(state, 'p1', { type: 'SET_FORMATION_READY', ready: true });
    if (r.ok) state = r.state;
    r = game.handleAction(state, 'p2', { type: 'SET_FORMATION_READY', ready: true });
    if (r.ok) state = r.state;
    expect(game.getPublicState(state).phase).toBe('BATTLE');

    r = game.handleAction(state, 'p1', {
      type: 'SET_BATTLE_ORDER',
      scope: 'infantry',
      groupId: firstGroupId,
      order: 'defend',
    });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    r = game.handleAction(state, 'p1', {
      type: 'SET_BATTLE_ORDER',
      scope: 'infantry',
      groupId: secondGroupId,
      order: 'attack',
      moveTarget: { x: 1050, y: 500 },
    });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;

    const battlePriv = game.getPrivateState(state, 'p1')!;
    expect(battlePriv.battleGroupOrders[firstGroupId]?.order).toBe('defend');
    expect(battlePriv.battleGroupOrders[secondGroupId]?.order).toBe('attack');
    expect(battlePriv.battleGroupOrders[secondGroupId]?.moveTarget).toEqual({ x: 1050, y: 500 });

    // Arazi etkisi: Okçu Tepesi'ndeki okçu +%20 hasar (22 -> 26), Orman içindeki asker ×0.65 hız
    const mTerrain = createBattleMatch([
      { playerId: 'p1', nickname: 'TepeOkcu', archer: 1, infantry: 1 },
      { playerId: 'p2', nickname: 'Hedef', infantry: 1 },
    ]);
    const stT = mTerrain.getState();
    const hill = KINGDOM_WAR_ARENA_HILLS[0]!;
    const forest = KINGDOM_WAR_ARENA_FORESTS[0]!;
    const hillArcher = stT.battleUnits.find((u) => u.ownerId === 'p1' && u.unitType === 'archer')!;
    const forestInf = stT.battleUnits.find((u) => u.ownerId === 'p1' && u.unitType === 'infantry')!;
    const enemyInf = stT.battleUnits.find((u) => u.ownerId === 'p2')!;

    hillArcher.x = (hill.minX + hill.maxX) / 2;
    hillArcher.y = (hill.minY + hill.maxY) / 2;
    hillArcher.attackCooldownMs = 0;

    forestInf.x = (forest.minX + forest.maxX) / 2;
    forestInf.y = (forest.minY + forest.maxY) / 2;

    // Düşmanı tepeden 440px uzağa koy (normal okçu menzili 395px yetmez, tepe +%25 = 494px yeter!)
    enemyInf.x = hillArcher.x + 440;
    enemyInf.y = hillArcher.y;
    enemyInf.facingRad = Math.PI; // okçuya dönük (ön cephe -> yan/arka bonusu yok)
    enemyInf.attackCooldownMs = 5_000;

    const forestStartX = forestInf.x;
    const enemyHpBefore = enemyInf.hp;
    mTerrain.step(250);
    const enemyAfter = mTerrain.getState().battleUnits.find((u) => u.ownerId === 'p2')!;
    const forestInfAfter = mTerrain
      .getState()
      .battleUnits.find((u) => u.ownerId === 'p1' && u.unitType === 'infantry')!;

    // Tepedeki okçu 440px mesafeden vurabilmiş ve +%20 hasar (10 × 1.2 = 12) vermiş olmalı!
    expect(enemyHpBefore - enemyAfter.hp).toBe(12);
    // Ormandaki piyade normal 94 × 0.25 = 23.5px yerine 94 × 0.65 × 0.25 ≈ 15.3px ilerlemiş olmalı!
    const movedInForest = Math.hypot(
      forestInfAfter.x - forestStartX,
      forestInfAfter.y - (forest.minY + forest.maxY) / 2,
    );
    expect(movedInForest).toBeLessThan(18);
  });

  it('savaşta tüm saldırı aralıkları 1.2-2.5 sn arasındadır ve düşman varken hiçbir asker (Savun hariç) 1 sn den uzun hareketsiz kalmaz', () => {
    for (const uType of ['infantry', 'archer', 'lancer', 'shieldbearer', 'monk'] as const) {
      const cd = KINGDOM_WAR_UNIT_SPECS[uType].attackCooldownMs;
      expect(cd, `${uType} attackCooldownMs`).toBeGreaterThanOrEqual(1_200);
      expect(cd, `${uType} attackCooldownMs`).toBeLessThanOrEqual(2_500);
    }

    // Kalabalık 24 vs 24 karma ordu: yol tıkanıklığı ve hedef ölümlerinde bile hiçbir asker >1 sn hareketsiz kalmamalı
    const m = createBattleMatch([
      {
        playerId: 'p1',
        nickname: 'Kuzey',
        infantry: 10,
        lancer: 6,
        archer: 5,
        shieldbearer: 2,
        monk: 1,
      },
      {
        playerId: 'p2',
        nickname: 'Guney',
        infantry: 10,
        lancer: 6,
        archer: 5,
        shieldbearer: 2,
        monk: 1,
      },
    ]);

    const prevPos = new Map<string, { x: number; y: number }>();
    const inactiveMsByUnit = new Map<string, number>();

    for (const u of m.getState().battleUnits) {
      prevPos.set(u.id, { x: u.x, y: u.y });
      inactiveMsByUnit.set(u.id, 0);
    }

    for (let tick = 0; tick < 160 && m.getState().phase === 'BATTLE'; tick += 1) {
      m.step(250);
      const st = m.getState();
      if (st.phase !== 'BATTLE') break;

      const aliveOwners = new Set(st.battleUnits.map((u) => u.ownerId));
      if (aliveOwners.size < 2) break;

      for (const u of st.battleUnits) {
        const prev = prevPos.get(u.id) ?? { x: u.x, y: u.y };
        const moved = Math.hypot(u.x - prev.x, u.y - prev.y);
        prevPos.set(u.id, { x: u.x, y: u.y });

        const isActive = u.state === 'attacking' || moved >= 3.5;
        const nextInactive = isActive ? 0 : (inactiveMsByUnit.get(u.id) ?? 0) + 250;
        inactiveMsByUnit.set(u.id, nextInactive);
        expect(
          nextInactive,
          `Birim ${u.id} (${u.unitType}) tick=${tick} düşman varken ${nextInactive}ms hareketsiz kaldı!`,
        ).toBeLessThanOrEqual(1_000);
      }
    }
  });

  it('Kışla Sv.1-3 yükseltmesi Yönetim Binası kilidi, iptal iadesi, asker eğitim hızı ve bot yükseltmesi doğru çalışır', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(
      [
        { id: 'p1', nickname: 'KışlaTest', kingdomId: 'iron' },
        { id: 'p2', nickname: 'Rakip', kingdomId: 'merchant' },
      ],
      { matchMode: 'normal', prepDurationSeconds: 600 },
    );

    const k1 = state.kingdomsByPlayerId['p1']!;
    k1.woodUnits = 4_000 * 6_000_000;
    k1.goldUnits = 4_000 * 6_000_000;
    k1.foodUnits = 4_000 * 6_000_000;

    // Yönetim Binası Sv.1 iken Kışla Sv.2 yükseltmesi reddedilmeli
    const lockedRes = game.handleAction(state, 'p1', { type: 'UPGRADE_BARRACKS' });
    expect(lockedRes.ok).toBe(false);
    if (!lockedRes.ok) {
      expect(lockedRes.message).toContain('Yönetim Binası Sv.2 gerekli');
    }

    // Yönetim Binası Sv.2 -> Kışla Sv.2 başlat + iptal -> tam iade
    let r = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    if (r.ok) state = r.state;
    clock += 20_000;
    state = game.onTick!(state, 20_000);

    const woodBefore = game.getPrivateState(state, 'p1')!.resources.wood;
    const goldBefore = game.getPrivateState(state, 'p1')!.resources.gold;
    r = game.handleAction(state, 'p1', { type: 'UPGRADE_BARRACKS' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    expect(game.getPrivateState(state, 'p1')!.resources.wood).toBe(
      woodBefore - KINGDOM_WAR_BARRACKS_LEVELS[2].upgradeWoodCost,
    );
    expect(game.getPrivateState(state, 'p1')!.resources.gold).toBe(
      goldBefore - KINGDOM_WAR_BARRACKS_LEVELS[2].upgradeGoldCost,
    );

    r = game.handleAction(state, 'p1', { type: 'CANCEL_BARRACKS_UPGRADE' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    expect(game.getPrivateState(state, 'p1')!.resources.wood).toBe(woodBefore);
    expect(game.getPrivateState(state, 'p1')!.resources.gold).toBe(goldBefore);

    // Bot AI da Yönetim Binası Sv.2 + kaynak hazırken UPGRADE_BARRACKS kararı verebilmeli
    const k2 = state.kingdomsByPlayerId['p2']!;
    k2.townHallLevel = 2;
    k2.barracksLevel = 1;
    k2.farmLevel = 2;
    k2.warehouseLevel = 2;
    k2.woodUnits = 220 * 6_000_000;
    k2.goldUnits = 150 * 6_000_000;
    k2.foodUnits = 100 * 6_000_000;
    // Köylü kotası dolu olsun ve tüm köylüler görevli olsun ki bot doğrudan Kışla yükseltsin
    while (k2.villagers.length < 18) {
      k2.villagers.push({
        id: `v-bot-${k2.villagers.length}`,
        task: 'wood',
        x: 600,
        y: 600,
        targetX: 600,
        targetY: 600,
        facingLeft: false,
        assignedNodeId: null,
        workTimerMs: 0,
        activity: 'idle',
        carrying: null,
      });
    }
    for (const v of k2.villagers) v.task = 'wood';
    const botDecision = decideBotDecision({
      gameId: KINGDOM_WAR_GAME_ID,
      botId: 'p2',
      publicState: game.getPublicState(state),
      privateState: game.getPrivateState(state, 'p2'),
      now: clock + 5_000,
      rng: () => 0.1,
      memory: new Map(),
      fastMode: true,
    });
    expect(botDecision).toEqual({ kind: 'action', action: { type: 'UPGRADE_BARRACKS' } });

    // Kışla Sv.2 tamamlanınca eğitim süresi ek %15 daha hızlanmalı (TH2 %15 + Kışla2 %15 = %30)
    r = game.handleAction(state, 'p1', { type: 'UPGRADE_BARRACKS' });
    if (r.ok) state = r.state;
    clock += KINGDOM_WAR_BARRACKS_LEVELS[2].upgradeMs;
    state = game.onTick!(state, KINGDOM_WAR_BARRACKS_LEVELS[2].upgradeMs);
    expect(game.getPrivateState(state, 'p1')!.barracksLevel).toBe(2);

    r = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    expect(r.ok).toBe(true);
    if (r.ok) state = r.state;
    expect(game.getPrivateState(state, 'p1')!.barracksQueue[0]!.totalMs).toBe(
      Math.round(KINGDOM_WAR_UNIT_SPECS.infantry.trainMs * 0.85 * 0.85),
    );
  });
});
