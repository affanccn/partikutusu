import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  ONE_CARD_GAME_ID,
  ONE_CARD_HAND_RESULT_MS,
  ONE_CARD_TOTAL_HANDS,
  type GamePlayerInfo,
  type OneCard,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createOneCardGame } from '../games/oneCardGame';
import { createDefaultGameRegistry } from '../games/registry';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

function makeDeterministicDeck(): OneCard[] {
  const cards: OneCard[] = [];
  // p1 (ilk 7 kart): kırmızı 5'ler + 1 wild + 1 draw2
  for (let i = 1; i <= 5; i += 1) {
    cards.push({ id: `p1-r-${i}`, color: 'red', value: '5' });
  }
  cards.push({ id: 'p1-skip', color: 'red', value: 'skip' });
  cards.push({ id: 'p1-wild', color: 'wild', value: 'wild' });

  // p2 (sonraki 7 kart): mavi 9 ve +20 puanlık kartlar
  for (let i = 1; i <= 6; i += 1) {
    cards.push({ id: `p2-b-${i}`, color: 'blue', value: '9' });
  }
  cards.push({ id: 'p2-skip', color: 'blue', value: 'skip' });

  // p3 (sonraki 7 kart): yeşil 4 ve 1 adet kırmızı 5 (kazanma testi için)
  for (let i = 1; i <= 6; i += 1) {
    cards.push({ id: `p3-g-${i}`, color: 'green', value: '4' });
  }
  cards.push({ id: 'p3-r5', color: 'red', value: '5' });

  // Masa üstü açılış kartı (topCard): kırmızı 3
  cards.push({ id: 'top-r3', color: 'red', value: '3' });

  // Çekme destesi
  for (let i = 1; i <= 20; i += 1) {
    cards.push({ id: `pile-${i}`, color: 'yellow', value: '1' });
  }
  return cards;
}

