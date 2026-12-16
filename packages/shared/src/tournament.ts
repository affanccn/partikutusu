export const TOURNAMENT_MIN_GAMES = 3;
export const TOURNAMENT_MAX_GAMES = 7;
export const TOURNAMENT_INTRO_DURATION_MS = 3_500;
export const TOURNAMENT_BETWEEN_DURATION_MS = 10_000;
export const TOURNAMENT_SUBMATCH_PAUSE_MS = 3_500;

export type GameMatchFormat = 'all-players' | 'two-player-match';

export interface GameFinalStanding {
  playerId: string;
  /** 1'den başlar; eşitlikte aynı rank verilir. */
  rank: number;
}

export type TournamentPhase = 'INTRO' | 'PLAYING_GAME' | 'BETWEEN_GAMES' | 'FINAL';

export type TournamentGameStatus = 'pending' | 'playing' | 'completed' | 'skipped';

export interface TournamentGameRoundResult {
  playerId: string;
  rank: number | null;
  pointsEarned: number;
}

export interface TournamentGameEntry {
  index: number;
  gameId: string;
  gameName: string;
  matchFormat: GameMatchFormat;
  status: TournamentGameStatus;
  skipReason?: string;
  results?: TournamentGameRoundResult[];
}

export interface TournamentSubMatchSummary {
  index: number;
  totalMatches: number;
  playerIds: [string, string];
  status: 'pending' | 'playing' | 'completed';
  winnerIds: string[];
  isDraw: boolean;
}

export interface TournamentParticipantState {
  playerId: string;
  nickname: string;
  totalPoints: number;
  gameWins: number;
  lastGameRank: number | null;
  hasLeft: boolean;
}

export interface PublicTournamentState {
  phase: TournamentPhase;
  currentGameIndex: number;
  totalGames: number;
  games: TournamentGameEntry[];
  participants: TournamentParticipantState[];
  activeSubMatch: TournamentSubMatchSummary | null;
  subMatchSchedule: TournamentSubMatchSummary[];
  subMatchPoints: Record<string, number>;
  winnerIds: string[];
  phaseEndsAt: number | null;
  serverNow: number;
  statusMessage: string | null;
}

/**
 * Sayısal skor listesinden standart yarışma sıralaması (1, 1, 3...) üretir.
 * Yüksek skor daha iyi sıralama (rank 1) alır.
 */
export function buildStandingsFromScores(
  entries: ReadonlyArray<{ playerId: string; score: number; tieBreaker?: number }>,
): GameFinalStanding[] {
  const sorted = [...entries].sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return (b.tieBreaker ?? 0) - (a.tieBreaker ?? 0);
  });

  const standings: GameFinalStanding[] = [];
  let prevScore: number | null = null;
  let prevTie: number | null = null;
  let currentRank = 1;

  for (let i = 0; i < sorted.length; i += 1) {
    const entry = sorted[i]!;
    const tieVal = entry.tieBreaker ?? 0;
    if (prevScore === null || entry.score !== prevScore || tieVal !== prevTie) {
      currentRank = i + 1;
      prevScore = entry.score;
      prevTie = tieVal;
    }
    standings.push({ playerId: entry.playerId, rank: currentRank });
  }

  return standings;
}

/**
 * two-player-match oyunları için 2, 3 veya 4 kişilik eşleşme programı üretir.
 * - 2 oyuncu: 1 maç ([A, B])
 * - 3 oyuncu: 3 maç (A-B, A-C, B-C)
 * - 4 oyuncu: 4 maç (A-B, C-D, A-C, B-D)
 */
export function buildTwoPlayerMatchSchedule(playerIds: readonly string[]): Array<[string, string]> {
  const unique = Array.from(new Set(playerIds));
  if (unique.length < 2) {
    return [];
  }
  if (unique.length === 2) {
    return [[unique[0]!, unique[1]!]];
  }
  if (unique.length === 3) {
    return [
      [unique[0]!, unique[1]!],
      [unique[0]!, unique[2]!],
      [unique[1]!, unique[2]!],
    ];
  }
  if (unique.length === 4) {
    return [
      [unique[0]!, unique[1]!],
      [unique[2]!, unique[3]!],
      [unique[0]!, unique[2]!],
      [unique[1]!, unique[3]!],
    ];
  }
  // 5+ oyuncu için güvenli döngüsel eşleşme (her oyuncu 2 maç oynar)
  const matches: Array<[string, string]> = [];
  for (let i = 0; i < unique.length; i += 1) {
    matches.push([unique[i]!, unique[(i + 1) % unique.length]!]);
  }
  return matches;
}

/**
 * Turnuva tur puanı: sıralamaya göre (N - slot + 1), eşitlikte ilgili sıraların ortalaması.
 * Örn. 3 oyuncuda 1. sırayı iki kişi paylaşırsa (3 + 2) / 2 = 2.5 puan alır, 3. kişi 1 puan alır.
 */
export function calculateTournamentRoundPoints(
  standings: readonly GameFinalStanding[],
  totalPlayerCount: number,
): Map<string, number> {
  const pointsByPlayer = new Map<string, number>();
  if (standings.length === 0 || totalPlayerCount <= 0) {
    return pointsByPlayer;
  }

  const sorted = [...standings].sort((a, b) => a.rank - b.rank);
  let i = 0;
  while (i < sorted.length) {
    const groupRank = sorted[i]!.rank;
    let j = i;
    while (j < sorted.length && sorted[j]!.rank === groupRank) {
      j += 1;
    }
    // 1-tabanlı slot aralığı: [i + 1 .. j]
    let sum = 0;
    for (let slot = i + 1; slot <= j; slot += 1) {
      sum += Math.max(1, totalPlayerCount - slot + 1);
    }
    const avg = Math.round((sum / (j - i)) * 10) / 10;
    for (let k = i; k < j; k += 1) {
      pointsByPlayer.set(sorted[k]!.playerId, avg);
    }
    i = j;
  }

  return pointsByPlayer;
}

/**
 * Turnuva genel sıralaması:
 * 1) Toplam puan (yüksek önce)
 * 2) Oyun galibiyet sayısı (yüksek önce)
 * 3) Son oyundaki sıra (düşük rank önce)
 */
export function sortTournamentParticipants(
  participants: readonly TournamentParticipantState[],
): TournamentParticipantState[] {
  return [...participants].sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) {
      return b.totalPoints - a.totalPoints;
    }
    if (b.gameWins !== a.gameWins) {
      return b.gameWins - a.gameWins;
    }
    const aLast = a.lastGameRank ?? Number.POSITIVE_INFINITY;
    const bLast = b.lastGameRank ?? Number.POSITIVE_INFINITY;
    if (aLast !== bLast) {
      return aLast - bLast;
    }
    return a.nickname.localeCompare(b.nickname, 'tr-TR');
  });
}

export function computeTournamentWinnerIds(
  participants: readonly TournamentParticipantState[],
): string[] {
  const sorted = sortTournamentParticipants(participants);
  if (sorted.length === 0) {
    return [];
  }
  const top = sorted[0]!;
  return sorted
    .filter(
      (p) =>
        p.totalPoints === top.totalPoints &&
        p.gameWins === top.gameWins &&
        (p.lastGameRank ?? Number.POSITIVE_INFINITY) ===
          (top.lastGameRank ?? Number.POSITIVE_INFINITY),
    )
    .map((p) => p.playerId);
}
