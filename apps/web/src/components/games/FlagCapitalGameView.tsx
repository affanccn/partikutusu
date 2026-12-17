'use client';

import type { FlagCapitalPrivateState, FlagCapitalPublicState } from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Users, XCircle } from 'lucide-react';
import { useEffect } from 'react';
import { FlagImage } from '../FlagImage';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface FlagCapitalGameViewProps {
  publicState: FlagCapitalPublicState;
  privateState: FlagCapitalPrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function FlagCapitalGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: FlagCapitalGameViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    if (publicState.phase !== 'QUESTION' || privateState?.hasSubmitted || isActionPending) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx >= 0 && publicState.options[idx]) {
        e.preventDefault();
        void onAction({ type: 'SUBMIT_ANSWER', optionId: publicState.options[idx]!.id });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isActionPending,
    onAction,
    privateState?.hasSubmitted,
    publicState.options,
    publicState.phase,
  ]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Bayrak ve Başkent Tamamlandı!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Üst Tur ve Süre Çubuğu */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-400/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-extrabold text-sky-200">
            Soru {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          {publicState.phase === 'QUESTION' ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200">
              <Users className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              {publicState.submittedCount}/{publicState.totalActiveCount}
            </span>
          ) : null}
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* Soru Alanı */}
      <section className="flex flex-col items-center gap-4 rounded-2xl border border-indigo-400/25 bg-[#130f32]/95 p-5 text-center shadow-xl">
        {publicState.flagIsoCode ? (
          <div className="rounded-2xl border border-white/15 bg-black/35 p-3.5">
            <FlagImage
              isoCode={publicState.flagIsoCode}
              hideCountryName={publicState.phase === 'QUESTION'}
              countryName={publicState.reveal?.countryName}
              width={200}
              height={150}
              priority
              className="w-44 sm:w-52"
            />
          </div>
        ) : null}

        <h2 className="font-display text-lg font-black text-white sm:text-2xl">
          {publicState.promptText}
        </h2>

        <div className="grid w-full gap-2.5 sm:grid-cols-2">
          {publicState.options.map((opt, idx) => {
            const isMine = privateState?.myOptionId === opt.id;
            const isCorrectOpt = publicState.reveal?.correctOptionId === opt.id;
            let style =
              'border-white/15 bg-[#0e0b22] text-white hover:border-sky-300/60 hover:bg-[#171235]';

            if (publicState.phase === 'REVEAL' && publicState.reveal) {
              if (isCorrectOpt) {
                style = 'border-emerald-400 bg-emerald-500/25 text-emerald-100';
              } else if (isMine) {
                style = 'border-rose-400 bg-rose-500/25 text-rose-100';
              } else {
                style = 'border-white/10 bg-[#0b081b]/60 text-slate-400 opacity-60';
              }
            } else if (isMine) {
              style = 'border-sky-300 bg-sky-500/25 text-white';
            }

            return (
              <button
                key={opt.id}
                type="button"
                disabled={
                  publicState.phase !== 'QUESTION' ||
                  Boolean(privateState?.hasSubmitted) ||
                  isActionPending
                }
                onClick={() => void onAction({ type: 'SUBMIT_ANSWER', optionId: opt.id })}
                className={`flex min-h-14 items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-extrabold transition active:scale-[0.99] disabled:cursor-not-allowed ${style}`}
              >
                <span className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 font-mono text-xs">
                    {idx + 1}
                  </span>
                  <span>{opt.label}</span>
                </span>
                {publicState.phase === 'REVEAL' && isCorrectOpt ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
                ) : null}
                {publicState.phase === 'REVEAL' && isMine && !isCorrectOpt ? (
                  <XCircle className="h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>

        {publicState.phase === 'QUESTION' && privateState?.hasSubmitted ? (
          <p role="status" className="text-xs font-bold text-emerald-300">
            Cevabın kilitlendi! Diğer oyuncular bekleniyor…
          </p>
        ) : null}
      </section>

      {/* REVEAL Özeti */}
      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-emerald-400/35 bg-[#120e2e]/95 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <FlagImage
                isoCode={publicState.reveal.flagIsoCode}
                countryName={publicState.reveal.countryName}
                width={44}
                height={33}
              />
              <div>
                <p className="text-sm font-black text-white">{publicState.reveal.countryName}</p>
                {publicState.reveal.capitalName ? (
                  <p className="text-xs font-semibold text-emerald-200">
                    Başkent: {publicState.reveal.capitalName}
                  </p>
                ) : null}
              </div>
            </div>
            <span className="rounded-lg bg-emerald-400/20 px-2.5 py-1 text-xs font-extrabold text-emerald-200">
              {publicState.reveal.correctLabel}
            </span>
          </div>

          <ul className="flex flex-col gap-1.5">
            {publicState.reveal.answers.map((row) => (
              <li
                key={row.playerId}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0b0820]/85 px-3 py-2 text-xs"
              >
                <PlayerBadge
                  playerId={row.playerId}
                  nickname={row.nickname}
                  isSelf={row.playerId === currentPlayerId}
                  size="xs"
                  className="min-w-0 flex-1"
                />
                <span
                  className={`shrink-0 font-mono font-extrabold ${
                    row.isCorrect ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {row.isCorrect ? `+${row.pointsEarned} p` : '0 p'}
                </span>
              </li>
            ))}
          </ul>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-400 font-extrabold text-slate-950 transition hover:bg-sky-300 disabled:opacity-50"
            >
              {publicState.roundIndex + 1 >= publicState.totalRounds
                ? 'Final Skorunu Gör'
                : 'Sonraki Soru'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </section>
      ) : null}

      {/* Canlı Skor Şeridi */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {publicState.players.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-white/10 bg-[#0e0b22]/90 px-3 py-2 text-xs"
          >
            <PlayerBadge
              playerId={p.id}
              nickname={p.nickname}
              isSelf={p.id === currentPlayerId}
              size="xs"
              trailing={<span className="font-mono font-black text-amber-300">{p.score}p</span>}
            />
          </div>
        ))}
      </section>
    </div>
  );
}
