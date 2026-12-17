'use client';

import type { DelayGamePrivateState, DelayGamePublicState } from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Send, XCircle } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface DelayGameViewProps {
  publicState: DelayGamePublicState;
  privateState: DelayGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function DelayGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: DelayGameViewProps) {
  const [answerInput, setAnswerInput] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setAnswerInput('');
    inputRef.current?.focus();
  }, [privateState?.currentQuestionIndex]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Rötar Bitti!"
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
    const cleaned = answerInput.trim();
    if (!cleaned) {
      return;
    }
    void onAction({ type: 'SUBMIT_ANSWER', text: cleaned });
    setAnswerInput('');
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-violet-500/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-violet-500/20 px-2.5 py-1 text-xs font-bold text-violet-200">
            Doğru: {privateState?.correctCount ?? 0}
          </span>
          <span className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-300">
            Yanlış: {privateState?.wrongCount ?? 0}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {privateState?.lastFeedback ? (
        <div
          className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold ${
            privateState.lastFeedback === 'correct'
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
          }`}
        >
          {privateState.lastFeedback === 'correct' ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              Önceki soruyu doğru bildin (+1)!
            </>
          ) : (
            <>
              <XCircle className="h-4 w-4" />
              Önceki sorunun cevabı yanlıştı!
            </>
          )}
        </div>
      ) : null}

      <section className="flex flex-col gap-2 rounded-2xl border border-indigo-400/25 bg-[#130f32]/95 p-5 shadow-xl">
        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
          {!privateState?.finishedAll && privateState?.currentQuestionText === null
            ? 'Son Cevap'
            : `Ekrandaki Soru #${(privateState?.currentQuestionIndex ?? 0) + 1}`}
        </span>
        <p className="text-xl font-extrabold leading-snug text-white">
          {privateState?.currentQuestionText ??
            (privateState?.finishedAll
              ? 'Tüm sorular tamamlandı!'
              : 'Yeni soru kalmadı — son gördüğün sorunun cevabını yaz!')}
        </p>
        <p className="text-xs font-semibold text-indigo-200/80">
          {privateState?.isFirstQuestion
            ? 'İlk soruyu aklında tut ve cevap yazmadan geç!'
            : 'Dikkat: Ekrandaki soruyu değil, BİR ÖNCEKİ sorunun cevabını yaz!'}
        </p>
      </section>

      {privateState?.finishedAll ? (
        <section className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-5 text-center text-sm font-bold text-emerald-200">
          Tüm soruları bitirdin! Süre dolunca sonuçlar açılacak.
        </section>
      ) : privateState?.isFirstQuestion ? (
        <button
          type="button"
          disabled={isActionPending}
          onClick={() => void onAction({ type: 'ADVANCE_FIRST' })}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-base font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
        >
          Aklımda! Sonraki Soruya Geç
          <ArrowRight className="h-5 w-5" />
        </button>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4"
        >
          <input
            ref={inputRef}
            type="text"
            value={answerInput}
            maxLength={60}
            disabled={isActionPending}
            onChange={(e) => setAnswerInput(e.target.value)}
            placeholder="Bir ÖNCEKİ sorunun cevabını yaz..."
            className="h-12 w-full rounded-xl border border-indigo-400/30 bg-[#09071a] px-4 text-base font-bold text-white outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={isActionPending || !answerInput.trim()}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 font-extrabold text-white transition hover:brightness-110 disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
            Gönder
          </button>
        </form>
      )}

      <section className="flex flex-wrap gap-2">
        {publicState.players.map((p) => (
          <div
            key={p.id}
            className="flex items-center gap-2 rounded-xl border border-indigo-400/15 bg-[#0b0820]/80 px-3 py-1.5 text-xs"
          >
            <span className="font-bold text-white">{p.nickname}</span>
            <span className="font-mono font-extrabold text-amber-300">{p.score}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
