'use client';

import type { ThisOrThatGamePrivateState, ThisOrThatGamePublicState } from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, HeartHandshake, RotateCcw } from 'lucide-react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, useServerCountdown } from './partyGameUi';

interface ThisOrThatGameViewProps {
  publicState: ThisOrThatGamePublicState;
  privateState: ThisOrThatGamePrivateState | null;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function ThisOrThatGameView({
  publicState,
  privateState,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: ThisOrThatGameViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <div className="flex flex-col gap-5 pb-8">
        <section className="flex flex-col items-center gap-2 rounded-2xl border border-pink-400/40 bg-gradient-to-b from-pink-500/20 via-[#171238] to-[#110d2a] p-6 text-center shadow-xl">
          <HeartHandshake className="h-11 w-11 text-pink-300" />
          <h2 className="font-display text-2xl font-extrabold text-white">Zevk İkizi Açıklandı!</h2>
          {publicState.tasteTwins.length > 0 ? (
            <div className="mt-1 flex flex-col gap-1">
              {publicState.tasteTwins.map((pair) => (
                <p
                  key={`${pair.playerAId}-${pair.playerBId}`}
                  className="text-lg font-black text-amber-300"
                >
                  {pair.playerANickname} & {pair.playerBNickname} (%{pair.percent} uyum •{' '}
                  {pair.matchCount}/{pair.comparedRounds})
                </p>
              ))}
            </div>
          ) : (
            <p className="text-sm text-indigo-100/80">Yeterli karşılaştırma yapılamadı.</p>
          )}
        </section>

        {publicState.allPairs.length > 0 ? (
          <section className="flex flex-col gap-2 rounded-2xl border border-indigo-400/20 bg-[#120e2e]/95 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-200/70">
              Tüm Eşleşmeler
            </h3>
            <ul className="flex flex-col gap-2">
              {publicState.allPairs.map((pair) => (
                <li
                  key={`${pair.playerAId}-${pair.playerBId}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0b0820]/85 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <PlayerBadge
                      playerId={pair.playerAId}
                      nickname={pair.playerANickname}
                      size="xs"
                    />
                    <span className="font-bold text-indigo-300">&amp;</span>
                    <PlayerBadge
                      playerId={pair.playerBId}
                      nickname={pair.playerBNickname}
                      size="xs"
                    />
                  </div>
                  <span className="shrink-0 rounded-md bg-pink-500/20 px-2.5 py-0.5 font-extrabold text-pink-200">
                    %{pair.percent} ({pair.matchCount}/{pair.comparedRounds})
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {isHost ? (
          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onReturnToLobby()}
            className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 text-base font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 disabled:opacity-50"
          >
            <RotateCcw className="h-5 w-5" />
            Lobiye Dön
          </button>
        ) : (
          <p className="text-center text-xs text-indigo-200/70">
            Oda kurucusunun lobiye dönmesi bekleniyor...
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-sky-500/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-bold text-sky-300">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            {publicState.phase === 'CHOOSING' ? 'Tarafını Seç' : 'Sonuç'}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-indigo-400/25 bg-[#130f32]/95 p-5 text-center shadow-xl">
        <p className="text-xl font-extrabold text-white">{publicState.prompt}</p>
        {publicState.phase === 'CHOOSING' ? (
          <p className="mt-1.5 text-xs text-indigo-200/75">
            {publicState.submittedCount}/{publicState.totalActiveCount} kişi seçti
          </p>
        ) : null}
      </section>

      {publicState.phase === 'CHOOSING' ? (
        <section className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onAction({ type: 'SELECT_SIDE', side: 'A' })}
            className={`flex min-h-[110px] items-center justify-center gap-2 rounded-2xl border p-5 text-center text-lg font-black transition active:scale-[0.98] disabled:opacity-60 ${
              privateState?.mySide === 'A'
                ? 'border-sky-400 bg-sky-500/25 text-white shadow-lg'
                : 'border-sky-400/30 bg-[#120e2e]/95 text-sky-100 hover:border-sky-400'
            }`}
          >
            <span>{publicState.optionA}</span>
            {privateState?.mySide === 'A' ? (
              <CheckCircle2 className="h-5 w-5 text-sky-300" />
            ) : null}
          </button>

          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onAction({ type: 'SELECT_SIDE', side: 'B' })}
            className={`flex min-h-[110px] items-center justify-center gap-2 rounded-2xl border p-5 text-center text-lg font-black transition active:scale-[0.98] disabled:opacity-60 ${
              privateState?.mySide === 'B'
                ? 'border-pink-400 bg-pink-500/25 text-white shadow-lg'
                : 'border-pink-400/30 bg-[#120e2e]/95 text-pink-100 hover:border-pink-400'
            }`}
          >
            <span>{publicState.optionB}</span>
            {privateState?.mySide === 'B' ? (
              <CheckCircle2 className="h-5 w-5 text-pink-300" />
            ) : null}
          </button>
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-sky-400/40 bg-sky-500/15 p-3">
              <span className="text-xs font-extrabold text-sky-200">{publicState.optionA}</span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {publicState.reveal.sideAPlayers.length > 0 ? (
                  publicState.reveal.sideAPlayers.map((p) => (
                    <PlayerBadge key={p.id} playerId={p.id} nickname={p.nickname} size="xs" />
                  ))
                ) : (
                  <span className="text-xs font-semibold text-slate-300">Kimse</span>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-pink-400/40 bg-pink-500/15 p-3">
              <span className="text-xs font-extrabold text-pink-200">{publicState.optionB}</span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {publicState.reveal.sideBPlayers.length > 0 ? (
                  publicState.reveal.sideBPlayers.map((p) => (
                    <PlayerBadge key={p.id} playerId={p.id} nickname={p.nickname} size="xs" />
                  ))
                ) : (
                  <span className="text-xs font-semibold text-slate-300">Kimse</span>
                )}
              </div>
            </div>
          </div>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-400 font-extrabold text-slate-950 transition hover:bg-sky-300 disabled:opacity-50"
            >
              {publicState.roundIndex + 1 >= publicState.totalRounds
                ? 'Zevk İkizini Gör'
                : 'Sonraki Tur'}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
