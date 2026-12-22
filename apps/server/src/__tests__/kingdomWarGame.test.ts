import {
  ERROR_CODES,
  KINGDOM_WAR_GAME_ID,
  KINGDOM_WAR_INITIAL_FOOD,
  KINGDOM_WAR_INITIAL_GOLD,
  KINGDOM_WAR_INITIAL_VILLAGERS,
  KINGDOM_WAR_INITIAL_WOOD,
  KINGDOM_WAR_MAX_TRAIN_QUEUE,
  KINGDOM_WAR_RATES_PER_MIN,
  KINGDOM_WAR_VILLAGER_COST_FOOD,
  KINGDOM_WAR_VILLAGER_TRAIN_MS,
  type GamePlayerInfo,
  type KingdomWarPrivateState,
} from '@parti/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config';
import { createKingdomWarGame } from '../games/kingdomWarGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

const PLAYERS: GamePlayerInfo[] = [
  { id: 'p1', nickname: 'Fatih' },
  { id: 'p2', nickname: 'Süleyman' },
  { id: 'p3', nickname: 'Kürşad' },
];

describe('Krallıkların Savaşı (kingdom-war) — Sunucu Otoriteli Ekonomi Motoru', () => {
  const servicesToDestroy: RoomService[] = [];

  afterEach(() => {
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
  });

  it('başlangıç krallığını doğru kurar: 1 yönetim binası, 1 kışla, 5 boş köylü, 300 odun, 200 altın, 300 yiyecek ve 5 dk süre', () => {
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
    expect(p1.taskCounts).toEqual({ idle: 5, wood: 0, gold: 0, food: 0, build: 0 });
    expect(p1.ratesPerMin).toEqual({ wood: 0, gold: 0, food: 0 });
    expect(p1.trainingQueue).toHaveLength(0);
    expect(game.isFinished(state)).toBe(false);
  });

  it('köylü ataması sonrası kişi başı dakikalık üretim oranlarını tam hesaplar (odun 30, altın 24, yiyecek 36)', () => {
    let clock = 500_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2));

    // p1: 1 odun, 1 altın, 1 yiyecek, 1 inşaat, 1 boşta
    for (const task of ['wood', 'gold', 'food', 'build'] as const) {
      const res = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task, delta: 1 });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }

    const before = game.getPrivateState(state, 'p1')!;
    expect(before.taskCounts).toEqual({ idle: 1, wood: 1, gold: 1, food: 1, build: 1 });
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

    // p2 hiçbir köylü atamadı -> kaynakları sabit kalmalı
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

    // İlk eğitim: 300 -> 250 yiyecek
    const train1 = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(train1.ok).toBe(true);
    if (train1.ok) state = train1.state;

    let p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.resources.food).toBe(KINGDOM_WAR_INITIAL_FOOD - KINGDOM_WAR_VILLAGER_COST_FOOD);
    expect(p1.trainingQueue).toHaveLength(1);
    expect(p1.trainingQueue[0]!.remainingMs).toBe(KINGDOM_WAR_VILLAGER_TRAIN_MS);

    // 5 sn ilerle -> henüz 5 köylü, kalan 5 sn
    clock += 5_000;
    state = game.onTick!(state, 5_000);
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.villagers).toHaveLength(5);
    expect(p1.trainingQueue[0]!.remainingMs).toBe(5_000);

    // 5 sn daha ilerle -> 6. köylü doğmalı, kuyruk boşalmalı
    clock += 5_000;
    state = game.onTick!(state, 5_000);
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.villagers).toHaveLength(6);
    expect(p1.trainingQueue).toHaveLength(0);

    // Kuyruk üst sınırını (5) doldur -> 250 - 250 = 0 yiyecek
    for (let i = 0; i < KINGDOM_WAR_MAX_TRAIN_QUEUE; i += 1) {
      const r = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
      expect(r.ok).toBe(true);
      if (r.ok) state = r.state;
    }

    // 6. sıraya alma reddedilmeli (kuyruk dolu)
    const overflow = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) {
      expect(overflow.code).toBe(ERROR_CODES.INVALID_ACTION);
    }

    // Son eğitimi iptal et -> 50 yiyecek iade edilmeli
    const canceled = game.handleAction(state, 'p1', { type: 'CANCEL_TRAIN' });
    expect(canceled.ok).toBe(true);
    if (canceled.ok) state = canceled.state;
    p1 = game.getPrivateState(state, 'p1')!;
    expect(p1.trainingQueue).toHaveLength(KINGDOM_WAR_MAX_TRAIN_QUEUE - 1);
    expect(p1.resources.food).toBe(50);

    // Yiyeceği bitirip 50 yiyecekle bir daha al -> 0 yiyecek kalınca yeni eğitim reddedilmeli
    const trainAgain = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(trainAgain.ok).toBe(true);
    if (trainAgain.ok) state = trainAgain.state;

    // 10 sn geçirip kuyrukta 1 boş yer aç ama yiyecek hâlâ 0
    clock += 10_000;
    state = game.onTick!(state, 10_000);
    const noFood = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(noFood.ok).toBe(false);
    if (!noFood.ok) {
      expect(noFood.message).toContain('50');
    }
  });

  it('gizlilik sızıntısı yok: her oyuncu yalnızca kendi krallığını görür, public state rakip ekonomisini sızdırmaz', () => {
    let clock = 20_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS);

    // p1 köylü atayıp eğitim başlatsın, p2 hiçbir şey yapmasın
    const a1 = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task: 'gold', delta: 1 });
    expect(a1.ok).toBe(true);
    if (a1.ok) state = a1.state;
    const a2 = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
    expect(a2.ok).toBe(true);
    if (a2.ok) state = a2.state;

    clock += 5_000;
    state = game.onTick!(state, 5_000);

    const pub = game.getPublicState(state);
    expect(pub.finalSummary).toBeNull();
    const pubJson = JSON.stringify(pub);
    expect(pubJson).not.toContain('woodUnits');
    expect(pubJson).not.toContain('goldUnits');
    expect(pubJson).not.toContain('foodUnits');
    expect(pubJson).not.toContain('trainingQueue');
    expect(pubJson).not.toContain('villagers');
    expect(pubJson).not.toContain('ratesPerMin');

    const p1Priv = game.getPrivateState(state, 'p1')!;
    const p2Priv = game.getPrivateState(state, 'p2')!;
    expect(p1Priv.playerId).toBe('p1');
    expect(p2Priv.playerId).toBe('p2');
    expect(p1Priv.trainingQueue).toHaveLength(1);
    expect(p2Priv.trainingQueue).toHaveLength(0);
    expect(p1Priv.taskCounts.gold).toBe(1);
    expect(p2Priv.taskCounts.gold).toBe(0);

    // Yabancı oyuncu kimliği için null dönmeli
    expect(game.getPrivateState(state, 'unknown-player')).toBeNull();
  });

  it('bağlantı kopunca durum korunur ve üretim sürer; RoomService ile yeniden bağlanınca krallık geri yüklenir', () => {
    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig({ maxRooms: 20 }));
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Fatih', 'sock-1');
    const p2 = service.joinRoom(p1.roomCode, 'Süleyman', 'sock-2');
    service.setReady('sock-2', true);
    service.selectGame('sock-1', KINGDOM_WAR_GAME_ID);
    service.startGame('sock-1');

    // p2 köylüsünü yiyeceğe atasın ve yeni köylü eğitsin
    service.handleGameAction('sock-2', { type: 'ADJUST_TASK', task: 'food', delta: 1 });
    service.handleGameAction('sock-2', { type: 'TRAIN_VILLAGER' });

    const roomBefore = service.getRoom(p1.roomCode)!;
    const token2 = roomBefore.players.get(p2.playerId)!.sessionToken;

    // p2'nin bağlantısı geçici olarak kopsun
    service.handleDisconnect('sock-2');

    // Oyun devam ederken onTick çalışsın (10 sn ileri)
    const mod = registry.get(KINGDOM_WAR_GAME_ID)!;
    roomBefore.gameState = mod.onTick!(roomBefore.gameState, 10_000);

    // p2 yeniden bağlansın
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
    expect(restoredPriv.villagers).toHaveLength(6); // Eğitim kopma sırasında tamamlandı
    expect(restoredPriv.taskCounts.food).toBe(1);
    expect(restoredPriv.resources.food).toBeGreaterThan(250); // 250 + 6 yiyecek üretimi
  });

  it('5 dakikalık hazırlık süresi dolunca GAME_OVER olur, finalSummary ve sıralama doğru hesaplanır', () => {
    let clock = 100_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2), { prepDurationSeconds: 180 });

    // p1 iki köylüyü altına atasın, p2 boşta kalsın
    for (let i = 0; i < 2; i += 1) {
      const r = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task: 'gold', delta: 1 });
      if (r.ok) state = r.state;
    }

    // 180 sn dolsun
    clock += 180_000;
    state = game.onTick!(state, 180_000);

    expect(game.isFinished(state)).toBe(true);
    const pub = game.getPublicState(state);
    expect(pub.phase).toBe('GAME_OVER');
    expect(pub.winnerIds).toEqual(['p1']);
    expect(pub.finalSummary).toHaveLength(2);
    expect(pub.finalSummary![0]!.playerId).toBe('p1');
    expect(pub.finalSummary![0]!.gold).toBe(200 + 2 * 24 * 3); // 3 dakikada 2 köylü = +144 altın

    const standings = game.getFinalStandings(state);
    expect(standings[0]).toMatchObject({ playerId: 'p1', rank: 1 });
    expect(standings[1]).toMatchObject({ playerId: 'p2', rank: 2 });

    // GAME_OVER sonrası yeni komut reddedilmeli ve tick aynı referansı dönmeli
    const afterEndAction = game.handleAction(state, 'p1', { type: 'TRAIN_VILLAGER' });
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

  it('haritadan belirli köylüyü belirli düğüme atama (ASSIGN_VILLAGER) ve geçersiz komut reddi çalışır', () => {
    const clock = 30_000;
    const game = createKingdomWarGame({ now: () => clock });
    let state = game.createInitialState(PLAYERS.slice(0, 2));

    const firstVillager = game.getPrivateState(state, 'p1')!.villagers[0]!;
    const assign = game.handleAction(state, 'p1', {
      type: 'ASSIGN_VILLAGER',
      villagerId: firstVillager.id,
      task: 'wood',
      nodeId: 'wood-3',
    });
    expect(assign.ok).toBe(true);
    if (assign.ok) state = assign.state;

    const updated = game.getPrivateState(state, 'p1')!.villagers[0]!;
    expect(updated.task).toBe('wood');
    expect(updated.assignedNodeId).toBe('wood-3');
    expect(updated.activity).toBe('moving_to_node');

    // Boşta köylü yokken delta +1 reddedilmeli
    for (let i = 0; i < 4; i += 1) {
      const r = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task: 'food', delta: 1 });
      if (r.ok) state = r.state;
    }
    const noIdle = game.handleAction(state, 'p1', { type: 'ADJUST_TASK', task: 'gold', delta: 1 });
    expect(noIdle.ok).toBe(false);
    if (!noIdle.ok) {
      expect(noIdle.code).toBe(ERROR_CODES.INVALID_ACTION);
    }

    // Olmayan köylü kimliği reddedilmeli
    const badVillager = game.handleAction(state, 'p1', {
      type: 'ASSIGN_VILLAGER',
      villagerId: 'nonexistent',
      task: 'wood',
    });
    expect(badVillager.ok).toBe(false);
  });
});
