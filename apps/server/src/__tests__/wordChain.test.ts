import { afterEach, describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  WORD_CHAIN_CHALLENGE_DURATION_MS,
  WORD_CHAIN_GAME_ID,
  WORD_CHAIN_MAX_CHALLENGES,
  WORD_CHAIN_ROUND_RESULT_DURATION_MS,
  WORD_CHAIN_STARTING_LETTERS,
  WORD_CHAIN_TIMEOUT_TOLERANCE_MS,
  getNextRequiredLetter,
  normalizeWordChainWord,
  type GamePlayerInfo,
  type WordChainPrivateState,
} from '@parti/shared';
import { loadConfig } from '../config';
import { GameRegistry } from '../games/registry';
import { createWordChainGame } from '../games/wordChain';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    nickname: `Oyuncu${idx + 1}`,
  }));
}

function makeDeterministicWordChain(initialNow = 1_000_000, fixedLetterIndex = 0) {
  let currentNow = initialNow;
  const game = createWordChainGame({
    nextInt: () => fixedLetterIndex,
    now: () => currentNow,
  });
  return {
    game,
    advanceTime: (ms: number) => {
      currentNow += ms;
    },
  };
}

describe('wordChain birim testleri', () => {
  const servicesToDestroy: RoomService[] = [];

  afterEach(() => {
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
  });

  it('başlangıç harfi havuzu, ğ kuralı, â/î/û katlaması, I/İ çevrimi, ç/c ayrımı ve biçim reddi çalışır', () => {
    expect(WORD_CHAIN_STARTING_LETTERS).toHaveLength(26);
    for (const excluded of ['ğ', 'j', 'ı', 'q', 'w', 'x']) {
      expect(WORD_CHAIN_STARTING_LETTERS).not.toContain(excluded);
    }

    // I/İ/ı/i doğru Türkçe dönüşümü ve â/î/û katlaması
    const ir = normalizeWordChainWord('IRMAK');
    expect(ir.ok).toBe(true);
    if (ir.ok) expect(ir.normalizedWord).toBe('ırmak');

    const ist = normalizeWordChainWord('İSTANBUL');
    expect(ist.ok).toBe(true);
    if (ist.ok) expect(ist.normalizedWord).toBe('istanbul');

    const hat = normalizeWordChainWord('Hâlâ');
    expect(hat.ok).toBe(true);
    if (hat.ok) expect(hat.normalizedWord).toBe('hala');

    // ğ bitiş kuralı
    expect(getNextRequiredLetter('dağ')).toBe('a');
    expect(getNextRequiredLetter('ağğ')).toBe('a');

    // Biçim hataları reddedilir
    expect(normalizeWordChainWord('a').ok).toBe(false);
    expect(normalizeWordChainWord('iki kelime').ok).toBe(false);
    expect(normalizeWordChainWord('elma2').ok).toBe(false);
    expect(normalizeWordChainWord('elma!').ok).toBe(false);
    expect(normalizeWordChainWord('ğğ').ok).toBe(false);
    expect(normalizeWordChainWord('elma\u200B').ok).toBe(false);

    // Başlangıç harfi 'a' (index 0)
    const { game } = makeDeterministicWordChain(1_000_000, 0);
    let state = game.createInitialState(makePlayers(3));
    expect(state.startingLetter).toBe('a');
    expect(state.requiredLetter).toBe('a');

    // Biçim hatası ve yanlış harf eleme yapmaz
    const badFormat = game.handleAction(state, 'p1', { type: 'SUBMIT_WORD', word: '123' });
    expect(badFormat.ok).toBe(false);
    expect(game.getPrivateState(state, 'p1')?.isAlive).toBe(true);

    const wrongStart = game.handleAction(state, 'p1', { type: 'SUBMIT_WORD', word: 'elma' });
    expect(wrongStart.ok).toBe(false);
    expect(game.getPrivateState(state, 'p1')?.isAlive).toBe(true);

    // "ağaç" -> ç ile biter; ç != c (ASCII katlaması YOK!)
    const s1 = game.handleAction(state, 'p1', { type: 'SUBMIT_WORD', word: 'ağaç' });
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    state = s1.state;
    expect(state.requiredLetter).toBe('ç');

    const asciiMismatch = game.handleAction(state, 'p2', { type: 'SUBMIT_WORD', word: 'ceviz' });
    expect(asciiMismatch.ok).toBe(false);
    expect(game.getPrivateState(state, 'p2')?.isAlive).toBe(true);

    // "çığ" -> ğ kuralı ile sonraki harf 'ı'; 'i' kabul edilmez
    const s2 = game.handleAction(state, 'p2', { type: 'SUBMIT_WORD', word: 'çığ' });
    expect(s2.ok).toBe(true);
    if (!s2.ok) return;
    state = s2.state;
    expect(state.requiredLetter).toBe('ı');

    const iMismatch = game.handleAction(state, 'p3', { type: 'SUBMIT_WORD', word: 'incir' });
    expect(iMismatch.ok).toBe(false);

    const s3 = game.handleAction(state, 'p3', { type: 'SUBMIT_WORD', word: 'IRMAK' });
    expect(s3.ok).toBe(true);
  });

  it('tekrar kelime elemesi, zaman aşımı (+300 ms tolerans), ölü atlama ve hızlanma çalışır', () => {
    const { game, advanceTime } = makeDeterministicWordChain(1_000_000, 0); // 'a'
    let state = game.createInitialState(makePlayers(3), {
      initialDurationSeconds: 10,
      speedUp: true,
      roundCount: 1,
    });

    // 10 kelime girilince süre 10 sn -> 9 sn'ye iner
    const words = [
      'masa', // p1 -> başlamalı 'a' ile: ilk kelime 'araba'
      'araba',
      'ayna',
      'akşam',
      'marul',
      'limon',
      'nar',
      'resim',
      'mektup',
      'pilav',
      'vazo',
    ];
    // İlk harf 'a': a->a zinciri için 'a' ile başlayıp 'a' ile biten kelimeler veya zincire uygun kelimeler yazalım
    const chainWords = [
      'araba', // a->a (1)
      'ayna', // a->a (2)
      'ada', // a->a (3)
      'arka', // a->a (4)
      'akbaba', // a->a (5)
      'ankara', // a->a (6)
      'antika', // a->a (7)
      'asya', // a->a (8)
      'avrupa', // a->a (9)
      'afrika', // a->a (10 -> 9 sn)
    ];
    void words;

    for (const w of chainWords) {
      const actor = state.currentTurnPlayerId!;
      const res = game.handleAction(state, actor, { type: 'SUBMIT_WORD', word: w });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }
    expect(state.totalWordCount).toBe(10);
    expect(state.currentTurnDurationMs).toBe(9_000);

    // 300 ms tolerans içinde gönderim kabul edilir
    const activeBeforeTol = state.currentTurnPlayerId!; // p2
    advanceTime(9_250); // phaseEndsAt + 250ms <= +300ms
    expect(game.onTick!(state, 9_250)).toBe(state); // henüz elenmedi
    const tolRes = game.handleAction(state, activeBeforeTol, {
      type: 'SUBMIT_WORD',
      word: 'asma',
    });
    expect(tolRes.ok).toBe(true);
    if (!tolRes.ok) return;
    state = tolRes.state;

    // Sıra p3'te: daha önce kullanılan "araba" kelimesini yazınca anında elenir!
    const dupRes = game.handleAction(state, 'p3', { type: 'SUBMIT_WORD', word: 'ARABA' });
    expect(dupRes.ok).toBe(true);
    if (!dupRes.ok) return;
    state = dupRes.state;
    expect(game.getPrivateState(state, 'p3')?.isAlive).toBe(false);
    expect(state.currentTurnPlayerId).toBe('p1');

    // Süre + 300 ms dolunca onTick p1'i eler, p2 turu kazanır!
    advanceTime(9_000 + WORD_CHAIN_TIMEOUT_TOLERANCE_MS);
    state = game.onTick!(state, 9_000 + WORD_CHAIN_TIMEOUT_TOLERANCE_MS);
    expect(state.phase).toBe('ROUND_RESULT');
    expect(state.roundResult?.winnerId).toBe('p2');
    expect(state.scores.p3).toBe(0);
    expect(state.scores.p1).toBe(1);
    expect(state.scores.p2).toBe(2);
  });

  it('itiraz akışı, 2 oyuncuda itiraz reddi, otomatik invalid oyu ve 3 oyuncuda çoğunluk hesabı çalışır', () => {
    const { game, advanceTime } = makeDeterministicWordChain(1_000_000, 0); // 'a'
    let state = game.createInitialState(makePlayers(3), {
      initialDurationSeconds: 15,
      speedUp: false,
      roundCount: 3,
    });

    // p1 ilk kelimeyi yazar: "araba"
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_WORD', word: 'araba' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // Kelime sahibi (p1) itiraz edemez
    expect(game.handleAction(state, 'p1', { type: 'CHALLENGE_WORD' }).ok).toBe(false);

    // 3 sn geçer ve p2 itiraz eder -> p2'nin oyu otomatik 'invalid' sayılır, hak 2->1 iner
    advanceTime(3_000);
    state = (
      game.handleAction(state, 'p2', { type: 'CHALLENGE_WORD' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('CHALLENGE_VOTE');
    expect(game.getPrivateState(state, 'p2')?.remainingChallenges).toBe(
      WORD_CHAIN_MAX_CHALLENGES - 1,
    );
    expect(game.getPrivateState(state, 'p2')?.myChallengeVote).toBe('invalid');
    expect(game.getPublicState(state).activeChallenge?.votedCount).toBe(1);
    expect(game.getPublicState(state).activeChallenge?.eligibleCount).toBe(2);

    // Eşzamanlı ikinci itiraz faz reddi alır ve p3'ün hakkını harcamaz
    expect(game.handleAction(state, 'p3', { type: 'CHALLENGE_WORD' }).ok).toBe(false);
    expect(game.getPrivateState(state, 'p3')?.remainingChallenges).toBe(WORD_CHAIN_MAX_CHALLENGES);

    // İtiraz eden p2 oyunu değiştiremez
    expect(game.handleAction(state, 'p2', { type: 'VOTE_CHALLENGE', vote: 'valid' }).ok).toBe(
      false,
    );

    // 3 oyuncuda p3 'valid' oyu verirse 1/2 (%50) -> çoğunluk yok -> kelime geçerli kalır!
    state = (
      game.handleAction(state, 'p3', { type: 'VOTE_CHALLENGE', vote: 'valid' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('PLAYING');
    expect(state.chain).toHaveLength(1);
    expect(state.canChallengeLastWord).toBe(false);
    // Aynı kilitlenmiş kelimeye tekrar itiraz edilemez
    expect(game.handleAction(state, 'p3', { type: 'CHALLENGE_WORD' }).ok).toBe(false);
    // p2'nin süresi kaldığı yerden (~12 sn) devam eder
    expect(state.phaseEndsAt! - state.clockMs).toBe(12_000);

    // p2 yeni kelime yazar ("ayna"), p1'in kelimesi zaten kilitliydi; şimdi p3 "ayna"ya itiraz eder
    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_WORD', word: 'ayna' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p3', { type: 'CHALLENGE_WORD' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // p1 de 'invalid' oyu verirse 2/2 (>%50) -> p2 elenir, kelime silinir, 'araba'nın harfine ('a') dönülür!
    state = (
      game.handleAction(state, 'p1', { type: 'VOTE_CHALLENGE', vote: 'invalid' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('PLAYING');
    expect(game.getPrivateState(state, 'p2')?.isAlive).toBe(false);
    expect(state.chain.map((e) => e.normalizedWord)).toEqual(['araba']);
    expect(state.currentTurnPlayerId).toBe('p3');

    // Artık hayatta 2 oyuncu kaldı (p1, p3) -> 2 oyuncu kaldığında itiraz reddedilir!
    state = (
      game.handleAction(state, 'p3', { type: 'SUBMIT_WORD', word: 'ada' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(game.getPrivateState(state, 'p1')?.canChallengeNow).toBe(false);
    expect(game.getPrivateState(state, 'p1')?.cannotChallengeReason).toBe(
      '2 oyuncu kaldığında itiraz edilemez',
    );
    const twoPlayerChallenge = game.handleAction(state, 'p1', { type: 'CHALLENGE_WORD' });
    expect(twoPlayerChallenge.ok).toBe(false);
    if (!twoPlayerChallenge.ok) {
      expect(twoPlayerChallenge.code).toBe(ERROR_CODES.INVALID_ACTION);
      expect(twoPlayerChallenge.message).toContain('2 oyuncu kaldığında');
    }

    // Elenen p2 de itiraz edemez
    expect(game.handleAction(state, 'p2', { type: 'CHALLENGE_WORD' }).ok).toBe(false);

    // 15 sn + 300ms sonra p1 elenir ve 1. tur biter -> ROUND_RESULT
    advanceTime(15_000 + WORD_CHAIN_TIMEOUT_TOLERANCE_MS);
    state = game.onTick!(state, 15_000 + WORD_CHAIN_TIMEOUT_TOLERANCE_MS);
    expect(state.phase).toBe('ROUND_RESULT');

    // ROUND_RESULT'ta 20 sn dolunca otomatik 2. tura geçilir ve başlangıç oyuncusu rotasyonla p2 olur!
    advanceTime(WORD_CHAIN_ROUND_RESULT_DURATION_MS);
    state = game.onTick!(state, WORD_CHAIN_ROUND_RESULT_DURATION_MS);
    expect(state.phase).toBe('PLAYING');
    expect(state.round).toBe(2);
    expect(state.currentTurnPlayerId).toBe('p2');
    expect(state.chain).toEqual([]);
    // İtiraz hakkı oyun başınadır, 2. turda p3'ün hakkı 1 olarak devam eder
    expect(game.getPrivateState(state, 'p3')?.remainingChallenges).toBe(1);
  });

  it('ilk kelimeye itirazda startingLetter ile sıfırlanır, 10 sn vote zaman aşımı ve GAME_OVER kararlılığı çalışır', () => {
    const { game, advanceTime } = makeDeterministicWordChain(1_000_000, 0); // 'a'
    let state = game.createInitialState(makePlayers(3), {
      initialDurationSeconds: 15,
      speedUp: false,
      roundCount: 1,
    });

    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_WORD', word: 'abx' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'CHALLENGE_WORD' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // p3 oy vermez ve 10 sn dolar -> oy vermeyen 'valid' sayılır (1/2) -> kelime geçerli kalır
    advanceTime(WORD_CHAIN_CHALLENGE_DURATION_MS);
    state = game.onTick!(state, WORD_CHAIN_CHALLENGE_DURATION_MS);
    expect(state.phase).toBe('PLAYING');
    expect(state.chain).toHaveLength(1);

    // Şimdi yeni oyunda ilk kelimeye p2+p3 ikisi de invalid derse startingLetter'a dönülür
    const run2 = makeDeterministicWordChain(2_000_000, 0);
    let s2 = run2.game.createInitialState(makePlayers(3));
    s2 = (
      run2.game.handleAction(s2, 'p1', { type: 'SUBMIT_WORD', word: 'abz' }) as {
        ok: true;
        state: typeof s2;
      }
    ).state;
    s2 = (
      run2.game.handleAction(s2, 'p2', { type: 'CHALLENGE_WORD' }) as {
        ok: true;
        state: typeof s2;
      }
    ).state;
    s2 = (
      run2.game.handleAction(s2, 'p3', { type: 'VOTE_CHALLENGE', vote: 'invalid' }) as {
        ok: true;
        state: typeof s2;
      }
    ).state;
    expect(s2.chain).toEqual([]);
    expect(s2.requiredLetter).toBe('a');
    expect(s2.currentTurnPlayerId).toBe('p2');

    // 1. turun bitimi -> 20 sn ROUND_RESULT -> GAME_OVER, GAME_OVER'da onTick otomatik geçiş yapmaz
    run2.advanceTime(15_000 + WORD_CHAIN_TIMEOUT_TOLERANCE_MS);
    s2 = run2.game.onTick!(s2, 15_000 + WORD_CHAIN_TIMEOUT_TOLERANCE_MS);
    expect(s2.phase).toBe('ROUND_RESULT');

    run2.advanceTime(WORD_CHAIN_ROUND_RESULT_DURATION_MS);
    s2 = run2.game.onTick!(s2, WORD_CHAIN_ROUND_RESULT_DURATION_MS);
    expect(s2.phase).toBe('GAME_OVER');

    run2.advanceTime(60_000);
    expect(run2.game.onTick!(s2, 60_000)).toBe(s2);
  });

  it('2 oyuncudan biri kalıcı çıkınca lobiye atılmadan GAME_OVER olur ve reconnect private state geri gelir', () => {
    const notices: string[] = [];
    const registry = new GameRegistry();
    registry.register(createWordChainGame({ nextInt: () => 0 }));

    const service = new RoomService(registry, loadConfig(), {
      onRoomNotice: (_code, msg) => notices.push(msg),
    });
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.selectGame('s1', WORD_CHAIN_GAME_ID);
    service.setReady('s2', true);
    service.startGame('s1');

    // Reconnect sonrası private state korunur
    service.handleDisconnect('s2');
    const rec = service.reconnectPlayer(p1.roomCode, p2.playerId, p2.sessionToken, 's2-new');
    const priv = rec.gamePrivate?.state as WordChainPrivateState;
    expect(priv.remainingChallenges).toBe(WORD_CHAIN_MAX_CHALLENGES);
    expect(priv.isAlive).toBe(true);

    // 2 -> 1 kalıcı çıkışta lobiye atılmaz, oyun doğrudan GAME_OVER olur
    service.leaveRoom('s2-new');
    const room = service.getRoom(p1.roomCode)!;
    expect(room.phase).toBe('playing');
    expect(notices).toHaveLength(0);
    const mod = registry.get(WORD_CHAIN_GAME_ID)!;
    expect(mod.isFinished(room.gameState)).toBe(true);
    const pub = mod.getPublicState(room.gameState) as {
      phase: string;
      gameOver: { winnerIds: string[] };
    };
    expect(pub.phase).toBe('GAME_OVER');
    expect(pub.gameOver.winnerIds).toEqual([p1.playerId]);
  });
});
