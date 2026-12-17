'use client';

import type { OneClueGamePrivateState, OneClueGamePublicState } from '@parti/shared';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  EyeOff,
  Lightbulb,
  Send,
  SkipForward,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface OneClueGameViewProps {
  publicState: OneClueGamePublicState;
  privateState: OneClueGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function OneClueGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: OneClueGameViewProps) {
  const [clueInput, setClueInput] = useState('');
  const [guessInput, setGuessInput] = useState('');
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setClueInput('');
    setGuessInput('');
  }, [publicState.roundIndex]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Tek İpucu Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const isGuesser = Boolean(privateState?.isGuesser);
  const cleanedClue = clueInput.trim();
  const isSingleWordClue = cleanedClue.length >= 1 && !/\s/.test(cleanedClue);

  const handleSubmitClue = (event: FormEvent) => {
    event.preventDefault();
    if (!isSingleWordClue) return;
    void onAction({ type: 'SUBMIT_CLUE', clue: cleanedClue });
  };

  const handleSubmitGuess = (event: FormEvent) => {
    event.preventDefault();
    if (!guessInput.trim()) return;
    void onAction({ type: 'SUBMIT_GUESS', text: guessInput });
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            Tahminci: {publicState.guesserNickname}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {!isGuesser && privateState?.secretWord ? (
        <section className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-4 text-center">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
            Gizli Kelime
          </span>
          <p className="mt-0.5 font-display text-2xl font-black text-white">
            {privateState.secretWord}
          </p>
        </section>
      ) : null}

      {publicState.phase === 'WRITING_CLUES' ? (
        isGuesser ? (
          <section className="flex flex-col items-center gap-2 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-6 text-center">
            <EyeOff className="h-9 w-9 text-amber-300" />
            <h2 className="text-base font-extrabold text-white">Sen bu turun tahmincisisin!</h2>
            <p className="text-xs text-indigo-200/80">
              Diğer oyuncular tek kelimelik ipuçları hazırlıyor ({publicState.submittedClueCount}/
              {publicState.totalClueGivers}).
            </p>
          </section>
        ) : privateState?.hasSubmittedClue ? (
          <section className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-5 text-center">
            <CheckCircle2 className="h-8 w-8 text-emerald-400" />
            <p className="text-sm font-bold text-white">İpucun kaydedildi: {privateState.myClue}</p>
            <p className="text-xs text-indigo-200/75">
              {publicState.submittedClueCount}/{publicState.totalClueGivers} kişi ipucu yazdı
            </p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmitClue}
            className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4"
          >
            <label className="text-xs font-bold text-indigo-200">
              Benzersiz tek kelimelik bir ipucu yaz (aynı yazılanlar elenir!):
            </label>
            <input
              type="text"
              value={clueInput}
              maxLength={30}
              disabled={isActionPending}
              onChange={(e) => setClueInput(e.target.value)}
              placeholder="Tek kelime..."
              className="h-12 w-full rounded-xl border border-indigo-400/30 bg-[#09071a] px-4 text-base font-bold text-white outline-none focus:border-amber-400"
            />
            {cleanedClue.length > 0 && !isSingleWordClue ? (
              <span className="text-xs text-rose-300">İpucu tek bir kelime olmalıdır.</span>
            ) : null}
            <button
              type="submit"
              disabled={isActionPending || !isSingleWordClue}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              İpucunu Gönder
            </button>
          </form>
        )
      ) : null}

      {publicState.phase === 'GUESSING' ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-indigo-200">
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Lightbulb className="h-4 w-4" />
              Kalan İpuçları ({publicState.survivingClues.length})
            </span>
            {publicState.eliminatedClueCount > 0 ? (
              <span className="rounded bg-rose-500/20 px-2 py-0.5 text-rose-300">
                {publicState.eliminatedClueCount} aynı ipucu silindi
              </span>
            ) : null}
          </div>

          {publicState.survivingClues.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {publicState.survivingClues.map((c) => (
                <span
                  key={c.id}
                  className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-sm font-extrabold text-white"
                >
                  {c.clue}
                </span>
              ))}
            </div>
          ) : (
            <p className="rounded-xl bg-[#0b0820] p-3 text-center text-xs text-rose-300">
              {publicState.eliminatedClueCount > 0
                ? 'Tüm ipuçları çakıştığı için silindi!'
                : 'Hiç ipucu yazılmadı!'}
            </p>
          )}

          {isGuesser ? (
            <form onSubmit={handleSubmitGuess} className="mt-1 flex flex-col gap-2.5">
              <input
                type="text"
                value={guessInput}
                maxLength={40}
                disabled={isActionPending}
                onChange={(e) => setGuessInput(e.target.value)}
                placeholder="Gizli kelime nedir?"
                className="h-12 w-full rounded-xl border border-indigo-400/30 bg-[#09071a] px-4 text-base font-bold text-white outline-none focus:border-emerald-400"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="submit"
                  disabled={isActionPending || !guessInput.trim()}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                  Tahmin Et
                </button>
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => void onAction({ type: 'PASS_GUESS' })}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-indigo-400/30 bg-[#0b0820] font-bold text-indigo-200 transition hover:border-rose-400/50 disabled:opacity-45"
                >
                  <SkipForward className="h-4 w-4" />
                  Pas Geç
                </button>
              </div>
            </form>
          ) : (
            <p className="text-center text-xs text-indigo-200/75">
              {publicState.guesserNickname} tahminini yapıyor...
            </p>
          )}
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4">
          <div
            className={`rounded-xl border p-3 text-center ${
              publicState.reveal.isCorrect
                ? 'border-emerald-400/50 bg-emerald-500/15'
                : 'border-rose-400/40 bg-rose-500/15'
            }`}
          >
            <span className="text-xs font-bold text-indigo-100">Gizli Kelime</span>
            <p className="font-display text-2xl font-black text-white">
              {publicState.reveal.secretWord}
            </p>
            <p className="mt-1 text-xs font-semibold text-indigo-100/85">
              {publicState.reveal.guess
                ? `Tahmin: "${publicState.reveal.guess}"`
                : 'Tahmin yapılmadı / Pas geçildi'}
            </p>
          </div>

          <ul className="flex flex-col gap-1.5">
            {publicState.reveal.allClues.map((c) => (
              <li
                key={c.playerId}
                className="flex items-center justify-between rounded-xl bg-[#0b0820]/80 px-3 py-2 text-xs"
              >
                <span className="font-bold text-white">{c.nickname}</span>
                <div className="flex items-center gap-2">
                  <span className={c.eliminated ? 'text-rose-300 line-through' : 'text-amber-200'}>
                    {c.clue ?? 'İpucu yazmadı'}
                  </span>
                  {c.eliminated ? (
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                      Silindi
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>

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
