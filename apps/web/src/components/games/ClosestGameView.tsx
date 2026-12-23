'use client';

import type { ClosestGamePrivateState, ClosestGamePublicState } from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Send, Target } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface ClosestGameViewProps {
  publicState: ClosestGamePublicState;
  privateState: ClosestGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function ClosestGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: ClosestGameViewProps) {
  const [guessInput, setGuessInput] = useState('');
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setGuessInput('');
  }, [publicState.roundIndex]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Kıl Payı Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const parsedGuess = Number(guessInput.replace(',', '.').trim());
  const isValidNumber = guessInput.trim().length > 0 && Number.isFinite(parsedGuess);

  const handleSubmitGuess = (event: FormEvent) => {
    event.preventDefault();
    if (!isValidNumber) {
      return;
    }
    void onAction({ type: 'SUBMIT_GUESS', value: parsedGuess });
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            {publicState.phase === 'GUESSING'
              ? 'Tahmin Et'
              : publicState.phase === 'VOTING'
                ? 'En Yakını Seç'
                : 'Sonuçlar'}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-5 shadow-xl">
        <p className="text-lg font-extrabold leading-snug text-white">{publicState.question}</p>
        <p className="mt-1 text-xs font-semibold text-amber-300/85">Birim: {publicState.unit}</p>
      </section>

      {publicState.phase === 'GUESSING' ? (
        privateState?.hasSubmittedGuess ? (
          <section className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-6 text-center">
            <CheckCircle2 className="h-9 w-9 text-emerald-400" />
            <h2 className="text-base font-extrabold text-white">
              Tahminin gönderildi: {privateState.myGuess} {publicState.unit}
            </h2>
            <p className="text-xs text-indigo-200/80">
              {publicState.submittedCount}/{publicState.totalActiveCount} kişi tahmin yaptı
            </p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmitGuess}
            className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4"
          >
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="any"
                inputMode="decimal"
                value={guessInput}
                disabled={isActionPending}
                onChange={(e) => setGuessInput(e.target.value)}
                placeholder="Sayı gir..."
                className="h-12 min-w-0 flex-1 rounded-xl border border-indigo-400/30 bg-[#09071a] px-4 font-mono text-lg font-bold text-white outline-none focus:border-amber-400"
              />
              <span className="rounded-xl border border-indigo-400/20 bg-[#05143B] px-3 py-3 text-xs font-bold text-amber-200">
                {publicState.unit}
              </span>
            </div>
            <button
              type="submit"
              disabled={isActionPending || !isValidNumber}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              Tahmini Gönder
            </button>
          </form>
        )
      ) : null}

      {publicState.phase === 'VOTING' ? (
        <section className="flex flex-col gap-2.5">
          <p className="text-center text-xs font-semibold text-indigo-200/80">
            Sayı doğrusunda gerçeğe en yakın bulduğun cevaba oy ver (kendi cevabın da olabilir) •{' '}
            {publicState.votedCount}/{publicState.totalActiveCount} oy
          </p>

          {publicState.slots.map((slot) => {
            const isSelected = privateState?.myVotedSlotId === slot.id;
            const isOwn = privateState?.ownSlotId === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                disabled={isActionPending}
                onClick={() => void onAction({ type: 'VOTE_SLOT', slotId: slot.id })}
                className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition active:scale-[0.99] disabled:opacity-60 ${
                  isSelected
                    ? 'border-amber-400 bg-amber-500/20 text-white'
                    : 'border-indigo-400/20 bg-[#081E52]/90 text-slate-100 hover:border-amber-400/50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-lg font-black text-white">{slot.value}</span>
                  <span className="text-xs text-indigo-200/75">{publicState.unit}</span>
                  {isOwn ? (
                    <span className="rounded-md bg-violet-500/25 px-2 py-0.5 text-[10px] font-bold text-violet-200">
                      Senin tahminin
                    </span>
                  ) : null}
                </div>
                {isSelected ? <Target className="h-5 w-5 shrink-0 text-amber-300" /> : null}
              </button>
            );
          })}
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-center">
            <span className="text-xs font-bold text-emerald-200">Gerçek Cevap</span>
            <p className="font-mono text-3xl font-black text-white">
              {publicState.reveal.correctAnswer} {publicState.reveal.unit}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            {publicState.reveal.slots.map((slot) => (
              <div
                key={slot.id}
                className={`flex flex-col gap-1 rounded-xl border p-3 ${
                  slot.isClosest
                    ? 'border-amber-400/70 bg-amber-500/15'
                    : 'border-indigo-400/15 bg-[#05143B]/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-base font-black text-white">
                    {slot.value} {publicState.reveal!.unit}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {slot.isClosest ? (
                      <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[11px] font-extrabold text-slate-950">
                        En Yakın (+3)
                      </span>
                    ) : null}
                    <span className="text-[11px] text-indigo-200/75">fark: {slot.diff}</span>
                  </div>
                </div>
                <p className="text-xs text-indigo-100/85">
                  Yazan: <strong>{slot.ownerNicknames.join(', ')}</strong>
                </p>
                {slot.voterNicknames.length > 0 ? (
                  <p className="text-[11px] text-emerald-300/90">
                    Oy verenler{slot.isClosest ? ' (+2)' : ''}: {slot.voterNicknames.join(', ')}
                  </p>
                ) : null}
              </div>
            ))}
          </div>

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
