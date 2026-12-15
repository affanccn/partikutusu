import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  WATER_FIGHT_GAME_ID,
  WATER_FIGHT_MAX_WET,
  WATER_FIGHT_RESULT_DURATION_MS,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { computeSafeMargin, createWaterFightGame } from '../games/waterFightGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Su Savaşı (water-fight) birim testleri', () => {
  it('gizli planlama, eşzamanlı atış, daralan alan ve eleme akışı çalışır', () => {
    let clock = 8_000_000;
    const game = createWaterFightGame({ now: () => clock });
    const players = makePlayers(3); // p1:(0,0), p2:(4,4), p3:(4,0)
    let state = game.createInitialState(players);

    expect(state.phase).toBe('PLANNING');
    expect(computeSafeMargin(1)).toBe(0);
    expect(computeSafeMargin(4)).toBe(1);

    // Tur 1: p1 yerinde kalıp sağa ateş eder (y=0 hattındaki p3'ü vurur!)
    state = (
      game.handleAction(state, 'p1', {
        type: 'SUBMIT_MOVE',
        move: 'STAY',
        shootDir: 'RIGHT',
      }) as { ok: true; state: typeof state }
    ).state;

    // Gizlilik: p1'in hamlesi public state'e veya p2'nin private state'ine sızmaz
    const pubMid = game.getPublicState(state);
    expect(pubMid.turnSummary).toBeNull();
    expect(pubMid.submittedCount).toBe(1);
    expect(game.getPrivateState(state, 'p1')?.myShootDir).toBe('RIGHT');
    expect(game.getPrivateState(state, 'p2')?.myShootDir).toBeNull();

    // p2 yerinde kalır ve sola ateş eder; p3 sola yürüyüp sola ateş eder (y=0'da kalır)
    state = (
      game.handleAction(state, 'p2', {
        type: 'SUBMIT_MOVE',
        move: 'STAY',
        shootDir: 'LEFT',
      }) as { ok: true; state: typeof state }
    ).state;
    state = (
      game.handleAction(state, 'p3', {
        type: 'SUBMIT_MOVE',
        move: 'LEFT',
        shootDir: 'LEFT',
      }) as { ok: true; state: typeof state }
    ).state;

    // İki kişi karşılıklı vurulmuş olmalı (p1 sağa p3'ü vurur, p3 sola p1'i vurur)
    expect(state.phase).toBe('TURN_RESULT');
    expect(state.wetCountByPlayerId.p3).toBe(1);
    expect(state.wetCountByPlayerId.p1).toBe(1);
    expect(state.wetCountByPlayerId.p2).toBe(0);

    // Tur 2 ve Tur 3'te p1 ve p3 tekrar birbirini vurarak max ıslaklığa (3) ulaşır -> p2 tek kalır -> GAME_OVER
    for (let t = 2; t <= WATER_FIGHT_MAX_WET; t += 1) {
      clock += WATER_FIGHT_RESULT_DURATION_MS;
      state = game.onTick!(state, WATER_FIGHT_RESULT_DURATION_MS);
      expect(state.phase).toBe('PLANNING');

      state = (
        game.handleAction(state, 'p1', {
          type: 'SUBMIT_MOVE',
          move: 'STAY',
          shootDir: 'RIGHT',
        }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      state = (
        game.handleAction(state, 'p2', { type: 'SUBMIT_MOVE', move: 'STAY', shootDir: 'LEFT' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      state = (
        game.handleAction(state, 'p3', { type: 'SUBMIT_MOVE', move: 'STAY', shootDir: 'LEFT' }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);
    const pubEnd = game.getPublicState(state);
    expect(pubEnd.players.find((p) => p.id === 'p2')?.isAlive).toBe(true);
    expect(pubEnd.players.find((p) => p.id === 'p1')?.isAlive).toBe(false);
  });

  it('yetersiz oyuncuda başlatmaz', () => {
    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', WATER_FIGHT_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
