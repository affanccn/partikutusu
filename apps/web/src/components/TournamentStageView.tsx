'use client';

import type {
  PlayerAvatarId,
  PlayerColorId,
  PublicPlayer,
  PublicTournamentState,
} from '@parti/shared';
import { ArrowRight, Clock, Crown, Flag, Medal, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { useState } from 'react';
import { AppearancePicker } from './AppearancePicker';
import { PlayerBadge } from './PlayerBadge';
import { formatClock, formatScore, useServerCountdown } from './games/partyGameUi';

interface TournamentStageViewProps {
  tournament: PublicTournamentState;
  players: readonly PublicPlayer[];
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onContinue: () => Promise<void>;
  onEndEarly: () => Promise<void>;
  onRematch: () => Promise<void>;
  onReturnToLobby: () => Promise<void>;
  onChangeAppearance: (input: { avatar?: PlayerAvatarId; color?: PlayerColorId }) => Promise<void>;
}

const CONFETTI_PIECES = [
  { left: '8%', color: '#fbbf24', delay: '0s' },
  { left: '18%', color: '#f472b6', delay: '0.3s' },
  { left: '29%', color: '#34d399', delay: '0.6s' },
  { left: '42%', color: '#38bdf8', delay: '0.2s' },
  { left: '56%', color: '#a78bfa', delay: '0.5s' },
  { left: '68%', color: '#fb923c', delay: '0.1s' },
  { left: '79%', color: '#fde047', delay: '0.4s' },
  { left: '91%', color: '#fb7185', delay: '0.7s' },
] as const;

export function TournamentStageView({
  tournament,
  players,
  currentPlayerId,
  isHost,
  isActionPending,
  onContinue,
  onEndEarly,
  onRematch,
  onReturnToLobby,
  onChangeAppearance,
}: TournamentStageViewProps) {
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const remainingMs = useServerCountdown(tournament.serverNow, tournament.phaseEndsAt);

  const currentPlayer = players.find((p) => p.id === currentPlayerId);
  const takenColors = new Set(players.filter((p) => p.id !== currentPlayerId).map((p) => p.color));

  const lastCompletedGame = [...tournament.games].reverse().find((g) => g.status === 'completed');

  const nextPendingGame = tournament.games[tournament.currentGameIndex];

  if (tournament.phase === 'FINAL') {
    const podium = tournament.participants.slice(0, 3);
    const orderedPodium =
      podium.length >= 3
        ? [
            {
              item: podium[1]!,
              place: 2,
              height: 'h-24',
              accent: 'border-slate-300/60 bg-slate-400/15',
            },
            {
              item: podium[0]!,
              place: 1,
              height: 'h-32',
              accent: 'border-amber-300 bg-amber-400/20',
            },
            {
              item: podium[2]!,
              place: 3,
              height: 'h-20',
              accent: 'border-orange-400/50 bg-orange-500/15',
            },
          ]
        : podium.map((item, idx) => ({
            item,
            place: idx + 1,
            height: idx === 0 ? 'h-28' : 'h-20',
            accent:
              idx === 0
                ? 'border-amber-300 bg-amber-400/20'
                : 'border-slate-300/50 bg-slate-400/15',
          }));

    return (
      <div className="relative flex flex-col gap-5 overflow-hidden pb-10">
        {/* Hafif CSS Konfeti (prefers-reduced-motion ile devre dışı) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-56 overflow-hidden"
        >
          {CONFETTI_PIECES.map((piece, idx) => (
            <span
              key={idx}
              style={{
                left: piece.left,
                backgroundColor: piece.color,
                animationDelay: piece.delay,
              }}
              className="party-confetti-piece absolute top-0 h-2.5 w-2.5 rounded-sm opacity-80"
            />
          ))}
        </div>

        <section className="party-card relative flex flex-col items-center gap-4 border-amber-300/50 bg-gradient-to-b from-amber-500/20 via-[#171232] to-[#110d24] p-6 text-center shadow-2xl">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 shadow-lg">
            <Trophy className="h-8 w-8" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-black text-white sm:text-4xl">
              Turnuva Finali
            </h1>
            {tournament.statusMessage ? (
              <p className="mt-1 text-sm font-semibold text-amber-200">
                {tournament.statusMessage}
              </p>
            ) : null}
          </div>

          {/* Podyum (1-2-3) */}
          <div className="mt-2 grid w-full max-w-xl grid-cols-3 items-end gap-2.5">
            {orderedPodium.map(({ item, place, height, accent }) => (
              <div key={item.playerId} className="flex flex-col items-center gap-2">
                <div className="flex flex-col items-center gap-1">
                  {place === 1 ? (
                    <Crown className="h-5 w-5 text-amber-300" aria-hidden="true" />
                  ) : null}
                  <PlayerBadge
                    playerId={item.playerId}
                    nickname={item.nickname}
                    size="sm"
                    isEliminated={item.hasLeft}
                  />
                </div>
                <div
                  className={`flex w-full flex-col items-center justify-center rounded-t-2xl border-2 px-2 py-2 ${height} ${accent}`}
                >
                  <span className="font-display text-2xl font-black text-white">{place}.</span>
                  <span className="text-xs font-extrabold text-amber-200">
                    {formatScore(item.totalPoints)} puan
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Tüm Sıralama */}
        <section className="party-card flex flex-col gap-3 p-5">
          <h2 className="font-display text-base font-black text-white">Genel Turnuva Tablosu</h2>
          <ul className="flex flex-col gap-2">
            {tournament.participants.map((p, idx) => {
              const isWinner = tournament.winnerIds.includes(p.playerId);
              return (
                <li
                  key={p.playerId}
                  className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 ${
                    isWinner
                      ? 'border-amber-300/60 bg-amber-400/15'
                      : 'border-white/10 bg-[#0d0a1f]/85'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-black text-amber-200">
                      {idx === 0 ? (
                        <Medal className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      ) : (
                        `${idx + 1}.`
                      )}
                    </span>
                    <PlayerBadge
                      playerId={p.playerId}
                      nickname={p.nickname}
                      size="sm"
                      isSelf={p.playerId === currentPlayerId}
                      isEliminated={p.hasLeft}
                      subtitle={`${p.gameWins} oyun galibiyeti`}
                    />
                  </div>
                  <span className="shrink-0 font-display text-lg font-black text-amber-300">
                    {formatScore(p.totalPoints)} p
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Rövanş & Lobiye Dön */}
        {isHost ? (
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onRematch()}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 px-6 text-base font-black text-slate-950 shadow-lg transition hover:brightness-105 disabled:opacity-50"
            >
              <Sparkles className="h-5 w-5" aria-hidden="true" />
              Rövanş (Aynı Oyunlar)
            </button>
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onReturnToLobby()}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 text-base font-extrabold text-white transition hover:bg-white/15 disabled:opacity-50"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              Lobiye Dön
            </button>
          </div>
        ) : (
          <p className="text-center text-xs font-semibold text-slate-300">
            Oda kurucusu rövanş başlatabilir veya lobiye dönebilir.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 pb-10">
      {/* Başlık + Geri Sayım */}
      <section className="party-card flex flex-col gap-4 border-amber-400/35 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 shadow-md">
              <Trophy className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-black text-white">
                {tournament.phase === 'INTRO' ? 'Turnuva Başlıyor!' : 'Ara Skor Tablosu'}
              </h1>
              <p className="text-xs font-semibold text-amber-200">
                {tournament.statusMessage ??
                  (nextPendingGame
                    ? `Sıradaki oyun: ${nextPendingGame.gameName}`
                    : 'Hazırlanıyor...')}
              </p>
            </div>
          </div>

          {remainingMs !== null ? (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-[#0a0719] px-3.5 py-2 font-mono text-base font-black text-amber-300">
              <Clock className="h-4 w-4" aria-hidden="true" />
              {formatClock(remainingMs)}
            </div>
          ) : null}
        </div>

        {/* Turnuva Oyun Programı */}
        <div className="flex flex-wrap gap-2">
          {tournament.games.map((g) => (
            <span
              key={g.index}
              className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
                g.status === 'completed'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  : g.status === 'skipped'
                    ? 'border-slate-500/30 bg-slate-700/20 text-slate-400 line-through'
                    : g.index === tournament.currentGameIndex
                      ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                      : 'border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              {g.index + 1}. {g.gameName}
            </span>
          ))}
        </div>
      </section>

      {/* Ara Skor Tablosu */}
      <section className="party-card flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-black text-white">
            {lastCompletedGame
              ? `${lastCompletedGame.gameName} Sonrası Puan Durumu`
              : 'Yarışmacılar'}
          </h2>
          {nextPendingGame ? (
            <span className="text-xs font-bold text-amber-200">
              Sıradaki: {nextPendingGame.gameName}
            </span>
          ) : null}
        </div>

        <ul className="flex flex-col gap-2">
          {tournament.participants.map((p, idx) => {
            const lastRes = lastCompletedGame?.results?.find((r) => r.playerId === p.playerId);
            return (
              <li
                key={p.playerId}
                className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0d0a1f]/85 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-black text-amber-200">
                    {idx + 1}.
                  </span>
                  <PlayerBadge
                    playerId={p.playerId}
                    nickname={p.nickname}
                    size="sm"
                    isSelf={p.playerId === currentPlayerId}
                    isEliminated={p.hasLeft}
                    subtitle={
                      lastRes && lastRes.rank !== null
                        ? `Son oyun: ${lastRes.rank}. (+${formatScore(lastRes.pointsEarned)} p)`
                        : undefined
                    }
                  />
                </div>
                <span className="shrink-0 font-display text-lg font-black text-emerald-300">
                  {formatScore(p.totalPoints)} p
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Oyunlar Arası Avatar/Renk Değişimi */}
      {currentPlayer ? (
        <AppearancePicker
          avatar={currentPlayer.avatar}
          color={currentPlayer.color}
          nicknamePreview={currentPlayer.nickname}
          takenColors={takenColors}
          disabled={isActionPending}
          collapsible
          defaultOpen={false}
          onChangeAvatar={(avatar) => void onChangeAppearance({ avatar })}
          onChangeColor={(color) => void onChangeAppearance({ color })}
        />
      ) : null}

      {/* Host Kontrolleri */}
      {isHost ? (
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onContinue()}
            className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-400 px-6 text-base font-black text-slate-950 shadow-lg transition hover:brightness-105 disabled:opacity-50"
          >
            <span>Devam Et</span>
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={isActionPending}
            onClick={() => setConfirmEndOpen(true)}
            className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 px-5 text-sm font-extrabold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
          >
            <Flag className="h-4 w-4" aria-hidden="true" />
            Turnuvayı Bitir
          </button>
        </div>
      ) : null}

      {/* Sayfa İçi Onay Penceresi (window.confirm YOK) */}
      {confirmEndOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="end-tournament-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="party-card flex w-full max-w-sm flex-col gap-4 border-rose-400/40 bg-[#14102b] p-5">
            <h2 id="end-tournament-title" className="font-display text-lg font-black text-white">
              Turnuvayı erken bitirmek istiyor musun?
            </h2>
            <p className="text-xs leading-relaxed text-slate-300">
              Kalan oyunlar atlanacak ve mevcut puanlara göre final podyumu gösterilecek.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmEndOpen(false)}
                className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-extrabold text-slate-200 hover:bg-white/10"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => {
                  setConfirmEndOpen(false);
                  void onEndEarly();
                }}
                className="min-h-11 flex-1 rounded-xl bg-rose-500 px-4 text-xs font-black text-white hover:bg-rose-400"
              >
                Evet, Bitir
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
