import crypto from 'node:crypto';
import {
  DEFAULT_TELEPHONE_GAME_SETTINGS,
  ERROR_CODES,
  TELEPHONE_GAME_ID,
  TELEPHONE_LEFT_TEXT,
  TELEPHONE_MAX_PLAYERS,
  TELEPHONE_MAX_POINTS_ACTIVE,
  TELEPHONE_MAX_POINTS_CUMULATIVE,
  TELEPHONE_MIN_PLAYERS,
  TELEPHONE_MIN_PLAYERS_TO_CONTINUE,
  TELEPHONE_PROMPTS,
  TELEPHONE_REVEAL_HOST_AUTO_MS,
  TELEPHONE_REVEAL_OFFLINE_AUTO_MS,
  TELEPHONE_TIMEOUT_TEXT,
  computeTelephoneStepCount,
  telephoneGameActionSchema,
  telephoneGameSettingsSchema,
  telephoneStreamEventSchema,
  type DrawStroke,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type GameStreamResult,
  type TelephoneGameAction,
  type TelephoneGamePhase,
  type TelephoneGamePrivateState,
  type TelephoneGamePublicState,
  type TelephoneGameSettings,
  type TelephonePublicPlayer,
  type TelephoneRevealItem,
  type TelephoneRevealPublic,
  type TelephoneStreamEvent,
  type TelephoneStreamSnapshot,
  type TelephoneTaskKind,
} from '@parti/shared';

export interface TelephoneGameDeps {
  nextInt?: (minInclusive: number, maxInclusive: number) => number;
  rng?: () => number;
  now?: () => number;
  prompts?: readonly string[];
}

export interface TelephoneChainItem {
  itemIndex: number;
  kind: 'text' | 'drawing';
  authorId: string;
  authorNickname: string;
  text: string | null;
  strokes: DrawStroke[] | null;
}

export interface TelephoneChain {
  ownerId: string;
  ownerNickname: string;
  items: TelephoneChainItem[];
}

export interface TelephoneGameState {
  settings: TelephoneGameSettings;
  phase: TelephoneGamePhase;
  stepIndex: number;
  stepId: number;
  totalSteps: number;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  playerOrder: string[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  donePlayerIds: string[];
  chains: TelephoneChain[];
  usedPromptIndices: number[];
  submittedTextByPlayerId: Record<string, string>;
  draftStrokesByPlayerId: Record<string, DrawStroke[]>;
  activeStrokeIdByPlayerId: Record<string, string | null>;
  activePointCountByPlayerId: Record<string, number>;
  cumulativePointCountByPlayerId: Record<string, number>;
  revealChainIndex: number;
  revealItemIndex: number;
  statusMessage: string | null;
}

const defaultNextInt = (minInclusive: number, maxInclusive: number): number =>
  crypto.randomInt(minInclusive, maxInclusive + 1);

function shuffle<T>(items: readonly T[], nextInt: (min: number, max: number) => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = nextInt(0, i);
    const temp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = temp;
  }
  return copy;
}

function cloneStrokes(strokes: readonly DrawStroke[] | null | undefined): DrawStroke[] {
  if (!strokes) {
    return [];
  }
  return strokes.map((s) => ({
    ...s,
    points: s.points.map((pt) => ({ x: pt.x, y: pt.y })),
  }));
}

export function getTelephoneChainIndex(
  playerOrder: readonly string[],
  playerId: string,
  stepIndex: number,
): number {
  const n = playerOrder.length;
  const idx = playerOrder.indexOf(playerId);
  if (idx === -1 || n === 0) {
    return -1;
  }
  return (((idx - stepIndex) % n) + n) % n;
}

export function createTelephoneGame(
  deps: TelephoneGameDeps = {},
): GameModule<
  TelephoneGameState,
  TelephoneGamePublicState,
  TelephoneGamePrivateState,
  TelephoneGameAction,
  TelephoneGameSettings,
  TelephoneStreamEvent
