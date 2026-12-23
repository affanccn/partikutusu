'use client';

import type { EmojiGuessGamePrivateState, EmojiGuessGamePublicState } from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Lightbulb, Send, Sparkles } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface EmojiGuessGameViewProps {
  publicState: EmojiGuessGamePublicState;
  privateState: EmojiGuessGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function EmojiGuessGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: EmojiGuessGameViewProps) {
  const [guessInput, setGuessInput] = useState('');
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setGuessInput('');
  }, [publicState.roundIndex]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Emojice Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!guessInput.trim()) {
      return;
    }
    void onAction({ type: 'SUBMIT_GUESS', text: guessInput });
    setGuessInput('');
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-pink-500/20 px-2.5 py-1 text-xs font-bold text-pink-200">
            {publicState.category}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      <section className="flex flex-col items-center gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-6 text-center shadow-xl">
        <div className="text-4xl tracking-widest sm:text-5xl">{publicState.emojis}</div>

        <div className="rounded-xl border border-white/10 bg-[#09071a] px-4 py-2.5 font-mono text-sm font-bold tracking-wider text-amber-200 sm:text-base">
          {publicState.pattern}
        </div>

        {publicState.hintRevealed ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
            <Lightbulb className="h-3.5 w-3.5" />
            İlk harfler açıldı!
          </span>
        ) : publicState.phase === 'GUESSING' ? (
          <span className="text-[11px] text-indigo-200/70">
            15. saniyede ilk harfler ipucu olarak açılır
          </span>
        ) : null}
      </section>

      {publicState.phase === 'GUESSING' ? (
        privateState?.hasSolved ? (
          <section className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-center">
            <CheckCircle2 className="h-9 w-9 text-emerald-400" />
            <h2 className="text-base font-extrabold text-white">
              Bildin! {privateState.myRank}. sıra (+{privateState.myPointsThisRound} puan)
            </h2>
            <p className="text-xs text-indigo-200/75">
              {publicState.solvedCount}/{publicState.totalActiveCount} kişi bildi
            </p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4"
          >
            <input
              type="text"
              value={guessInput}
              maxLength={60}
              disabled={isActionPending}
              onChange={(e) => setGuessInput(e.target.value)}
              placeholder={`${publicState.category} adını yaz...`}
              className="h-12 w-full rounded-xl border border-indigo-400/30 bg-[#09071a] px-4 text-base font-bold text-white outline-none focus:border-amber-400"
            />
            {privateState && privateState.wrongAttempts > 0 ? (
              <span className="text-xs font-semibold text-amber-300">
                Yanlış tahmin ({privateState.wrongAttempts} deneme). Tekrar dene!
              </span>
            ) : null}
            <button
              type="submit"
              disabled={isActionPending || !guessInput.trim()}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-pink-500 font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              Tahmin Et
            </button>
          </form>
        )
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-center">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-200">
              <Sparkles className="h-3.5 w-3.5" />
              Cevap
            </span>
            <p className="mt-0.5 text-xl font-black text-white">{publicState.reveal.answer}</p>
          </div>

          {publicState.reveal.solvers.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {publicState.reveal.solvers.map((s) => (
                <li
                  key={s.playerId}
                  className="flex items-center justify-between rounded-xl bg-[#05143B]/80 px-3 py-2 text-xs"
                >
                  <span className="font-bold text-white">
                    {s.rank}. {s.nickname}
                  </span>
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-extrabold text-emerald-300">
                    +{s.pointsAwarded}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-center text-xs text-indigo-200/70">Bu tur kimse bilemedi.</p>
          )}

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {publicState.roundIndex + 1 >= publicState.totalRounds
                ? 'Final Skorları Gör'
                : 'Sonraki Tur'}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
