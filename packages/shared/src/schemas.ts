import { z } from 'zod';
import { PLAYER_AVATARS, PLAYER_COLOR_IDS } from './appearance';
import { GAME_DURATION_FILTERS, GAME_TAGS } from './gameMetadata';
import { KINGDOM_WAR_KINGDOM_IDS } from './kingdomWarGame';
import { ROOM_REACTION_EMOJIS } from './reactions';
import { MAX_NICKNAME_LENGTH, MIN_NICKNAME_LENGTH } from './room';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';
import { TOURNAMENT_MAX_GAMES, TOURNAMENT_MIN_GAMES } from './tournament';

export const nicknameSchema = z
  .string({ required_error: 'Takma ad zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Takma adda geçersiz veya görünmez karakter kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(MIN_NICKNAME_LENGTH, `Takma ad en az ${MIN_NICKNAME_LENGTH} karakter olmalıdır.`)
      .max(MAX_NICKNAME_LENGTH, `Takma ad en fazla ${MAX_NICKNAME_LENGTH} karakter olabilir.`),
  );

export const roomCodeSchema = z
  .string({ required_error: 'Oda kodu zorunludur.' })
  .trim()
  .regex(/^\d{4}$/, 'Oda kodu 4 haneli bir sayı olmalıdır.');

export const createRoomSchema = z.object({
  nickname: nicknameSchema,
  avatar: z.string().max(16).optional(),
  color: z.string().max(24).optional(),
});

export const joinRoomSchema = z.object({
  roomCode: roomCodeSchema,
  nickname: nicknameSchema,
  avatar: z.string().max(16).optional(),
  color: z.string().max(24).optional(),
});

export const reconnectRoomSchema = z.object({
  roomCode: roomCodeSchema,
  playerId: z.string().trim().min(1, 'Oyuncu kimliği geçersiz.'),
  sessionToken: z.string().trim().min(1, 'Oturum anahtarı geçersiz.'),
});

export const leaveRoomSchema = z.object({}).optional().default({});

export const setReadySchema = z.object({
  isReady: z.boolean({ required_error: 'Hazır durumu belirtilmelidir.' }),
});

export const setColorSchema = z.object({
  color: z.enum(PLAYER_COLOR_IDS, { message: 'Geçersiz oyuncu rengi.' }),
});

export const setAppearanceSchema = z
  .object({
    avatar: z.enum(PLAYER_AVATARS, { message: 'Geçersiz avatar seçimi.' }).optional(),
    color: z.enum(PLAYER_COLOR_IDS, { message: 'Geçersiz oyuncu rengi.' }).optional(),
  })
  .refine((value) => value.avatar !== undefined || value.color !== undefined, {
    message: 'En az bir avatar veya renk seçilmelidir.',
  });

export const selectKingdomSchema = z.object({
  kingdomId: z.enum(KINGDOM_WAR_KINGDOM_IDS, { message: 'Geçersiz krallık seçimi.' }),
});

export const sendReactionSchema = z.object({
  emoji: z.enum(ROOM_REACTION_EMOJIS, { message: 'Geçersiz tepki emojisi.' }),
});

export const randomPickSchema = z
  .object({
    duration: z.enum(GAME_DURATION_FILTERS).optional().default('any'),
    tag: z
      .union([z.literal('any'), z.enum(GAME_TAGS)])
      .optional()
      .default('any'),
  })
  .optional()
  .default({ duration: 'any', tag: 'any' });

export const tournamentStartSchema = z.object({
  gameIds: z
    .array(z.string().trim().min(1, 'Oyun kimliği geçersiz.'))
    .min(TOURNAMENT_MIN_GAMES, `Turnuva için en az ${TOURNAMENT_MIN_GAMES} oyun seçmelisin.`)
    .max(TOURNAMENT_MAX_GAMES, `Turnuva en fazla ${TOURNAMENT_MAX_GAMES} oyundan oluşabilir.`),
});

export const tournamentContinueSchema = z.object({}).optional().default({});
export const tournamentEndEarlySchema = z.object({}).optional().default({});
export const tournamentRematchSchema = z.object({}).optional().default({});

export const transferHostSchema = z.object({
  targetPlayerId: z.string().trim().min(1, 'Hedef oyuncu kimliği geçersiz.'),
});

export const setProfanityFilterSchema = z.object({
  enabled: z.boolean({ required_error: 'Filtre durumu belirtilmelidir.' }),
});

export const devAddBotSchema = z
  .object({
    count: z.number().int().min(1).max(11).optional().default(1),
  })
  .optional()
  .default({ count: 1 });
export const devRemoveBotsSchema = z.object({}).optional().default({});

export const selectGameSchema = z.object({
  gameId: z.string().trim().min(1, 'Oyun kimliği geçersiz.'),
});

export const updateGameSettingsSchema = z.object({
  settings: z.unknown(),
});

export const kickPlayerSchema = z.object({
  targetPlayerId: z.string().trim().min(1, 'Hedef oyuncu kimliği geçersiz.'),
});

export const startGameSchema = z
  .object({
    settings: z.unknown().optional(),
    matchPlayerIds: z.tuple([z.string().trim().min(1), z.string().trim().min(1)]).optional(),
  })
  .optional()
  .default({});

export const gameActionSchema = z.object({
  action: z.unknown(),
});

export const gameStreamSchema = z.object({
  payload: z.unknown(),
});

export const returnToLobbySchema = z.object({}).optional().default({});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;
export type ReconnectRoomInput = z.infer<typeof reconnectRoomSchema>;
export type SetReadyInput = z.infer<typeof setReadySchema>;
export type SetColorInput = z.infer<typeof setColorSchema>;
export type SetAppearanceInput = z.infer<typeof setAppearanceSchema>;
export type SelectKingdomInput = z.infer<typeof selectKingdomSchema>;
export type SendReactionInput = z.infer<typeof sendReactionSchema>;
export type RandomPickInput = z.infer<typeof randomPickSchema>;
export type TournamentStartInput = z.infer<typeof tournamentStartSchema>;
export type TransferHostInput = z.infer<typeof transferHostSchema>;
export type SelectGameInput = z.infer<typeof selectGameSchema>;
export type UpdateGameSettingsInput = z.infer<typeof updateGameSettingsSchema>;
export type KickPlayerInput = z.infer<typeof kickPlayerSchema>;
export type StartGameInput = z.infer<typeof startGameSchema>;
export type GameActionInput = z.infer<typeof gameActionSchema>;
export type GameStreamInput = z.infer<typeof gameStreamSchema>;
