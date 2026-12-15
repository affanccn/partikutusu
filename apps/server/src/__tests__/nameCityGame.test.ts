import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  NAME_CITY_FILL_DURATION_MS,
  NAME_CITY_GAME_ID,
  NAME_CITY_LETTERS,
  NAME_CITY_REVEAL_DURATION_MS,
  NAME_CITY_REVIEW_DURATION_MS,
  NAME_CITY_STOP_COUNTDOWN_MS,
  NAME_CITY_TOTAL_ROUNDS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createNameCityGame } from '../games/nameCityGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('İsim Şehir (name-city) birim testleri', () => {
  it('harf havuzunda Ğ, Ö, Ü, J, Ç, Ş, I gibi zor harfler bulunmaz', () => {
    for (const bad of ['Ğ', 'Ö', 'Ü', 'J', 'Ç', 'Ş', 'I']) {
      expect(NAME_CITY_LETTERS).not.toContain(bad);
    }
  });

  it('Dur! geri sayımı, 20/10/5/0 puanlama, çoğunluk itirazı ve gizlilik doğru çalışır', () => {
    let clock = 2_000_000;
    const game = createNameCityGame({
      nextInt: (min) => min,
      now: () => clock,
    });
    let state = game.createInitialState(makePlayers(3));
    const letter = state.letters[0]!;
    const L = letter;

    // p1 tüm kategorileri doldurup Dur! der -> COUNTDOWN (10 sn) başlar
    state = (
      game.handleAction(state, 'p1', {
        type: 'SUBMIT_ENTRIES',
        entries: {
          isim: `${L}li`,
          sehir: `${L}nkara`,
          hayvan: `${L}slan`,
          bitki: `${L}rmut`,
          esya: `${L}nahtar`,
        },
        callStop: true,
      }) as { ok: true; state: typeof state }
    ).state;

    expect(state.phase).toBe('COUNTDOWN');
    expect(state.phaseEndsAt).toBe(clock + NAME_CITY_STOP_COUNTDOWN_MS);

    // Gizlilik: COUNTDOWN aşamasında p1'in yazdıkları publicState ve p2 privateState'inde YOK
    expect(JSON.stringify(game.getPublicState(state))).not.toContain(`${L}rmut`);
    expect(game.getPrivateState(state, 'p2')?.myEntries.isim).toBe('');

    // p2 bazı kategorileri gönderir (isim p1 ile aynı, sehir farklı, hayvan şüpheli)
    state = (
      game.handleAction(state, 'p2', {
        type: 'SUBMIT_ENTRIES',
        entries: {
          isim: `${L}li`,
          sehir: `${L}ntalya`,
          hayvan: `${L}krep`,
          bitki: '',
          esya: '',
        },
        callStop: false,
      }) as { ok: true; state: typeof state }
    ).state;

    // 10 sn dolar, p3 göndermedi (boş) -> REVIEW aşamasına geçer
    clock += NAME_CITY_STOP_COUNTDOWN_MS;
    state = game.onTick!(state, NAME_CITY_STOP_COUNTDOWN_MS);
    expect(state.phase).toBe('REVIEW');

    // p1 ve p3, p2'nin hayvan cevabına itiraz eder (2/2 çoğunluk -> 0 puan!)
    state = (
      game.handleAction(state, 'p1', {
        type: 'TOGGLE_CHALLENGE',
        targetPlayerId: 'p2',
        category: 'hayvan',
      }) as { ok: true; state: typeof state }
    ).state;
    state = (
      game.handleAction(state, 'p3', {
        type: 'TOGGLE_CHALLENGE',
        targetPlayerId: 'p2',
        category: 'hayvan',
      }) as { ok: true; state: typeof state }
    ).state;

    // Herkes REVIEW'i onaylar -> REVEAL
    for (const pid of ['p1', 'p2', 'p3']) {
      state = (
        game.handleAction(state, pid, { type: 'APPROVE_REVIEW' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }

    expect(state.phase).toBe('REVEAL');
    // p1: isim=5 (aynı), sehir=10 (farklı), hayvan=20 (p2 itirazla reddedildi -> tek kalan!), bitki=20, esya=20 -> 75
    // p2: isim=5, sehir=10, hayvan=0 (reddedildi), bitki=0, esya=0 -> 15
    expect(state.scores.p1).toBe(75);
    expect(state.scores.p2).toBe(15);
    expect(state.scores.p3).toBe(0);

    // Kalan 4 turu zaman aşımıyla GAME_OVER'a geçir
    for (let r = 1; r < NAME_CITY_TOTAL_ROUNDS; r += 1) {
      clock += NAME_CITY_REVEAL_DURATION_MS;
      state = game.onTick!(state, NAME_CITY_REVEAL_DURATION_MS);
      expect(state.phase).toBe('FILLING');
      clock += NAME_CITY_FILL_DURATION_MS;
      state = game.onTick!(state, NAME_CITY_FILL_DURATION_MS);
      expect(state.phase).toBe('REVIEW');
      clock += NAME_CITY_REVIEW_DURATION_MS;
      state = game.onTick!(state, NAME_CITY_REVIEW_DURATION_MS);
      expect(state.phase).toBe('REVEAL');
    }

    clock += NAME_CITY_REVEAL_DURATION_MS;
    state = game.onTick!(state, NAME_CITY_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', NAME_CITY_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
