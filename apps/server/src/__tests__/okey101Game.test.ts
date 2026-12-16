import { describe, expect, it } from 'vitest';
import {
  calculateOkeyHandPenalty,
  createOkey106TileSet,
  deriveOkeySpec,
  validateOkeyMeld,
  validateOkeyPair,
  type OkeySpec,
  type OkeyTile,
} from '@parti/shared';
import { createOkey101Game } from '../games/okey101Game';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function tile(color: 'red' | 'blue' | 'black' | 'yellow', number: number, copy: 0 | 1 = 0): OkeyTile {
  return { id: `${color}-${number}-${copy}`, color, number, isFakeOkey: false, copy };
}

function fake(copy: 0 | 1 = 0): OkeyTile {
  return { id: `fake-${copy}`, color: null, number: null, isFakeOkey: true, copy };
}

describe('101 Okey — Per Doğrulama, Gizlilik, Ceza ve Simülasyon Testleri', () => {
  const okeySpec: OkeySpec = { color: 'red', number: 7 }; // Gösterge: Kırmızı 6 -> Okey: Kırmızı 7

  it('106 taşlık set ve gösterge -> okey dönüşümü (13 -> 1 dahil) doğrudur', () => {
    const tiles = createOkey106TileSet();
    expect(tiles.length).toBe(106);
    expect(new Set(tiles.map((t) => t.id)).size).toBe(106);
    expect(deriveOkeySpec(tile('blue', 13))).toEqual({ color: 'blue', number: 1 });
    expect(deriveOkeySpec(tile('red', 6))).toEqual({ color: 'red', number: 7 });
  });

  it('per doğrulama: grup, seri, 1-2-3 ve 12-13-1 geçerli; 13-1-2 GEÇERSİZ; gerçek okey ve sahte okey doğru çalışır', () => {
    // 1. Geçerli 3'lü grup (aynı sayı, farklı renkler)
    const g3 = validateOkeyMeld([tile('red', 10), tile('blue', 10), tile('black', 10)], okeySpec);
    expect(g3?.kind).toBe('group');
    expect(g3?.points).toBe(30);

    // Aynı renkten iki taşlı grup GEÇERSİZ
    const badGroup = validateOkeyMeld(
      [tile('red', 10, 0), tile('red', 10, 1), tile('blue', 10)],
      okeySpec,
    );
    expect(badGroup).toBeNull();

    // 2. Seri: 1-2-3 geçerli
    const rLow = validateOkeyMeld([tile('blue', 1), tile('blue', 2), tile('blue', 3)], okeySpec);
    expect(rLow?.kind).toBe('run');
    expect(rLow?.points).toBe(6);

    // 3. Seri: 12-13-1 geçerli
    const rHigh = validateOkeyMeld([tile('blue', 12), tile('blue', 13), tile('blue', 1)], okeySpec);
    expect(rHigh?.kind).toBe('run');
    expect(rHigh?.points).toBe(26);

    // 4. Seri: 13-1-2 KESİNLİKLE GEÇERSİZ!
    const rWrap = validateOkeyMeld([tile('blue', 13), tile('blue', 1), tile('blue', 2)], okeySpec);
    expect(rWrap).toBeNull();

    // 5. Gerçek Okey (Kırmızı 7) herhangi bir taşın yerine geçer (Mavi 11 + Okey + Mavi 13 -> Mavi 11-12-13 = 36)
    const rJoker = validateOkeyMeld(
      [tile('blue', 11), tile('red', 7), tile('blue', 13)],
      okeySpec,
    );
    expect(rJoker?.kind).toBe('run');
    expect(rJoker?.points).toBe(36);

    // 6. Sahte Okey, yalnızca Kırmızı 7'nin yerini tutar!
    const rFakeValid = validateOkeyMeld([tile('red', 6), fake(0), tile('red', 8)], okeySpec);
    expect(rFakeValid?.kind).toBe('run');
    expect(rFakeValid?.points).toBe(21);

    // Sahte Okey mavi seride joker gibi KULLANILAMAZ!
    const rFakeInvalid = validateOkeyMeld([tile('blue', 6), fake(0), tile('blue', 8)], okeySpec);
    expect(rFakeInvalid).toBeNull();

    // 7. Çift doğrulama
    expect(validateOkeyPair([tile('black', 9, 0), tile('black', 9, 1)], okeySpec).valid).toBe(true);
    expect(validateOkeyPair([tile('black', 9, 0), tile('red', 7, 0)], okeySpec).valid).toBe(true);
    expect(validateOkeyPair([tile('black', 9, 0), tile('blue', 9, 0)], okeySpec).valid).toBe(false);
  });

  it('ceza puanı: açmayan 202, açan kalan taş toplamı, elde okey +101 ve okeyle bitişte 2 kat ceza', () => {
    expect(calculateOkeyHandPenalty([tile('blue', 5)], false, false, false, okeySpec)).toBe(202);
    expect(calculateOkeyHandPenalty([tile('blue', 5)], false, false, true, okeySpec)).toBe(404);
    expect(
      calculateOkeyHandPenalty([tile('blue', 5), tile('black', 8)], true, false, false, okeySpec),
    ).toBe(13);
    expect(
      calculateOkeyHandPenalty([tile('blue', 5), tile('black', 8)], true, false, true, okeySpec),
    ).toBe(26);
    // Bitiren 0 ceza alır
    expect(calculateOkeyHandPenalty([], true, true, true, okeySpec)).toBe(0);
  });

  it('el açma (101+), işleme (LAY_OFF) ve gizli bilgi sızıntısının olmaması sunucuda doğrulanır', () => {
    const game = createOkey101Game({ rng: createSeededRng(77), now: () => 50_000 });
    const state = game.createInitialState(
      [
        { id: 'p1', nickname: 'Ali' },
        { id: 'p2', nickname: 'Veli' },
        { id: 'p3', nickname: 'Ece' },
      ],
      { handCount: 1, turnDurationSeconds: 45 },
    );

    // Gizli bilgi sızıntısı kontrolü: p2 ıstakası ve deste sırası public / p1 private içinde sızmamalı
    const pubJson = JSON.stringify(game.getPublicState(state));
    const priv1Json = JSON.stringify(game.getPrivateState(state, 'p1'));
    for (const oppTile of state.players[1]!.hand) {
      expect(pubJson).not.toContain(oppTile.id);
      expect(priv1Json).not.toContain(oppTile.id);
    }
    for (const deckTile of state.deck) {
      expect(pubJson).not.toContain(deckTile.id);
      expect(priv1Json).not.toContain(deckTile.id);
    }

    // Kontrollü el kur: p1'e 108 puanlık 3 grup + 1 işlenecek taş + 1 atılacak taş ver
    const controlled = {
      ...state,
      okeySpec: { color: 'yellow' as const, number: 2 },
      players: state.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              hand: [
                tile('red', 13, 0),
                tile('blue', 13, 0),
                tile('black', 13, 0), // 39
                tile('red', 12, 0),
                tile('blue', 12, 0),
                tile('black', 12, 0), // 36
                tile('red', 11, 0),
                tile('blue', 11, 0),
                tile('black', 11, 0), // 33 -> toplam 108!
                tile('yellow', 13, 0), // 13'ler grubuna işlenecek
                tile('blue', 4, 0), // atılacak son taş
              ],
            }
          : p,
      ),
    };

    // 101 altı açma reddedilmeli (sadece 39 + 36 = 75)
    const under101 = game.handleAction(controlled, 'p1', {
      type: 'OPEN_SERIES',
      melds: [
        ['red-13-0', 'blue-13-0', 'black-13-0'],
        ['red-12-0', 'blue-12-0', 'black-12-0'],
      ],
    });
    expect(under101.ok).toBe(false);

    // 108 puanla açma kabul edilmeli
    const opened = game.handleAction(controlled, 'p1', {
      type: 'OPEN_SERIES',
      melds: [
        ['red-13-0', 'blue-13-0', 'black-13-0'],
        ['red-12-0', 'blue-12-0', 'black-12-0'],
        ['red-11-0', 'blue-11-0', 'black-11-0'],
      ],
    });
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.state.openedMelds.length).toBe(3);

    // Sarı 13'ü ilk 13'ler grubuna işle (LAY_OFF)
    const targetMeldId = opened.state.openedMelds[0]!.id;
    const laid = game.handleAction(opened.state, 'p1', {
      type: 'LAY_OFF',
      tileId: 'yellow-13-0',
      targetMeldId,
    });
    expect(laid.ok).toBe(true);
    if (!laid.ok) return;
    expect(laid.state.openedMelds[0]!.tiles.length).toBe(4);

    // Son taşı (Mavi 4) at -> el biter ve p1 0 ceza, diğerleri 202 ceza alır!
    const finished = game.handleAction(laid.state, 'p1', {
      type: 'DISCARD',
      tileId: 'blue-4-0',
    });
    expect(finished.ok).toBe(true);
    if (!finished.ok) return;
    expect(game.isFinished(finished.state)).toBe(true);
    const standings = game.getFinalStandings(finished.state);
    expect(standings[0]?.playerId).toBe('p1');
    expect(standings[0]?.rank).toBe(1);
  });

  it('500 rastgele 101 Okey eli simülasyonu (2-4 oyuncu): 0 kilitlenme ve 106 taş korunumu', () => {
    const rng = createSeededRng(101_101);
    for (let sim = 0; sim < 500; sim += 1) {
      const count = (sim % 3) + 2; // 2, 3, 4
      let now = 10_000;
      const game = createOkey101Game({ rng, now: () => now });
      const players = Array.from({ length: count }, (_, i) => ({
        id: `p${i + 1}`,
        nickname: `O${i + 1}`,
      }));
      let state = game.createInitialState(players, { handCount: 1, turnDurationSeconds: 45 });

      let steps = 0;
      while (!game.isFinished(state) && steps < 400) {
        steps += 1;
        const pub = game.getPublicState(state);
        const actorId = pub.currentTurnPlayerId;
        if (steps % 23 === 0) {
          now += 46_000;
          state = game.onTick!(state, 46_000);
          continue;
        }
        if (pub.turnStage === 'DRAW') {
          const drawType =
            pub.topDiscard && rng() < 0.2 ? 'DRAW_DISCARD' : 'DRAW_DECK';
          const res = game.handleAction(state, actorId, { type: drawType });
          expect(res.ok).toBe(true);
          if (res.ok) state = res.state;
        } else {
          const priv = game.getPrivateState(state, actorId)!;
          const discard = priv.hand[Math.floor(rng() * priv.hand.length)]!;
          const res = game.handleAction(state, actorId, { type: 'DISCARD', tileId: discard.id });
          expect(res.ok).toBe(true);
          if (res.ok) state = res.state;
        }
      }

      expect(game.isFinished(state)).toBe(true);
      // 1 gösterge + eller + deste + atılanlar + açılan perler = 106 taş
      const totalTiles =
        1 +
        state.deck.length +
        state.discardPile.length +
        state.openedMelds.reduce((s, m) => s + m.tiles.length, 0) +
        state.players.reduce((s, p) => s + p.hand.length, 0);
      expect(totalTiles).toBe(106);
      expect(game.getFinalStandings(state).length).toBe(count);
    }
  });
});
