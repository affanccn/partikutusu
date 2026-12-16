import {
  ERROR_CODES,
  HIGHER_LOWER_GAME_ID,
  HIGHER_LOWER_MIXED_CATEGORY_ID,
  HIGHER_LOWER_REVEAL_DURATION_MS,
  createSeededRng,
  getCorrectChoice,
  type GamePlayerInfo,
  type HigherLowerCategoryMeta,
  type HigherLowerItem,
} from '@parti/shared';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config';
import { createHigherLowerGame } from '../games/higherLowerGame';
import { createDefaultGameRegistry } from '../games/registry';
import { AppError, RoomService } from '../rooms/roomService';

const TEST_META_A: HigherLowerCategoryMeta = {
  id: 'test-cat-a',
  title: 'Test Kategori A',
  emoji: '🧪',
  group: 'uzay-bilim',
  question: 'Hangisi daha büyük?',
  higherLabel: 'Daha büyük',
  lowerLabel: 'Daha küçük',
  unit: 'birim',
  formatStyle: 'integer',
  sourceLabel: 'Test Kaynağı',
  asOf: 2024,
  isApproximate: false,
  minRatio: 1.25,
  minItems: 25,
  itemCount: 6,
};

const TEST_META_B: HigherLowerCategoryMeta = {
  ...TEST_META_A,
  id: 'test-cat-b',
  title: 'Test Kategori B',
  emoji: '🔭',
};

const TEST_ITEMS_A: HigherLowerItem[] = [
  { id: 'a1', name: 'Alfa', value: 111, note: 'GİZLİ_NOT_ALFA' },
  { id: 'a2', name: 'Beta', value: 277, note: 'GİZLİ_NOT_BETA' },
  { id: 'a3', name: 'Gama', value: 643, note: 'GİZLİ_NOT_GAMA' },
  { id: 'a4', name: 'Delta', value: 1_517, note: 'GİZLİ_NOT_DELTA' },
  { id: 'a5', name: 'Epsilon', value: 3_891, note: 'GİZLİ_NOT_EPSILON' },
  { id: 'a6', name: 'Zeta', value: 9_413, note: 'GİZLİ_NOT_ZETA' },
];

const TEST_ITEMS_B: HigherLowerItem[] = [
  { id: 'b1', name: 'Bir', value: 100 },
  { id: 'b2', name: 'İki', value: 300 },
  { id: 'b3', name: 'Üç', value: 900 },
  { id: 'b4', name: 'Dört', value: 2_700 },
];

const PLAYERS: GamePlayerInfo[] = [
  { id: 'p1', nickname: 'Ada' },
  { id: 'p2', nickname: 'Mert' },
  { id: 'p3', nickname: 'Ece' },
];

