'use client';

import {
  DIAL_MAX_VALUE,
  DIAL_MIN_VALUE,
  type DialGamePrivateState,
  type DialGamePublicState,
} from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Compass, Lock, Send } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatClock, formatScore, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface DialGameViewProps {
  publicState: DialGamePublicState;
  privateState: DialGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function DialGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: DialGameViewProps) {
  const [clueInput, setClueInput] = useState('');
  const [sliderValue, setSliderValue] = useState(50);
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setClueInput('');
    setSliderValue(50);
  }, [publicState.roundIndex]);

  useEffect(() => {
    if (privateState?.myGuess !== null && privateState?.myGuess !== undefined) {
      setSliderValue(privateState.myGuess);
    }
  }, [privateState?.myGuess]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Ayar Tamamlandı!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const isNarrator = Boolean(privateState?.isNarrator);
  const cleanedClue = clueInput.trim();
  const isSingleWord = cleanedClue.length >= 1 && !/\s/.test(cleanedClue);

  const handleSubmitClue = (event: FormEvent) => {
    event.preventDefault();
    if (!isSingleWord) {
      return;
    }
    void onAction({ type: 'SUBMIT_CLUE', clue: cleanedClue });
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-sky-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-bold text-sky-300">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            Anlatıcı: {publicState.narratorNickname}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* Zıt Kavram Çubuğu */}
      <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-5 shadow-xl">
        <div className="flex items-center justify-between gap-3 text-sm font-extrabold">
          <span className="rounded-xl border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-sky-200">
            0 • {publicState.leftLabel}
          </span>
          <span className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-rose-200">
            {publicState.rightLabel} • 100
          </span>
        </div>

        {publicState.clue ? (
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-center">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
              Anlatıcının İpucu
            </span>
            <p className="mt-0.5 text-2xl font-black text-white">{publicState.clue}</p>
          </div>
        ) : null}

        {/* Anlatıcı için gizli hedef göstergesi */}
        {isNarrator && privateState && privateState.targetValue !== null ? (
          <div className="flex flex-col gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-200">
              <span className="inline-flex items-center gap-1">
                <Compass className="h-4 w-4" />
                Gizli Hedefin
              </span>
              <span className="font-mono text-base font-black text-white">
                {privateState.targetValue}
              </span>
            </div>
            <div className="relative h-3 w-full rounded-full bg-gradient-to-r from-sky-500 via-amber-400 to-rose-500">
              <div
                className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-emerald-400 shadow"
                style={{ left: `${privateState.targetValue}%` }}
              />
            </div>
          </div>
        ) : null}
      </section>

      {publicState.phase === 'CLUE' ? (
        isNarrator ? (
          <form
            onSubmit={handleSubmitClue}
            className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4"
          >
            <label className="text-xs font-bold text-indigo-200">
              Hedefe göre tek kelimelik bir ipucu yaz (boşluksuz):
            </label>
            <input
              type="text"
              value={clueInput}
              maxLength={30}
              disabled={isActionPending}
              onChange={(e) => setClueInput(e.target.value)}
              placeholder="Örn: Kahve"
              className="h-12 w-full rounded-xl border border-indigo-400/30 bg-[#09071a] px-4 text-base font-bold text-white outline-none focus:border-sky-400"
            />
            {cleanedClue.length > 0 && !isSingleWord ? (
              <span className="text-xs text-rose-300">İpucu tek bir kelime olmalıdır.</span>
            ) : null}
            <button
              type="submit"
              disabled={isActionPending || !isSingleWord}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-500 font-extrabold text-slate-950 transition hover:bg-sky-400 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              İpucunu Gönder
            </button>
          </form>
        ) : (
          <section className="rounded-2xl border border-indigo-400/20 bg-[#081E52]/90 p-6 text-center">
            <p className="text-sm font-bold text-white">
              {publicState.narratorNickname} hedefi inceleyip ipucu yazıyor...
            </p>
          </section>
        )
      ) : null}

      {publicState.phase === 'GUESSING' ? (
        isNarrator ? (
          <section className="rounded-2xl border border-indigo-400/20 bg-[#081E52]/90 p-6 text-center">
            <p className="text-sm font-bold text-white">Diğer oyuncular kadranı ayarlıyor...</p>
            <p className="mt-1 text-xs text-indigo-200/75">
              {publicState.lockedCount}/{publicState.totalGuessers} kişi kilitledi
            </p>
          </section>
        ) : (
          <section className="flex flex-col gap-4 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-200">Tahminin</span>
              <span className="rounded-lg bg-sky-500/20 px-3 py-1 font-mono text-lg font-black text-sky-200">
                {sliderValue}
              </span>
            </div>
            <input
              type="range"
              min={DIAL_MIN_VALUE}
              max={DIAL_MAX_VALUE}
              value={sliderValue}
              disabled={isActionPending}
              onChange={(e) => setSliderValue(Number(e.target.value))}
              className="h-11 w-full cursor-pointer accent-sky-400"
            />
            <div className="flex justify-between text-[11px] font-semibold text-indigo-200/70">
              <span>0 ({publicState.leftLabel})</span>
              <span>50</span>
              <span>100 ({publicState.rightLabel})</span>
            </div>

            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'LOCK_GUESS', value: sliderValue })}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-indigo-500 py-3 text-base font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {privateState?.hasLockedGuess ? 'Tahmini Güncelle' : 'Tahmini Kilitle'}
            </button>

            {privateState?.hasLockedGuess ? (
              <p className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Kilitlendi ({publicState.lockedCount}/{publicState.totalGuessers})
              </p>
            ) : null}
          </section>
        )
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-center">
            <span className="text-xs font-bold text-emerald-200">Doğru Hedef</span>
            <p className="font-mono text-3xl font-black text-white">
              {publicState.reveal.targetValue}
            </p>
            <p className="mt-1 text-xs text-emerald-100/80">
              Anlatıcı ({publicState.narratorNickname}): +
              {formatScore(publicState.reveal.narratorPoints)} puan
            </p>
          </div>

          <div className="relative my-1 h-4 w-full rounded-full bg-gradient-to-r from-sky-500 via-amber-400 to-rose-500">
            <div
              title={`Hedef: ${publicState.reveal.targetValue}`}
              className="absolute top-1/2 h-6 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow"
              style={{ left: `${publicState.reveal.targetValue}%` }}
            />
            {publicState.reveal.guesses.map((g) =>
              g.value !== null ? (
                <div
                  key={g.playerId}
                  title={`${g.nickname}: ${g.value}`}
                  className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-950 bg-amber-300"
                  style={{ left: `${g.value}%` }}
                />
              ) : null,
            )}
          </div>

          <ul className="flex flex-col gap-2">
            {publicState.reveal.guesses.map((g) => (
              <li
                key={g.playerId}
                className="flex items-center justify-between rounded-xl bg-[#05143B]/80 px-3 py-2 text-xs"
              >
                <span className="font-bold text-white">{g.nickname}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-indigo-200">
                    {g.value !== null ? `${g.value} (fark: ${g.diff})` : 'Tahmin yok'}
                  </span>
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-extrabold text-emerald-300">
                    +{g.pointsAwarded}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-500 font-extrabold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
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
