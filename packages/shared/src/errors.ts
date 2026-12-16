export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  RATE_LIMITED: 'RATE_LIMITED',
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  ROOM_FULL: 'ROOM_FULL',
  ROOM_CAPACITY_EXHAUSTED: 'ROOM_CAPACITY_EXHAUSTED',
  NICKNAME_TAKEN: 'NICKNAME_TAKEN',
  COLOR_TAKEN: 'COLOR_TAKEN',
  UNAUTHORIZED: 'UNAUTHORIZED',
  NOT_HOST: 'NOT_HOST',
  INVALID_SESSION: 'INVALID_SESSION',
  GAME_ALREADY_STARTED: 'GAME_ALREADY_STARTED',
  GAME_NOT_FOUND: 'GAME_NOT_FOUND',
  NOT_ENOUGH_PLAYERS: 'NOT_ENOUGH_PLAYERS',
  TOO_MANY_PLAYERS: 'TOO_MANY_PLAYERS',
  PLAYERS_NOT_READY: 'PLAYERS_NOT_READY',
  INVALID_ACTION: 'INVALID_ACTION',
  CANNOT_KICK_SELF: 'CANNOT_KICK_SELF',
  PLAYER_NOT_FOUND: 'PLAYER_NOT_FOUND',
  KICKED_FROM_ROOM: 'KICKED_FROM_ROOM',
  SERVER_CAPACITY_EXHAUSTED: 'SERVER_CAPACITY_EXHAUSTED',
  TOO_MANY_CONNECTIONS: 'TOO_MANY_CONNECTIONS',
  ROOM_CREATE_RATE_LIMITED: 'ROOM_CREATE_RATE_LIMITED',
  JOIN_ATTEMPT_RATE_LIMITED: 'JOIN_ATTEMPT_RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ErrorPayload {
  code: ErrorCode;
  message: string;
}

export const DEFAULT_ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'Gönderilen veriler geçersiz.',
  RATE_LIMITED: 'Çok hızlı işlem yapıyorsun, lütfen biraz bekle.',
  ROOM_NOT_FOUND: 'Bu koda sahip bir oda bulunamadı.',
  ROOM_FULL: 'Oda maksimum oyuncu kapasitesine ulaşmış.',
  ROOM_CAPACITY_EXHAUSTED: 'Şu an tüm oda kodları dolu. Lütfen biraz sonra tekrar dene.',
  NICKNAME_TAKEN: 'Bu takma ad odada zaten kullanılıyor.',
  COLOR_TAKEN: 'Bu renk odada başka bir oyuncu tarafından kullanılıyor.',
  UNAUTHORIZED: 'Bu işlem için önce bir odaya katılmalısın.',
  NOT_HOST: 'Bu işlemi yalnızca oda kurucusu (host) yapabilir.',
  INVALID_SESSION: 'Oturumun geçersiz veya süresi dolmuş. Lütfen odaya yeniden katıl.',
  GAME_ALREADY_STARTED: 'Oyun devam ederken bu işlem yapılamaz.',
  GAME_NOT_FOUND: 'Seçilen oyun bulunamadı.',
  NOT_ENOUGH_PLAYERS: 'Oyunu başlatmak için yeterli oyuncu yok.',
  TOO_MANY_PLAYERS: 'Bu oyun için odada çok fazla oyuncu var.',
  PLAYERS_NOT_READY: 'Oyunu başlatmak için tüm oyuncuların hazır olması gerekiyor.',
  INVALID_ACTION: 'Geçersiz oyun hamlesi.',
  CANNOT_KICK_SELF: 'Kendini odadan atamazsın.',
  PLAYER_NOT_FOUND: 'Oyuncu odada bulunamadı.',
  KICKED_FROM_ROOM: 'Oda kurucusu tarafından bu odadan çıkarıldın.',
  SERVER_CAPACITY_EXHAUSTED:
    'Sunucu şu an maksimum oda veya oyuncu kapasitesine ulaştı. Lütfen biraz sonra tekrar dene.',
  TOO_MANY_CONNECTIONS:
    'Aynı ağdan çok fazla eşzamanlı bağlantı açıldı. Lütfen açık sekmeleri kapatıp tekrar dene.',
  ROOM_CREATE_RATE_LIMITED:
    'Kısa sürede çok fazla oda kurdun. Lütfen birkaç dakika bekleyip tekrar dene.',
  JOIN_ATTEMPT_RATE_LIMITED:
    'Çok fazla hatalı oda kodu denemesi yaptın. Lütfen kısa bir süre bekleyip tekrar dene.',
  INTERNAL_ERROR: 'Beklenmeyen bir sunucu hatası oluştu.',
};
