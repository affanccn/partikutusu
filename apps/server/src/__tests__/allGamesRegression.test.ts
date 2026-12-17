import { describe, expect, it } from 'vitest';
import {
  BACKROOMS_GAME_ID,
  ERROR_CODES,
  SPOONERISM_ITEMS,
  SPY_GAME_ID,
  type BackroomsPublicState,
  type GamePlayerInfo,
} from '@parti/shared';
import { decideBotDecision } from '../bots/botAI.js';
import { loadConfig } from '../config.js';
import { backroomsGame } from '../games/backrooms.js';
import { createBombGame } from '../games/bombGame.js';
import { createFlagCapitalGame } from '../games/flagCapitalGame.js';
import { createOneCardGame } from '../games/oneCardGame.js';
import { createOneClueGame } from '../games/oneClueGame.js';
import { createOkey101Game } from '../games/okey101Game.js';
import { createPistiGame } from '../games/pistiGame.js';
import { createDefaultGameRegistry } from '../games/registry.js';
import { secretCounterGame } from '../games/secretCounter.js';
import { createSortGame } from '../games/sortGame.js';
import { createSpyGame } from '../games/spyGame.js';
import { createWaterFightGame } from '../games/waterFightGame.js';
import { createWordChainGame } from '../games/wordChain.js';
import { RoomService } from '../rooms/roomService.js';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    nickname: `Oyuncu${idx + 1}`,
  }));
}

function normalizeTr(text: string): string {
  return text.toLocaleLowerCase('tr-TR').replace(/[^a-zçğıöşü]/g, '');
}

