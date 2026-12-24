'use client';

import type { FaucetGamePrivateState, FaucetGamePublicState } from '@parti/shared';
import { ArrowRight, CheckCircle2, Clock, Droplets } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface FaucetGameViewProps {
  publicState: FaucetGamePublicState;
  privateState: FaucetGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function FaucetGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: FaucetGameViewProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isHoldingLocal, setIsHoldingLocal] = useState(false);
  const stopSentRef = useRef(false);
  const offsetRef = useRef<number>(publicState.serverNow - Date.now());
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    offsetRef.current = publicState.serverNow - Date.now();
    setNowMs(Date.now());
  }, [publicState.serverNow]);

  useEffect(() => {
    setIsHoldingLocal(false);
    stopSentRef.current = false;
  }, [publicState.roundIndex, publicState.phase]);

  useEffect(() => {
    if (!privateState?.isPouring && !isHoldingLocal) {
      return;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 40);
    return () => clearInterval(timer);
  }, [privateState?.isPouring, isHoldingLocal]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Musluk Bitti!"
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
  const liveFillPercent =
    privateState?.isPouring && privateState.pourStartedAt !== null
      ? Math.min(
          115,
          Math.max(
            0,
            ((effectiveNow - privateState.pourStartedAt) / publicState.fillDurationMs) * 100,
          ),
        )
      : 0;
  const curtainDropped = liveFillPercent >= publicState.curtainPercent;

  const handleStartPour = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isActionPending || privateState?.hasFinished || privateState?.isPouring || isHoldingLocal) {
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    stopSentRef.current = false;
    setIsHoldingLocal(true);
    void onAction({ type: 'START_POUR' });
  };

  const handleStopPour = () => {
    if (stopSentRef.current || (!isHoldingLocal && !privateState?.isPouring)) {
      return;
    }
    stopSentRef.current = true;
    setIsHoldingLocal(false);
    void onAction({ type: 'STOP_POUR' });
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-sky-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-bold text-sky-300">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            {publicState.finishedCount}/{publicState.totalActiveCount} kişi doldurdu
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {publicState.phase === 'FILLING' ? (
        <section className="flex flex-col items-center gap-4 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-5 shadow-xl">
          <p className="text-center text-xs font-semibold text-indigo-200/85">
            Düğmeye basılı tutarak suyu doldur! %{publicState.curtainPercent} seviyesinde perde
            iner. Taşırmadan çizgiye en yakın bırak!
          </p>

          {/* Su Kabı */}
          <div className="relative h-60 w-44 overflow-hidden rounded-b-3xl rounded-t-xl border-4 border-slate-300/70 bg-[#09071a] shadow-inner">
            {/* Dolum Çizgisi (100% -> üstten %10 pay) */}
            <div className="absolute inset-x-0 top-[10%] z-10 border-t-2 border-dashed border-emerald-400">
              <span className="absolute -top-5 right-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                DOLU
              </span>
            </div>

            {/* Su Seviyesi: perde inince hiç çizilmez */}
            {!curtainDropped && !privateState?.hasFinished ? (
              <div
                className={`absolute inset-x-0 bottom-0 transition-none ${
                  liveFillPercent > 100
                    ? 'bg-rose-500/80'
                    : 'bg-gradient-to-t from-sky-600 to-cyan-400/90'
                }`}
                style={{ height: `${Math.min(100, liveFillPercent * 0.9)}%` }}
              />
            ) : null}

            {/* Perde */}
            {curtainDropped || privateState?.hasFinished ? (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#18123b] p-3 text-center">
                <Droplets className="h-7 w-7 animate-bounce text-sky-300" />
                <span className="mt-1 text-xs font-extrabold text-indigo-100">
                  {privateState?.hasFinished ? 'Kilitlendi!' : 'Perde İndi! Akış sürüyor...'}
                </span>
              </div>
            ) : null}
          </div>

          {privateState?.hasFinished ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm font-bold text-emerald-200">
              <CheckCircle2 className="h-5 w-5" />
              Suyu kapattın! Diğerleri bekleniyor...
            </div>
          ) : (
            <button
              type="button"
              onPointerDown={handleStartPour}
              onPointerUp={handleStopPour}
              onPointerCancel={handleStopPour}
              onLostPointerCapture={handleStopPour}
              onContextMenu={(e) => e.preventDefault()}
              className={`inline-flex h-20 w-full touch-none select-none items-center justify-center gap-2.5 rounded-2xl text-lg font-black shadow-lg transition ${
                isHoldingLocal || privateState?.isPouring
                  ? 'bg-cyan-400 text-slate-950 scale-[0.98]'
                  : 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white'
              }`}
            >
              <Droplets className="h-6 w-6" />
              {isHoldingLocal || privateState?.isPouring
                ? 'AKIYOR... BIRAKMAK İÇİN ÇEK!'
                : 'SUYU AÇMAK İÇİN BASILI TUT'}
            </button>
          )}
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {publicState.reveal.map((entry) => (
              <li
                key={entry.playerId}
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center text-xs ${
                  entry.overflowed
                    ? 'border-rose-500/40 bg-rose-500/10'
                    : 'border-white/10 bg-[#05143B]/85'
                }`}
              >
                <span className="w-full truncate font-bold text-white">
                  {entry.rank ? `${entry.rank}. ` : ''}
                  {entry.nickname}
                </span>

                {/* Oyuncunun bıraktığı seviye; kesik çizgi = %100 */}
                <div
                  aria-hidden="true"
                  className="relative h-32 w-20 overflow-hidden rounded-b-2xl rounded-t-md border-2 border-slate-300/70 bg-[#09071a]"
                >
                  <div
                    className={`absolute inset-x-0 bottom-0 ${
                      entry.overflowed
                        ? 'bg-rose-500/80'
                        : 'bg-gradient-to-t from-sky-600 to-cyan-400/90'
                    }`}
                    style={{ height: `${Math.min(100, (entry.fillPercent ?? 0) * 0.9)}%` }}
                  />
                  <div className="absolute inset-x-0 top-[10%] border-t-2 border-dashed border-emerald-400" />
                </div>

                <span className="font-mono text-indigo-200/80">
                  {entry.fillPercent === null
                    ? 'Su açmadı'
                    : entry.overflowed
                      ? `%${entry.fillPercent} (TAŞTI!)`
                      : `%${entry.fillPercent} dolu`}
                </span>
                <span className="rounded-md bg-sky-500/20 px-2.5 py-0.5 font-extrabold text-sky-200">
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
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-400 font-extrabold text-slate-950 transition hover:bg-sky-300 disabled:opacity-50"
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
