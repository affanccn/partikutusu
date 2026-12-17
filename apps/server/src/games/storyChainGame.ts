import {
  ERROR_CODES,
  STORY_CHAIN_GAME_ID,
  STORY_CHAIN_MAX_PLAYERS,
  STORY_CHAIN_MIN_PLAYERS,
  STORY_CHAIN_MIN_PLAYERS_TO_CONTINUE,
  STORY_CHAIN_REVEAL_DURATION_MS,
  buildStandingsFromScores,
  storyChainGameActionSchema,
  storyChainSettingsSchema,
  type GameActionContext,
  type GameActionResult,
  type GameModule,
  type GamePlayerInfo,
  type StoryChainGameAction,
  type StoryChainGamePhase,
  type StoryChainGamePrivateState,
  type StoryChainGamePublicState,
  type StoryChainSegment,
  type StoryChainSettings,
  type StoryChainStoryPublic,
} from '@parti/shared';
import {
  getConnectedActivePlayers,
  makeOpaqueId,
  resolveNextInt,
  resolveNow,
  shuffleWith,
  type PartyPackDeps,
} from './partyPackHelpers';

export interface StoryChainInternalStory {
  id: string;
  ownerId: string;
  ownerNickname: string;
  segments: StoryChainSegment[];
}

export interface StoryChainGameState {
  settings: StoryChainSettings;
  phase: StoryChainGamePhase;
  stepIndex: number;
  totalSteps: number;
  playerOrder: string[];
  stories: StoryChainInternalStory[];
  submittedByPlayerId: Record<string, string>;
  revealStoryIndex: number;
  votesByVoterId: Record<string, string>;
  clockMs: number;
  phaseEndsAt: number | null;
  players: GamePlayerInfo[];
  hostPlayerId: string;
  removedPlayerIds: string[];
  disconnectedPlayerIds: string[];
  statusMessage: string | null;
}