> {
  const nextInt =
    deps.nextInt ??
    (deps.rng
      ? (minInclusive: number, maxInclusive: number) => {
          const raw = deps.rng!();
          const clamped = Math.min(0.999999999, Math.max(0, raw));
          return minInclusive + Math.floor(clamped * (maxInclusive - minInclusive + 1));
        }
      : defaultNextInt);

  const now = deps.now ?? (() => Date.now());
  const promptPool = deps.prompts && deps.prompts.length > 0 ? deps.prompts : TELEPHONE_PROMPTS;

  const getNickname = (players: readonly GamePlayerInfo[], playerId: string): string =>
    players.find((p) => p.id === playerId)?.nickname ?? 'Oyuncu';

  const getConnectedActiveIds = (state: {
    playerOrder: readonly string[];
    removedPlayerIds: readonly string[];
    disconnectedPlayerIds: readonly string[];
  }): string[] =>
    state.playerOrder.filter(
      (id) => !state.removedPlayerIds.includes(id) && !state.disconnectedPlayerIds.includes(id),
    );

  const pickUniquePrompt = (
    usedPromptIndices: readonly number[],
  ): { prompt: string; nextUsedIndices: number[] } => {
    const available: number[] = [];
    for (let i = 0; i < promptPool.length; i += 1) {
      if (!usedPromptIndices.includes(i)) {
        available.push(i);
      }
    }
    const candidates = available.length > 0 ? available : promptPool.map((_, i) => i);
    const chosenIndex = candidates[nextInt(0, candidates.length - 1)] ?? 0;
    const prompt = promptPool[chosenIndex] ?? 'Kedi';
    return {
      prompt,
      nextUsedIndices: available.length > 0 ? [...usedPromptIndices, chosenIndex] : [chosenIndex],
    };
  };

  const getPhaseForStep = (stepIndex: number): TelephoneGamePhase => {
    if (stepIndex === 0) {
      return 'WRITE_FIRST';
    }
    return stepIndex % 2 === 1 ? 'DRAW' : 'GUESS';
  };

  const getRevealDurationMs = (state: {
    hostPlayerId: string;
    disconnectedPlayerIds: readonly string[];
    removedPlayerIds: readonly string[];
  }): number => {
    const isHostOnline =
      Boolean(state.hostPlayerId) &&
      !state.removedPlayerIds.includes(state.hostPlayerId) &&
      !state.disconnectedPlayerIds.includes(state.hostPlayerId);
    return isHostOnline ? TELEPHONE_REVEAL_HOST_AUTO_MS : TELEPHONE_REVEAL_OFFLINE_AUTO_MS;
  };

  const finalizeCurrentStepAndAdvance = (
    state: TelephoneGameState,
    currentNow: number,
  ): TelephoneGameState => {
    const nextChains = state.chains.map((chain) => ({
      ...chain,
      items: [...chain.items],
    }));
    let nextUsedPromptIndices = [...state.usedPromptIndices];

    const stepIdx = state.stepIndex;
    const isDrawStep = state.phase === 'DRAW';

    for (const playerId of state.playerOrder) {
      const chainIdx = getTelephoneChainIndex(state.playerOrder, playerId, stepIdx);
      if (chainIdx === -1) {
        continue;
      }
      const chain = nextChains[chainIdx]!;
      const alreadyRecorded = chain.items.some((item) => item.itemIndex === stepIdx);
      if (alreadyRecorded) {
        continue;
      }

      const isRemoved = state.removedPlayerIds.includes(playerId);
      const authorNickname = getNickname(state.players, playerId);

      if (isDrawStep) {
        const draft = state.draftStrokesByPlayerId[playerId] ?? [];
        chain.items.push({
          itemIndex: stepIdx,
          kind: 'drawing',
          authorId: playerId,
          authorNickname,
          text: null,
          strokes: cloneStrokes(draft),
        });
      } else {
        const submitted = state.submittedTextByPlayerId[playerId];
        let finalText = submitted;
        if (!finalText) {
          if (stepIdx === 0) {
            const picked = pickUniquePrompt(nextUsedPromptIndices);
            finalText = picked.prompt;
            nextUsedPromptIndices = picked.nextUsedIndices;
          } else {
            finalText = isRemoved ? TELEPHONE_LEFT_TEXT : TELEPHONE_TIMEOUT_TEXT;
          }
        }
        chain.items.push({
          itemIndex: stepIdx,
          kind: 'text',
          authorId: playerId,
          authorNickname,
          text: finalText,
          strokes: null,
        });
      }
    }

    const nextStepIndex = stepIdx + 1;
    if (nextStepIndex >= state.totalSteps) {
      const revealMs = getRevealDurationMs(state);
      return {
        ...state,
        phase: 'REVEAL',
        clockMs: currentNow,
        phaseEndsAt: currentNow + revealMs,
        donePlayerIds: [],
        chains: nextChains,
        usedPromptIndices: nextUsedPromptIndices,
        submittedTextByPlayerId: {},
        draftStrokesByPlayerId: {},
        activeStrokeIdByPlayerId: {},
        activePointCountByPlayerId: {},
        cumulativePointCountByPlayerId: {},
        revealChainIndex: 0,
        revealItemIndex: 0,
        statusMessage: 'Zincirler tamamlandı! Sonuçlar açılıyor...',
      };
    }

    const nextPhase = getPhaseForStep(nextStepIndex);
    const nextStepId = state.stepId + 1;
    const durationSec =
      nextPhase === 'DRAW'
        ? state.settings.drawDurationSeconds
        : state.settings.writeDurationSeconds;

    // Kalıcı ayrılan oyuncuların bir sonraki adımları otomatik doldurulur
    const preDoneIds: string[] = [];
    const preSubmitted: Record<string, string> = {};
    const preDrafts: Record<string, DrawStroke[]> = {};
    const preActiveStrokes: Record<string, string | null> = {};
    const preActiveCounts: Record<string, number> = {};
    const preCumCounts: Record<string, number> = {};

    for (const playerId of state.playerOrder) {
      preDrafts[playerId] = [];
      preActiveStrokes[playerId] = null;
      preActiveCounts[playerId] = 0;
      preCumCounts[playerId] = 0;

      if (state.removedPlayerIds.includes(playerId)) {
        preDoneIds.push(playerId);
        if (nextPhase !== 'DRAW') {
          preSubmitted[playerId] = TELEPHONE_LEFT_TEXT;
        }
      }
    }

    return {
      ...state,
      phase: nextPhase,
      stepIndex: nextStepIndex,
      stepId: nextStepId,
      clockMs: currentNow,
      phaseEndsAt: currentNow + durationSec * 1000,
      donePlayerIds: preDoneIds,
      chains: nextChains,
      usedPromptIndices: nextUsedPromptIndices,
      submittedTextByPlayerId: preSubmitted,
      draftStrokesByPlayerId: preDrafts,
      activeStrokeIdByPlayerId: preActiveStrokes,
      activePointCountByPlayerId: preActiveCounts,
      cumulativePointCountByPlayerId: preCumCounts,
      statusMessage: null,
    };
  };

  const maybeCompleteStepEarly = (
    state: TelephoneGameState,
    currentNow: number,
  ): TelephoneGameState => {
    if (state.phase !== 'WRITE_FIRST' && state.phase !== 'DRAW' && state.phase !== 'GUESS') {
      return state;
    }
    const connectedActive = getConnectedActiveIds(state);
    if (connectedActive.length === 0) {
      return state;
    }
    const allConnectedDone = connectedActive.every((id) => state.donePlayerIds.includes(id));
    if (!allConnectedDone) {
      return state;
    }
    return finalizeCurrentStepAndAdvance(state, currentNow);
  };

  const advanceReveal = (state: TelephoneGameState, currentNow: number): TelephoneGameState => {
    if (state.phase !== 'REVEAL') {
      return state;
    }
    const currentChain = state.chains[state.revealChainIndex];
    if (!currentChain) {
      return {
        ...state,
        phase: 'GAME_OVER',
        clockMs: currentNow,
        phaseEndsAt: null,
        statusMessage: 'Tüm zincirler gösterildi!',
      };
    }

    if (state.revealItemIndex + 1 < currentChain.items.length) {
      const revealMs = getRevealDurationMs(state);
      return {
        ...state,
        clockMs: currentNow,
        revealItemIndex: state.revealItemIndex + 1,
        phaseEndsAt: currentNow + revealMs,
        statusMessage: null,
      };
    }

    if (state.revealChainIndex + 1 < state.chains.length) {
      const revealMs = getRevealDurationMs(state);
      return {
        ...state,
        clockMs: currentNow,
        revealChainIndex: state.revealChainIndex + 1,
        revealItemIndex: 0,
        phaseEndsAt: currentNow + revealMs,
        statusMessage: null,
      };
    }

    return {
      ...state,
      phase: 'GAME_OVER',
      clockMs: currentNow,
      phaseEndsAt: null,
      statusMessage: 'Tüm zincirler gösterildi!',
    };
  };

  const getLatestRevealDrawingIndex = (state: TelephoneGameState): number => {
    const chain = state.chains[state.revealChainIndex];
    if (!chain) {
      return -1;
    }
    for (let i = state.revealItemIndex; i >= 0; i -= 1) {
      if (chain.items[i]?.kind === 'drawing') {
        return i;
      }
    }
    return -1;
  };

  const buildRevealPublic = (state: TelephoneGameState): TelephoneRevealPublic | null => {
    if (state.phase !== 'REVEAL') {
      return null;
    }
    const chain = state.chains[state.revealChainIndex];
    if (!chain) {
      return null;
    }

    const openedItems: TelephoneRevealItem[] = chain.items
      .slice(0, state.revealItemIndex + 1)
      .map((item) => ({
        itemIndex: item.itemIndex,
        kind: item.kind,
        authorId: item.authorId,
        authorNickname: item.authorNickname,
        text: item.kind === 'text' ? item.text : null,
      }));

    const latestDrawingIdx = getLatestRevealDrawingIndex(state);
    const snapshotKey =
      latestDrawingIdx >= 0 ? `reveal:${state.revealChainIndex}:${latestDrawingIdx}` : '';

    return {
      chainIndex: state.revealChainIndex,
      totalChains: state.chains.length,
      chainOwnerId: chain.ownerId,
      chainOwnerNickname: chain.ownerNickname,
      itemIndex: state.revealItemIndex,
      totalItems: chain.items.length,
      openedItems,
      isLastItemInChain: state.revealItemIndex >= chain.items.length - 1,
      isLastChain: state.revealChainIndex >= state.chains.length - 1,
      snapshotKey,
    };
  };

  return {
    id: TELEPHONE_GAME_ID,
    name: 'Çizim Telefonu',
    description:
      'Cümle yaz, çiz, çizimi tahmin et! Her zincir elden ele dolaşır ve sonunda ortaya komik hikayeler çıkar.',
    minPlayers: TELEPHONE_MIN_PLAYERS,
    maxPlayers: TELEPHONE_MAX_PLAYERS,
    minPlayersToContinue: TELEPHONE_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: telephoneGameActionSchema,
    settingsSchema: telephoneGameSettingsSchema,
    streamSchema: telephoneStreamEventSchema,

    validateSettings(players: GamePlayerInfo[], settings: TelephoneGameSettings): string | null {
      const parsed = telephoneGameSettingsSchema.safeParse(settings);
      if (!parsed.success) {
        return parsed.error.issues[0]?.message ?? 'Çizim Telefonu ayarları geçersiz.';
      }
      if (players.length < TELEPHONE_MIN_PLAYERS) {
        return `Çizim Telefonu için en az ${TELEPHONE_MIN_PLAYERS} oyuncu gerekir.`;
      }
      return null;
    },

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: TelephoneGameSettings,
    ): TelephoneGameState {
      const settings = rawSettings ?? DEFAULT_TELEPHONE_GAME_SETTINGS;
      const currentNow = now();
      const playerOrder = shuffle(
        players.map((p) => p.id),
        nextInt,
      );
      const totalSteps = computeTelephoneStepCount(settings.chainLength, players.length);

      const chains: TelephoneChain[] = playerOrder.map((ownerId) => ({
        ownerId,
        ownerNickname: getNickname(players, ownerId),
        items: [],
      }));

      const draftStrokesByPlayerId: Record<string, DrawStroke[]> = {};
      const activeStrokeIdByPlayerId: Record<string, string | null> = {};
      const activePointCountByPlayerId: Record<string, number> = {};
      const cumulativePointCountByPlayerId: Record<string, number> = {};

      for (const id of playerOrder) {
        draftStrokesByPlayerId[id] = [];
        activeStrokeIdByPlayerId[id] = null;
        activePointCountByPlayerId[id] = 0;
        cumulativePointCountByPlayerId[id] = 0;
      }

      return {
        settings,
        phase: 'WRITE_FIRST',
        stepIndex: 0,
        stepId: 1,
        totalSteps,
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.writeDurationSeconds * 1000,
        players: [...players],
        playerOrder,
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        donePlayerIds: [],
        chains,
        usedPromptIndices: [],
        submittedTextByPlayerId: {},
        draftStrokesByPlayerId,
        activeStrokeIdByPlayerId,
        activePointCountByPlayerId,
        cumulativePointCountByPlayerId,
        revealChainIndex: 0,
        revealItemIndex: 0,
        statusMessage: null,
      };
    },

    handleAction(
      state: TelephoneGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<TelephoneGameState> {
      const parsed = telephoneGameActionSchema.safeParse(rawAction);
      if (!parsed.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: parsed.error.issues[0]?.message ?? 'Geçersiz oyun hamlesi.',
        };
      }

      const action = parsed.data;
      const currentNow = Math.max(state.clockMs, now());
      const syncedHostId = context?.hostPlayerId ?? state.hostPlayerId;
      const baseState =
        syncedHostId !== state.hostPlayerId ? { ...state, hostPlayerId: syncedHostId } : state;

      if (action.type === 'NEXT_REVEAL') {
        if (baseState.phase !== 'REVEAL') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sonraki öğeye yalnızca gösterim aşamasında geçilebilir.',
          };
        }

        if (playerId !== syncedHostId) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Gösterimi yalnızca oda kurucusu ilerletebilir.',
          };
        }

        return {
          ok: true,
          state: advanceReveal(baseState, currentNow),
        };
      }

      if (
        !baseState.playerOrder.includes(playerId) ||
        baseState.removedPlayerIds.includes(playerId) ||
        baseState.disconnectedPlayerIds.includes(playerId)
      ) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Şu an bu hamleyi yapamazsınız.',
        };
      }

      switch (action.type) {
        case 'SUBMIT_TEXT': {
          if (baseState.phase !== 'WRITE_FIRST' && baseState.phase !== 'GUESS') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an metin yazma aşamasında değiliz.',
            };
          }

          if (baseState.donePlayerIds.includes(playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Bu adım için yanıtınızı zaten gönderdiniz.',
            };
          }

          const updated: TelephoneGameState = {
            ...baseState,
            clockMs: currentNow,
            submittedTextByPlayerId: {
              ...baseState.submittedTextByPlayerId,
              [playerId]: action.text,
            },
            donePlayerIds: [...baseState.donePlayerIds, playerId],
          };

          return {
            ok: true,
            state: maybeCompleteStepEarly(updated, currentNow),
          };
        }

        case 'FINISH_DRAWING': {
          if (baseState.phase !== 'DRAW') {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Şu an çizim aşamasında değiliz.',
            };
          }

          if (baseState.donePlayerIds.includes(playerId)) {
            return {
              ok: false,
              code: ERROR_CODES.INVALID_ACTION,
              message: 'Çizimi zaten tamamladınız.',
            };
          }

          const updated: TelephoneGameState = {
            ...baseState,
            clockMs: currentNow,
            activeStrokeIdByPlayerId: {
              ...baseState.activeStrokeIdByPlayerId,
              [playerId]: null,
            },
            donePlayerIds: [...baseState.donePlayerIds, playerId],
          };

          return {
            ok: true,
            state: maybeCompleteStepEarly(updated, currentNow),
          };
        }
      }
    },

    handleStream(
      state: TelephoneGameState,
      playerId: string,
      rawStream: unknown,
    ): GameStreamResult<TelephoneGameState> {
      if (state.phase !== 'DRAW') {
        return { ok: false };
      }

      if (
        !state.playerOrder.includes(playerId) ||
        state.removedPlayerIds.includes(playerId) ||
        state.disconnectedPlayerIds.includes(playerId) ||
        state.donePlayerIds.includes(playerId)
      ) {
        return { ok: false };
      }

      const parsed = telephoneStreamEventSchema.safeParse(rawStream);
      if (!parsed.success) {
        return { ok: false };
      }

      const ev = parsed.data;
      if (ev.stepId !== state.stepId) {
        return { ok: false };
      }

      const strokes = state.draftStrokesByPlayerId[playerId] ?? [];
      let activeCount = state.activePointCountByPlayerId[playerId] ?? 0;
      let cumulativeCount = state.cumulativePointCountByPlayerId[playerId] ?? 0;
      let activeStrokeId = state.activeStrokeIdByPlayerId[playerId] ?? null;

      switch (ev.type) {
        case 'STROKE_START': {
          if (
            activeCount + ev.points.length > TELEPHONE_MAX_POINTS_ACTIVE ||
            cumulativeCount + ev.points.length > TELEPHONE_MAX_POINTS_CUMULATIVE
          ) {
            return { ok: false };
          }
          strokes.push({
            id: ev.strokeId,
            tool: ev.tool,
            color: ev.color,
            size: ev.size,
            points: ev.points.map((pt) => ({ x: pt.x, y: pt.y })),
          });
          activeStrokeId = ev.strokeId;
          activeCount += ev.points.length;
          cumulativeCount += ev.points.length;
          break;
        }

        case 'STROKE_APPEND': {
          if (!activeStrokeId || activeStrokeId !== ev.strokeId) {
            return { ok: false };
          }
          if (
            activeCount + ev.points.length > TELEPHONE_MAX_POINTS_ACTIVE ||
            cumulativeCount + ev.points.length > TELEPHONE_MAX_POINTS_CUMULATIVE
          ) {
            return { ok: false };
          }
          const target = strokes[strokes.length - 1];
          if (!target || target.id !== ev.strokeId) {
            return { ok: false };
          }
          for (const pt of ev.points) {
            target.points.push({ x: pt.x, y: pt.y });
          }
          activeCount += ev.points.length;
          cumulativeCount += ev.points.length;
          break;
        }

        case 'STROKE_END': {
          if (!activeStrokeId || activeStrokeId !== ev.strokeId) {
            return { ok: false };
          }
          activeStrokeId = null;
          break;
        }

        case 'UNDO': {
          activeStrokeId = null;
          const popped = strokes.pop();
          if (popped) {
            activeCount = Math.max(0, activeCount - popped.points.length);
          }
          break;
        }

        case 'CLEAR': {
          activeStrokeId = null;
          strokes.length = 0;
          activeCount = 0;
          break;
        }
      }

      // Çizim verisi asla diğer oyunculara relay edilmez (broadcast tanımlı değil)
      return {
        ok: true,
        state: {
          ...state,
          draftStrokesByPlayerId: {
            ...state.draftStrokesByPlayerId,
            [playerId]: strokes,
          },
          activeStrokeIdByPlayerId: {
            ...state.activeStrokeIdByPlayerId,
            [playerId]: activeStrokeId,
          },
          activePointCountByPlayerId: {
            ...state.activePointCountByPlayerId,
            [playerId]: activeCount,
          },
          cumulativePointCountByPlayerId: {
            ...state.cumulativePointCountByPlayerId,
            [playerId]: cumulativeCount,
          },
        },
      };
    },

    getSnapshotKey(state: TelephoneGameState): string | null {
      if (state.phase === 'GUESS') {
        return `step:${state.stepId}`;
      }
      if (state.phase === 'REVEAL') {
        const chain = state.chains[state.revealChainIndex];
        const currentItem = chain?.items[state.revealItemIndex];
        if (currentItem?.kind === 'drawing') {
          return `reveal:${state.revealChainIndex}:${state.revealItemIndex}`;
        }
      }
      return null;
    },

    getStreamSnapshot(
      state: TelephoneGameState,
      playerId?: string,
    ): TelephoneStreamSnapshot | null {
      if (state.phase === 'DRAW' && playerId) {
        const draft = state.draftStrokesByPlayerId[playerId] ?? [];
        return {
          mode: 'draft',
          snapshotKey: `draft:${state.stepId}`,
          stepId: state.stepId,
          strokes: cloneStrokes(draft),
        };
      }

      if (state.phase === 'GUESS' && playerId) {
        const chainIdx = getTelephoneChainIndex(state.playerOrder, playerId, state.stepIndex);
        if (chainIdx === -1) {
          return null;
        }
        const sourceItem = state.chains[chainIdx]?.items[state.stepIndex - 1];
        return {
          mode: 'source',
          snapshotKey: `step:${state.stepId}`,
          stepId: state.stepId,
          strokes: cloneStrokes(sourceItem?.strokes),
        };
      }

      if (state.phase === 'REVEAL') {
        const chain = state.chains[state.revealChainIndex];
        if (!chain) {
          return null;
        }
        const drawingsByItemIndex: Record<number, DrawStroke[]> = {};
        for (let i = 0; i <= state.revealItemIndex; i += 1) {
          const item = chain.items[i];
          if (item?.kind === 'drawing') {
            drawingsByItemIndex[i] = cloneStrokes(item.strokes);
          }
        }
        const latestDrawingIdx = getLatestRevealDrawingIndex(state);
        const snapshotKey =
          latestDrawingIdx >= 0
            ? `reveal:${state.revealChainIndex}:${latestDrawingIdx}`
            : `reveal:${state.revealChainIndex}:none`;

        return {
          mode: 'reveal',
          snapshotKey,
          stepId: 0,
          chainIndex: state.revealChainIndex,
          itemIndex: state.revealItemIndex,
          drawingsByItemIndex,
        };
      }

      return null;
    },

    onTick(state: TelephoneGameState, dtMs: number): TelephoneGameState {
      const currentNow = Math.max(state.clockMs + Math.max(0, dtMs), now());

      if (state.phase === 'GAME_OVER') {
        return state;
      }

      if (state.phase === 'REVEAL') {
        if (state.phaseEndsAt !== null && currentNow >= state.phaseEndsAt) {
          return advanceReveal(state, currentNow);
        }
        return state;
      }

      if (state.phaseEndsAt !== null && currentNow >= state.phaseEndsAt) {
        return finalizeCurrentStepAndAdvance(state, currentNow);
      }

      return state;
    },

    onPlayerLeave(
      state: TelephoneGameState,
      playerId: string,
      permanent = false,
    ): TelephoneGameState {
      const currentNow = Math.max(state.clockMs, now());

      if (!permanent) {
        if (state.disconnectedPlayerIds.includes(playerId)) {
          return state;
        }
        const nextDisconnected = [...state.disconnectedPlayerIds, playerId];
        let nextPhaseEndsAt = state.phaseEndsAt;
        if (state.phase === 'REVEAL' && playerId === state.hostPlayerId) {
          const offlineDeadline = currentNow + TELEPHONE_REVEAL_OFFLINE_AUTO_MS;
          nextPhaseEndsAt =
            nextPhaseEndsAt !== null ? Math.min(nextPhaseEndsAt, offlineDeadline) : offlineDeadline;
        }
        return {
          ...state,
          clockMs: currentNow,
          disconnectedPlayerIds: nextDisconnected,
          phaseEndsAt: nextPhaseEndsAt,
        };
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return state;
      }

      const nextRemoved = [...state.removedPlayerIds, playerId];
      const nextDisconnected = state.disconnectedPlayerIds.filter((id) => id !== playerId);

      let nextHostId = state.hostPlayerId;
      if (nextHostId === playerId) {
        nextHostId =
          state.players.find((p) => !nextRemoved.includes(p.id) && !nextDisconnected.includes(p.id))
            ?.id ??
          state.players.find((p) => !nextRemoved.includes(p.id))?.id ??
          '';
      }

      if (state.phase === 'GAME_OVER') {
        return {
          ...state,
          removedPlayerIds: nextRemoved,
          disconnectedPlayerIds: nextDisconnected,
          hostPlayerId: nextHostId,
        };
      }

      if (state.phase === 'REVEAL') {
        const tempState: TelephoneGameState = {
          ...state,
          clockMs: currentNow,
          removedPlayerIds: nextRemoved,
          disconnectedPlayerIds: nextDisconnected,
          hostPlayerId: nextHostId,
        };
        return {
          ...tempState,
          phaseEndsAt: currentNow + getRevealDurationMs(tempState),
        };
      }

      // Aktif adımda kalıcı çıkan oyuncu otomatik doldurulur ve done işaretlenir
      let nextUsedPrompts = state.usedPromptIndices;
      const nextSubmitted = { ...state.submittedTextByPlayerId };
      const nextDone = state.donePlayerIds.includes(playerId)
        ? [...state.donePlayerIds]
        : [...state.donePlayerIds, playerId];

      if (state.phase === 'WRITE_FIRST' && !nextSubmitted[playerId]) {
        const picked = pickUniquePrompt(nextUsedPrompts);
        nextSubmitted[playerId] = picked.prompt;
        nextUsedPrompts = picked.nextUsedIndices;
      } else if (state.phase === 'GUESS' && !nextSubmitted[playerId]) {
        nextSubmitted[playerId] = TELEPHONE_LEFT_TEXT;
      }

      const updated: TelephoneGameState = {
        ...state,
        clockMs: currentNow,
        removedPlayerIds: nextRemoved,
        disconnectedPlayerIds: nextDisconnected,
        hostPlayerId: nextHostId,
        usedPromptIndices: nextUsedPrompts,
        submittedTextByPlayerId: nextSubmitted,
        donePlayerIds: nextDone,
        activeStrokeIdByPlayerId: {
          ...state.activeStrokeIdByPlayerId,
          [playerId]: null,
        },
      };

      return maybeCompleteStepEarly(updated, currentNow);
    },

    onPlayerReturn(state: TelephoneGameState, playerId: string): TelephoneGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.filter((id) => id !== playerId);
      let nextPhaseEndsAt = state.phaseEndsAt;
      if (state.phase === 'REVEAL' && playerId === state.hostPlayerId) {
        nextPhaseEndsAt = currentNow + TELEPHONE_REVEAL_HOST_AUTO_MS;
      }
      return {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        phaseEndsAt: nextPhaseEndsAt,
      };
    },

    getPublicState(state: TelephoneGameState): TelephoneGamePublicState {
      const serverNow = Math.max(state.clockMs, now());
      const removedSet = new Set(state.removedPlayerIds);
      const disconnectedSet = new Set(state.disconnectedPlayerIds);

      const players: TelephonePublicPlayer[] = state.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        isConnected: !removedSet.has(p.id) && !disconnectedSet.has(p.id),
        isRemoved: removedSet.has(p.id),
      }));

      const activePlayerIds = state.playerOrder.filter((id) => !removedSet.has(id));
      const doneCount = activePlayerIds.filter((id) => state.donePlayerIds.includes(id)).length;
      const reveal = buildRevealPublic(state);

      let snapshotKey: string | null = null;
      if (state.phase === 'GUESS') {
        snapshotKey = `step:${state.stepId}`;
      } else if (reveal && reveal.snapshotKey) {
        snapshotKey = reveal.snapshotKey;
      }

      return {
        phase: state.phase,
        stepIndex: state.stepIndex,
        stepId: state.stepId,
        totalSteps: state.totalSteps,
        phaseEndsAt: state.phaseEndsAt,
        serverNow,
        doneCount,
        totalActiveCount: activePlayerIds.length,
        snapshotKey,
        players,
        reveal,
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(state: TelephoneGameState, playerId: string): TelephoneGamePrivateState | null {
      if (!state.playerOrder.includes(playerId)) {
        return null;
      }

      const taskMap: Record<TelephoneGamePhase, TelephoneTaskKind> = {
        WRITE_FIRST: 'write_first',
        DRAW: 'draw',
        GUESS: 'guess',
        REVEAL: 'reveal',
        GAME_OVER: 'game_over',
      };

      const isDone = state.donePlayerIds.includes(playerId);
      const chainIdx = getTelephoneChainIndex(state.playerOrder, playerId, state.stepIndex);
      const prevItem =
        chainIdx !== -1 && state.stepIndex > 0
          ? state.chains[chainIdx]?.items[state.stepIndex - 1]
          : undefined;

      const sourceText = state.phase === 'DRAW' && prevItem?.kind === 'text' ? prevItem.text : null;
      const hasSourceDrawing = state.phase === 'GUESS' && prevItem?.kind === 'drawing';

      let expectedSnapshotKey: string | null = null;
      if (state.phase === 'DRAW') {
        expectedSnapshotKey = `draft:${state.stepId}`;
      } else if (state.phase === 'GUESS' && hasSourceDrawing) {
        expectedSnapshotKey = `step:${state.stepId}`;
      } else if (state.phase === 'REVEAL') {
        const latestDrawingIdx = getLatestRevealDrawingIndex(state);
        expectedSnapshotKey =
          latestDrawingIdx >= 0 ? `reveal:${state.revealChainIndex}:${latestDrawingIdx}` : null;
      }

      return {
        taskKind: taskMap[state.phase],
        isDone,
        sourceText,
        hasSourceDrawing,
        expectedSnapshotKey,
        mySubmittedText: state.submittedTextByPlayerId[playerId] ?? null,
      };
    },

    isFinished(state: TelephoneGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: TelephoneGameState) {
      return state.players.map((p) => ({
        playerId: p.id,
        rank: 1,
      }));
    },
  };
}

export const telephoneGame = createTelephoneGame();
