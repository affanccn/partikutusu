import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  WHO_AM_I_CATEGORIES,
  WHO_AM_I_CHARACTERS,
  WHO_AM_I_GAME_ID,
  type GamePlayerInfo,
  type WhoAmICharacter,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createWhoAmIGame } from '../games/whoAmIGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

const FIXED_CHARS: WhoAmICharacter[] = [
  {
    id: 'c1',
    name: 'Mustafa Kemal Atatürk',
    aliases: ['Atatürk'],
    category: 'Ünlü & Tarihi',
  },
  { id: 'c2', name: 'Örümcek Adam', aliases: ['Spiderman'], category: 'Kurgusal Karakter' },
  { id: 'c3', name: 'Penguen', category: 'Meslek & Hayvan' },
  { id: 'c4', name: 'Çaydanlık', category: 'Günlük Nesne' },
];

describe('Kimim Ben? (who-am-i) birim testleri', () => {
  it('karakter bankasında 4 kategoride 60 karakter bulunur ve ters gizlilik kuralı korunur', () => {
    expect(WHO_AM_I_CHARACTERS.length).toBeGreaterThanOrEqual(60);
    expect(WHO_AM_I_CATEGORIES).toHaveLength(4);
    for (const cat of WHO_AM_I_CATEGORIES) {
      expect(WHO_AM_I_CHARACTERS.filter((c) => c.category === cat).length).toBeGreaterThanOrEqual(
        15,
      );
    }

    const clock = 3_000_000;
    const game = createWhoAmIGame({
      nextInt: (min) => min,
      now: () => clock,
      characters: FIXED_CHARS,
    });
    const state = game.createInitialState(makePlayers(3), {
      category: 'all',
      turnDurationSeconds: 60,
      maxWrongGuesses: 2,
    });

    const pub = game.getPublicState(state);
    expect(pub.players.every((p) => p.revealedCharacter === null)).toBe(true);

    // Ters gizlilik: p1 diğerlerinin karakterini görür ama KENDİ karakterini göremez!
    const p1Char = state.charactersByPlayerId.p1!;
    const p2Char = state.charactersByPlayerId.p2!;
    const p3Char = state.charactersByPlayerId.p3!;
    const p1Priv = game.getPrivateState(state, 'p1')!;
    expect(p1Priv.myRevealedCharacter).toBeNull();
    expect(p1Priv.otherCharactersByPlayerId.p1).toBeUndefined();
    expect(p1Priv.otherCharactersByPlayerId.p2?.name).toBe(p2Char.name);
    expect(p1Priv.otherCharactersByPlayerId.p3?.name).toBe(p3Char.name);
    expect(JSON.stringify(p1Priv)).not.toContain(p1Char.name);
  });

  it('alias tahmini, sıra geçişi, yanlış hakla elenme, host onayı ve yetersiz oyuncu reddi çalışır', () => {
    let clock = 3_000_000;
    const game = createWhoAmIGame({
      nextInt: (_min, max) => max,
      now: () => clock,
      characters: FIXED_CHARS,
    });
    let state = game.createInitialState(makePlayers(3), {
      category: 'all',
      turnDurationSeconds: 45,
      maxWrongGuesses: 2,
    });

    // p1 yanlış tahmin -> hak 1/2, sıra p2'ye geçer
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', text: 'Yanlış İsim' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.wrongGuessesByPlayerId.p1).toBe(1);
    expect(state.currentTurnPlayerId).toBe('p2');

    // p2 sırasını geçirir -> p3
    state = (
      game.handleAction(state, 'p2', { type: 'END_TURN' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.currentTurnPlayerId).toBe('p3');

    // p3 süre dolunca sıra p1'e döner
    clock += 45_000;
    state = game.onTick!(state, 45_000);
    expect(state.currentTurnPlayerId).toBe('p1');

    // p1 kendi karakterinin adı veya alias'ıyla doğru bilir
    const p1Char = state.charactersByPlayerId.p1!;
    const guessText = p1Char.aliases?.[0] ?? p1Char.name;
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_GUESS', text: guessText }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.scores.p1).toBe(100);
    expect(state.solvedRankByPlayerId.p1).toBe(1);
    expect(state.currentTurnPlayerId).toBe('p2');

    // Host sözlü tahmini onaylayabilir -> yalnızca 1 aktif çözemeyen kaldığından GAME_OVER
    state = (
      game.handleAction(state, 'p1', { type: 'HOST_APPROVE_GUESS' }, { hostPlayerId: 'p1' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.scores.p2).toBe(80);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);

    // Yetersiz oyuncuyla başlamaz
    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    const s1 = service.createRoom('Ali', 's1');
    service.joinRoom(s1.roomCode, 'Veli', 's2');
    service.setReady('s2', true);
    service.selectGame('s1', WHO_AM_I_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
