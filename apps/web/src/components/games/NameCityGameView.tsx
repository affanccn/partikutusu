'use client';

import {
  EMPTY_NAME_CITY_ENTRIES,
  NAME_CITY_CATEGORIES,
  NAME_CITY_CATEGORY_LABELS,
  type NameCityEntries,
  type NameCityGamePrivateState,
  type NameCityGamePublicState,
} from '@parti/shared';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Flag, Hand, Send } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface NameCityGameViewProps {
  publicState: NameCityGamePublicState;
  privateState: NameCityGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function NameCityGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: NameCityGameViewProps) {
  const [entries, setEntries] = useState<NameCityEntries>({ ...EMPTY_NAME_CITY_ENTRIES });
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setEntries({ ...EMPTY_NAME_CITY_ENTRIES });
  }, [publicState.roundIndex]);

  const myEntriesKey = privateState?.hasSubmitted ? JSON.stringify(privateState.myEntries) : '';

  useEffect(() => {
    if (myEntriesKey) {
      setEntries(JSON.parse(myEntriesKey) as NameCityEntries);
    }
  }, [myEntriesKey]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="İsim Şehir Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const allFilled = NAME_CITY_CATEGORIES.every((cat) => entries[cat].trim().length > 0);
  const canSubmit = publicState.phase === 'FILLING' || publicState.phase === 'COUNTDOWN';

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    void onAction({ type: 'SUBMIT_ENTRIES', entries, callStop: false });
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-teal-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-400/20 font-display text-xl font-black text-amber-200">
            {publicState.letter}
          </span>
          <div className="flex flex-col">
            <span className="text-xs font-extrabold text-teal-300">
              Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
            </span>
            <span className="text-[11px] text-indigo-200/75">
              {publicState.phase === 'FILLING'
                ? 'Kategorileri Doldur'
                : publicState.phase === 'COUNTDOWN'
                  ? 'Son 10 Saniye!'
                  : publicState.phase === 'REVIEW'
                    ? 'Cevap İnceleme & İtiraz'
                    : 'Tur Puanları'}
            </span>
          </div>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {publicState.phase === 'COUNTDOWN' && publicState.stopCallerNickname ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs font-extrabold text-rose-200">
          <AlertTriangle className="h-4 w-4" />
          {publicState.stopCallerNickname} “Dur!” dedi! Cevaplarını hemen gönder!
        </div>
      ) : null}

      {canSubmit ? (
        <form
          onSubmit={handleSave}
          className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4"
        >
          {NAME_CITY_CATEGORIES.map((cat) => (
            <div key={cat} className="flex flex-col gap-1">
              <label className="text-xs font-bold text-teal-200">
                {NAME_CITY_CATEGORY_LABELS[cat]} ({publicState.letter} ile)
              </label>
              <input
                type="text"
                value={entries[cat]}
                maxLength={40}
                disabled={isActionPending}
                onChange={(e) =>
                  setEntries((prev) => ({
                    ...prev,
                    [cat]: e.target.value,
                  }))
                }
                placeholder={`${publicState.letter}...`}
                className="h-11 w-full rounded-xl border border-indigo-400/25 bg-[#09071a] px-3.5 text-base font-semibold text-white outline-none focus:border-teal-400"
              />
            </div>
          ))}

          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <button
              type="submit"
              disabled={isActionPending}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-teal-400/50 bg-teal-500/20 font-extrabold text-teal-100 transition hover:bg-teal-500/30 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {privateState?.hasSubmitted ? 'Cevapları Güncelle' : 'Gönder'}
            </button>

            {publicState.phase === 'FILLING' ? (
              <button
                type="button"
                disabled={isActionPending || !allFilled}
                onClick={() => void onAction({ type: 'SUBMIT_ENTRIES', entries, callStop: true })}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-40"
              >
                <Hand className="h-4 w-4" />
                Dur! (10 sn)
              </button>
            ) : null}
          </div>

          <p className="text-center text-xs text-indigo-200/75">
            {publicState.submittedCount}/{publicState.totalActiveCount} kişi gönderdi
          </p>
        </form>
      ) : null}

      {publicState.phase === 'REVIEW' ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <p className="text-xs font-semibold text-indigo-200/80">
            Şüpheli bulduğun cevaba dokunarak itiraz edebilirsin. Çoğunluk itiraz ederse o cevap 0
            puan alır. ({publicState.approvedCount}/{publicState.totalActiveCount} kişi onayladı)
          </p>

          <div className="flex flex-col gap-3">
            {publicState.reviewEntries.map((playerEntry) => {
              const isSelf = playerEntry.playerId === currentPlayerId;
              return (
                <div
                  key={playerEntry.playerId}
                  className="flex flex-col gap-2 rounded-xl border border-indigo-400/20 bg-[#05143B]/90 p-3"
                >
                  <span className="text-xs font-extrabold text-teal-300">
                    {playerEntry.nickname} {isSelf ? '(Sen)' : ''}
                  </span>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {NAME_CITY_CATEGORIES.map((cat) => {
                      const val = playerEntry.entries[cat];
                      const challengers = playerEntry.challengesByCategory[cat] ?? [];
                      const challengedByMe = challengers.includes(currentPlayerId);
                      return (
                        <button
                          key={cat}
                          type="button"
                          disabled={isSelf || !val.trim() || isActionPending}
                          onClick={() =>
                            void onAction({
                              type: 'TOGGLE_CHALLENGE',
                              targetPlayerId: playerEntry.playerId,
                              category: cat,
                            })
                          }
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                            challengedByMe
                              ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                              : 'border-white/10 bg-[#081E52] text-white hover:border-amber-400/40'
                          } disabled:cursor-default disabled:opacity-75`}
                        >
                          <div className="min-w-0">
                            <span className="block text-[10px] text-indigo-300/75">
                              {NAME_CITY_CATEGORY_LABELS[cat]}
                            </span>
                            <span className="block truncate font-bold">{val.trim() || '—'}</span>
                          </div>
                          {!isSelf && val.trim() ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold">
                              <Flag className="h-3 w-3 text-rose-300" />
                              {challengers.length}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isActionPending || privateState?.hasApprovedReview}
            onClick={() => void onAction({ type: 'APPROVE_REVIEW' })}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <CheckCircle2 className="h-5 w-5" />
            {privateState?.hasApprovedReview ? 'Onaylandı (Bekleniyor)' : 'Onayla ve Puanla'}
          </button>
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          {publicState.revealResults.map((res) => (
            <div
              key={res.playerId}
              className="flex flex-col gap-2 rounded-xl border border-indigo-400/20 bg-[#05143B]/90 p-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-white">{res.nickname}</span>
                <span className="rounded-md bg-teal-500/20 px-2.5 py-0.5 text-xs font-extrabold text-teal-200">
                  +{res.roundPoints} puan
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                {NAME_CITY_CATEGORIES.map((cat) => {
                  const d = res.details[cat];
                  return (
                    <div
                      key={cat}
                      className="rounded-lg border border-white/10 bg-[#081E52] px-2 py-1.5 text-[11px]"
                    >
                      <span className="block text-[10px] text-indigo-300/75">
                        {NAME_CITY_CATEGORY_LABELS[cat]}
                      </span>
                      <span className="block truncate font-bold text-white">{d.text || '—'}</span>
                      <span
                        className={`text-[10px] font-extrabold ${
                          d.points > 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {d.rejectedByChallenge
                          ? 'İtirazla red (0)'
                          : d.wrongLetter
                            ? 'Yanlış harf (0)'
                            : `+${d.points}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-400 font-extrabold text-slate-950 transition hover:bg-teal-300 disabled:opacity-50"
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