export function getStoryChainAssignedIndex(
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

export function createStoryChainGame(
  deps: PartyPackDeps = {},
): GameModule<
  StoryChainGameState,
  StoryChainGamePublicState,
  StoryChainGamePrivateState,
  StoryChainGameAction,
  StoryChainSettings
> {
  const nextInt = resolveNextInt(deps);
  const now = resolveNow(deps);

  const getNickname = (players: readonly GamePlayerInfo[], id: string): string =>
    players.find((p) => p.id === id)?.nickname ?? 'Oyuncu';

  const commitWritingStepAndAdvance = (
    state: StoryChainGameState,
    currentNow: number,
  ): StoryChainGameState => {
    const nextStories = state.stories.map((story) => ({
      ...story,
      segments: [...story.segments],
    }));

    for (const playerId of state.playerOrder) {
      const storyIdx = getStoryChainAssignedIndex(state.playerOrder, playerId, state.stepIndex);
      if (storyIdx === -1) continue;
      const story = nextStories[storyIdx]!;
      if (story.segments.some((s) => s.stepIndex === state.stepIndex)) continue;

      const text = state.submittedByPlayerId[playerId];
      if (text !== undefined) {
        story.segments.push({
          stepIndex: state.stepIndex,
          authorId: playerId,
          authorNickname: getNickname(state.players, playerId),
          text,
        });
      }
    }

    const nextStep = state.stepIndex + 1;
    if (nextStep >= state.totalSteps) {
      return {
        ...state,
        phase: 'REVEAL',
        stories: nextStories,
        submittedByPlayerId: {},
        revealStoryIndex: 0,
        clockMs: currentNow,
        phaseEndsAt: currentNow + STORY_CHAIN_REVEAL_DURATION_MS,
        statusMessage: 'Tüm hikayeler tamamlandı! Hikayeler tek tek açılıyor.',
      };
    }

    return {
      ...state,
      phase: 'WRITING',
      stepIndex: nextStep,
      stories: nextStories,
      submittedByPlayerId: {},
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.writeDurationSeconds * 1_000,
      statusMessage: null,
    };
  };

  const maybeFinishWritingEarly = (
    state: StoryChainGameState,
    currentNow: number,
  ): StoryChainGameState => {
    if (state.phase !== 'WRITING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.submittedByPlayerId[p.id] !== undefined)) {
      return state;
    }
    return commitWritingStepAndAdvance(state, currentNow);
  };

  const advanceRevealOrStartVoting = (
    state: StoryChainGameState,
    currentNow: number,
  ): StoryChainGameState => {
    if (state.revealStoryIndex + 1 < state.stories.length) {
      return {
        ...state,
        revealStoryIndex: state.revealStoryIndex + 1,
        clockMs: currentNow,
        phaseEndsAt: currentNow + STORY_CHAIN_REVEAL_DURATION_MS,
      };
    }

    return {
      ...state,
      phase: 'VOTING',
      clockMs: currentNow,
      phaseEndsAt: currentNow + state.settings.voteDurationSeconds * 1_000,
      votesByVoterId: {},
      statusMessage: 'En beğendiğin hikayeye kalp ver! (Kendi hikayen hariç)',
    };
  };

  const finalizeVoting = (state: StoryChainGameState, currentNow: number): StoryChainGameState => ({
    ...state,
    phase: 'GAME_OVER',
    clockMs: currentNow,
    phaseEndsAt: null,
    statusMessage: 'Oylama tamamlandı! İşte en çok kalp alan hikayeler.',
  });

  const maybeFinishVotingEarly = (
    state: StoryChainGameState,
    currentNow: number,
  ): StoryChainGameState => {
    if (state.phase !== 'VOTING') {
      return state;
    }
    const connectedActive = getConnectedActivePlayers(state);
    if (connectedActive.length === 0) {
      return state;
    }
    if (!connectedActive.every((p) => state.votesByVoterId[p.id] !== undefined)) {
      return state;
    }
    return finalizeVoting(state, currentNow);
  };

  const countHeartsByStoryId = (state: StoryChainGameState): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const story of state.stories) {
      counts.set(story.id, 0);
    }
    for (const storyId of Object.values(state.votesByVoterId)) {
      counts.set(storyId, (counts.get(storyId) ?? 0) + 1);
    }
    return counts;
  };

  return {
    id: STORY_CHAIN_GAME_ID,
    name: 'Hikaye Zinciri',
    description:
      'Açılış cümlesini yaz; herkes sırayla sadece son cümleyi görüp devam ettirsin. Sonunda en komik hikayeye kalp ver!',
    minPlayers: STORY_CHAIN_MIN_PLAYERS,
    maxPlayers: STORY_CHAIN_MAX_PLAYERS,
    minPlayersToContinue: STORY_CHAIN_MIN_PLAYERS_TO_CONTINUE,
    actionSchema: storyChainGameActionSchema,
    settingsSchema: storyChainSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<StoryChainSettings>,
    ): StoryChainGameState {
      const settings = storyChainSettingsSchema.parse(rawSettings ?? {});
      const currentNow = now();
      const playerOrder = shuffleWith(
        players.map((p) => p.id),
        nextInt,
      );
      const stories: StoryChainInternalStory[] = playerOrder.map((ownerId) => ({
        id: makeOpaqueId('story', nextInt),
        ownerId,
        ownerNickname: getNickname(players, ownerId),
        segments: [],
      }));

      return {
        settings,
        phase: 'WRITING',
        stepIndex: 0,
        totalSteps: playerOrder.length,
        playerOrder,
        stories,
        submittedByPlayerId: {},
        revealStoryIndex: 0,
        votesByVoterId: {},
        clockMs: currentNow,
        phaseEndsAt: currentNow + settings.writeDurationSeconds * 1_000,
        players: [...players],
        hostPlayerId: players[0]?.id ?? '',
        removedPlayerIds: [],
        disconnectedPlayerIds: [],
        statusMessage: null,
      };
    },

    handleAction(
      state: StoryChainGameState,
      playerId: string,
      rawAction: unknown,
      context?: GameActionContext,
    ): GameActionResult<StoryChainGameState> {
      const parsed = storyChainGameActionSchema.safeParse(rawAction);
      if (!parsed.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: parsed.error.issues[0]?.message ?? 'Geçersiz oyun hamlesi.',
        };
      }

      if (state.removedPlayerIds.includes(playerId)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyundan çıkarıldığınız için hamle yapamazsınız.',
        };
      }

      const action = parsed.data;
      const currentNow = Math.max(state.clockMs, now());

      if (action.type === 'SUBMIT_SEGMENT') {
        if (state.phase !== 'WRITING') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Hikaye cümlesi yalnızca yazma aşamasında gönderilebilir.',
          };
        }

        const nextState: StoryChainGameState = {
          ...state,
          clockMs: currentNow,
          submittedByPlayerId: {
            ...state.submittedByPlayerId,
            [playerId]: action.text,
          },
        };
        return { ok: true, state: maybeFinishWritingEarly(nextState, currentNow) };
      }

      if (action.type === 'NEXT_STORY') {
        if (state.phase !== 'REVEAL') {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_ACTION,
            message: 'Sonraki hikayeye yalnızca okuma aşamasında geçilebilir.',
          };
        }

        const expectedHostId = context?.hostPlayerId ?? state.hostPlayerId;
        if (playerId !== expectedHostId) {
          return {
            ok: false,
            code: ERROR_CODES.NOT_HOST,
            message: 'Sonraki hikayeye yalnızca oda kurucusu geçebilir.',
          };
        }

        return { ok: true, state: advanceRevealOrStartVoting(state, currentNow) };
      }

      if (state.phase !== 'VOTING') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Kalp oyu yalnızca oylama aşamasında verilebilir.',
        };
      }

      const targetStory = state.stories.find((s) => s.id === action.storyId);
      if (!targetStory) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Geçersiz hikaye seçimi.',
        };
      }
      if (targetStory.ownerId === playerId) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Kendi hikayene kalp veremezsin.',
        };
      }

      const nextState: StoryChainGameState = {
        ...state,
        clockMs: currentNow,
        votesByVoterId: {
          ...state.votesByVoterId,
          [playerId]: action.storyId,
        },
      };
      return { ok: true, state: maybeFinishVotingEarly(nextState, currentNow) };
    },

    onTick(state: StoryChainGameState, dtMs: number): StoryChainGameState {
      if (state.phase === 'GAME_OVER' || state.phaseEndsAt === null) {
        return state;
      }
      const nextNow = Math.max(state.clockMs + dtMs, now());
      if (nextNow < state.phaseEndsAt) {
        return state;
      }

      if (state.phase === 'WRITING') {
        return commitWritingStepAndAdvance(state, nextNow);
      }
      if (state.phase === 'REVEAL') {
        return advanceRevealOrStartVoting(state, nextNow);
      }
      return finalizeVoting(state, nextNow);
    },

    onPlayerLeave(
      state: StoryChainGameState,
      playerId: string,
      permanent = false,
    ): StoryChainGameState {
      const currentNow = Math.max(state.clockMs, now());
      const nextDisconnected = state.disconnectedPlayerIds.includes(playerId)
        ? state.disconnectedPlayerIds
        : [...state.disconnectedPlayerIds, playerId];
      const nextRemoved =
        permanent && !state.removedPlayerIds.includes(playerId)
          ? [...state.removedPlayerIds, playerId]
          : state.removedPlayerIds;

      const updated: StoryChainGameState = {
        ...state,
        clockMs: currentNow,
        disconnectedPlayerIds: nextDisconnected,
        removedPlayerIds: nextRemoved,
        statusMessage: permanent
          ? `${getNickname(state.players, playerId)} oyundan ayrıldı.`
          : state.statusMessage,
      };

      if (updated.phase === 'WRITING') {
        return maybeFinishWritingEarly(updated, currentNow);
      }
      if (updated.phase === 'VOTING') {
        return maybeFinishVotingEarly(updated, currentNow);
      }
      return updated;
    },

    onPlayerReturn(state: StoryChainGameState, playerId: string): StoryChainGameState {
      if (!state.disconnectedPlayerIds.includes(playerId)) {
        return state;
      }
      return {
        ...state,
        disconnectedPlayerIds: state.disconnectedPlayerIds.filter((id) => id !== playerId),
      };
    },

    getPublicState(state: StoryChainGameState): StoryChainGamePublicState {
      const activeConnected = getConnectedActivePlayers(state);
      const revealOpen = state.phase === 'GAME_OVER';
      const heartCounts = revealOpen ? countHeartsByStoryId(state) : new Map<string, number>();

      const toPublicStory = (story: StoryChainInternalStory): StoryChainStoryPublic => ({
        id: story.id,
        ownerId: story.ownerId,
        ownerNickname: story.ownerNickname,
        segments: [...story.segments],
        heartCount: revealOpen ? (heartCounts.get(story.id) ?? 0) : 0,
      });

      const currentReveal =
        state.phase === 'REVEAL' && state.stories[state.revealStoryIndex]
          ? toPublicStory(state.stories[state.revealStoryIndex]!)
          : null;

      return {
        phase: state.phase,
        stepIndex: state.stepIndex,
        totalSteps: state.totalSteps,
        revealStoryIndex: state.revealStoryIndex,
        totalStories: state.stories.length,
        currentRevealStory: currentReveal,
        allStoriesForVoting:
          state.phase === 'VOTING' || state.phase === 'GAME_OVER'
            ? state.stories.map(toPublicStory)
            : [],
        submittedCount: activeConnected.filter((p) => state.submittedByPlayerId[p.id] !== undefined)
          .length,
        votedCount: activeConnected.filter((p) => state.votesByVoterId[p.id] !== undefined).length,
        totalActiveCount: activeConnected.length,
        phaseEndsAt: state.phaseEndsAt,
        serverNow: Math.max(state.clockMs, now()),
        players: state.players.map((p) => {
          const ownStory = state.stories.find((s) => s.ownerId === p.id);
          const score = revealOpen && ownStory ? (heartCounts.get(ownStory.id) ?? 0) : 0;
          return {
            id: p.id,
            nickname: p.nickname,
            isConnected: !state.disconnectedPlayerIds.includes(p.id),
            isRemoved: state.removedPlayerIds.includes(p.id),
            score,
          };
        }),
        statusMessage: state.statusMessage,
      };
    },

    getPrivateState(
      state: StoryChainGameState,
      playerId: string,
    ): StoryChainGamePrivateState | null {
      if (!state.players.some((p) => p.id === playerId)) {
        return null;
      }
      const storyIdx = getStoryChainAssignedIndex(state.playerOrder, playerId, state.stepIndex);
      const assignedStory = storyIdx >= 0 ? state.stories[storyIdx] : undefined;
      const lastSegment =
        assignedStory && assignedStory.segments.length > 0
          ? assignedStory.segments[assignedStory.segments.length - 1]
          : undefined;
      const ownStory = state.stories.find((s) => s.ownerId === playerId) ?? null;

      return {
        isOpeningStep: state.stepIndex === 0,
        previousSentence:
          state.phase === 'WRITING' && state.stepIndex > 0 ? (lastSegment?.text ?? null) : null,
        mySubmittedText: state.submittedByPlayerId[playerId] ?? null,
        hasSubmitted: state.submittedByPlayerId[playerId] !== undefined,
        ownStoryId: ownStory ? ownStory.id : null,
        myHeartStoryId: state.votesByVoterId[playerId] ?? null,
      };
    },

    isFinished(state: StoryChainGameState): boolean {
      return state.phase === 'GAME_OVER';
    },

    getFinalStandings(state: StoryChainGameState) {
      const heartsByOwner: Record<string, number> = {};
      for (const story of state.stories) {
        heartsByOwner[story.ownerId] = 0;
      }
      for (const votedStoryId of Object.values(state.votesByVoterId)) {
        const story = state.stories.find((s) => s.id === votedStoryId);
        if (story) {
          heartsByOwner[story.ownerId] = (heartsByOwner[story.ownerId] ?? 0) + 1;
        }
      }
      return buildStandingsFromScores(
        state.players.map((p) => ({
          playerId: p.id,
          score: heartsByOwner[p.id] ?? 0,
        })),
      );
    },
  };
}

export const storyChainGame = createStoryChainGame();
