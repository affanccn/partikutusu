import crypto from 'node:crypto';
import {
  ERROR_CODES,
  SECRET_COUNTER_GAME_ID,
  secretCounterActionSchema,
  secretCounterSettingsSchema,
  type GameActionContext,
  type GameModule,
  type GamePlayerInfo,
  type SecretCounterAction,
  type SecretCounterLastAction,
  type SecretCounterPrivateState,
  type SecretCounterPublicState,
  type SecretCounterSettings,
} from '@parti/shared';

export interface SecretCounterPlayerData {
  nickname: string;
  secretNumber: number;
  rerollsUsed: number;
}

export interface SecretCounterState {
  sharedCounter: number;
  targetCounter: number;
  lastAction: SecretCounterLastAction | null;
  secretsByPlayerId: Record<string, SecretCounterPlayerData>;
  finished: boolean;
}

export type RandomIntFn = (minInclusive: number, maxInclusive: number) => number;

const defaultRandomInt: RandomIntFn = (minInclusive, maxInclusive) =>
  crypto.randomInt(minInclusive, maxInclusive + 1);

const TARGET_COUNTER = 10;

export function createSecretCounterGame(
  randomInt: RandomIntFn = defaultRandomInt,
): GameModule<
  SecretCounterState,
  SecretCounterPublicState,
  SecretCounterPrivateState,
  SecretCounterAction,
  SecretCounterSettings
> {
  return {
    id: SECRET_COUNTER_GAME_ID,
    name: 'Gizli Sayaç',
    description:
      'Ortak sayacı hedefe taşırken her oyuncunun yalnızca kendisinin gördüğü gizli bir sayısı olur.',
    minPlayers: 2,
    maxPlayers: 12,
    actionSchema: secretCounterActionSchema,
    settingsSchema: secretCounterSettingsSchema,

    createInitialState(
      players: GamePlayerInfo[],
      rawSettings?: Partial<SecretCounterSettings>,
    ): SecretCounterState {
      const settings = secretCounterSettingsSchema.parse(rawSettings ?? {});
      const secretsByPlayerId: Record<string, SecretCounterPlayerData> = {};
      for (const player of players) {
        secretsByPlayerId[player.id] = {
          nickname: player.nickname,
          secretNumber: randomInt(1, 99),
          rerollsUsed: 0,
        };
      }

      return {
        sharedCounter: 0,
        targetCounter: settings.targetCounter || TARGET_COUNTER,
        lastAction: null,
        secretsByPlayerId,
        finished: false,
      };
    },

    handleAction(
      state: SecretCounterState,
      playerId: string,
      action: SecretCounterAction,
      context?: GameActionContext,
    ) {
      const playerEntry = state.secretsByPlayerId[playerId];
      if (!playerEntry) {
        return {
          ok: false as const,
          code: ERROR_CODES.PLAYER_NOT_FOUND,
          message: 'Bu oyunda kayıtlı değilsin.',
        };
      }

      if (state.finished) {
        return {
          ok: false as const,
          code: ERROR_CODES.INVALID_ACTION,
          message: 'Oyun zaten sona erdi.',
        };
      }

      switch (action.type) {
        case 'INCREMENT': {
          const nextCounter = state.sharedCounter + 1;
          return {
            ok: true as const,
            state: {
              ...state,
              sharedCounter: nextCounter,
              finished: nextCounter >= state.targetCounter,
              lastAction: {
                playerId,
                nickname: playerEntry.nickname,
                label: 'Sayacı +1 artırdı',
              },
            },
          };
        }

        case 'DECREMENT': {
          const nextCounter = state.sharedCounter - 1;
          return {
            ok: true as const,
            state: {
              ...state,
              sharedCounter: nextCounter,
              lastAction: {
                playerId,
                nickname: playerEntry.nickname,
                label: 'Sayacı -1 azalttı',
              },
            },
          };
        }

        case 'REROLL_SECRET': {
          const nextSecret = randomInt(1, 99);
          return {
            ok: true as const,
            state: {
              ...state,
              secretsByPlayerId: {
                ...state.secretsByPlayerId,
                [playerId]: {
                  ...playerEntry,
                  secretNumber: nextSecret,
                  rerollsUsed: playerEntry.rerollsUsed + 1,
                },
              },
              lastAction: {
                playerId,
                nickname: playerEntry.nickname,
                label: 'Gizli sayısını yeniledi',
              },
            },
          };
        }

        case 'END_GAME': {
          if (context?.hostPlayerId && playerId !== context.hostPlayerId) {
            return {
              ok: false as const,
              code: ERROR_CODES.NOT_HOST,
              message: 'Oyunu yalnızca oda kurucusu erken bitirebilir.',
            };
          }
          return {
            ok: true as const,
            state: {
              ...state,
              finished: true,
              lastAction: {
                playerId,
                nickname: playerEntry.nickname,
                label: 'Oyunu sonlandırdı',
              },
            },
          };
        }
      }
    },

    getPublicState(state: SecretCounterState): SecretCounterPublicState {
      return {
        sharedCounter: state.sharedCounter,
        targetCounter: state.targetCounter,
        lastAction: state.lastAction,
        playerCount: Object.keys(state.secretsByPlayerId).length,
        finished: state.finished,
      };
    },

    getPrivateState(state: SecretCounterState, playerId: string): SecretCounterPrivateState | null {
      const playerEntry = state.secretsByPlayerId[playerId];
      if (!playerEntry) {
        return null;
      }
      return {
        secretNumber: playerEntry.secretNumber,
        rerollsUsed: playerEntry.rerollsUsed,
      };
    },

    isFinished(state: SecretCounterState): boolean {
      return state.finished;
    },

    getFinalStandings(state: SecretCounterState) {
      return Object.keys(state.secretsByPlayerId).map((playerId) => ({
        playerId,
        rank: 1,
      }));
    },
  };
}

export const secretCounterGame = createSecretCounterGame();
