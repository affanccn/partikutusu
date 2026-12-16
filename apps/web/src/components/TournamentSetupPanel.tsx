'use client';

import {
  GAME_TAG_LABELS,
  TOURNAMENT_MAX_GAMES,
  TOURNAMENT_MIN_GAMES,
  type GameSummary,
} from '@parti/shared';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Dices,
  Plus,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';

interface TournamentSetupPanelProps {
  availableGames: readonly GameSummary[];
  connectedPlayerCount: number;
  unreadyCount: number;
  isHost: boolean;
  isActionPending: boolean;
  onStartTournament: (gameIds: string[]) => Promise<void>;
}

function getGameCompatibilityReason(
  game: GameSummary,
  connectedCount: number,
): string | null {
  if (game.matchFormat === 'two-player-match') {
    if (connectedCount < 2) {
      return 'Bu oyun en az 2 kişi ister';
    }
    return null;
  }
  if (connectedCount < game.minPlayers) {
    return `Bu oyun ${game.minPlayers} kişi ister`;
  }
  if (connectedCount > game.maxPlayers) {
    return `Bu oyun en fazla ${game.maxPlayers} kişi destekler`;
  }
  return null;
}

export function TournamentSetupPanel({
  availableGames,
  connectedPlayerCount,
  unreadyCount,
  isHost,
  isActionPending,
  onStartTournament,
}: TournamentSetupPanelProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const gamesById = useMemo(
    () => new Map(availableGames.map((g) => [g.id, g])),
    [availableGames],
  );

  const selectedGames = useMemo(
    () =>
      selectedIds
        .map((id) => gamesById.get(id))
        .filter((g): g is GameSummary => g !== undefined),
    [selectedIds, gamesById],
  );

  const totalEstimatedMinutes = useMemo(
    () => selectedGames.reduce((sum, g) => sum + g.estimatedMinutes, 0),
    [selectedGames],
  );

  const incompatibleSelected = selectedGames.find(
    (g) => getGameCompatibilityReason(g, connectedPlayerCount) !== null,
  );

  const canStart =
    isHost &&
    selectedGames.length >= TOURNAMENT_MIN_GAMES &&
    selectedGames.length <= TOURNAMENT_MAX_GAMES &&
    connectedPlayerCount >= 2 &&
    unreadyCount === 0 &&
    !incompatibleSelected;

  const handleAddGame = (gameId: string) => {
    if (selectedIds.length >= TOURNAMENT_MAX_GAMES || selectedIds.includes(gameId)) {
      return;
    }
    setSelectedIds((prev) => [...prev, gameId]);
  };

  const handleRemoveGame = (index: number) => {
    setSelectedIds((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= selectedIds.length) {
      return;
    }
    setSelectedIds((prev) => {
      const next = [...prev];
      const temp = next[index]!;
      next[index] = next[target]!;
      next[target] = temp;
      return next;
    });
  };

  const handleRandomFill = () => {
    const eligible = availableGames.filter(
      (g) =>
        getGameCompatibilityReason(g, connectedPlayerCount) === null &&
        g.id !== 'secret-counter',
    );
    const targetCount = Math.min(5, Math.max(TOURNAMENT_MIN_GAMES, eligible.length));
    const current = selectedIds.filter((id) => eligible.some((g) => g.id === id));
    const usedIds = new Set(current);
    const usedTags = new Set<string>();
    for (const id of current) {
      const g = gamesById.get(id);
      g?.tags.forEach((t) => usedTags.add(t));
    }

    const pool = [...eligible].sort(() => Math.random() - 0.5);
    const nextList = [...current];

    // Önce farklı türlerden oyunları seç
    for (const candidate of pool) {
      if (nextList.length >= targetCount) break;
      if (usedIds.has(candidate.id)) continue;
      const introducesNewTag = candidate.tags.some((t) => !usedTags.has(t));
      if (introducesNewTag) {
        nextList.push(candidate.id);
        usedIds.add(candidate.id);
        candidate.tags.forEach((t) => usedTags.add(t));
      }
    }

    // Eksik kaldıysa kalan uygun oyunlardan tamamla
    for (const candidate of pool) {
      if (nextList.length >= targetCount) break;
      if (usedIds.has(candidate.id)) continue;
      nextList.push(candidate.id);
      usedIds.add(candidate.id);
    }

    setSelectedIds(nextList.slice(0, TOURNAMENT_MAX_GAMES));
  };

  let startDisabledReason: string | null = null;
  if (connectedPlayerCount < 2) {
    startDisabledReason = 'Turnuva için en az 2 bağlı oyuncu gerekiyor.';
  } else if (selectedGames.length < TOURNAMENT_MIN_GAMES) {
    startDisabledReason = `En az ${TOURNAMENT_MIN_GAMES} oyun seç (${selectedGames.length}/${TOURNAMENT_MIN_GAMES}).`;
  } else if (incompatibleSelected) {
    startDisabledReason = `${incompatibleSelected.name}: ${getGameCompatibilityReason(incompatibleSelected, connectedPlayerCount)}`;
  } else if (unreadyCount > 0) {
    startDisabledReason = `${unreadyCount} oyuncu henüz hazır değil.`;
  }

  return (
    <section className="party-card flex flex-col gap-5 border-amber-400/35 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 shadow-md">
            <Trophy className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg font-black text-white">Turnuva Kurulumu</h2>
            <p className="text-xs text-slate-300">
              {TOURNAMENT_MIN_GAMES}–{TOURNAMENT_MAX_GAMES} oyun seç, sırayı düzenle ve şampiyonu
              belirle!
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/35 bg-amber-400/15 px-3 py-1.5 text-xs font-extrabold text-amber-200">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Tahmini: ~{totalEstimatedMinutes} dk
          </span>

          {isHost ? (
            <button
              type="button"
              onClick={handleRandomFill}
              disabled={isActionPending}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-violet-300/45 bg-violet-500/20 px-3.5 text-xs font-extrabold text-violet-100 transition hover:bg-violet-500/35"
            >
              <Dices className="h-4 w-4" aria-hidden="true" />
              Rastgele Doldur
            </button>
          ) : null}
        </div>
      </div>

      {/* Seçili Oyun Sırası */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-extrabold text-slate-300">
          <span>
            Turnuva Sırası ({selectedGames.length}/{TOURNAMENT_MAX_GAMES})
          </span>
          {selectedGames.length > 0 && isHost ? (
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-bold text-rose-300 hover:underline"
            >
              Listeyi Temizle
            </button>
          ) : null}
        </div>

        {selectedGames.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#0c091c]/70 p-4 text-center text-xs text-slate-300">
            Henüz oyun eklenmedi. Aşağıdan en az {TOURNAMENT_MIN_GAMES} oyun seç veya{' '}
            <strong>Rastgele Doldur</strong>’a bas.
          </div>
        ) : (
          <ol className="flex flex-col gap-2">
            {selectedGames.map((game, idx) => {
              const reason = getGameCompatibilityReason(game, connectedPlayerCount);
              return (
                <li
                  key={game.id}
                  className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 ${
                    reason
                      ? 'border-rose-400/50 bg-rose-500/10'
                      : 'border-white/15 bg-[#0e0b22]/90'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-xs font-black text-amber-200">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-white">{game.name}</p>
                      <p className="text-[11px] text-slate-300">
                        ~{game.estimatedMinutes} dk •{' '}
                        {game.tags.map((t) => GAME_TAG_LABELS[t]).join(', ')}
                        {reason ? (
                          <span className="ml-1.5 font-bold text-rose-300">({reason})</span>
                        ) : null}
                      </p>
                    </div>
                  </div>

                  {isHost ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label={`${game.name} oyununu yukarı taşı`}
                        className="inline-flex h-11 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === selectedGames.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label={`${game.name} oyununu aşağı taşı`}
                        className="inline-flex h-11 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveGame(idx)}
                        aria-label={`${game.name} oyununu kaldır`}
                        className="inline-flex h-11 w-10 items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/30"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Oyun Seçim Kataloğu */}
      {isHost ? (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-extrabold text-slate-300">Oyun Ekle</span>
          <div className="grid max-h-72 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {availableGames.map((game) => {
              const reason = getGameCompatibilityReason(game, connectedPlayerCount);
              const isAdded = selectedIds.includes(game.id);
              const isFull = selectedIds.length >= TOURNAMENT_MAX_GAMES;
              const disabled = Boolean(reason) || isAdded || isFull;

              return (
                <button
                  key={game.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleAddGame(game.id)}
                  className={`flex min-h-14 items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition ${
                    isAdded
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                      : reason
                        ? 'cursor-not-allowed border-white/10 bg-[#0b081b]/60 opacity-50'
                        : 'border-white/15 bg-[#120e28] text-white hover:border-amber-300/60 hover:bg-[#191438]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold">{game.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                      <span className="inline-flex items-center gap-0.5">
                        <Users className="h-3 w-3" aria-hidden="true" />
                        {game.minPlayers}-{game.maxPlayers}
                      </span>
                      <span>•</span>
                      <span>~{game.estimatedMinutes} dk</span>
                    </p>
                    {reason ? (
                      <p className="mt-0.5 text-[10px] font-bold text-rose-300">{reason}</p>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-xs font-black">
                    {isAdded ? '✓' : <Plus className="h-4 w-4 text-amber-300" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Turnuvayı Başlat */}
      {isHost ? (
        <div className="flex flex-col gap-2">
          {startDisabledReason ? (
            <p className="text-center text-xs font-semibold text-amber-200">{startDisabledReason}</p>
          ) : null}
          <button
            type="button"
            disabled={!canStart || isActionPending}
            onClick={() => void onStartTournament(selectedIds)}
            className="party-btn-3d inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 px-6 text-base font-black text-slate-950 shadow-lg transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trophy className="h-5 w-5" aria-hidden="true" />
            Turnuvayı Başlat ({selectedGames.length} Oyun)
          </button>
        </div>
      ) : (
        <p className="text-center text-xs font-semibold text-slate-300">
          Oda kurucusu turnuva oyunlarını seçiyor...
        </p>
      )}
    </section>
  );
}
