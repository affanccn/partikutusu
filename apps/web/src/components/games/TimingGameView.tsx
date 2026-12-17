'use client';

import type { TimingGamePrivateState, TimingGamePublicState } from '@parti/shared';
import { ArrowRight, CheckCircle2, EyeOff, Hand, Timer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PartyGameOverCard } from './partyGameUi';

interface TimingGameViewProps {
  publicState: TimingGamePublicState;
  privateState: TimingGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function TimingGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: TimingGameViewProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const offsetRef = useRef<number>(publicState.serverNow - Date.now());

  useEffect(() => {
    offsetRef.current = publicState.serverNow - Date.now();
    setNowMs(Date.now());
  }, [publicState.serverNow]);

  useEffect(() => {
    if (publicState.phase !== 'COUNTDOWN' && publicState.phase !== 'RUNNING') {
      return;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 50);
    return () => clearInterval(timer);
  }, [publicState.phase]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Dakik Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const effectiveNow = nowMs + offsetRef.current;
  const countdownSec =
    publicState.phase === 'COUNTDOWN' && publicState.phaseEndsAt !== null
      ? Math.max(1, Math.ceil((publicState.phaseEndsAt - effectiveNow) / 1000))
      : null;

  const runningElapsedMs =
    publicState.phase === 'RUNNING' && publicState.startedAt !== null
      ? Math.max(0, effectiveNow - publicState.startedAt)
      : 0;
  const isClockHidden =
    publicState.phase === 'RUNNING' && runningElapsedMs >= publicState.hideAfterMs;

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
          Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
        </span>
        <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-extrabold text-white">
          Hedef: {(publicState.targetMs / 1000).toFixed(1)} sn
        </span>
      </section>

      {publicState.phase === 'COUNTDOWN' ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-indigo-400/25 bg-[#130f32]/95 p-8 text-center shadow-xl">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-200">
            Hazır Ol! Hedef {(publicState.targetMs / 1000).toFixed(1)} saniye
          </span>
          <div className="font-display text-6xl font-black text-amber-300">{countdownSec}</div>
          <p className="text-xs text-indigo-200/75">
            Sayaç {(publicState.hideAfterMs / 1000).toFixed(1)} sn sonra gizlenecek!
          </p>
        </section>
      ) : null}

      {publicState.phase === 'RUNNING' ? (
        <section className="flex flex-col items-center gap-4 rounded-2xl border border-indigo-400/25 bg-[#130f32]/95 p-6 text-center shadow-xl">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-200">
            <Timer className="h-4 w-4 text-sky-300" />
            <span>
              {publicState.stoppedCount}/{publicState.totalActiveCount} kişi durdurdu
            </span>
          </div>

          <div className="flex h-24 w-full items-center justify-center rounded-2xl border border-indigo-400/25 bg-[#09071a]">
            {privateState?.hasStopped && privateState.myElapsedMs !== null ? (
              <span className="font-mono text-4xl font-black text-emerald-300">
                {(privateState.myElapsedMs / 1000).toFixed(2)} sn
              </span>
            ) : isClockHidden ? (
              <span className="inline-flex items-center gap-2 font-mono text-2xl font-black text-rose-300">
                <EyeOff className="h-6 w-6" />
                ??,?? sn
              </span>
            ) : (
              <span className="font-mono text-4xl font-black text-amber-300">
                {(runningElapsedMs / 1000).toFixed(2)} sn
              </span>
            )}
          </div>

          {privateState?.hasStopped ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm font-bold text-emerald-200">
              <CheckCircle2 className="h-5 w-5" />
              Durdurdun! Diğerleri bekleniyor...
            </div>
          ) : (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'STOP' })}
              onContextMenu={(e) => e.preventDefault()}
              className="inline-flex h-24 w-full touch-none select-none items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400 text-2xl font-black text-slate-950 shadow-xl transition active:scale-[0.98] disabled:opacity-50"
            >
              <Hand className="h-7 w-7" />
              DUR!
            </button>
          )}
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4">
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 p-3 text-center">
            <span className="text-xs font-bold text-amber-200">Hedef Süre</span>
            <p className="font-mono text-2xl font-black text-white">
              {(publicState.targetMs / 1000).toFixed(2)} sn
            </p>
          </div>

          <ul className="flex flex-col gap-2">
            {publicState.reveal.map((entry) => (
              <li
                key={entry.playerId}
                className="flex items-center justify-between rounded-xl bg-[#0b0820]/85 px-3 py-2.5 text-xs"
              >
                <div className="flex flex-col">
                  <span className="font-bold text-white">
                    {entry.rank ? `${entry.rank}. ` : ''}
                    {entry.nickname}
                  </span>
                  <span className="font-mono text-indigo-200/75">
                    {entry.elapsedMs !== null
                      ? `${(entry.elapsedMs / 1000).toFixed(2)} sn (fark: ${entry.diffMs} ms)`
                      : 'Basamadı'}
                  </span>
                </div>
                <span className="rounded-md bg-emerald-500/20 px-2.5 py-0.5 font-extrabold text-emerald-300">
                  +{entry.pointsAwarded}
                </span>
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
