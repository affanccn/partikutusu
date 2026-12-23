'use client';

import {
  WHO_SAID_MAX_ANSWER,
  WHO_SAID_MIN_ANSWER,
  type WhoSaidGamePrivateState,
  type WhoSaidGamePublicState,
} from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Send } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface WhoSaidGameViewProps {
  publicState: WhoSaidGamePublicState;
  privateState: WhoSaidGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function WhoSaidGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: WhoSaidGameViewProps) {
  const [answerInput, setAnswerInput] = useState('');
  const [draftMatches, setDraftMatches] = useState<Record<string, string>>({});
  const [activeAuthorId, setActiveAuthorId] = useState<string | null>(null);
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setAnswerInput('');
    setDraftMatches({});
    setActiveAuthorId(null);
  }, [publicState.roundIndex]);

  const myMatchesKey = privateState?.myMatches ? JSON.stringify(privateState.myMatches) : '';

  useEffect(() => {
    if (myMatchesKey) {
      setDraftMatches(JSON.parse(myMatchesKey) as Record<string, string>);
    }
  }, [myMatchesKey]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Kim Dedi? Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const cleanedLength = answerInput.trim().replace(/\s+/g, ' ').length;
  const answersToMatch = publicState.answers.filter((a) => a.id !== privateState?.ownAnswerId);
  const selectableAuthors = privateState?.ownAnswerId
    ? publicState.candidateAuthors.filter((c) => c.id !== currentPlayerId)
    : publicState.candidateAuthors;
  const allMatched =
    answersToMatch.length > 0 && answersToMatch.every((a) => Boolean(draftMatches[a.id]));

  const handleSubmitAnswer = (event: FormEvent) => {
    event.preventDefault();
    if (cleanedLength < WHO_SAID_MIN_ANSWER || cleanedLength > WHO_SAID_MAX_ANSWER) {
      return;
    }
    void onAction({ type: 'SUBMIT_ANSWER', text: answerInput });
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-pink-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-pink-500/20 px-2.5 py-1 text-xs font-bold text-pink-300">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            {publicState.phase === 'WRITING'
              ? 'Cevap Yaz'
              : publicState.phase === 'MATCHING'
                ? 'Eşleştir'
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
        <p className="text-lg font-extrabold leading-snug text-white">{publicState.prompt}</p>
      </section>

      {publicState.phase === 'WRITING' ? (
        privateState?.hasSubmittedAnswer ? (
          <section className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-6 text-center">
            <CheckCircle2 className="h-9 w-9 text-emerald-400" />
            <h2 className="text-base font-extrabold text-white">Cevabın kaydedildi!</h2>
            <p className="text-xs text-indigo-200/80">
              {publicState.submittedCount}/{publicState.totalActiveCount} kişi yazdı
            </p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmitAnswer}
            className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4"
          >
            <input
              type="text"
              value={answerInput}
              maxLength={WHO_SAID_MAX_ANSWER}
              disabled={isActionPending}
              onChange={(e) => setAnswerInput(e.target.value)}
              placeholder="Aklına ilk geleni yaz..."
              className="h-12 w-full rounded-xl border border-indigo-400/30 bg-[#09071a] px-4 text-base text-white outline-none focus:border-pink-400"
            />
            <button
              type="submit"
              disabled={
                isActionPending ||
                cleanedLength < WHO_SAID_MIN_ANSWER ||
                cleanedLength > WHO_SAID_MAX_ANSWER
              }
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-amber-500 font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              Cevabı Gönder
            </button>
          </form>
        )
      ) : null}

      {publicState.phase === 'MATCHING' ? (
        <section className="flex flex-col gap-3">
          <p className="text-center text-xs font-semibold text-indigo-200/80">
            Her cevabı yazan arkadaşınla eşleştir ({publicState.matchedCount}/
            {publicState.totalActiveCount} kişi tamamladı)
          </p>

          <div className="flex flex-col gap-2 rounded-2xl border border-indigo-400/20 bg-[#081E52]/85 p-3">
            <span className="text-xs font-bold text-indigo-200">
              Dokun-seç-yerleştir: Bir yazarı seç, ardından cevaba ata
            </span>
            <div className="flex flex-wrap gap-2">
              {selectableAuthors.map((author) => {
                const isActiveAuthor = activeAuthorId === author.id;
                return (
                  <button
                    key={author.id}
                    type="button"
                    aria-pressed={isActiveAuthor}
                    disabled={isActionPending}
                    onClick={() =>
                      setActiveAuthorId((prev) => (prev === author.id ? null : author.id))
                    }
                    className={`min-h-[44px] min-w-[44px] rounded-xl border px-3.5 text-xs font-extrabold transition ${
                      isActiveAuthor
                        ? 'border-pink-400 bg-pink-500 text-white shadow-sm'
                        : 'border-indigo-400/25 bg-[#05143B] text-indigo-100 hover:border-pink-400/50'
                    }`}
                  >
                    {author.nickname}
                  </button>
                );
              })}
            </div>
          </div>

          {answersToMatch.map((ans) => {
            const assignedAuthor = selectableAuthors.find((a) => a.id === draftMatches[ans.id]);
            const activeAuthor = selectableAuthors.find((a) => a.id === activeAuthorId);
            return (
              <div
                key={ans.id}
                className="flex flex-col gap-2.5 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-extrabold text-white">“{ans.text}”</p>
                  {activeAuthor ? (
                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={() => {
                        setDraftMatches((prev) => ({
                          ...prev,
                          [ans.id]: activeAuthor.id,
                        }));
                      }}
                      className="min-h-[44px] rounded-xl border border-pink-400/60 bg-pink-500/20 px-3 text-xs font-extrabold text-pink-100 transition hover:bg-pink-500/35"
                    >
                      {activeAuthor.nickname} olarak ata
                    </button>
                  ) : assignedAuthor ? (
                    <span className="rounded-lg border border-pink-400/30 bg-pink-500/15 px-2.5 py-1 text-xs font-bold text-pink-200">
                      Seçilen: {assignedAuthor.nickname}
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {selectableAuthors.map((author) => {
                    const isPicked = draftMatches[ans.id] === author.id;
                    return (
                      <button
                        key={author.id}
                        type="button"
                        aria-pressed={isPicked}
                        disabled={isActionPending}
                        onClick={() =>
                          setDraftMatches((prev) => ({
                            ...prev,
                            [ans.id]: author.id,
                          }))
                        }
                        className={`min-h-[44px] min-w-[44px] rounded-xl border px-3 text-xs font-bold transition ${
                          isPicked
                            ? 'border-pink-400 bg-pink-500/25 text-white'
                            : 'border-indigo-400/20 bg-[#05143B] text-indigo-100 hover:border-pink-400/50'
                        }`}
                      >
                        {author.nickname}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <button
            type="button"
            disabled={isActionPending || !allMatched}
            onClick={() => void onAction({ type: 'SUBMIT_MATCHES', matches: draftMatches })}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-violet-500 py-3 text-base font-extrabold text-white transition hover:brightness-110 disabled:opacity-45"
          >
            <CheckCircle2 className="h-5 w-5" />
            {privateState?.hasSubmittedMatches
              ? 'Eşleştirmeleri Güncelle'
              : 'Eşleştirmeleri Gönder'}
          </button>
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          {publicState.statusMessage ? (
            <p className="text-center text-sm font-bold text-pink-300">
              {publicState.statusMessage}
            </p>
          ) : null}

          <div className="flex flex-col gap-2.5">
            {publicState.reveal.answers.map((ans) => (
              <div
                key={ans.id}
                className="flex flex-col gap-1.5 rounded-xl border border-indigo-400/20 bg-[#05143B]/90 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-white">“{ans.text}”</p>
                  <span className="shrink-0 rounded-md bg-pink-500/20 px-2 py-0.5 text-xs font-extrabold text-pink-200">
                    {ans.authorNickname}
                  </span>
                </div>
                {ans.guessedBy.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {ans.guessedBy.map((g) => (
                      <span
                        key={g.matcherId}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          g.isCorrect
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {g.matcherNickname} → {g.guessedAuthorNickname}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-pink-500 font-extrabold text-white transition hover:bg-pink-400 disabled:opacity-50"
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
