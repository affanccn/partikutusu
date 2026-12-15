import { describe, expect, it } from 'vitest';
import {
  BOMB_GAME_ID,
  BOMB_INITIAL_LIVES,
  BOMB_MAX_FUSE_MS,
  BOMB_SYLLABLES,
  ERROR_CODES,
  type GamePlayerInfo,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createBombGame } from '../games/bombGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

describe('Bomba (bomb) birim testleri', () => {
  it('hece bankasında en az 40 hece bulunur', () => {
    expect(BOMB_SYLLABLES.length).toBeGreaterThanOrEqual(40);
  });

  it('kelime doğrulama, tekrar kelime reddi, fitil patlamasıyla elenme ve fuseEndsAt gizliliği çalışır', () => {
    let clock = 2_000_000;
    const game = createBombGame({
      nextInt: (_min, max) => max,
      now: () => clock,
      syllables: ['KA'],
    });
    let state = game.createInitialState(makePlayers(2));

    // Gizlilik: public state'te fuseEndsAt bulunmaz
    const pub0 = game.getPublicState(state);
    expect(pub0).not.toHaveProperty('fuseEndsAt');
    expect(JSON.stringify(pub0)).not.toContain('fuseEndsAt');

    const holder0 = state.currentHolderId!;
    const other0 = holder0 === 'p1' ? 'p2' : 'p1';

    // Sırası olmayan gönderemez
    expect(game.handleAction(state, other0, { type: 'SUBMIT_WORD', word: 'kalem' }).ok).toBe(false);

    // Hece içermeyen kelime reddedilir
    expect(game.handleAction(state, holder0, { type: 'SUBMIT_WORD', word: 'elma' }).ok).toBe(false);

    // Geçerli kelime kabul edilir ve bomba diğerine geçer
    state = (
      game.handleAction(state, holder0, { type: 'SUBMIT_WORD', word: 'kalem' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.currentHolderId).toBe(other0);

    // Aynı kelime tekrar kullanılamaz
    expect(game.handleAction(state, other0, { type: 'SUBMIT_WORD', word: 'kalem' }).ok).toBe(false);

    // Fitil 3 kez patlayınca other0 3 canını kaybedip elenir, holder0 kazanır
    for (let i = 0; i < BOMB_INITIAL_LIVES; i += 1) {
      clock += BOMB_MAX_FUSE_MS + 1;
      state = game.onTick!(state, BOMB_MAX_FUSE_MS + 1);
      // Patlama sonrası bomba sırayı değiştirmişse bir sonraki patlamaya kadar sırayı tekrar other0'a getirelim
      if (state.phase === 'PLAYING' && state.currentHolderId === holder0) {
        const res = game.handleAction(state, holder0, {
          type: 'SUBMIT_WORD',
          word: `kale${['ler', 'si', 'cik'][i] ?? 'miz'}`,
        });
        if (res.ok) {
          state = res.state;
        }
      }
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(state.winnerId).toBe(holder0);
    expect(game.isFinished(state)).toBe(true);

    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', BOMB_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
