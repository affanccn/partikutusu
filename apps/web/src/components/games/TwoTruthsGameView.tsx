'use client';

import {
  TWO_TRUTHS_MAX_TEXT,
  TWO_TRUTHS_MIN_TEXT,
  type TwoTruthsGamePrivateState,
  type TwoTruthsGamePublicState,
} from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Send, ShieldAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface TwoTruthsGameViewProps {
  publicState: TwoTruthsGamePublicState;
  privateState: TwoTruthsGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function TwoTruthsGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: TwoTruthsGameViewProps) {
  const [statements, setStatements] = useState<[string, string, string]>(['', '', '']);
  const [lieIndex, setLieIndex] = useState<0 | 1 | 2>(0);
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Bir Yalan Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const validStatements = statements.every((s) => {
    const len = s.trim().replace(/\s+/g, ' ').length;
    return len >= TWO_TRUTHS_MIN_TEXT && len <= TWO_TRUTHS_MAX_TEXT;
  });

  const handleSubmitTrio = (event: FormEvent) => {
    event.preventDefault();
    if (!validStatements) {
      return;
    }
    void onAction({
      type: 'SUBMIT_TRIO',
      statements,
      lieIndex,
    });
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-fuchsia-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          {publicState.phase === 'WRITING' ? (
            <span className="rounded-lg bg-fuchsia-500/20 px-2.5 py-1 text-xs font-bold text-fuchsia-300">
              2 Doğru 1 Yalan Yaz
            </span>
          ) : (
            <span className="rounded-lg bg-fuchsia-500/20 px-2.5 py-1 text-xs font-bold text-fuchsia-300">
              Sıra {publicState.turnIndex + 1}/{Math.max(1, publicState.totalTurns)}
            </span>
          )}
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {publicState.phase === 'WRITING' ? (
        privateState?.hasSubmittedTrio ? (
          <section className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-6 text-center">
            <CheckCircle2 className="h-9 w-9 text-emerald-400" />
            <h2 className="text-base font-extrabold text-white">İfadelerin gönderildi!</h2>
            <p className="text-xs text-indigo-200/80">
              {publicState.submittedCount}/{publicState.totalActiveCount} kişi hazırladı
            </p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmitTrio}
            className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4"
          >
            <p className="text-xs font-semibold text-indigo-200/85">
              Kendin hakkında 3 ifade yaz ve hangisinin YALAN olduğunu işaretle:
            </p>
            {([0, 1, 2] as const).map((idx) => {
              const isLie = lieIndex === idx;
              return (
                <div
                  key={idx}
                  className={`flex flex-col gap-2 rounded-xl border p-3 ${
                    isLie
                      ? 'border-rose-400/60 bg-rose-500/10'
                      : 'border-indigo-400/20 bg-[#05143B]/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-200">İfade {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => setLieIndex(idx)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                        isLie
                          ? 'bg-rose-500 text-white'
                          : 'border border-indigo-400/30 bg-white/5 text-indigo-200 hover:border-rose-400/50'
                      }`}
                    >
                      {isLie ? 'Bu YALAN' : 'Yalan Olarak Seç'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={statements[idx]}
                    maxLength={TWO_TRUTHS_MAX_TEXT}
                    disabled={isActionPending}
                    onChange={(e) => {
                      const next: [string, string, string] = [...statements] as [
                        string,
                        string,
                        string,
                      ];
                      next[idx] = e.target.value;
                      setStatements(next);
                    }}
                    placeholder={isLie ? 'İnandırıcı bir yalan yaz...' : 'Gerçek bir bilgi yaz...'}
                    className="h-11 w-full rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 text-base text-white outline-none focus:border-fuchsia-400"
                  />
                </div>
              );
            })}

            <button
              type="submit"
              disabled={isActionPending || !validStatements}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 font-extrabold text-white transition hover:brightness-110 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              Gönder
            </button>
          </form>
        )
      ) : null}

      {publicState.phase === 'VOTING' ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-5">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-fuchsia-300">
              {publicState.currentAuthorNickname} hakkında
            </span>
            <h2 className="mt-1 text-lg font-extrabold text-white">Hangisi YALAN?</h2>
            <p className="mt-1 text-xs text-indigo-200/75">
              {publicState.votedCount}/{publicState.totalVoters} kişi oy verdi
            </p>
          </div>

          {privateState?.isCurrentAuthor ? (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-center text-sm font-semibold text-amber-100">
              Diğer oyuncular senin yalanını bulmaya çalışıyor!
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {publicState.statements.map((st) => {
                const isSelected = privateState?.myVotedStatementId === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    disabled={isActionPending}
                    onClick={() => void onAction({ type: 'VOTE_LIE', statementId: st.id })}
                    className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-bold transition active:scale-[0.99] disabled:opacity-60 ${
                      isSelected
                        ? 'border-rose-400 bg-rose-500/20 text-white'
                        : 'border-indigo-400/20 bg-[#05143B]/90 text-slate-100 hover:border-rose-400/50'
                    }`}
                  >
                    <span>{st.text}</span>
                    {isSelected ? <ShieldAlert className="h-5 w-5 shrink-0 text-rose-300" /> : null}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <div className="text-center">
            <h2 className="text-base font-extrabold text-white">
              {publicState.reveal.authorNickname}
            </h2>
            {publicState.statusMessage ? (
              <p className="mt-0.5 text-xs font-semibold text-amber-300">
                {publicState.statusMessage}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            {publicState.reveal.statements.map((st) => (
              <div
                key={st.id}
                className={`flex flex-col gap-1.5 rounded-xl border p-3 ${
                  st.isLie
                    ? 'border-rose-400/70 bg-rose-500/15'
                    : 'border-emerald-400/40 bg-emerald-500/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white">{st.text}</span>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                      st.isLie ? 'bg-rose-500 text-white' : 'bg-emerald-500/25 text-emerald-200'
                    }`}
                  >
                    {st.isLie ? 'YALAN' : 'DOĞRU'}
                  </span>
                </div>
                {st.voterNicknames.length > 0 ? (
                  <p className="text-[11px] text-indigo-200/80">
                    Seçenler: {st.voterNicknames.join(', ')}
                  </p>
                ) : null}
              </div>
            ))}
          </div>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_TURN' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-fuchsia-500 font-extrabold text-white transition hover:bg-fuchsia-400 disabled:opacity-50"
            >
              {publicState.turnIndex + 1 >= publicState.totalTurns
                ? 'Final Skorları Gör'
                : 'Sonraki Kişi'}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
