'use client';

import type {
  HigherLowerChoice,
  HigherLowerGamePrivateState,
  HigherLowerGamePublicState,
} from '@parti/shared';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Heart,
  RotateCcw,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { FlagOrEmoji } from '../FlagImage';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, useServerCountdown } from './partyGameUi';

interface HigherLowerGameViewProps {
  publicState: HigherLowerGamePublicState;
  privateState: HigherLowerGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

function getChoiceLabel(
  choice: HigherLowerChoice | null,
  higherLabel: string,
  lowerLabel: string,
): string {
  if (choice === 'higher') return higherLabel;
  if (choice === 'lower') return lowerLabel;
  return 'Süre doldu';
}

function getItemInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toLocaleUpperCase('tr-TR');
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toLocaleUpperCase('tr-TR');
}

export function HigherLowerGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: HigherLowerGameViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  if (publicState.phase === 'GAME_OVER') {
    const winnerSet = new Set(publicState.winnerIds);
    const sortedPlayers = [...publicState.players].sort((a, b) => {
      const aWin = winnerSet.has(a.id) ? 1 : 0;
      const bWin = winnerSet.has(b.id) ? 1 : 0;
      if (bWin !== aWin) return bWin - aWin;
      if (a.isRemoved !== b.isRemoved) return a.isRemoved ? 1 : -1;
      if (a.isAlive !== b.isAlive) return a.isAlive ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      if (b.lives !== a.lives) return b.lives - a.lives;
      return b.bestStreak - a.bestStreak;
    });

    return (
      <div className="flex flex-col gap-4 pb-8">
        <section className="rounded-3xl border border-amber-400/40 bg-gradient-to-br from-[#23193f] via-[#15112c] to-[#261433] p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 shadow-lg">
            <Trophy className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-3 font-display text-2xl font-black text-white sm:text-3xl">
            Yüksek mi Düşük mü? Tamamlandı!
          </h2>
          {publicState.statusMessage ? (
            <p className="mt-1.5 text-sm font-semibold text-amber-200">
              {publicState.statusMessage}
            </p>
          ) : null}

          <div className="mt-5 flex flex-col gap-2.5 text-left">
            {sortedPlayers.map((player, idx) => {
              const isWinner = publicState.winnerIds.includes(player.id);
              const isMe = player.id === currentPlayerId;
              return (
                <div
                  key={player.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                    isWinner
                      ? 'border-amber-300/60 bg-amber-400/15'
                      : 'border-white/10 bg-[#0d0a1f]/80'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-black ${
                        isWinner ? 'bg-amber-300 text-slate-950' : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <PlayerBadge
                        playerId={player.id}
                        nickname={player.nickname}
                        isSelf={isMe}
                        size="sm"
                        trailing={
                          isWinner ? (
                            <span className="rounded-full bg-amber-300/25 px-2 py-0.5 text-[10px] font-black text-amber-200">
                              Kazanan
                            </span>
                          ) : undefined
                        }
                      />
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="h-3 w-3 text-pink-400" aria-hidden="true" />
                          {player.lives}/{player.maxLives} can
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3 w-3 text-amber-300" aria-hidden="true" />
                          En uzun seri: {player.bestStreak}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="font-display text-xl font-black text-emerald-300">
                    {player.score} puan
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-6">
            {isHost ? (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => void onReturnToLobby()}
                className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-400 px-6 text-base font-black text-slate-950 shadow-lg transition hover:brightness-105 disabled:opacity-50"
              >
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
                Lobiye Dön
              </button>
            ) : (
              <p className="text-xs font-semibold text-slate-300">
                Oda kurucusu lobiye döndürdüğünde yeni oyun başlayabilir.
              </p>
            )}
          </div>
        </section>
      </div>
    );
  }

  const isAlive = privateState?.isAlive ?? false;
  const hasSubmitted = privateState?.hasSubmitted ?? false;
  const myChoice = privateState?.myChoice ?? null;

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Üst Tur, Kategori ve Geri Sayım Çubuğu */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-amber-400/20 px-2.5 py-1 text-xs font-extrabold text-amber-200">
            Tur {publicState.roundIndex + 1}/{publicState.maxRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-100">
            <span aria-hidden="true" className="mr-1">
              {publicState.categoryEmoji}
            </span>
            {publicState.categoryTitle}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {publicState.phase === 'GUESSING' ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-xs font-bold text-slate-200">
              <Users className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              {publicState.submittedCount}/{publicState.aliveCount}
            </span>
          ) : null}

          {remainingMs !== null ? (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatClock(remainingMs)}
            </div>
          ) : null}
        </div>
      </section>

      {/* Oyuncu Can & Skor Şeridi */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {publicState.players.map((player) => {
          const isMe = player.id === currentPlayerId;
          return (
            <div
              key={player.id}
              className={`flex flex-col gap-1 rounded-2xl border px-3 py-2.5 text-xs ${
                !player.isAlive
                  ? 'border-white/10 bg-[#0d0a1c]/60 opacity-60'
                  : isMe
                    ? 'border-amber-300/50 bg-amber-400/10'
                    : 'border-white/10 bg-[#141128]/90'
              }`}
            >
              <PlayerBadge
                playerId={player.id}
                nickname={player.nickname}
                isSelf={isMe}
                isEliminated={!player.isAlive}
                size="xs"
                trailing={
                  <span className="shrink-0 font-black text-emerald-300">{player.score}p</span>
                }
              />
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-0.5">
                  <span className="sr-only">
                    {player.lives} / {player.maxLives} can
                  </span>
                  {Array.from({ length: player.maxLives }).map((_, idx) => (
                    <Heart
                      key={idx}
                      className={`h-3.5 w-3.5 ${
                        idx < player.lives ? 'fill-pink-400 text-pink-400' : 'text-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                  ))}
                </span>
                {!player.isAlive ? (
                  <span className="rounded bg-slate-700/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                    Elendi
                  </span>
                ) : player.currentStreak >= 2 ? (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-amber-300">
                    <Flame className="h-3 w-3" aria-hidden="true" />
                    {player.currentStreak}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </section>

      {/* Soru */}
      <h2 className="text-center font-display text-lg font-black text-white sm:text-xl">
        {publicState.question}
      </h2>

      {/* İki Karşılaştırma Kartı */}
      <div className="relative grid gap-4 md:grid-cols-2">
        {/* Sol Kart (Bilinen Değer) */}
        <article className="flex min-h-[220px] flex-col items-center justify-center gap-2.5 rounded-3xl border border-sky-400/30 bg-gradient-to-br from-sky-900/30 via-[#15122b] to-[#110e24] p-5 text-center shadow-xl sm:min-h-[270px]">
          <div className="flex h-14 w-16 items-center justify-center rounded-2xl border border-white/15 bg-black/30 text-2xl font-black text-white">
            <FlagOrEmoji
              value={publicState.leftCard.flag ?? publicState.leftCard.emoji}
              countryName={publicState.leftCard.name}
              width={44}
              height={33}
            />
            {!publicState.leftCard.flag && !publicState.leftCard.emoji ? (
              <span aria-hidden="true">{getItemInitials(publicState.leftCard.name)}</span>
            ) : null}
          </div>
          <h3 className="font-display text-xl font-black text-white sm:text-2xl">
            {publicState.leftCard.name}
          </h3>
          {publicState.leftCard.note ? (
            <p className="text-xs font-medium text-slate-300">{publicState.leftCard.note}</p>
          ) : null}
          <div className="mt-1 rounded-2xl border border-amber-300/35 bg-black/35 px-4 py-2.5">
            <p className="font-display text-2xl font-black text-amber-300 sm:text-3xl">
              {publicState.leftCard.formattedValue}
            </p>
          </div>
        </article>

        {/* Sağ Kart (Tahmin veya Açılış) */}
        <article
          className={`flex min-h-[240px] flex-col items-center justify-center gap-2.5 rounded-3xl border bg-gradient-to-br from-fuchsia-900/30 via-[#17122f] to-[#110e24] p-5 text-center shadow-xl sm:min-h-[270px] ${
            publicState.reveal ? 'border-amber-300/60' : 'border-pink-400/30'
          }`}
        >
          <div className="flex h-14 w-16 items-center justify-center rounded-2xl border border-white/15 bg-black/30 text-2xl font-black text-white">
            <FlagOrEmoji
              value={publicState.rightCard.flag ?? publicState.rightCard.emoji}
              countryName={publicState.rightCard.name}
              width={44}
              height={33}
            />
            {!publicState.rightCard.flag && !publicState.rightCard.emoji ? (
              <span aria-hidden="true">{getItemInitials(publicState.rightCard.name)}</span>
            ) : null}
          </div>
          <h3 className="font-display text-xl font-black text-white sm:text-2xl">
            {publicState.rightCard.name}
          </h3>

          {publicState.phase === 'REVEAL' && publicState.reveal ? (
            <div className="mt-1 flex flex-col items-center gap-2">
              {publicState.rightCard.note ? (
                <p className="text-xs font-medium text-slate-200">{publicState.rightCard.note}</p>
              ) : null}
              <div className="rounded-2xl border border-emerald-300/50 bg-emerald-500/20 px-4 py-2.5">
                <p className="font-display text-2xl font-black text-white sm:text-3xl">
                  {publicState.reveal.rightFormattedValue}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-300/20 px-3 py-1 text-xs font-extrabold text-amber-200">
                Doğru cevap:{' '}
                {publicState.reveal.correctChoice === 'higher'
                  ? publicState.higherLabel
                  : publicState.lowerLabel}
              </span>
            </div>
          ) : !isAlive ? (
            <div className="mt-2 inline-flex items-center gap-2 rounded-2xl border border-slate-500/40 bg-slate-800/60 px-4 py-3 text-xs font-bold text-slate-200">
              <Eye className="h-4 w-4 text-slate-300" aria-hidden="true" />
              Canın bitti — izleyici modundasın
            </div>
          ) : hasSubmitted ? (
            <div className="mt-2 flex flex-col items-center gap-1.5 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3">
              <p className="inline-flex items-center gap-1.5 text-sm font-black text-emerald-200">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Seçimin kilitlendi:{' '}
                {getChoiceLabel(myChoice, publicState.higherLabel, publicState.lowerLabel)}
              </p>
              <p className="text-xs font-medium text-slate-300">
                Diğer oyuncular bekleniyor ({publicState.submittedCount}/{publicState.aliveCount})
              </p>
            </div>
          ) : (
            <div className="mt-2 flex w-full max-w-xs flex-col gap-2.5">
              <button
                type="button"
                disabled={isActionPending}
                style={{ touchAction: 'manipulation' }}
                onClick={() => void onAction({ type: 'SUBMIT_GUESS', choice: 'higher' })}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-emerald-300/60 bg-emerald-500/25 px-4 text-base font-black text-emerald-100 shadow-md transition hover:bg-emerald-500/35 active:scale-[0.98] disabled:opacity-50"
              >
                <ArrowUp className="h-5 w-5" aria-hidden="true" />
                {publicState.higherLabel}
              </button>
              <button
                type="button"
                disabled={isActionPending}
                style={{ touchAction: 'manipulation' }}
                onClick={() => void onAction({ type: 'SUBMIT_GUESS', choice: 'lower' })}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-rose-300/60 bg-rose-500/25 px-4 text-base font-black text-rose-100 shadow-md transition hover:bg-rose-500/35 active:scale-[0.98] disabled:opacity-50"
              >
                <ArrowDown className="h-5 w-5" aria-hidden="true" />
                {publicState.lowerLabel}
              </button>
            </div>
          )}
        </article>
      </div>

      {/* Tur Sonucu (REVEAL) Seçim Listesi */}
      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4">
          {publicState.statusMessage ? (
            <p className="text-center text-sm font-extrabold text-amber-200">
              {publicState.statusMessage}
            </p>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2">
            {publicState.reveal.choices.map((entry) => (
              <div
                key={entry.playerId}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  entry.isCorrect
                    ? 'border-emerald-400/50 bg-emerald-500/15'
                    : 'border-rose-400/40 bg-rose-500/15'
                }`}
              >
                <div className="flex items-center gap-2">
                  {entry.isCorrect ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-emerald-300"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                  )}
                  <div>
                    <p className="font-extrabold text-white">{entry.nickname}</p>
                    <p className="text-[11px] text-slate-200">
                      {getChoiceLabel(
                        entry.choice,
                        publicState.higherLabel,
                        publicState.lowerLabel,
                      )}
                    </p>
                  </div>
                </div>

                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                    entry.isCorrect
                      ? 'bg-emerald-400/25 text-emerald-200'
                      : entry.eliminatedThisRound
                        ? 'bg-rose-500/35 text-rose-100'
                        : 'bg-rose-400/20 text-rose-200'
                  }`}
                >
                  {entry.isCorrect ? '+1 puan' : entry.eliminatedThisRound ? 'Elendi!' : 'Can -1'}
                </span>
              </div>
            ))}
          </div>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="mt-1 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-5 text-sm font-black text-slate-950 transition hover:brightness-105 disabled:opacity-50"
            >
              Sonraki Tur
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </section>
      ) : null}

      {/* Veri Kaynağı Alt Notu */}
      <p className="text-center text-[11px] text-slate-400">
        Kaynak: {publicState.sourceLabel} • Derleme: {publicState.asOf}
        {publicState.isApproximate ? ' (Yaklaşık değerler)' : ''}
      </p>
    </div>
  );
}
