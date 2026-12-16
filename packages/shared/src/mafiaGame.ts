import { z } from 'zod';

export const MAFIA_GAME_ID = 'mafia-game';
export const MAFIA_MIN_PLAYERS = 5;
export const MAFIA_MAX_PLAYERS = 12;

export const MAFIA_ROLE_REVEAL_MS = 10_000;
export const MAFIA_MORNING_MS = 8_000;
export const MAFIA_VOTING_MS = 30_000;
export const MAFIA_DAY_RESULT_MS = 6_000;

export type MafiaRole = 'mafia' | 'doctor' | 'detective' | 'villager';
export type MafiaTeam = 'mafia' | 'town';

export type MafiaGamePhase =
  'ROLE_REVEAL' | 'NIGHT' | 'MORNING' | 'DISCUSSION' | 'VOTING' | 'DAY_RESULT' | 'GAME_OVER';

export const mafiaGameSettingsSchema = z.object({
  discussionDurationSeconds: z
    .union([z.literal(60), z.literal(120), z.literal(180)], {
      errorMap: () => ({ message: 'Tartışma süresi 60, 120 veya 180 saniye olmalıdır.' }),
    })
    .default(120),
  nightDurationSeconds: z
    .union([z.literal(30), z.literal(45), z.literal(60)], {
      errorMap: () => ({ message: 'Gece süresi 30, 45 veya 60 saniye olmalıdır.' }),
    })
    .default(45),
  votingDurationSeconds: z
    .union([z.literal(20), z.literal(30), z.literal(45)], {
      errorMap: () => ({ message: 'Oylama süresi 20, 30 veya 45 saniye olmalıdır.' }),
    })
    .default(30),
  enableSpecialRoles: z.boolean().default(true),
  revealRoleOnDeath: z.boolean().default(true),
});

export type MafiaGameSettings = z.infer<typeof mafiaGameSettingsSchema>;

export const DEFAULT_MAFIA_GAME_SETTINGS: MafiaGameSettings = {
  discussionDurationSeconds: 120,
  nightDurationSeconds: 45,
  votingDurationSeconds: 30,
  enableSpecialRoles: true,
  revealRoleOnDeath: true,
};

export const mafiaGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('NIGHT_KILL_VOTE'),
    targetPlayerId: z.string().trim().min(1, 'Hedef oyuncu seçilmelidir.'),
  }),
  z.object({
    type: z.literal('NIGHT_PROTECT'),
    targetPlayerId: z.string().trim().min(1, 'Korunacak oyuncu seçilmelidir.'),
  }),
  z.object({
    type: z.literal('NIGHT_INVESTIGATE'),
    targetPlayerId: z.string().trim().min(1, 'Araştırılacak oyuncu seçilmelidir.'),
  }),
  z.object({
    type: z.literal('NIGHT_SLEEP'),
    targetPlayerId: z.string().trim().min(1).optional(),
  }),
  z.object({
    type: z.literal('SKIP_TO_VOTE'),
  }),
  z.object({
    type: z.literal('CAST_VOTE'),
    targetPlayerId: z.string().trim().min(1, 'Şüpheli oyuncu seçilmelidir.'),
  }),
]);

export type MafiaGameAction = z.infer<typeof mafiaGameActionSchema>;

export interface MafiaPublicPlayer {
  id: string;
  nickname: string;
  isAlive: boolean;
  isConnected: boolean;
  isRemoved: boolean;
  revealedRole: MafiaRole | null;
}

export interface MafiaInvestigationEntry {
  nightNumber: number;
  targetId: string;
  targetNickname: string;
  result: 'mafia' | 'innocent';
}

export interface MafiaEventLogEntry {
  id: string;
  text: string;
}

export interface MafiaMorningSummary {
  killedPlayerId: string | null;
  killedNickname: string | null;
  revealedRole: MafiaRole | null;
  message: string;
}

export interface MafiaVoteEntry {
  voterId: string;
  voterNickname: string;
  targetId: string;
  targetNickname: string;
}

export interface MafiaDayResult {
  eliminatedPlayerId: string | null;
  eliminatedNickname: string | null;
  revealedRole: MafiaRole | null;
  message: string;
  votes: MafiaVoteEntry[];
}

export interface MafiaGamePublicState {
  phase: MafiaGamePhase;
  dayNumber: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: MafiaPublicPlayer[];
  nightReadyCount: number;
  nightTotalCount: number;
  skipVoteCount: number;
  skipVoteRequired: number;
  dayVotedCount: number;
  dayTotalVoters: number;
  morningSummary: MafiaMorningSummary | null;
  dayResult: MafiaDayResult | null;
  winner: MafiaTeam | null;
  allRolesByPlayerId: Record<string, MafiaRole> | null;
  eventLog: MafiaEventLogEntry[];
  statusMessage: string | null;
}

export interface MafiaGamePrivateState {
  role: MafiaRole;
  isAlive: boolean;
  fellowMafiaIds: string[];
  mafiaVotesByPlayerId: Record<string, string>;
  myNightTargetId: string | null;
  hasSubmittedNightAction: boolean;
  lastProtectedPlayerId: string | null;
  investigations: MafiaInvestigationEntry[];
  hasRequestedSkipVote: boolean;
  myDayVoteTargetId: string | null;
}
