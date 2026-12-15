'use client';

import type { HerdGamePrivateState, HerdGamePublicState } from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Users } from 'lucide-react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface HerdGameViewProps {
  publicState: HerdGamePublicState;
  privateState: HerdGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function HerdGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: HerdGameViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Sürü Tamamlandı!"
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
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            {publicState.phase === 'CHOOSING' ? 'Şık Seçimi' : 'Sonuçlar'}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-indigo-400/25 bg-[#130f32]/95 p-5 shadow-xl">
        <p className="text-lg font-extrabold leading-snug text-white">{publicState.question}</p>
        {publicState.phase === 'CHOOSING' ? (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-200/75">
            <Users className="h-3.5 w-3.5 text-emerald-300" />
            {publicState.submittedCount}/{publicState.totalActiveCount} kişi seçimini yaptı
          </p>
        ) : null}
      </section>

      {publicState.phase === 'CHOOSING' ? (
        <section className="flex flex-col gap-2.5">
          {publicState.options.map((opt, idx) => {
            const isSelected = privateState?.myOptionIndex === idx;
            return (
              <button
                key={idx}
                type="button"
                disabled={isActionPending}
                onClick={() => void onAction({ type: 'SELECT_OPTION', optionIndex: idx })}
                className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-base font-bold transition active:scale-[0.99] disabled:opacity-60 ${
                  isSelected
                    ? 'border-emerald-400 bg-emerald-500/20 text-white shadow-lg shadow-emerald-950/50'
                    : 'border-indigo-400/20 bg-[#120e2e]/90 text-slate-100 hover:border-emerald-400/50'
                }`}
              >
                <span>{opt}</span>
                {isSelected ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" /> : null}
              </button>
            );
          })}
          {privateState?.hasSubmitted ? (
            <p className="text-center text-xs text-emerald-300/85">
              Seçimin kaydedildi. Süre bitene kadar değiştirebilirsin.
            </p>
          ) : null}
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4">
          {publicState.statusMessage ? (
            <p className="text-center text-sm font-bold text-emerald-300">
              {publicState.statusMessage}
            </p>
          ) : null}

          <div className="flex flex-col gap-2">
            {publicState.options.map((opt, idx) => {
              const count = publicState.reveal!.optionCounts[idx] ?? 0;
              const isMajority = publicState.reveal!.majorityOptionIndices.includes(idx);
              return (
                <div
                  key={idx}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                    isMajority
                      ? 'border-emerald-400/60 bg-emerald-500/15'
                      : 'border-indigo-400/15 bg-[#0b0820]/80'
                  }`}
                >
                  <span className="text-sm font-bold text-white">{opt}</span>
                  <span className="rounded-lg bg-black/30 px-2.5 py-1 text-xs font-extrabold text-amber-300">
                    {count} oy
                  </span>
                </div>
              );
            })}
          </div>

          <ul className="flex flex-col gap-2 border-t border-white/10 pt-3">
            {publicState.reveal.selections.map((sel) => (
              <li
                key={sel.playerId}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#0b0820]/80 px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-bold text-white">{sel.nickname}</span>
                  <span className="truncate text-indigo-200/75">
                    {sel.optionIndex !== null
                      ? publicState.options[sel.optionIndex]
                      : 'Seçim yapmadı'}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {sel.isBlackSheep ? (
                    <span className="rounded-md bg-rose-500/20 px-2 py-0.5 font-bold text-rose-300">
                      Kara Koyun
                    </span>
                  ) : null}
                  <span
                    className={`rounded-md px-2 py-0.5 font-extrabold ${
                      sel.pointsAwarded > 0
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    +{sel.pointsAwarded}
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
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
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
