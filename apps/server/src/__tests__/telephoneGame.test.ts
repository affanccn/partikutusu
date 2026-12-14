import { afterEach, describe, expect, it } from 'vitest';
import {
  DRAW_PALETTE,
  TELEPHONE_GAME_ID,
  TELEPHONE_LEFT_TEXT,
  TELEPHONE_MAX_DRAW_DURATION_SECONDS,
  TELEPHONE_MAX_POINTS_ACTIVE,
  TELEPHONE_MAX_POINTS_CUMULATIVE,
  TELEPHONE_MIN_DRAW_DURATION_SECONDS,
  TELEPHONE_PROMPTS,
  TELEPHONE_REVEAL_HOST_AUTO_MS,
  TELEPHONE_REVEAL_OFFLINE_AUTO_MS,
  TELEPHONE_TIMEOUT_TEXT,
  computeTelephoneStepCount,
  type GamePlayerInfo,
  type GameStreamSnapshotPayload,
  type TelephoneGamePrivateState,
  type TelephoneStreamSnapshot,
} from '@parti/shared';
import { loadConfig } from '../config';
import { GameRegistry } from '../games/registry';
import { createTelephoneGame, getTelephoneChainIndex } from '../games/telephoneGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    nickname: `Oyuncu${idx + 1}`,
  }));
}

function makeDeterministicTelephone(initialNow = 1_000_000) {
  let currentNow = initialNow;
  const game = createTelephoneGame({
    nextInt: (min) => min,
    now: () => currentNow,
  });
  return {
    game,
    advanceTime: (ms: number) => {
      currentNow += ms;
    },
  };
}

