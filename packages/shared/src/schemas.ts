import { z } from 'zod';
import { MAX_NICKNAME_LENGTH, MIN_NICKNAME_LENGTH, PLAYER_COLOR_IDS } from './room';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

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
});

export const joinRoomSchema = z.object({
  roomCode: roomCodeSchema,
  nickname: nicknameSchema,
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
export type TransferHostInput = z.infer<typeof transferHostSchema>;
export type SelectGameInput = z.infer<typeof selectGameSchema>;
export type UpdateGameSettingsInput = z.infer<typeof updateGameSettingsSchema>;
export type KickPlayerInput = z.infer<typeof kickPlayerSchema>;
export type StartGameInput = z.infer<typeof startGameSchema>;
export type GameActionInput = z.infer<typeof gameActionSchema>;
export type GameStreamInput = z.infer<typeof gameStreamSchema>;
