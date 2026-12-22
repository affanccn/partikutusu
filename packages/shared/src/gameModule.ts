import { z, type ZodType, type ZodTypeDef } from 'zod';
import type { PlayerAvatarId, PlayerColorId } from './appearance';
import type { ErrorCode } from './errors';
import type { KingdomWarKingdomId } from './kingdomWarGame';
import type { GameFinalStanding, GameMatchFormat } from './tournament';

export interface GamePlayerInfo {
  id: string;
  nickname: string;
  avatar?: PlayerAvatarId;
  color?: PlayerColorId;
  kingdomId?: KingdomWarKingdomId;
}

export interface GameActionContext {
  hostPlayerId: string;
}

export type GameActionResult<TState> =
  { ok: true; state: TState } | { ok: false; code: ErrorCode; message: string };

export type GameStreamResult<TState> =
  { ok: true; state: TState; broadcast?: unknown } | { ok: false };

export interface GameModule<
  TState = unknown,
  TPublicState = unknown,
  TPrivateState = unknown,
  TAction = unknown,
  TSettings = unknown,
  TStream = unknown,
> {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  /** Optional simulation tick for games that need a faster realtime update loop. */
  readonly tickIntervalMs?: number;
  readonly minPlayersToContinue?: number;
  readonly matchFormat?: GameMatchFormat;
  readonly actionSchema: ZodType<TAction, ZodTypeDef, unknown>;
  readonly settingsSchema?: ZodType<TSettings, ZodTypeDef, unknown>;
  readonly streamSchema?: ZodType<TStream, ZodTypeDef, unknown>;

  validateSettings?(players: GamePlayerInfo[], settings: TSettings): string | null;
  createInitialState(players: GamePlayerInfo[], settings?: TSettings): TState;
  handleAction(
    state: TState,
    playerId: string,
    action: TAction,
    context?: GameActionContext,
  ): GameActionResult<TState>;
  handleStream?(state: TState, playerId: string, stream: TStream): GameStreamResult<TState>;
  getStreamSnapshot?(state: TState, playerId?: string): unknown | null;
  getSnapshotKey?(state: TState): string | null;
  getPublicState(state: TState): TPublicState;
  getPrivateState(state: TState, playerId: string): TPrivateState | null;
  isFinished(state: TState): boolean;
  getFinalStandings(state: TState): GameFinalStanding[];

  onTick?(state: TState, dtMs: number): TState;
  onPlayerLeave?(state: TState, playerId: string, permanent?: boolean): TState;
  onPlayerReturn?(state: TState, playerId: string): TState;
}

export const SECRET_COUNTER_GAME_ID = 'secret-counter';
export const SECRET_COUNTER_MIN_PLAYERS = 2;
export const SECRET_COUNTER_MAX_PLAYERS = 12;

export const secretCounterSettingsSchema = z.object({
  targetCounter: z
    .union([z.literal(10), z.literal(20), z.literal(30), z.literal(50)], {
      errorMap: () => ({ message: 'Hedef sayaç 10, 20, 30 veya 50 olmalıdır.' }),
    })
    .default(10),
});

export type SecretCounterSettings = z.infer<typeof secretCounterSettingsSchema>;

export const DEFAULT_SECRET_COUNTER_SETTINGS: SecretCounterSettings = {
  targetCounter: 10,
};

export const secretCounterActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('INCREMENT') }),
  z.object({ type: z.literal('DECREMENT') }),
  z.object({ type: z.literal('REROLL_SECRET') }),
  z.object({ type: z.literal('END_GAME') }),
]);

export type SecretCounterAction = z.infer<typeof secretCounterActionSchema>;

export interface SecretCounterLastAction {
  playerId: string;
  nickname: string;
  label: string;
}

export interface SecretCounterPublicState {
  sharedCounter: number;
  targetCounter: number;
  lastAction: SecretCounterLastAction | null;
  playerCount: number;
  finished: boolean;
}

export interface SecretCounterPrivateState {
  secretNumber: number;
  rerollsUsed: number;
}