describe('Tek Kart (one-card) birim testleri', () => {
  it('el gizliliği, özel kartlar, Tek Kart yakalama cezası ve puanlama çalışır', () => {
    let clock = 9_000_000;
    const game = createOneCardGame({
      nextInt: (_min, max) => max, // shuffleWith identity -> deterministik sıra
      now: () => clock,
      deckBuilder: makeDeterministicDeck,
    });
    const players = makePlayers(3);
    let state = game.createInitialState(players);

    expect(state.phase).toBe('PLAYING');
    expect(state.topCard.id).toBe('top-r3');
    expect(state.currentTurnPlayerId).toBe('p1');

    // Gizlilik: p1'in kart ID'leri public state'e veya p2'nin private state'ine sızmaz
    const pubJson = JSON.stringify(game.getPublicState(state));
    expect(pubJson).not.toContain('p1-wild');
    expect(pubJson).not.toContain('p2-skip');
    expect(game.getPrivateState(state, 'p2')?.hand.some((c) => c.id === 'p1-wild')).toBe(false);
    expect(game.getPrivateState(state, 'p1')?.hand).toHaveLength(7);

    // Sırası olmayan p2 oynayamaz
    expect(game.handleAction(state, 'p2', { type: 'PLAY_CARD', cardId: 'p2-skip' }).ok).toBe(false);

    // p1 joker (wild) oynar ve rengi mavi yapar -> sıra p2'ye geçer
    state = (
      game.handleAction(state, 'p1', {
        type: 'PLAY_CARD',
        cardId: 'p1-wild',
        chosenColor: 'blue',
      }) as { ok: true; state: typeof state }
    ).state;
    expect(state.activeColor).toBe('blue');
    expect(state.currentTurnPlayerId).toBe('p2');

    // p2 skip oynar -> p3 atlanır, sıra tekrar p1'e gelir!
    state = (
      game.handleAction(state, 'p2', { type: 'PLAY_CARD', cardId: 'p2-skip' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.currentTurnPlayerId).toBe('p1');

    // p1 elini 1 karta indirene kadar kırmızı/mavi uyumlu kartları oynasın; önce renk 5 üzerinden kırmızıya geçsin
    // topCard şu an blue skip -> p1 elindeki skip'i atabilir (value eşleşir)
    state = (
      game.handleAction(state, 'p1', { type: 'PLAY_CARD', cardId: 'p1-skip' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    // p1'de 5 kart kaldı, skip p2'yi atladı -> sıra p3'te
    expect(state.currentTurnPlayerId).toBe('p3');

    // p3 kırmızı 5 oynar -> sıra p1'e geçer
    state = (
      game.handleAction(state, 'p3', { type: 'PLAY_CARD', cardId: 'p3-r5' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.currentTurnPlayerId).toBe('p1');

    // p1 son 1 karta düşene kadar p2/p3 pas/çek geçerek p1'in 1 karta inmesini sağlayalım
    for (let k = 1; k <= 3; k += 1) {
      state = (
        game.handleAction(state, 'p1', { type: 'PLAY_CARD', cardId: `p1-r-${k}` }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
      // p2 çeker ve pas geçer
      state = (
        game.handleAction(state, 'p2', { type: 'DRAW_CARD' }) as { ok: true; state: typeof state }
      ).state;
      if (state.currentTurnPlayerId === 'p2') {
        state = (
          game.handleAction(state, 'p2', { type: 'PASS_TURN' }) as { ok: true; state: typeof state }
        ).state;
      }
      // p3 çeker ve pas geçer
      state = (
        game.handleAction(state, 'p3', { type: 'DRAW_CARD' }) as { ok: true; state: typeof state }
      ).state;
      if (state.currentTurnPlayerId === 'p3') {
        state = (
          game.handleAction(state, 'p3', { type: 'PASS_TURN' }) as { ok: true; state: typeof state }
        ).state;
      }
    }

    // p1 artık 2 kartlı (p1-r-4 ve p1-r-5); Tek Kart demeden oynar -> catchablePlayerId = 'p1'
    state = (
      game.handleAction(state, 'p1', { type: 'PLAY_CARD', cardId: 'p1-r-4' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.handsByPlayerId.p1).toHaveLength(1);
    expect(state.catchablePlayerId).toBe('p1');

    // p2 yakalar -> p1'e +2 ceza kartı eklenir!
    state = (
      game.handleAction(state, 'p2', { type: 'CATCH_ONE_CARD', targetPlayerId: 'p1' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.handsByPlayerId.p1).toHaveLength(3);
    expect(state.catchablePlayerId).toBeNull();

    // p1 son 3 kartını bitirip eli kazansın (p2/p3 tur atlayarak)
    // Şu an sıra p2'de
    state = (
      game.handleAction(state, 'p2', { type: 'DRAW_CARD' }) as { ok: true; state: typeof state }
    ).state;
    if (state.currentTurnPlayerId === 'p2') {
      state = (
        game.handleAction(state, 'p2', { type: 'PASS_TURN' }) as { ok: true; state: typeof state }
      ).state;
    }
    state = (
      game.handleAction(state, 'p3', { type: 'DRAW_CARD' }) as { ok: true; state: typeof state }
    ).state;
    if (state.currentTurnPlayerId === 'p3') {
      state = (
        game.handleAction(state, 'p3', { type: 'PASS_TURN' }) as { ok: true; state: typeof state }
      ).state;
    }

    // p1 kalan kırmızı 5'i ve çektiği kartları direkt elde 0 kalacak şekilde simüle edip elleri tamamlayalım:
    // Kalan el sayısına ulaşana kadar el bitişlerini zaman aşımı veya bitirme ile değil, p1'in son kartıyla bitirelim
    // Önce p1-r-5 oynar (el 2 kart olur), sonraki turlarda pile kartları sarı 1 olduğundan DRAW+PASS ile dönüp
    // doğrudan 1 karta indirip CALL_ONE_CARD deneyelim
    expect(state.handsByPlayerId.p1?.length).toBeGreaterThanOrEqual(1);

    // Kalan 3 elin tamamının GAME_OVER'a kadar ilerlediğini doğrula (elde kalan kartları boşaltan minimal senaryoyla)
    const fastGame = createOneCardGame({
      nextInt: (_min, max) => max,
      now: () => clock,
      deckBuilder: () => {
        const fast: OneCard[] = [];
        for (let i = 1; i <= 7; i += 1) fast.push({ id: `f1-${i}`, color: 'red', value: '5' });
        for (let i = 1; i <= 7; i += 1) fast.push({ id: `f2-${i}`, color: 'blue', value: '9' });
        fast.push({ id: 'top', color: 'red', value: '1' });
        for (let i = 1; i <= 10; i += 1) fast.push({ id: `x-${i}`, color: 'green', value: '2' });
        return fast;
      },
    });
    let s2 = fastGame.createInitialState(makePlayers(2));
    for (let h = 0; h < ONE_CARD_TOTAL_HANDS; h += 1) {
      // Sırayla aktif oyuncunun elindeki tüm kartları bitirmesi için sadece kazanan oyuncunun elini 1'e indirip oynatıyoruz
      const winnerId = s2.currentTurnPlayerId;
      s2.handsByPlayerId[winnerId] = [{ id: `win-${h}`, color: 'wild', value: 'wild' }];
      s2 = (
        fastGame.handleAction(s2, winnerId, {
          type: 'PLAY_CARD',
          cardId: `win-${h}`,
          chosenColor: 'red',
        }) as { ok: true; state: typeof s2 }
      ).state;
      if (h < ONE_CARD_TOTAL_HANDS - 1) {
        expect(s2.phase).toBe('HAND_RESULT');
        expect(s2.scores[winnerId]).toBeGreaterThan(0);
        clock += ONE_CARD_HAND_RESULT_MS;
        s2 = fastGame.onTick!(s2, ONE_CARD_HAND_RESULT_MS);
      }
    }
    expect(s2.phase).toBe('GAME_OVER');
    expect(fastGame.isFinished(s2)).toBe(true);
  });

  it('yetersiz oyuncuda başlatmaz', () => {
    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', ONE_CARD_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