describe('higherLowerGame (multiplayer GameModule)', () => {
  it('never leaks hidden right value, note, or other choices in public/private state during GUESSING', () => {
    let clock = 10_000;
    const mod = createHigherLowerGame({
      rng: createSeededRng(17),
      now: () => clock,
      categoriesMeta: [TEST_META_A],
      itemsByCategory: { 'test-cat-a': TEST_ITEMS_A },
    });

    let state = mod.createInitialState(PLAYERS, {
      categoryId: 'test-cat-a',
      lives: 3,
      turnDurationSeconds: 10,
      maxRounds: 10,
    });

    const pubBefore = mod.getPublicState(state);
    expect(pubBefore.phase).toBe('GUESSING');
    expect(pubBefore.reveal).toBeNull();
    expect(pubBefore.rightCard).not.toHaveProperty('value');
    expect(pubBefore.rightCard).not.toHaveProperty('formattedValue');
    expect(pubBefore.rightCard).not.toHaveProperty('note');

    const pubStr = JSON.stringify(pubBefore);
    expect(pubStr).not.toContain(String(state.rightItem.value));
    if (state.rightItem.note) {
      expect(pubStr).not.toContain(state.rightItem.note);
    }

    // p1 seçim yapınca p2'nin private state'inde ve public state'te p1'in seçimi sızmamalı
    const act1 = mod.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', choice: 'higher' });
    expect(act1.ok).toBe(true);
    if (!act1.ok) return;
    state = act1.state;

    const pubMid = mod.getPublicState(state);
    expect(pubMid.submittedCount).toBe(1);
    expect(JSON.stringify(pubMid)).not.toContain('"higher"');

    const p2Priv = mod.getPrivateState(state, 'p2');
    expect(p2Priv?.myChoice).toBeNull();
    expect(p2Priv?.hasSubmitted).toBe(false);

    const p1Priv = mod.getPrivateState(state, 'p1');
    expect(p1Priv?.myChoice).toBe('higher');
    expect(p1Priv?.hasSubmitted).toBe(true);
    clock += 100;
  });

  it('scores +1 for correct, deducts 1 life for wrong, eliminates at 0 lives, and crowns winner', () => {
    let clock = 50_000;
    const mod = createHigherLowerGame({
      rng: createSeededRng(5),
      now: () => clock,
      categoriesMeta: [TEST_META_A],
      itemsByCategory: { 'test-cat-a': TEST_ITEMS_A },
    });

    let state = mod.createInitialState(PLAYERS.slice(0, 2), {
      categoryId: 'test-cat-a',
      lives: 1,
      turnDurationSeconds: 10,
      maxRounds: 10,
    });

    const correct = getCorrectChoice(state.leftItem.value, state.rightItem.value);
    const wrong = correct === 'higher' ? 'lower' : 'higher';

    const r1 = mod.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', choice: correct });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.state;

    const r2 = mod.handleAction(state, 'p2', { type: 'SUBMIT_GUESS', choice: wrong });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.state;

    expect(state.phase).toBe('REVEAL');
    const pubReveal = mod.getPublicState(state);
    expect(pubReveal.reveal?.rightValue).toBe(state.rightItem.value);
    expect(pubReveal.reveal?.correctChoice).toBe(correct);

    const p1Pub = pubReveal.players.find((p) => p.id === 'p1')!;
    const p2Pub = pubReveal.players.find((p) => p.id === 'p2')!;
    expect(p1Pub.score).toBe(1);
    expect(p1Pub.lives).toBe(1);
    expect(p1Pub.isAlive).toBe(true);
    expect(p2Pub.score).toBe(0);
    expect(p2Pub.lives).toBe(0);
    expect(p2Pub.isAlive).toBe(false);

    // Host NEXT_ROUND ile GAME_OVER'a geçmeli (tek hayatta kalan p1)
    const nextRes = mod.handleAction(state, 'p1', { type: 'NEXT_ROUND' }, { hostPlayerId: 'p1' });
    expect(nextRes.ok).toBe(true);
    if (!nextRes.ok) return;
    state = nextRes.state;

    expect(state.phase).toBe('GAME_OVER');
    expect(mod.isFinished(state)).toBe(true);
    expect(mod.getPublicState(state).winnerIds).toEqual(['p1']);
    clock += 100;
  });

  it('rejects cheat attempts: duplicate submit, eliminated player, expired time, non-host NEXT_ROUND', () => {
    let clock = 100_000;
    const mod = createHigherLowerGame({
      rng: createSeededRng(11),
      now: () => clock,
      categoriesMeta: [TEST_META_A],
      itemsByCategory: { 'test-cat-a': TEST_ITEMS_A },
    });

    let state = mod.createInitialState(PLAYERS, {
      categoryId: 'test-cat-a',
      lives: 1,
      turnDurationSeconds: 10,
      maxRounds: 10,
    });

    // İlk gönderim başarılı
    const first = mod.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', choice: 'higher' });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    state = first.state;

    // İkinci gönderim (duplicate) reddedilmeli
    const dup = mod.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', choice: 'lower' });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.code).toBe(ERROR_CODES.INVALID_ACTION);

    // Süre dolduğunda gönderim reddedilmeli
    clock += 10_000;
    const late = mod.handleAction(state, 'p2', { type: 'SUBMIT_GUESS', choice: 'higher' });
    expect(late.ok).toBe(false);
    if (!late.ok) expect(late.code).toBe(ERROR_CODES.INVALID_ACTION);

    // onTick REVEAL'a geçirir
    state = mod.onTick!(state, 500);
    expect(state.phase).toBe('REVEAL');

    // Host olmayan NEXT_ROUND yapamaz
    const nonHost = mod.handleAction(state, 'p2', { type: 'NEXT_ROUND' }, { hostPlayerId: 'p1' });
    expect(nonHost.ok).toBe(false);
    if (!nonHost.ok) expect(nonHost.code).toBe(ERROR_CODES.NOT_HOST);

    // REVEAL fazında SUBMIT_GUESS reddedilmeli
    const wrongPhase = mod.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', choice: 'higher' });
    expect(wrongPhase.ok).toBe(false);
  });

  it('rejects eliminated player guesses in subsequent rounds and keeps spectators watching', () => {
    let clock = 200_000;
    const mod = createHigherLowerGame({
      rng: createSeededRng(21),
      now: () => clock,
      categoriesMeta: [TEST_META_A],
      itemsByCategory: { 'test-cat-a': TEST_ITEMS_A },
    });

    let state = mod.createInitialState(PLAYERS, {
      categoryId: 'test-cat-a',
      lives: 1,
      turnDurationSeconds: 10,
      maxRounds: 10,
    });

    const correct = getCorrectChoice(state.leftItem.value, state.rightItem.value);
    const wrong = correct === 'higher' ? 'lower' : 'higher';

    state = (
      mod.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', choice: correct }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      mod.handleAction(state, 'p2', { type: 'SUBMIT_GUESS', choice: correct }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      mod.handleAction(state, 'p3', { type: 'SUBMIT_GUESS', choice: wrong }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('REVEAL');

    // REVEAL süresi dolunca 2. tura geç (p1 & p2 hayatta, p3 elendi)
    clock += HIGHER_LOWER_REVEAL_DURATION_MS + 100;
    state = mod.onTick!(state, HIGHER_LOWER_REVEAL_DURATION_MS + 100);
    expect(state.phase).toBe('GUESSING');
    expect(state.roundIndex).toBe(1);

    const p3Attempt = mod.handleAction(state, 'p3', { type: 'SUBMIT_GUESS', choice: 'higher' });
    expect(p3Attempt.ok).toBe(false);
    if (!p3Attempt.ok) expect(p3Attempt.code).toBe(ERROR_CODES.INVALID_ACTION);
  });

  it('handles simultaneous elimination of all players cleanly with shared winners on tie', () => {
    let clock = 300_000;
    const mod = createHigherLowerGame({
      rng: createSeededRng(33),
      now: () => clock,
      categoriesMeta: [TEST_META_A],
      itemsByCategory: { 'test-cat-a': TEST_ITEMS_A },
    });

    let state = mod.createInitialState(PLAYERS.slice(0, 2), {
      categoryId: 'test-cat-a',
      lives: 1,
      turnDurationSeconds: 10,
      maxRounds: 10,
    });

    const wrong =
      getCorrectChoice(state.leftItem.value, state.rightItem.value) === 'higher'
        ? 'lower'
        : 'higher';
    state = (
      mod.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', choice: wrong }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      mod.handleAction(state, 'p2', { type: 'SUBMIT_GUESS', choice: wrong }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('REVEAL');

    clock += HIGHER_LOWER_REVEAL_DURATION_MS;
    state = mod.onTick!(state, HIGHER_LOWER_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(mod.getPublicState(state).winnerIds).toEqual(['p1', 'p2']);
  });

  it('returns identical state reference from onTick when phase timer has not expired', () => {
    const clock = 400_000;
    const mod = createHigherLowerGame({
      rng: createSeededRng(77),
      now: () => clock,
      categoriesMeta: [TEST_META_A],
      itemsByCategory: { 'test-cat-a': TEST_ITEMS_A },
    });

    const state = mod.createInitialState(PLAYERS.slice(0, 2), {
      categoryId: 'test-cat-a',
      lives: 3,
      turnDurationSeconds: 10,
      maxRounds: 10,
    });

    const next = mod.onTick!(state, 500);
    expect(next).toBe(state);
  });

  it('does not stall on temporary disconnect and finishes cleanly on permanent leave', () => {
    const clock = 500_000;
    const mod = createHigherLowerGame({
      rng: createSeededRng(88),
      now: () => clock,
      categoriesMeta: [TEST_META_A],
      itemsByCategory: { 'test-cat-a': TEST_ITEMS_A },
    });

    let state = mod.createInitialState(PLAYERS, {
      categoryId: 'test-cat-a',
      lives: 3,
      turnDurationSeconds: 10,
      maxRounds: 10,
    });

    // p3 geçici olarak koptu -> p1 ve p2 gönderince tur kilitlenmeden REVEAL'a geçmeli
    state = mod.onPlayerLeave!(state, 'p3', false);
    state = (
      mod.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', choice: 'higher' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      mod.handleAction(state, 'p2', { type: 'SUBMIT_GUESS', choice: 'lower' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('REVEAL');

    // p3 geri bağlanınca bağlantılı görünmeli
    state = mod.onPlayerReturn!(state, 'p3');
    expect(mod.getPublicState(state).players.find((p) => p.id === 'p3')?.isConnected).toBe(true);

    // 2 kişilik oyunda biri kalıcı çıkarsa oyun anında GAME_OVER olur
    let twoState = mod.createInitialState(PLAYERS.slice(0, 2), {
      categoryId: 'test-cat-a',
      lives: 3,
      turnDurationSeconds: 10,
      maxRounds: 10,
    });
    twoState = mod.onPlayerLeave!(twoState, 'p2', true);
    expect(twoState.phase).toBe('GAME_OVER');
    expect(mod.getPublicState(twoState).winnerIds).toEqual(['p1']);
  });

  it('rotates categories in karisik (mixed) mode and validates settings properly', () => {
    let clock = 600_000;
    const mod = createHigherLowerGame({
      rng: createSeededRng(101),
      now: () => clock,
      categoriesMeta: [TEST_META_A, TEST_META_B],
      itemsByCategory: {
        'test-cat-a': TEST_ITEMS_A,
        'test-cat-b': TEST_ITEMS_B,
      },
    });

    expect(
      mod.validateSettings!(PLAYERS, {
        categoryId: HIGHER_LOWER_MIXED_CATEGORY_ID,
        lives: 3,
        turnDurationSeconds: 10,
        maxRounds: 20,
      }),
    ).toBeNull();
    expect(
      mod.validateSettings!(PLAYERS, {
        categoryId: 'test-cat-a',
        lives: 3,
        turnDurationSeconds: 10,
        maxRounds: 20,
      }),
    ).toBeNull();
    expect(
      mod.validateSettings!(PLAYERS, {
        categoryId: 'bilinmeyen-kategori',
        lives: 3,
        turnDurationSeconds: 10,
        maxRounds: 20,
      }),
    ).toBeTypeOf('string');

    let state = mod.createInitialState(PLAYERS.slice(0, 2), {
      categoryId: HIGHER_LOWER_MIXED_CATEGORY_ID,
      lives: 5,
      turnDurationSeconds: 10,
      maxRounds: 10,
    });
    const firstCat = state.currentCategoryId;

    const correct = getCorrectChoice(state.leftItem.value, state.rightItem.value);
    state = (
      mod.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', choice: correct }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      mod.handleAction(state, 'p2', { type: 'SUBMIT_GUESS', choice: correct }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    clock += HIGHER_LOWER_REVEAL_DURATION_MS + 10;
    state = mod.onTick!(state, HIGHER_LOWER_REVEAL_DURATION_MS + 10);

    expect(state.phase).toBe('GUESSING');
    expect(state.currentCategoryId).not.toBe(firstCat);
  });

  it('rejects starting with fewer than 2 players via RoomService', () => {
    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig({ maxRooms: 20 }), {}, undefined);
    try {
      service.createRoom('Tek', 's1');
      service.selectGame('s1', HIGHER_LOWER_GAME_ID);
      expect(() => service.startGame('s1')).toThrowError(AppError);
      try {
        service.startGame('s1');
      } catch (err) {
        expect((err as AppError).code).toBe(ERROR_CODES.NOT_ENOUGH_PLAYERS);
      }
    } finally {
      service.destroy();
    }
  });
});