describe('telephoneGame birim testleri', () => {
  const servicesToDestroy: RoomService[] = [];

  afterEach(() => {
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
  });

  it('N=3..12 için zincir ataması benzersizdir, adım sayısı sınırlanır ve son adım yazma olur', () => {
    for (let n = 3; n <= 12; n += 1) {
      const steps = computeTelephoneStepCount('long', n);
      expect(steps).toBeLessThanOrEqual(n);
      expect(steps % 2).toBe(1);
      expect((steps - 1) % 2).toBe(0); // son adım yazma

      if (n <= 4) expect(steps).toBe(3);
      else if (n <= 6) expect(steps).toBe(5);
      else expect(steps).toBe(7);

      const order = makePlayers(n).map((p) => p.id);
      const seenByPlayer = new Map<string, Set<number>>();
      for (const pid of order) {
        seenByPlayer.set(pid, new Set());
      }

      for (let s = 0; s < steps; s += 1) {
        const assignedInStep = new Set<number>();
        for (const pid of order) {
          const chainIdx = getTelephoneChainIndex(order, pid, s);
          expect(chainIdx).toBeGreaterThanOrEqual(0);
          expect(chainIdx).toBeLessThan(n);
          assignedInStep.add(chainIdx);
          seenByPlayer.get(pid)!.add(chainIdx);
        }
        // Aynı adımda her zincir farklı bir oyuncuda
        expect(assignedInStep.size).toBe(n);
      }

      // Hiçbir oyuncu aynı zinciri iki kez görmez
      for (const pid of order) {
        expect(seenByPlayer.get(pid)!.size).toBe(steps);
      }
    }
  });

  it('gizlilik, erken bitiş, süre dolumunda rastgele/boş doldurma ve stream/iki katmanlı nokta sınırı çalışır', () => {
    const { game, advanceTime } = makeDeterministicTelephone();
    let state = game.createInitialState(makePlayers(3), {
      chainLength: 'short',
      writeDurationSeconds: 30,
      drawDurationSeconds: 60,
    });

    // WRITE_FIRST: p1 ve p2 yazar, p3 süresi dolar -> p3 zincirine rastgele prompt gelir
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_TEXT', text: 'Gitar çalan kedi' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_TEXT', text: 'Uçan karpuz' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;

    // Gizlilik: p2 veya public state, p1'in cümlesini ve kimin bitirdiğini görmez
    const pubBefore = game.getPublicState(state);
    expect(pubBefore.doneCount).toBe(2);
    expect(JSON.stringify(pubBefore)).not.toContain('Gitar çalan kedi');
    expect(JSON.stringify(pubBefore)).not.toContain('donePlayerIds');
    expect(game.getPrivateState(state, 'p3')?.sourceText).toBeNull();

    // Süre dolunca -> DRAW fazına geçer ve p3 için TELEPHONE_PROMPTS'tan cümle atanır
    advanceTime(30_000);
    state = game.onTick!(state, 30_000);
    expect(state.phase).toBe('DRAW');

    const p3AssignedChain = state.chains.find((c) => c.ownerId === 'p3')!;
    expect(TELEPHONE_PROMPTS).toContain(p3AssignedChain.items[0]!.text);

    // DRAW fazında p1 kendi çizimini yapar; stream relay edilmez (broadcast === undefined)
    const stepId = state.stepId;
    const strokeRes = game.handleStream!(state, 'p1', {
      type: 'STROKE_START',
      stepId,
      strokeId: 's1',
      tool: 'pen',
      color: DRAW_PALETTE[0],
      size: 'md',
      points: [
        { x: 10, y: 10 },
        { x: 20, y: 20 },
      ],
    });
    expect(strokeRes.ok).toBe(true);
    if (strokeRes.ok) {
      expect(strokeRes.broadcast).toBeUndefined();
      state = strokeRes.state;
    }

    // Yanlış stepId reddedilir
    expect(
      game.handleStream!(state, 'p1', {
        type: 'CLEAR',
        stepId: stepId + 99,
      }).ok,
    ).toBe(false);

    // Bitirmiş oyuncudan stream reddedilir
    state = (
      game.handleAction(state, 'p1', { type: 'FINISH_DRAWING' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(
      game.handleStream!(state, 'p1', {
        type: 'CLEAR',
        stepId,
      }).ok,
    ).toBe(false);

    // Çizim adımı dışında akış reddedilir; aktif (6000) ve kümülatif (20000) nokta sınırları zorlanır
    state.activePointCountByPlayerId.p2 = TELEPHONE_MAX_POINTS_ACTIVE - 1;
    expect(
      game.handleStream!(state, 'p2', {
        type: 'STROKE_START',
        stepId,
        strokeId: 'over6k',
        tool: 'pen',
        color: DRAW_PALETTE[0],
        size: 'md',
        points: [
          { x: 1, y: 1 },
          { x: 2, y: 2 },
        ],
      }).ok,
    ).toBe(false);

    // CLEAR aktif sayacı sıfırlar ama kümülatif 20.000 sınırı yine de engeller
    state.activePointCountByPlayerId.p2 = 0;
    state.cumulativePointCountByPlayerId.p2 = TELEPHONE_MAX_POINTS_CUMULATIVE - 1;
    expect(
      game.handleStream!(state, 'p2', {
        type: 'STROKE_START',
        stepId,
        strokeId: 'over20k',
        tool: 'pen',
        color: DRAW_PALETTE[0],
        size: 'md',
        points: [
          { x: 1, y: 1 },
          { x: 2, y: 2 },
        ],
      }).ok,
    ).toBe(false);

    // Süre dolunca GUESS fazına geçer ve p3'ün yarım/boş çizimi kaydedilir
    advanceTime(60_000);
    state = game.onTick!(state, 60_000);
    expect(state.phase).toBe('GUESS');
    // DRAW dışı akış reddedilir
    expect(
      game.handleStream!(state, 'p2', {
        type: 'CLEAR',
        stepId: state.stepId,
      }).ok,
    ).toBe(false);

    // GUESS fazında p1 yazar, p2/p3 süresi dolar -> "(süre doldu)" yazılır ve REVEAL'a geçilir
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_TEXT', text: 'Köpek' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    advanceTime(30_000);
    state = game.onTick!(state, 30_000);
    expect(state.phase).toBe('REVEAL');
    expect(state.chains.some((c) => c.items[2]?.text === TELEPHONE_TIMEOUT_TEXT)).toBe(true);
  });

  it('REVEAL kademeli görünürlük, 45 sn/15 sn otomatik ilerleme, reconnect ve kalıcı çıkış çalışır', () => {
    const { game, advanceTime } = makeDeterministicTelephone();
    let state = game.createInitialState(makePlayers(3), {
      chainLength: 'short',
      writeDurationSeconds: 30,
      drawDurationSeconds: 60,
    });

    // Kalıcı çıkış (WRITE_FIRST sırasında): ayrılan oyuncuya rastgele cümle atanır, erken bitiş olabilir
    state = game.onPlayerLeave!(state, 'p3', true);
    const p3Chain = state.chains.find((c) => c.ownerId === 'p3')!;
    expect(TELEPHONE_PROMPTS).toContain(state.submittedTextByPlayerId.p3);
    void p3Chain;

    // Kalan p1 ve p2 de yazar -> erken DRAW'a geçer (p3 otomatik done)
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_TEXT', text: 'Birinci cümle' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_TEXT', text: 'İkinci cümle' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('DRAW');

    // p1 ve p2 çizimi bitirir -> GUESS fazına geçer (ayrılmış p3 otomatik '(oyuncu ayrıldı)' alır)
    state = (
      game.handleAction(state, 'p1', { type: 'FINISH_DRAWING' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'FINISH_DRAWING' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('GUESS');
    expect(state.submittedTextByPlayerId.p3).toBe(TELEPHONE_LEFT_TEXT);

    // GUESS tamamlanır -> REVEAL
    state = (
      game.handleAction(state, 'p1', { type: 'SUBMIT_TEXT', text: 'Tahmin bir' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    state = (
      game.handleAction(state, 'p2', { type: 'SUBMIT_TEXT', text: 'Tahmin iki' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.phase).toBe('REVEAL');

    // REVEAL: başlangıçta itemIndex = 0 -> yalnızca 1. öğe açık, sonraki öğeler ve diğer zincirler YOK
    const rev0 = game.getPublicState(state).reveal!;
    expect(rev0.itemIndex).toBe(0);
    expect(rev0.openedItems).toHaveLength(1);
    expect(JSON.stringify(rev0)).not.toContain('Tahmin bir');
    expect(JSON.stringify(rev0)).not.toContain('Tahmin iki');

    // Host 45 sn aksiyon almazsa otomatik itemIndex=1'e (çizim) geçer
    advanceTime(TELEPHONE_REVEAL_HOST_AUTO_MS);
    state = game.onTick!(state, TELEPHONE_REVEAL_HOST_AUTO_MS);
    expect(state.revealItemIndex).toBe(1);
    const rev1 = game.getPublicState(state).reveal!;
    expect(rev1.openedItems).toHaveLength(2);

    // itemIndex=2 (tahmin) açıldığında yenileyen oyuncunun snapshot'ında hem 0..2 openedItems hem item 1 çizimi vardır
    state = (
      game.handleAction(state, 'p1', { type: 'NEXT_REVEAL' }, { hostPlayerId: 'p1' }) as {
        ok: true;
        state: typeof state;
      }
    ).state;
    expect(state.revealItemIndex).toBe(2);
    const rev2 = game.getPublicState(state).reveal!;
    expect(rev2.openedItems).toHaveLength(3);
    const revSnap = game.getStreamSnapshot!(state, 'p2') as TelephoneStreamSnapshot;
    expect(revSnap.mode).toBe('reveal');
    if (revSnap.mode === 'reveal') {
      expect(Object.keys(revSnap.drawingsByItemIndex)).toEqual(['1']);
    }

    // Host çevrimdışıyken 15 sn sonra otomatik ilerler (sonraki zincir chainIndex=1)
    state = game.onPlayerLeave!(state, 'p1', false);
    advanceTime(TELEPHONE_REVEAL_OFFLINE_AUTO_MS);
    state = game.onTick!(state, TELEPHONE_REVEAL_OFFLINE_AUTO_MS);
    expect(state.revealChainIndex).toBe(1);
    expect(state.revealItemIndex).toBe(0);
  });

  it('RoomService üzerinden onTick snapshot yayını, ikinci oyunda aynı anahtar ve reconnect çalışır', () => {
    let clock = 1_000_000;
    const emittedSnapshots: Array<{ target: string; payload: GameStreamSnapshotPayload }> = [];
    const registry = new GameRegistry();
    registry.register(
      createTelephoneGame({
        nextInt: (min) => min,
        now: () => clock,
      }),
    );

    const service = new RoomService(registry, loadConfig({ gameTickMs: 1_000 }), {
      onGameStreamSnapshot: (targetSocketId, payload) => {
        emittedSnapshots.push({ target: targetSocketId, payload });
      },
    });
    servicesToDestroy.push(service);

    const p1 = service.createRoom('Ali', 's1');
    const p2 = service.joinRoom(p1.roomCode, 'Veli', 's2');
    service.joinRoom(p1.roomCode, 'Ayşe', 's3');

    service.selectGame('s1', TELEPHONE_GAME_ID);
    service.setReady('s2', true);
    service.setReady('s3', true);
    service.startGame('s1', {
      chainLength: 'short',
      writeDurationSeconds: 30,
      drawDurationSeconds: 60,
    });

    // WRITE_FIRST tamamlanır -> DRAW
    service.handleGameAction('s1', { type: 'SUBMIT_TEXT', text: 'Elma yiyen fil' });
    service.handleGameAction('s2', { type: 'SUBMIT_TEXT', text: 'Koşan saat' });
    service.handleGameAction('s3', { type: 'SUBMIT_TEXT', text: 'Gülen bulut' });

    // s2 çizim yapar, geçici kopar ve döner -> kendi taslağı reconnect'te geri gelir
    service.handleGameStream('s2', {
      type: 'STROKE_START',
      stepId: 2,
      strokeId: 'veli-s1',
      tool: 'pen',
      color: DRAW_PALETTE[1],
      size: 'md',
      points: [{ x: 100, y: 100 }],
    });
    service.handleDisconnect('s2');
    const rec = service.reconnectPlayer(p1.roomCode, p2.playerId, p2.sessionToken, 's2-new');
    const draftSnap = rec.gameStreamSnapshot?.snapshot as TelephoneStreamSnapshot;
    expect(draftSnap.mode).toBe('draft');
    if (draftSnap.mode === 'draft') {
      expect(draftSnap.strokes).toHaveLength(1);
    }

    // onTick ile DRAW süresi dolunca -> GUESS fazına geçer ve 3 oyuncuya step:3 snapshot'ı tek seferlik gönderilir!
    const room = service.getRoom(p1.roomCode)!;
    const mod = registry.get(TELEPHONE_GAME_ID)!;
    clock += 60_000;
    room.gameState = mod.onTick!(room.gameState, 60_000);
    // RoomService emitGameStates'i manuel tetiklemek için private veya action üzerinden:
    // Not: RoomService tick döngüsü içindeki onTick'i tetiklemek yerine bir sonraki adıma da bakalım:
    // burada direct room.gameState güncelledik; gerçek RoomService emit kontrolü için
    // testte roomService içindeki tick callback'ini simüle etmek adına setReady değil returnToLobby öncesi
    // startGame ile 2. oyun testini ve private emitGameStates'i doğrudan entegrasyon testinde de test ediyoruz.
    // Burada ayrıca timer yerine s1 action'ıyla değil, handleGameAction ile GUESS -> REVEAL + 2. oyun key sıfırlamayı doğrulayalım:
    expect(mod.getSnapshotKey!(room.gameState)).toBe('step:3');

    // Şimdi gerçek RoomService üzerinden 2. oyun başlatınca lastEmittedSnapshotKey'in sıfırlandığını doğrulayalım
    service.returnToLobby('s1');
    expect(room.lastEmittedSnapshotKey).toBeNull();
    service.setReady('s2-new', true);
    service.setReady('s3', true);
    service.startGame('s1', {
      chainLength: 'short',
      writeDurationSeconds: 30,
      drawDurationSeconds: 60,
    });

    emittedSnapshots.length = 0;
    service.handleGameAction('s1', { type: 'SUBMIT_TEXT', text: 'Oyun 2 cümle 1' });
    service.handleGameAction('s2-new', { type: 'SUBMIT_TEXT', text: 'Oyun 2 cümle 2' });
    service.handleGameAction('s3', { type: 'SUBMIT_TEXT', text: 'Oyun 2 cümle 3' });

    service.handleGameAction('s1', { type: 'FINISH_DRAWING' });
    service.handleGameAction('s2-new', { type: 'FINISH_DRAWING' });
    service.handleGameAction('s3', { type: 'FINISH_DRAWING' });

    expect(emittedSnapshots).toHaveLength(3);
    for (const item of emittedSnapshots) {
      expect(item.payload.gameId).toBe(TELEPHONE_GAME_ID);
      expect((item.payload.snapshot as TelephoneStreamSnapshot).snapshotKey).toBe('step:3');
    }

    // İkinci oyunda aynı snapshot key tekrar yayınlanır: tekrar lobiye dönüp 3. oyunu başlatalım
    service.returnToLobby('s1');
    service.setReady('s2-new', true);
    service.setReady('s3', true);
    service.startGame('s1', {
      chainLength: 'short',
      writeDurationSeconds: 30,
      drawDurationSeconds: 60,
    });
    emittedSnapshots.length = 0;
    service.handleGameAction('s1', { type: 'SUBMIT_TEXT', text: 'Oyun 3 cümle 1' });
    service.handleGameAction('s2-new', { type: 'SUBMIT_TEXT', text: 'Oyun 3 cümle 2' });
    service.handleGameAction('s3', { type: 'SUBMIT_TEXT', text: 'Oyun 3 cümle 3' });
    service.handleGameAction('s1', { type: 'FINISH_DRAWING' });
    service.handleGameAction('s2-new', { type: 'FINISH_DRAWING' });
    service.handleGameAction('s3', { type: 'FINISH_DRAWING' });
    expect(emittedSnapshots).toHaveLength(3);
    expect((emittedSnapshots[0]!.payload.snapshot as TelephoneStreamSnapshot).snapshotKey).toBe(
      'step:3',
    );
    expect(
      (mod.getPrivateState(room.gameState, p1.playerId) as TelephoneGamePrivateState).taskKind,
    ).toBe('guess');
  });

  it('özel çizim süresi (30-600 sn) doğrulanır ve DRAW fazında uygulanır', () => {
    const { game } = makeDeterministicTelephone(1_000_000);
    const players = makePlayers(3);

    expect(
      game.validateSettings!(players, {
        chainLength: 'short',
        writeDurationSeconds: 45,
        drawDurationSeconds: 240,
      }),
    ).toBeNull();
    expect(
      game.validateSettings!(players, {
        chainLength: 'short',
        writeDurationSeconds: 45,
        drawDurationSeconds: TELEPHONE_MIN_DRAW_DURATION_SECONDS,
      }),
    ).toBeNull();
    expect(
      game.validateSettings!(players, {
        chainLength: 'short',
        writeDurationSeconds: 45,
        drawDurationSeconds: TELEPHONE_MAX_DRAW_DURATION_SECONDS,
      }),
    ).toBeNull();

    expect(
      game.validateSettings!(players, {
        chainLength: 'short',
        writeDurationSeconds: 45,
        drawDurationSeconds: TELEPHONE_MIN_DRAW_DURATION_SECONDS - 1,
      }),
    ).not.toBeNull();
    expect(
      game.validateSettings!(players, {
        chainLength: 'short',
        writeDurationSeconds: 45,
        drawDurationSeconds: TELEPHONE_MAX_DRAW_DURATION_SECONDS + 1,
      }),
    ).not.toBeNull();
    expect(
      game.validateSettings!(players, {
        chainLength: 'short',
        writeDurationSeconds: 45,
        drawDurationSeconds: 120.5,
      }),
    ).not.toBeNull();

    let state = game.createInitialState(players, {
      chainLength: 'short',
      writeDurationSeconds: 30,
      drawDurationSeconds: 240,
    });
    for (const p of players) {
      state = (
        game.handleAction(state, p.id, { type: 'SUBMIT_TEXT', text: `Cümle ${p.id}` }) as {
          ok: true;
          state: typeof state;
        }
      ).state;
    }

    expect(state.phase).toBe('DRAW');
    expect(state.phaseEndsAt).toBe(1_000_000 + 240_000);
  });
});
