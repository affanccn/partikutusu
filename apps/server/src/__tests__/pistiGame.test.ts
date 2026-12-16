import { describe, expect, it } from 'vitest';
import {
  createStandard52Deck,
  evaluatePistiPlay,
  scorePistiCard,
  scorePistiHand,
  type PistiCard,
} from '@parti/shared';
import { createPistiGame } from '../games/pistiGame';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('Pişti — Saf Kural Motoru ve Simülasyon Testleri', () => {
  it('evaluatePistiPlay: Pişti (10), Vale Pişti (20), normal Vale alması ve yerleştirmeyi doğru ayırır', () => {
    const sevenH: PistiCard = { id: 'hearts-7', suit: 'hearts', rank: '7' };
    const sevenS: PistiCard = { id: 'spades-7', suit: 'spades', rank: '7' };
    const jackD: PistiCard = { id: 'diamonds-J', suit: 'diamonds', rank: 'J' };
    const jackC: PistiCard = { id: 'clubs-J', suit: 'clubs', rank: 'J' };

    // Tek 7'ye 7 -> Pişti
    const r1 = evaluatePistiPlay([sevenH], sevenS);
    expect(r1.captured).toBe(true);
    expect(r1.isPisti).toBe(true);
    expect(r1.isValePisti).toBe(false);
    expect(r1.capturedCards.length).toBe(2);

    // Tek Vale'ye Vale -> Vale Pişti
    const r2 = evaluatePistiPlay([jackD], jackC);
    expect(r2.captured).toBe(true);
    expect(r2.isPisti).toBe(false);
    expect(r2.isValePisti).toBe(true);

    // Tek 7'ye Vale -> normal alma (Pişti DEĞİL!)
    const r3 = evaluatePistiPlay([sevenH], jackD);
    expect(r3.captured).toBe(true);
    expect(r3.isPisti).toBe(false);
    expect(r3.isValePisti).toBe(false);

    // Boş masaya Vale -> sadece yerleştirilir
    const r4 = evaluatePistiPlay([], jackD);
    expect(r4.captured).toBe(false);
    expect(r4.nextTablePile).toEqual([jackD]);
  });

  it('scorePistiHand: As=1, Vale=1, Sinek 2=2, Karo 10=3, çoğunluk +3 ve eşitlikte çoğunluk bonusu yok', () => {
    const deck = createStandard52Deck();
    const totalCardPoints = deck.reduce((sum, c) => sum + scorePistiCard(c), 0);
    // 4 As (4) + 4 Vale (4) + Sinek 2 (2) + Karo 10 (3) = 13 puan
    expect(totalCardPoints).toBe(13);

    const b1 = scorePistiHand([
      {
        playerId: 'p1',
        nickname: 'Ali',
        capturedCards: [
          { id: 'spades-A', suit: 'spades', rank: 'A' },
          { id: 'clubs-2', suit: 'clubs', rank: '2' },
          { id: 'diamonds-10', suit: 'diamonds', rank: '10' },
        ],
        pistiCount: 1,
        valePistiCount: 0,
        previousScore: 5,
      },
      {
        playerId: 'p2',
        nickname: 'Veli',
        capturedCards: [{ id: 'hearts-J', suit: 'hearts', rank: 'J' }],
        pistiCount: 0,
        valePistiCount: 1,
        previousScore: 0,
      },
    ]);

    expect(b1[0]!.cardPoints).toBe(6);
    expect(b1[0]!.pistiPoints).toBe(10);
    expect(b1[0]!.majorityBonus).toBe(3);
    expect(b1[0]!.handTotal).toBe(19);
    expect(b1[0]!.cumulativeScore).toBe(24);
    expect(b1[1]!.cardPoints).toBe(1);
    expect(b1[1]!.pistiPoints).toBe(20);
    expect(b1[1]!.majorityBonus).toBe(0);
    expect(b1[1]!.handTotal).toBe(21);

    // Eşit kart sayısında çoğunluk bonusu kimseye verilmez
    const tie = scorePistiHand([
      {
        playerId: 'a',
        nickname: 'A',
        capturedCards: [{ id: 'hearts-3', suit: 'hearts', rank: '3' }],
        pistiCount: 0,
        valePistiCount: 0,
        previousScore: 0,
      },
      {
        playerId: 'b',
        nickname: 'B',
        capturedCards: [{ id: 'spades-4', suit: 'spades', rank: '4' }],
        pistiCount: 0,
        valePistiCount: 0,
        previousScore: 0,
      },
    ]);
    expect(tie[0]!.majorityBonus).toBe(0);
    expect(tie[1]!.majorityBonus).toBe(0);
  });

  it('gizli bilgi sızıntısı yok: rakip elleri, deste sırası ve kapalı 3 kart public/private state içinde yer almaz', () => {
    const game = createPistiGame({ rng: createSeededRng(101), now: () => 50_000 });
    const state = game.createInitialState(
      [
        { id: 'p1', nickname: 'Ali' },
        { id: 'p2', nickname: 'Veli' },
        { id: 'p3', nickname: 'Ece' },
      ],
      { handCount: 1, turnDurationSeconds: 25 },
    );

    const pubJson = JSON.stringify(game.getPublicState(state));
    const priv1Json = JSON.stringify(game.getPrivateState(state, 'p1'));

    // Kapalı 3 kart public veya p1 private içinde sızmamalı
    for (const hiddenCard of state.initialHiddenBottomCards) {
      expect(pubJson).not.toContain(hiddenCard.id);
      expect(priv1Json).not.toContain(hiddenCard.id);
    }
    // p2'nin elindeki kartlar public veya p1 private içinde sızmamalı
    for (const oppCard of state.players[1]!.hand) {
      expect(pubJson).not.toContain(oppCard.id);
      expect(priv1Json).not.toContain(oppCard.id);
    }
    // Deste kartları sızmamalı
    for (const deckCard of state.deck) {
      expect(pubJson).not.toContain(deckCard.id);
      expect(priv1Json).not.toContain(deckCard.id);
    }
  });

  it('2.000 rastgele el simülasyonu (2, 3 ve 4 oyuncu): 0 kilitlenme, 52 kart korunumu ve geçerli sıralama', () => {
    const rng = createSeededRng(999);
    for (let sim = 0; sim < 2_000; sim += 1) {
      const count = (sim % 3) + 2; // 2, 3, 4
      let now = 10_000;
      const game = createPistiGame({ rng, now: () => now });
      const players = Array.from({ length: count }, (_, idx) => ({
        id: `p${idx + 1}`,
        nickname: `Oyuncu${idx + 1}`,
      }));
      let state = game.createInitialState(players, { handCount: 1, turnDurationSeconds: 25 });

      let steps = 0;
      while (!game.isFinished(state) && steps < 200) {
        steps += 1;
        const pub = game.getPublicState(state);
        if (pub.phase === 'PLAYING') {
          const activeId = pub.currentTurnPlayerId;
          const priv = game.getPrivateState(state, activeId)!;
          expect(priv.hand.length).toBeGreaterThan(0);
          // Her 17. adımda zaman aşımı otomatik hamlesini de test et
          if (steps % 17 === 0) {
            now += 26_000;
            state = game.onTick!(state, 26_000);
          } else {
            const pickCard = priv.hand[Math.floor(rng() * priv.hand.length)]!;
            const res = game.handleAction(state, activeId, {
              type: 'PLAY_CARD',
              cardId: pickCard.id,
            });
            expect(res.ok).toBe(true);
            if (res.ok) state = res.state;
          }
        } else {
          now += 9_000;
          state = game.onTick!(state, 9_000);
        }
      }

      expect(game.isFinished(state)).toBe(true);
      const totalCaptured = state.players.reduce((s, p) => s + p.capturedCards.length, 0);
      // En az bir kişi aldıysa 52 kartın tamamı toplanmış olmalı
      if (state.lastCapturerId) {
        expect(totalCaptured).toBe(52);
      }
      const standings = game.getFinalStandings(state);
      expect(standings.length).toBe(count);
    }
  }, 25_000);
});
