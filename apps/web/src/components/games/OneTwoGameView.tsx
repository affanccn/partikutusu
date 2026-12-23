'use client';

import type { OneTwoGamePrivateState, OneTwoGamePublicState } from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Zap } from 'lucide-react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface OneTwoGameViewProps {
  publicState: OneTwoGamePublicState;
  privateState: OneTwoGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function OneTwoGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: OneTwoGameViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Bir İki Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const countdownSec =
    publicState.phase === 'COUNTDOWN' && remainingMs !== null
      ? Math.max(1, Math.ceil(remainingMs / 1000))
      : null;

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-rose-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-xs font-bold text-rose-300">
            El {publicState.handIndex + 1}/{publicState.totalHands}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            Tur {publicState.waveNumber} • Hayatta: {publicState.aliveCount}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {publicState.phase === 'COUNTDOWN' ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-8 text-center shadow-xl">
          <span className="text-xs font-bold uppercase tracking-wider text-rose-300">
            300 ms Yakın Basarsan Çakışırsın!
          </span>
          <div className="font-display text-6xl font-black text-amber-300">{countdownSec}</div>
        </section>
      ) : null}

      {publicState.phase === 'ACTIVE' ? (
        <section className="flex flex-col items-center gap-4 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-6 text-center shadow-xl">
          <p className="text-xs font-semibold text-indigo-200/80">
            {publicState.pressedCount}/{publicState.aliveCount} kişi bastı
          </p>

          {privateState?.isEliminatedInHand ? (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-4 py-4 text-sm font-bold text-rose-200">
              Bu elde elendin! Diğer oyuncuların elini tamamlamasını izliyorsun.
            </div>
          ) : privateState?.hasPressedThisWave ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-4 text-sm font-bold text-emerald-200">
              <CheckCircle2 className="h-5 w-5" />
              Bastın! Sonuç bekleniyor...
            </div>
          ) : (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'PRESS' })}
              onContextMenu={(e) => e.preventDefault()}
              className="inline-flex h-28 w-full touch-none select-none items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-amber-400 text-3xl font-black text-slate-950 shadow-xl transition active:scale-[0.97] disabled:opacity-50"
            >
              <Zap className="h-8 w-8" />
              BAS!
            </button>
          )}
        </section>
      ) : null}

      {(publicState.phase === 'WAVE_RESULT' || publicState.phase === 'HAND_RESULT') &&
      publicState.lastSummary ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          {publicState.statusMessage ? (
            <p className="text-center text-sm font-extrabold text-amber-300">
              {publicState.statusMessage}
            </p>
          ) : null}

          <ul className="flex flex-col gap-1.5">
            {publicState.lastSummary.records.map((rec) => (
              <li
                key={rec.playerId}
                className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs ${
                  rec.eliminatedThisWave
                    ? 'border border-rose-500/40 bg-rose-500/15'
                    : 'bg-[#05143B]/85'
                }`}
              >
                <PlayerBadge
                  playerId={rec.playerId}
                  nickname={rec.nickname}
                  isSelf={rec.playerId === currentPlayerId}
                  isEliminated={rec.eliminatedThisWave}
                  size="xs"
                  className="min-w-0 flex-1"
                />
                <span className="font-mono text-indigo-200">
                  {rec.pressedOffsetMs !== null ? `${rec.pressedOffsetMs} ms` : 'Basmadı'}
                  {rec.eliminatedThisWave ? ' (Elendi)' : ''}
                </span>
              </li>
            ))}
          </ul>

          {publicState.phase === 'HAND_RESULT' && isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_HAND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose-500 font-extrabold text-white transition hover:bg-rose-400 disabled:opacity-50"
            >
              {publicState.handIndex + 1 >= publicState.totalHands
                ? 'Final Skorları Gör'
                : 'Sonraki El'}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}

      <section className="flex flex-wrap gap-2">
        {publicState.players.map((p) => (
          <div
            key={p.id}
            className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs ${
              p.isEliminatedInHand
                ? 'border-rose-500/25 bg-zinc-950/60 opacity-55'
                : 'border-indigo-400/20 bg-[#05143B]/80'
            }`}
          >
            <span className="font-bold text-white">{p.nickname}</span>
            <span className="font-mono font-extrabold text-amber-300">{p.score}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
