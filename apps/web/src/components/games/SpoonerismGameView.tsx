'use client';

import type { SpoonerismGamePrivateState, SpoonerismGamePublicState } from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Lightbulb, Send, Sparkles } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface SpoonerismGameViewProps {
  publicState: SpoonerismGamePublicState;
  privateState: SpoonerismGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function SpoonerismGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: SpoonerismGameViewProps) {
  const [guessInput, setGuessInput] = useState('');
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setGuessInput('');
  }, [publicState.roundIndex]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Doğrusu Neydi Bitti!"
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
    if (guessInput.trim().length < 2) {
      return;
    }
    void onAction({ type: 'SUBMIT_GUESS', text: guessInput });
    setGuessInput('');
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-rose-500/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-xs font-bold text-rose-300">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            {publicState.difficulty === 'easy'
              ? 'Kolay'
              : publicState.difficulty === 'hard'
                ? 'Zor'
                : 'Orta'}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      <section className="flex flex-col items-center gap-2.5 rounded-2xl border border-indigo-400/25 bg-[#130f32]/95 p-6 text-center shadow-xl">
        <span className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
          Harfleri ve Heceleri Karışmış İfade
        </span>
        <p className="font-display text-2xl font-black text-white sm:text-3xl">
          {publicState.scrambled}
        </p>

        {publicState.hintRevealed && publicState.hintPattern ? (
          <div className="mt-1 flex flex-col items-center gap-1">
            <div className="rounded-xl border border-amber-400/35 bg-[#09071a] px-4 py-2 font-mono text-sm font-bold tracking-wider text-amber-200">
              {publicState.hintPattern}
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
              <Lightbulb className="h-3.5 w-3.5" />
              İlk harf ipucu açıldı!
            </span>
          </div>
        ) : publicState.phase === 'SOLVING' ? (
          <span className="text-[11px] text-indigo-200/70">
            Sürenin yarısında ilk harfler ipucu olarak açılır
          </span>
        ) : null}

        {publicState.phase === 'SOLVING' ? (
          <p className="text-xs text-indigo-200/75">
            {publicState.solvedCount}/{publicState.totalActiveCount} kişi çözdü
          </p>
        ) : null}
      </section>

      {publicState.phase === 'SOLVING' ? (
        privateState?.hasSolved ? (
          <section className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-center">
            <CheckCircle2 className="h-9 w-9 text-emerald-400" />
            <h2 className="text-base font-extrabold text-white">
              Tebrikler! {privateState.myRank}. olarak bildin (+{privateState.myPointsThisRound}{' '}
              puan)
            </h2>
            <p className="text-xs text-indigo-200/75">Diğer oyuncuların çözmesi bekleniyor...</p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4"
          >
            <input
              type="text"
              value={guessInput}
              maxLength={60}
              disabled={isActionPending}
              onChange={(e) => setGuessInput(e.target.value)}
              placeholder="Doğru ifadeyi yaz..."
              className="h-12 w-full rounded-xl border border-indigo-400/30 bg-[#09071a] px-4 text-base font-bold text-white outline-none focus:border-rose-400"
            />
            {privateState && privateState.wrongAttempts > 0 ? (
              <span className="text-xs font-semibold text-amber-300">
                Henüz tutmadı ({privateState.wrongAttempts} deneme). Tekrar dene!
              </span>
            ) : null}
            <button
              type="submit"
              disabled={isActionPending || guessInput.trim().length < 2}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 font-extrabold text-white transition hover:brightness-110 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              Tahmini Gönder
            </button>
          </form>
        )
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4">
          <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-center">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-200">
              <Sparkles className="h-3.5 w-3.5" />
              Doğru İfade
            </span>
            <p className="mt-0.5 text-xl font-black text-white">{publicState.reveal.answer}</p>
          </div>

          {publicState.reveal.solvers.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {publicState.reveal.solvers.map((s) => (
                <li
                  key={s.playerId}
                  className="flex items-center justify-between rounded-xl bg-[#0b0820]/80 px-3 py-2 text-xs"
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
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose-500 font-extrabold text-white transition hover:bg-rose-400 disabled:opacity-50"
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
