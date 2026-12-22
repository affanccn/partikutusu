import {
  ERROR_CODES,
  KINGDOM_WAR_GAME_ID,
  KINGDOM_WAR_INITIAL_FOOD,
  KINGDOM_WAR_INITIAL_GOLD,
  KINGDOM_WAR_INITIAL_VILLAGERS,
  KINGDOM_WAR_INITIAL_WOOD,
  KINGDOM_WAR_MAX_BARRACKS_QUEUE,
  KINGDOM_WAR_MAX_POPULATION,
  KINGDOM_WAR_MAX_TRAIN_QUEUE,
  KINGDOM_WAR_RATES_PER_MIN,
  KINGDOM_WAR_TOWN_HALL_LEVELS,
  KINGDOM_WAR_UNIT_SPECS,
  KINGDOM_WAR_VILLAGER_COST_FOOD,
  KINGDOM_WAR_VILLAGER_TRAIN_MS,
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
  { id: 'p1', nickname: 'Fatih' },
  { id: 'p2', nickname: 'Süleyman' },
  { id: 'p3', nickname: 'Kürşad' },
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
    expect(pub.prepDurationSeconds).toBe(300);
    expect(pub.phaseEndsAt).toBe(clock + 300_000);
    expect(pub.players).toHaveLength(3);
    expect(new Set(pub.players.map((p) => p.factionColor)).size).toBe(3);

    const p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.resources).toEqual({
      wood: KINGDOM_WAR_INITIAL_WOOD,
      gold: KINGDOM_WAR_INITIAL_GOLD,
      food: KINGDOM_WAR_INITIAL_FOOD,
    });
    expect(p1.buildings.map((b) => b.kind)).toEqual(['town_hall', 'barracks']);
    expect(p1.villagers).toHaveLength(KINGDOM_WAR_INITIAL_VILLAGERS);
    expect(p1.soldiers).toHaveLength(0);
    expect(p1.taskCounts).toEqual({ idle: 5, wood: 0, gold: 0, food: 0 });
    expect(p1.unitCounts).toEqual({ infantry: 0, archer: 0, lancer: 0 });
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
        KINGDOM_WAR_UNIT_SPECS.archer.wood -
        KINGDOM_WAR_UNIT_SPECS.lancer.wood, // 300 - 35 - 20 = 245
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
      max: 30,
      villagers: 5,
      soldiers: 0,
      queued: 3,
    });

    // 14.5 sn -> henüz kimse doğmadı
    clock += 14_500;
    state = game.onTick!(state, 14_500);
    expect(game.getPrivateState(state, 'p1')!.soldiers).toHaveLength(0);

    // +500 ms (toplam 15 sn) -> Piyade doğmalı
    clock += 500;
    state = game.onTick!(state, 500);
    let p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.unitCounts).toEqual({ infantry: 1, archer: 0, lancer: 0 });
    expect(p1.barracksQueue).toHaveLength(2);
    expect(p1.barracksQueue[0]!.unitType).toBe('archer');
    expect(p1.barracksQueue[0]!.remainingMs).toBe(20_000);

    // +20 sn -> Okçu doğmalı
    clock += 20_000;
    state = game.onTick!(state, 20_000);
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.unitCounts).toEqual({ infantry: 1, archer: 1, lancer: 0 });
    expect(p1.barracksQueue).toHaveLength(1);
    expect(p1.barracksQueue[0]!.unitType).toBe('lancer');

    // +18 sn -> Mızraklı doğmalı, sonra yürüyüp kışla önünde saf tutmalı
    clock += 18_000;
    state = game.onTick!(state, 18_000);
    clock += 4_000;
    state = game.onTick!(state, 4_000);

    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.unitCounts).toEqual({ infantry: 1, archer: 1, lancer: 1 });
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

  it('ortak 30 nüfus sınırını (köylü + asker + kuyruklar) hem köylü hem asker üretiminde uygular', () => {
    let clock = 10_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2));

    // Bol kaynak ver ve 25 birim daha üreterek 5 + 25 = 30 nüfusa ulaş
    const k = state.kingdomsByPlayerId['p1']!;
    k.foodUnits = 5_000 * 6_000_000;
    k.woodUnits = 5_000 * 6_000_000;
    k.goldUnits = 5_000 * 6_000_000;

    // 10 köylü (5+10=15) + 12 asker (15+12=27) üret, paralel kuyruklarla 30'a tamamla
    for (let batch = 0; batch < 2; batch += 1) {
      for (let i = 0; i < 5; i += 1) {
        const rv = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
        expect(rv.ok).toBe(true);
        if (rv.ok) state = rv.state;
        const ru = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
        expect(ru.ok).toBe(true);
        if (ru.ok) state = ru.state;
      }
      // Köylü (5*10s=50s) ve Piyade (5*15s=75s) paralel tamamlanır
      clock += 75_000;
      state = game.onTick!(state, 75_000);
    }

    // Şu an 15 köylü + 10 asker = 25 nüfus
    let p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.population).toEqual({ used: 25, max: 30, villagers: 15, soldiers: 10, queued: 0 });

    // 3 köylü + 2 okçu kuyruğa al -> 25 + 5 = 30 nüfus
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
    expect(p1.population.used).toBe(30);

    // 31. köylü ve 31. asker reddedilmeli
    const overVillager = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(overVillager.ok).toBe(false);
    if (!overVillager.ok) expect(overVillager.message).toContain('30');

    const overSoldier = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'lancer' });
    expect(overSoldier.ok).toBe(false);
    if (!overSoldier.ok) expect(overSoldier.message).toContain('30');

    // Kışladan 1 okçu iptal edilince nüfus 29'a düşer ve yeni bir mızraklı alınabilir
    const canceled = game.handleAction(state, 'p1', { type: 'CANCEL_UNIT_TRAIN' });
    expect(canceled.ok).toBe(true);
    if (canceled.ok) state = canceled.state;

    const addLancer = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'lancer' });
    expect(addLancer.ok).toBe(true);
    if (addLancer.ok) state = addLancer.state;
    expect(game.getPrivateState(state, 'p1')!.population.used).toBe(30);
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

    clock += 15_000;
    state = game.onTick!(state, 15_000);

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

    // 15 sn ilerlet -> hem köylü (10 sn) hem piyade (15 sn) kopma sırasında tamamlansın
    const mod = registry.get(KINGDOM_WAR_GAME_ID)!;
    roomBefore.gameState = mod.onTick!(roomBefore.gameState, 15_000);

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

  it('hazırlık süresi dolunca GAME_OVER olur, finalSummary askerleri ve sıralamayı doğru içerir', () => {
    let clock = 100_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2), { prepDurationSeconds: 180 });

    for (let i = 0; i < 2; i += 1) {
      const r = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task: 'gold', delta: 1 });
      if (r.ok) state = r.state;
    }
    const u = game.handleAction(state, 'p1', { type: 'TRAIN_UNIT', unitType: 'infantry' });
    if (u.ok) state = u.state;

    clock += 180_000;
    state = game.onTick!(state, 180_000);

    expect(game.isFinished(state)).toBe(true);
    const pub = game.getPublicState(state);
    expect(pub.phase).toBe('GAME_OVER');
    expect(pub.winnerIds).toEqual(['p1']);
    expect(pub.finalSummary).toHaveLength(2);
    expect(pub.finalSummary![0]!.playerId).toBe('p1');
    expect(pub.finalSummary![0]!.soldierCount).toBe(1);
    expect(pub.finalSummary![0]!.unitCounts).toEqual({ infantry: 1, archer: 0, lancer: 0 });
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

  it('özellik bayrağı (ENABLE_KINGDOM_WAR): yerelde açık, üretimde varsayılan gizli ve kayıt defterinden dışlanabilir', () => {
    const devCfg = parseServerEnv({ NODE_ENV: 'development' });
    expect(devCfg.enableKingdomWar).toBe(true);

    const prodDefaultCfg = parseServerEnv({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://partikutusu.vercel.app',
    });
    expect(prodDefaultCfg.enableKingdomWar).toBe(false);

    const prodOverrideCfg = parseServerEnv({
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://partikutusu.vercel.app',
      ENABLE_KINGDOM_WAR: 'true',
    });
    expect(prodOverrideCfg.enableKingdomWar).toBe(true);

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
    let state = game.createInitialState(PLAYERS.slice(0, 2), { prepDurationSeconds: 420 });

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
    expect(p1.population.max).toBe(40);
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
    expect(p1.population.max).toBe(50);
    expect(p1.gatherBonusPct).toBe(20);

    // Sv.3 (+%20) toplama hızı: 1 odun işçisi 1 dk'da tam 36 odun üretmeli
    const woodBeforeLv3 = p1.resources.wood;
    for (let i = 0; i < 120; i += 1) {
      clock += 500;
      state = game.onTick!(state, 500);
    }
    expect(game.getPrivateState(state, 'p1')!.resources.wood).toBe(woodBeforeLv3 + 36);

    // Sv.3 üstüne yükseltme reddedilmeli
    const overMax = game.handleAction(state, 'p1', { type: 'UPGRADE_TOWN_HALL' });
    expect(overMax.ok).toBe(false);

    // Gizlilik: townHallUpgrade ve townHallLevel hazırlık fazında publicState'e sızmamalı
    const pubJson = JSON.stringify(game.getPublicState(state));
    expect(pubJson).not.toContain('townHallUpgrade');
    expect(pubJson).not.toContain('gatherBonusPct');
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
});