describe('All-games regression tests', () => {
  it('word-chain: CHALLENGE_VOTE permanent leave of currentTurnPlayerId does not deadlock', () => {
    let clock = 100_000;
    const game = createWordChainGame({
      nextInt: (min) => min,
      now: () => clock,
    });
    let state = game.createInitialState(makePlayers(4), {
      initialDurationSeconds: 15,
      speedUp: false,
      roundCount: 1,
    });

    const p1 = state.currentTurnPlayerId!;
    const req = state.requiredLetter;
    const validWord = `${req}lmasa`.toLocaleLowerCase('tr-TR');
    const submitRes = game.handleAction(state, p1, { type: 'SUBMIT_WORD', word: validWord });
    expect(submitRes.ok).toBe(true);
    if (!submitRes.ok) return;
    state = submitRes.state;

    const p2 = state.currentTurnPlayerId!;
    expect(p2).not.toBe(p1);
    const otherVoter = state.players.find((p) => p.id !== p1 && p.id !== p2)!.id;

    // p2 starts a challenge, then permanently leaves during CHALLENGE_VOTE
    const chRes = game.handleAction(state, p2, { type: 'CHALLENGE_WORD' });
    expect(chRes.ok).toBe(true);
    if (!chRes.ok) return;
    state = chRes.state;
    expect(state.phase).toBe('CHALLENGE_VOTE');

    state = game.onPlayerLeave!(state, p2, true);
    expect(state.phase).toBe('PLAYING');
    expect(state.currentTurnPlayerId).not.toBe(p2);

    // Timeout on the next player must advance cleanly rather than deadlocking
    clock += 20_000;
    const afterTimeout = game.onTick!(state, 20_000);
    expect(afterTimeout).not.toBe(state);
    expect(afterTimeout.eliminatedInRound.length).toBeGreaterThanOrEqual(2);
    void otherVoter;
  });

  it('sort: getPublicState item IDs never leak ascending -1..-5 order', () => {
    const game = createSortGame({ now: () => 50_000 });
    const state = game.createInitialState(makePlayers(2));
    const pub = game.getPublicState(state);

    expect(pub.items).toHaveLength(5);
    expect(pub.items.every((item) => /^si-[a-z0-9]+-[a-f0-9]+$/.test(item.id))).toBe(true);
  });

  it('spoonerism: all 70 items have identical normalized letter multisets between scrambled and answer', () => {
    for (const item of SPOONERISM_ITEMS) {
      const sortedScrambled = normalizeTr(item.scrambled).split('').sort().join('');
      const sortedAnswer = normalizeTr(item.answer).split('').sort().join('');
      expect(sortedScrambled, `Mismatch on ${item.id}: ${item.scrambled} vs ${item.answer}`).toBe(
        sortedAnswer,
      );
    }
  });

  it('one-clue: rejects the secret word submitted verbatim as a clue', () => {
    const game = createOneClueGame({
      nextInt: (min) => min,
      now: () => 10_000,
    });
    const state = game.createInitialState(makePlayers(3));
    const guesserId = state.guesserOrder[0]!;
    const clueGiverId = state.players.find((p) => p.id !== guesserId)!.id;
    const secretWord = state.words[0]!;

    const res = game.handleAction(state, clueGiverId, { type: 'SUBMIT_CLUE', clue: secretWord });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe(ERROR_CODES.INVALID_ACTION);
    }
  });

  it('one-card: permanent leave after drawing a playable card resets turn draw state for next player', () => {
    const clock = 10_000;
    const game = createOneCardGame({ rng: () => 0.1, now: () => clock });
    let state = game.createInitialState(makePlayers(3));
    const actorId = state.currentTurnPlayerId;
    const topCard = state.topCard;

    // Place a playable card on top of drawPile so DRAW_CARD enters hasDrawnThisTurn = true
    const forcedDrawCard = {
      id: 'forced-playable-1',
      color: state.activeColor,
      value: '7' as const,
      kind: 'number' as const,
    };
    expect(topCard).toBeTruthy();
    state = { ...state, drawPile: [forcedDrawCard, ...state.drawPile] };

    const drawRes = game.handleAction(state, actorId, { type: 'DRAW_CARD' });
    expect(drawRes.ok).toBe(true);
    if (!drawRes.ok) return;
    state = drawRes.state;
    expect(state.hasDrawnThisTurn).toBe(true);
    expect(state.drawnPlayableCardId).toBe(forcedDrawCard.id);

    state = game.onPlayerLeave!(state, actorId, true);
    expect(state.currentTurnPlayerId).not.toBe(actorId);
    expect(state.hasDrawnThisTurn).toBe(false);
    expect(state.drawnPlayableCardId).toBeNull();

    const nextPriv = game.getPrivateState(state, state.currentTurnPlayerId);
    expect(nextPriv).not.toBeNull();
    if (!nextPriv) return;
    expect(nextPriv.isMyTurn).toBe(true);
    expect(nextPriv.hasDrawnThisTurn).toBe(false);
  });

  it('water-fight: two players sharing (2,2) hit each other & permanent leave on GAME_OVER preserves winner', () => {
    const clock = 10_000;
    const game = createWaterFightGame({ now: () => clock });
    let state = game.createInitialState(makePlayers(2));
    state = {
      ...state,
      turnNumber: 7,
      positionsByPlayerId: {
        p1: { x: 2, y: 2 },
        p2: { x: 2, y: 2 },
      },
    };

    const a1 = game.handleAction(state, 'p1', {
      type: 'SUBMIT_MOVE',
      move: 'STAY',
      shootDir: 'UP',
    });
    expect(a1.ok).toBe(true);
    if (!a1.ok) return;
    const a2 = game.handleAction(a1.state, 'p2', {
      type: 'SUBMIT_MOVE',
      move: 'STAY',
      shootDir: 'DOWN',
    });
    expect(a2.ok).toBe(true);
    if (!a2.ok) return;
    state = a2.state;

    expect(state.wetCountByPlayerId.p1).toBeGreaterThanOrEqual(1);
    expect(state.wetCountByPlayerId.p2).toBeGreaterThanOrEqual(1);

    // Force p1 victory via permanent leave, then leave during GAME_OVER must not strip winner
    const p2Left = game.onPlayerLeave!(state, 'p2', true);
    expect(p2Left.phase).toBe('GAME_OVER');
    expect(game.getFinalStandings(p2Left)[0]!.playerId).toBe('p1');

    const p1LeftInGameOver = game.onPlayerLeave!(p2Left, 'p1', true);
    expect(game.getFinalStandings(p1LeftInGameOver)[0]!.playerId).toBe('p1');
  });

  it('bomb: survivor outscores eliminated player even with fewer words & leave in GAME_OVER preserves winner', () => {
    const clock = 10_000;
    const game = createBombGame({ nextInt: (min) => min, now: () => clock });
    let state = game.createInitialState(makePlayers(2));
    state = {
      ...state,
      wordsAcceptedByPlayerId: { p1: 12, p2: 1 },
    };

    const finished = game.onPlayerLeave!(state, 'p1', true);
    expect(finished.phase).toBe('GAME_OVER');
    expect(finished.winnerId).toBe('p2');

    const pub = game.getPublicState(finished);
    const p1Pub = pub.players.find((p) => p.id === 'p1')!;
    const p2Pub = pub.players.find((p) => p.id === 'p2')!;
    expect(p2Pub.score).toBeGreaterThan(p1Pub.score);

    const afterWinnerLeave = game.onPlayerLeave!(finished, 'p2', true);
    expect(afterWinnerLeave.winnerId).toBe('p2');
    expect(game.getFinalStandings(afterWinnerLeave)[0]!.playerId).toBe('p2');
  });

  it('spy-game: bot initial questioner acts without stalling on serverNow & 2-spy round survives 1 spy leaving', () => {
    let clock = 1_000_000;
    const game = createSpyGame({ nextInt: (min) => min, now: () => clock });
    let state = game.createInitialState(makePlayers(9), {
      roundCount: 1,
      questionDurationMinutes: 5,
      spyCount: 2,
      voteDurationSeconds: 30,
    });
    expect(state.spyIds).toHaveLength(2);

    // Move out of ROLE_REVEAL -> QUESTIONING
    clock += 8_000;
    state = game.onTick!(state, 8_000);
    expect(state.phase).toBe('QUESTIONING');

    const qId = state.currentQuestionerId!;
    const memory = new Map<string, unknown>();
    // Simulate 500ms bot polling ticks; bot must act once 3s passes (serverNow advances each tick)
    let action: ReturnType<typeof decideBotDecision> = null;
    for (let step = 0; step < 10; step += 1) {
      clock += 500;
      const pub = { ...game.getPublicState(state), serverNow: clock };
      const priv = game.getPrivateState(state, qId);
      action = decideBotDecision({
        gameId: SPY_GAME_ID,
        botId: qId,
        publicState: pub,
        privateState: priv,
        now: clock,
        memory,
        rng: () => 0.25,
        fastMode: false,
      });
      if (action) break;
    }
    expect(action?.kind).toBe('action');
    if (action?.kind === 'action') {
      expect((action.action as { type: string }).type).toBe('ASK_QUESTION');
    }

    // 1 of 2 spies leaves permanently -> round should continue
    const firstSpy = state.spyIds[0]!;
    const afterOneSpyLeave = game.onPlayerLeave!(state, firstSpy, true);
    expect(afterOneSpyLeave.phase).toBe('QUESTIONING');
  });

  it('host-only guard rejects non-host actions in secret-counter, flag-capital, pisti, and okey-101', () => {
    const sc = secretCounterGame.createInitialState(makePlayers(2));
    const scRes = secretCounterGame.handleAction(
      sc,
      'p2',
      { type: 'END_GAME' },
      { hostPlayerId: 'p1' },
    );
    expect(scRes.ok).toBe(false);
    if (!scRes.ok) expect(scRes.code).toBe(ERROR_CODES.NOT_HOST);

    const fcGame = createFlagCapitalGame({ rng: () => 0.1, now: () => 10_000 });
    let fcState = fcGame.createInitialState(makePlayers(2));
    fcState = { ...fcState, phase: 'REVEAL' };
    const fcRes = fcGame.handleAction(
      fcState,
      'p2',
      { type: 'NEXT_ROUND' },
      { hostPlayerId: 'p1' },
    );
    expect(fcRes.ok).toBe(false);
    if (!fcRes.ok) expect(fcRes.code).toBe(ERROR_CODES.NOT_HOST);

    const pGame = createPistiGame({ rng: () => 0.1, now: () => 10_000 });
    let pState = pGame.createInitialState(makePlayers(2));
    pState = { ...pState, phase: 'HAND_RESULT' };
    const pRes = pGame.handleAction(pState, 'p2', { type: 'NEXT_HAND' }, { hostPlayerId: 'p1' });
    expect(pRes.ok).toBe(false);
    if (!pRes.ok) expect(pRes.code).toBe(ERROR_CODES.NOT_HOST);

    const okGame = createOkey101Game({ rng: () => 0.1, now: () => 10_000 });
    let okState = okGame.createInitialState(makePlayers(2));
    okState = { ...okState, phase: 'HAND_RESULT' };
    const okRes = okGame.handleAction(okState, 'p2', { type: 'NEXT_HAND' }, { hostPlayerId: 'p1' });
    expect(okRes.ok).toBe(false);
    if (!okRes.ok) expect(okRes.code).toBe(ERROR_CODES.NOT_HOST);
  });

  it('backrooms: botAI emits valid SYNC stream, standings tie co-op winners, and handleGameStream stops loops on finish', () => {
    const state = backroomsGame.createInitialState(makePlayers(2));
    const escapedBoth = {
      ...state,
      finished: true,
      players: state.players.map((p) => ({ ...p, status: 'escaped' as const })),
    };
    const standings = backroomsGame.getFinalStandings!(escapedBoth);
    expect(standings.every((s) => s.rank === 1)).toBe(true);

    const pub = backroomsGame.getPublicState(state) as BackroomsPublicState;
    const botDecision = decideBotDecision({
      gameId: BACKROOMS_GAME_ID,
      botId: 'p1',
      publicState: pub,
      privateState: null,
      now: 10_000,
      memory: new Map(),
      rng: () => 0.5,
      fastMode: true,
    });
    expect(botDecision?.kind).toBe('stream');
    if (botDecision?.kind === 'stream') {
      expect(botDecision.payloads[0]).toMatchObject({ type: 'SYNC' });
    }

    // RoomService handleGameStream completion stops tick timer & updates finished state
    let finishedEmitted = false;
    const service = new RoomService(createDefaultGameRegistry(), loadConfig(), {
      onGameStateUpdated: (_code, payload) => {
        if ((payload.state as BackroomsPublicState).finished) {
          finishedEmitted = true;
        }
      },
    });
    const host = service.createRoom('Host', 'sock-h');
    service.selectGame('sock-h', BACKROOMS_GAME_ID);
    service.startGame('sock-h');
    const ok = service.handleGameStream('sock-h', { type: 'DIE' });
    expect(ok).toBe(true);
    expect(finishedEmitted).toBe(true);
    service.destroy();
    void host;
  });
});
